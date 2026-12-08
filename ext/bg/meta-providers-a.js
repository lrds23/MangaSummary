const parseMangaDexMangaData = (data, base = {}) => {
  const result = {
    title: base.title || '',
    chapter: base.chapter || '',
    type: base.type || '',
    author: base.author || '',
    genres: base.genres || '',
    publisher: base.publisher || 'MangaDex',
    coverUrl: base.coverUrl || '',
    siteStatus: base.siteStatus || '',
    latestChapter: base.latestChapter || '',
    latestChapterUrl: base.latestChapterUrl || '',
    altTitles: normAltTitles(base.altTitles),
    relations: normRelations(base.relations)
  };
  if (!data) return result;

  const mangaId = data.id;
  const attrs = data.attributes || {};
  if (!result.latestChapter && attrs.lastChapter) {
    const normLast = String(attrs.lastChapter).replace(',', '.').trim();
    const numLast = parseFloat(normLast);
    if (Number.isFinite(numLast) && numLast > 0 && numLast < 50000) {
      result.latestChapter = normLast;
    }
  }
  const titles = attrs.title || {};
  if (!result.title) {
    result.title =
      titles['pt-br'] || titles.en || titles['ja-ro'] || Object.values(titles)[0] || '';
  }

  const rawAltTitles = [];
  for (const [langKey, val] of Object.entries(titles)) {
    if (val) rawAltTitles.push({ title: val, source: 'mangadex', lang: langKey });
  }
  for (const altObj of Array.isArray(attrs.altTitles) ? attrs.altTitles : []) {
    if (!altObj || typeof altObj !== 'object') continue;
    for (const [langKey, val] of Object.entries(altObj)) {
      if (val) rawAltTitles.push({ title: val, source: 'mangadex', lang: langKey });
    }
  }
  result.altTitles = mergeAlts(result.altTitles, rawAltTitles);

  const lang = attrs.originalLanguage;
  if (lang === 'ko') result.type = 'Manhwa';
  else if (lang === 'zh' || lang === 'zh-hk') result.type = 'Manhua';
  else if (lang === 'ja') result.type = 'Mangá';

  if (attrs.status) {
    const normStatus = normalizeSiteStatus(attrs.status);
    if (normStatus) result.siteStatus = normStatus;
  }

  const tags = Array.isArray(attrs.tags) ? attrs.tags : [];
  result.genres = tags
    .filter((t) => t?.attributes?.group === 'genre' || t?.attributes?.group === 'theme')
    .map((t) => t?.attributes?.name?.en || Object.values(t?.attributes?.name || {})[0])
    .filter(Boolean)
    .slice(0, 8)
    .join(', ');

  const rels = Array.isArray(data.relationships) ? data.relationships : [];
  const authors = rels
    .filter((r) => r.type === 'author' || r.type === 'artist')
    .map((r) => r?.attributes?.name)
    .filter(Boolean);
  if (authors.length) {
    result.author = Array.from(new Set(authors)).join(', ');
  }

  const coverRel = rels.find((r) => r.type === 'cover_art' && r?.attributes?.fileName);
  if (coverRel && mangaId) {
    result.coverUrl = `https://uploads.mangadex.org/covers/${mangaId}/${coverRel.attributes.fileName}.256.jpg`;
  }

  const rawRelations = [];
  for (const r of rels) {
    if (r?.type === 'manga' && (r.related === 'sequel' || r.related === 'prequel')) {
      const relTitleObj = r.attributes?.title || {};
      const relTitle =
        relTitleObj.en ||
        relTitleObj['pt-br'] ||
        relTitleObj['ja-ro'] ||
        Object.values(relTitleObj)[0] ||
        '';
      if (!relTitle) continue;
      rawRelations.push({
        relation_type: r.related,
        title: relTitle,
        source: 'mangadex',
        external_id: r.id || '',
        url: r.id ? `https://mangadex.org/title/${r.id}` : ''
      });
    }
  }
  result.relations = mergeRels(result.relations, rawRelations);
  return result;
};

const fetchMangaDexMetadata = async (rawUrl) => {
  const result = {
    title: '',
    chapter: '',
    type: '',
    author: '',
    genres: '',
    publisher: 'MangaDex',
    coverUrl: '',
    siteStatus: '',
    latestChapter: '',
    latestChapterUrl: '',
    relations: []
  };
  try {
    let mangaId = '';
    const titleMatch = rawUrl.match(/mangadex\.org\/title\/([0-9a-f-]{36})/i);
    const chapMatch = rawUrl.match(/mangadex\.org\/chapter\/([0-9a-f-]{36})/i);

    if (chapMatch) {
      const chapRes = await fetch(`https://api.mangadex.org/chapter/${chapMatch[1]}`);
      if (chapRes.ok) {
        const chapJson = await chapRes.json();
        const attrs = chapJson?.data?.attributes || {};
        if (attrs.chapter) result.chapter = String(attrs.chapter);
        const rel = (chapJson?.data?.relationships || []).find((r) => r.type === 'manga');
        if (rel) mangaId = rel.id;
      }
    } else if (titleMatch) {
      mangaId = titleMatch[1];
    }

    if (!mangaId) return result;

    const mangaRes = await fetch(
      `https://api.mangadex.org/manga/${mangaId}?includes[]=author&includes[]=artist&includes[]=cover_art&includes[]=manga`
    );
    if (!mangaRes.ok) return result;
    const mangaJson = await mangaRes.json();
    const parsed = parseMangaDexMangaData(mangaJson?.data, result);

    if (!parsed.latestChapter) {
      try {
        const feedRes = await fetchWithTimeout(
          `https://api.mangadex.org/manga/${mangaId}/feed?translatedLanguage[]=pt-br&translatedLanguage[]=en&order[chapter]=desc&limit=10`,
          {},
          4500
        );
        if (feedRes.ok) {
          const feedJson = await feedRes.json();
          const entries = Array.isArray(feedJson?.data) ? feedJson.data : [];
          let best = null;
          let bestNum = -Infinity;
          for (const e of entries) {
            const num = parseFloat(String(e?.attributes?.chapter || '').replace(',', '.'));
            if (!Number.isFinite(num) || num <= 0) continue;
            if (
              num > bestNum ||
              (num === bestNum &&
                e?.attributes?.translatedLanguage === 'pt-br' &&
                best?.attributes?.translatedLanguage !== 'pt-br')
            ) {
              bestNum = num;
              best = e;
            }
          }
          if (best?.attributes?.chapter) {
            parsed.latestChapter = String(best.attributes.chapter).replace(',', '.');
            parsed.latestChapterUrl = best.id
              ? `https://mangadex.org/chapter/${best.id}`
              : `https://mangadex.org/title/${mangaId}`;
          }
        }
      } catch {
        // Ignore feed lookup errors
      }
    }

    return parsed;
  } catch {
    // Ignore MangaDex API errors
  }
  return result;
};

const fetchAniListMetadata = async (title) => {
  const result = {
    title: '',
    type: '',
    author: '',
    genres: '',
    coverUrl: '',
    siteStatus: '',
    siteRating: 0,
    latestChapter: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const query = `
      query ($search: String) {
        Media(search: $search, type: MANGA) {
          countryOfOrigin
          status
          chapters
          averageScore
          genres
          synonyms
          title { english romaji native }
          coverImage { large medium }
          staff(perPage: 4, sort: RELEVANCE) {
            nodes { name { full } }
          }
          relations {
            edges {
              relationType(version: 2)
              node {
                id
                type
                siteUrl
                title { english romaji native }
              }
            }
          }
        }
      }
    `;
    const res = await fetchWithTimeout(
      'https://graphql.anilist.co',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { search: title } })
      },
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const media = json?.data?.Media;
    if (!media) return result;

    result.title = media.title?.english || media.title?.romaji || media.title?.native || '';
    const rawAlts = [
      media.title?.english ? { title: media.title.english, source: 'anilist', lang: 'en' } : null,
      media.title?.romaji ? { title: media.title.romaji, source: 'anilist', lang: 'ja-ro' } : null,
      media.title?.native ? { title: media.title.native, source: 'anilist', lang: 'orig' } : null,
      ...(Array.isArray(media.synonyms)
        ? media.synonyms.map((s) => ({ title: s, source: 'anilist' }))
        : [])
    ];
    result.altTitles = normAltTitles(rawAlts);

    if (Array.isArray(media.genres) && media.genres.length) {
      result.genres = media.genres.slice(0, 8).join(', ');
    }
    result.coverUrl = media.coverImage?.large || media.coverImage?.medium || '';
    const staffNames = (media.staff?.nodes || [])
      .map((n) => n?.name?.full)
      .filter(Boolean);
    if (staffNames.length) {
      result.author = Array.from(new Set(staffNames)).slice(0, 3).join(', ');
    }
    if (media.countryOfOrigin === 'KR') result.type = 'Manhwa';
    else if (media.countryOfOrigin === 'CN' || media.countryOfOrigin === 'TW') result.type = 'Manhua';
    else if (media.countryOfOrigin === 'JP') result.type = 'Mangá';
    if (media.status) {
      const normStatus = normalizeSiteStatus(media.status);
      if (normStatus) result.siteStatus = normStatus;
    }
    if (media.chapters && Number.isFinite(Number(media.chapters)) && Number(media.chapters) > 0) {
      result.latestChapter = String(media.chapters);
    }
    result.siteRating = media.averageScore ? Number((media.averageScore / 10).toFixed(1)) : 0;
    const rawRelations = [];
    for (const edge of Array.isArray(media.relations?.edges) ? media.relations.edges : []) {
      const rt = edge?.relationType;
      const node = edge?.node;
      if ((rt !== 'SEQUEL' && rt !== 'PREQUEL') || (node?.type && node.type !== 'MANGA')) continue;
      const relTitle = node?.title?.english || node?.title?.romaji || node?.title?.native || '';
      if (!relTitle) continue;
      rawRelations.push({
        relation_type: rt === 'SEQUEL' ? 'sequel' : 'prequel',
        title: relTitle,
        source: 'anilist',
        external_id: String(node?.id || ''),
        url: node?.siteUrl || ''
      });
    }
    result.relations = normRelations(rawRelations);
  } catch {
    // Ignore AniList API errors
  }
  return result;
};

const fetchMangaDexMetadataByTitle = async (title) => {
  const result = {
    type: '',
    author: '',
    genres: '',
    coverUrl: '',
    siteStatus: '',
    latestChapter: '',
    latestChapterUrl: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const res = await fetchWithTimeout(
      `https://api.mangadex.org/manga?title=${encodeURIComponent(title)}&limit=1&includes[]=author&includes[]=artist&includes[]=cover_art&includes[]=manga`,
      {},
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const first = Array.isArray(json?.data) ? json.data[0] : null;
    if (!first) return result;

    const parsed = parseMangaDexMangaData(first, result);
    if (parsed.latestChapter && !parsed.latestChapterUrl && first.id) {
      parsed.latestChapterUrl = `https://mangadex.org/title/${first.id}`;
    }

    if (!parsed.latestChapter && first.id) {
      try {
        const feedRes = await fetchWithTimeout(
          `https://api.mangadex.org/manga/${first.id}/feed?order[chapter]=desc&limit=5`,
          {},
          4500
        );
        if (feedRes.ok) {
          const feedJson = await feedRes.json();
          const entries = Array.isArray(feedJson?.data) ? feedJson.data : [];
          let best = null;
          let bestNum = -Infinity;
          for (const e of entries) {
            const num = parseFloat(String(e?.attributes?.chapter || '').replace(',', '.'));
            if (!Number.isFinite(num) || num <= 0) continue;
            if (
              num > bestNum ||
              (num === bestNum &&
                e?.attributes?.translatedLanguage === 'pt-br' &&
                best?.attributes?.translatedLanguage !== 'pt-br')
            ) {
              bestNum = num;
              best = e;
            }
          }
          if (best?.attributes?.chapter) {
            parsed.latestChapter = String(best.attributes.chapter).replace(',', '.');
            parsed.latestChapterUrl = best.id
              ? `https://mangadex.org/chapter/${best.id}`
              : `https://mangadex.org/title/${first.id}`;
          }
        }
      } catch {
        // Ignore feed lookup errors
      }
    }

    return parsed;
  } catch {
    // Ignore MangaDex search errors
  }
  return result;
};

