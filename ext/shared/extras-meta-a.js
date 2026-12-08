(() => {
  const X = (globalThis.__CT_Extras = globalThis.__CT_Extras || {});
  const { normForDup, normalizeAltTitles, normalizeRelations, mapAniListType, extractAniListAuthor, normalizeSiteStatus } = X;
  const fetchAniListMetadata = async (cleanTitle) => {
    try {
      const query = `
        query ($search: String) {
          Media(search: $search, type: MANGA) {
            siteUrl
            format
            status
            chapters
            averageScore
            countryOfOrigin
            genres
            synonyms
            title { english romaji native }
            coverImage { large medium }
            staff(perPage: 3, sort: RELEVANCE) {
              edges {
                role
                node {
                  name { full }
                }
              }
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
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { search: cleanTitle } })
      });
      if (!res.ok) return null;
      const json = await res.json();
      const m = json?.data?.Media;
      if (!m) return null;
      const rawAltTitles = [
        m.title?.english ? { title: m.title.english, source: 'anilist', lang: 'en' } : null,
        m.title?.romaji ? { title: m.title.romaji, source: 'anilist', lang: 'ja-ro' } : null,
        m.title?.native ? { title: m.title.native, source: 'anilist', lang: 'orig' } : null,
        ...(Array.isArray(m.synonyms) ? m.synonyms.map((s) => ({ title: s, source: 'anilist' })) : [])
      ];
      const rawRelations = [];
      for (const edge of Array.isArray(m.relations?.edges) ? m.relations.edges : []) {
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
      return {
        title: m.title?.english || m.title?.romaji || m.title?.native || cleanTitle,
        type: mapAniListType(m),
        author: extractAniListAuthor(m),
        genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
        coverUrl: m.coverImage?.large || m.coverImage?.medium || '',
        publisher: 'AniList',
        siteStatus: normalizeSiteStatus(m.status),
        siteRating: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 0,
        latestChapter: m.chapters && Number.isFinite(Number(m.chapters)) && Number(m.chapters) > 0 ? String(m.chapters) : '',
        sourceUrl: m.siteUrl || '',
        altTitles: normalizeAltTitles(rawAltTitles),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const mapMangaDexType = (origLang) => {
    if (origLang === 'ko') return 'Manhwa';
    if (origLang === 'zh' || origLang === 'zh-hk') return 'Manhua';
    return 'Mangá';
  };

  const fetchMangaDexMetadata = async (cleanTitle) => {
    try {
      const url = `https://api.mangadex.org/manga?title=${encodeURIComponent(cleanTitle)}&limit=3&includes[]=author&includes[]=artist&includes[]=cover_art&includes[]=manga`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json?.data) ? json.data : [];
      if (!list.length) return null;

      const targetNorm = normForDup(cleanTitle);
      const best = list.find((item) => {
        const titles = [
          ...Object.values(item?.attributes?.title || {}),
          ...(Array.isArray(item?.attributes?.altTitles)
            ? item.attributes.altTitles.flatMap((a) => Object.values(a || {}))
            : [])
        ];
        return titles.some((t) => normForDup(t) === targetNorm);
      }) || list[0];

      const attrs = best.attributes || {};
      const titleObj = attrs.title || {};
      const resolvedTitle = titleObj.en || titleObj['pt-br'] || Object.values(titleObj)[0] || cleanTitle;
      const rawAltTitles = [];
      for (const [lang, val] of Object.entries(titleObj)) {
        if (val) rawAltTitles.push({ title: val, source: 'mangadex', lang });
      }
      for (const altObj of Array.isArray(attrs.altTitles) ? attrs.altTitles : []) {
        if (!altObj || typeof altObj !== 'object') continue;
        for (const [lang, val] of Object.entries(altObj)) {
          if (val) rawAltTitles.push({ title: val, source: 'mangadex', lang });
        }
      }

      const rels = Array.isArray(best.relationships) ? best.relationships : [];
      const authorRel = rels.find((r) => (r.type === 'author' || r.type === 'artist') && r.attributes?.name);
      const coverRel = rels.find((r) => r.type === 'cover_art' && r.attributes?.fileName);
      const tags = Array.isArray(attrs.tags) ? attrs.tags : [];
      const genres = tags
        .filter((t) => t?.attributes?.group === 'genre' || t?.attributes?.group === 'theme')
        .map((t) => t?.attributes?.name?.en)
        .filter(Boolean)
        .slice(0, 6)
        .join(', ');

      let latestChapter = '';
      if (attrs.lastChapter) {
        const normLast = String(attrs.lastChapter).replace(',', '.').trim();
        const numLast = parseFloat(normLast);
        if (Number.isFinite(numLast) && numLast > 0 && numLast < 50000) {
          latestChapter = normLast;
        }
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
            url: r.id ? 'https://mangadex.org/title/' + r.id : ''
          });
        }
      }

      return {
        title: resolvedTitle,
        type: mapMangaDexType(attrs.originalLanguage),
        author: authorRel?.attributes?.name || '',
        genres,
        coverUrl: coverRel ? `https://uploads.mangadex.org/covers/${best.id}/${coverRel.attributes.fileName}.256.jpg` : '',
        publisher: 'MangaDex',
        siteStatus: normalizeSiteStatus(attrs.status),
        siteRating: 0,
        latestChapter,
        sourceUrl: `https://mangadex.org/title/${best.id}`,
        altTitles: normalizeAltTitles(rawAltTitles),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const fetchJikanMetadata = async (cleanTitle) => {
    try {
      const url = `https://api.jikan.moe/v4/manga?q=${encodeURIComponent(cleanTitle)}&limit=3`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json?.data) ? json.data : [];
      if (!list.length) return null;

      const targetNorm = normForDup(cleanTitle);
      const best =
        list.find((item) => {
          const candidates = [item.title, item.title_english, ...(item.title_synonyms || [])].filter(Boolean);
          return candidates.some((t) => normForDup(t) === targetNorm);
        }) || list[0];

      const rawAltTitles = [
        best.title ? { title: best.title, source: 'jikan' } : null,
        best.title_english ? { title: best.title_english, source: 'jikan', lang: 'en' } : null,
        best.title_japanese ? { title: best.title_japanese, source: 'jikan', lang: 'ja' } : null,
        ...(Array.isArray(best.title_synonyms)
          ? best.title_synonyms.map((s) => ({ title: s, source: 'jikan' }))
          : []),
        ...(Array.isArray(best.titles)
          ? best.titles.map((tObj) => {
              if (!tObj?.title) return null;
              const tType = String(tObj.type || '').toLowerCase();
              const lang = tType === 'english' ? 'en' : tType === 'japanese' ? 'ja' : '';
              return lang ? { title: tObj.title, source: 'jikan', lang } : { title: tObj.title, source: 'jikan' };
            })
          : [])
      ];

      const authors = (best.authors || []).map((a) => a?.name).filter(Boolean);
      const genres = [...(best.genres || []), ...(best.themes || [])]
        .map((g) => g?.name)
        .filter(Boolean)
        .slice(0, 6)
        .join(', ');
      const rawType = String(best.type || '').toLowerCase();
      const mappedType =
        rawType === 'manhwa' ? 'Manhwa' : rawType === 'manhua' ? 'Manhua' : rawType === 'novel' || rawType === 'light novel' ? 'Novel' : 'Mangá';

      const rawRelations = [];
      if (best?.mal_id) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        try {
          const relRes = await fetch(`https://api.jikan.moe/v4/manga/${best.mal_id}/relations`, {
            headers: { Accept: 'application/json' },
            signal: controller.signal
          });
          if (relRes.ok) {
            const relJson = await relRes.json();
            for (const rel of relJson?.data || []) {
              if (!/^(?:sequel|prequel)$/i.test(String(rel?.relation || '').trim())) continue;
              const relType = String(rel.relation).trim().toLowerCase();
              for (const e of Array.isArray(rel?.entry) ? rel.entry : []) {
                if (!e?.name) continue;
                rawRelations.push({
                  relation_type: relType,
                  title: e.name || '',
                  source: 'jikan',
                  external_id: e.mal_id ? String(e.mal_id) : '',
                  url: e.url || ''
                });
              }
            }
          }
        } catch {
          // Ignore non-fatal relations fetch error
        } finally {
          clearTimeout(timer);
        }
      }

      return {
        title: best.title_english || best.title || cleanTitle,
        type: mappedType,
        author: Array.from(new Set(authors)).slice(0, 3).join(', '),
        genres,
        coverUrl: best.images?.jpg?.large_image_url || best.images?.jpg?.image_url || '',
        publisher: 'MyAnimeList',
        siteStatus: normalizeSiteStatus(best.status),
        siteRating: best.score && Number.isFinite(Number(best.score)) ? Number(Number(best.score).toFixed(1)) : 0,
        latestChapter: best.chapters && Number.isFinite(Number(best.chapters)) && Number(best.chapters) > 0 ? String(best.chapters) : '',
        sourceUrl: best.url || '',
        altTitles: normalizeAltTitles(rawAltTitles),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const fetchKitsuMetadata = async (cleanTitle) => {
    try {
      const url = `https://kitsu.io/api/edge/manga?filter[text]=${encodeURIComponent(cleanTitle)}&page[limit]=3&include=mediaRelationships.destination`;
      const res = await fetch(url, { headers: { Accept: 'application/vnd.api+json' } });
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json?.data) ? json.data : [];
      if (!list.length) return null;

      const includedMap = new Map();
      for (const inc of Array.isArray(json?.included) ? json.included : []) {
        if (inc?.type && inc?.id) {
          includedMap.set(`${inc.type}:${inc.id}`, inc);
        }
      }

      const targetNorm = normForDup(cleanTitle);
      const best =
        list.find((item) => {
          const attrs = item?.attributes || {};
          const candidates = [
            attrs.canonicalTitle,
            ...Object.values(attrs.titles || {}),
            ...(attrs.abbreviatedTitles || [])
          ].filter(Boolean);
          return candidates.some((t) => normForDup(t) === targetNorm);
        }) || list[0];

      const attrs = best.attributes || {};
      const rawAltTitles = [
        attrs.canonicalTitle ? { title: attrs.canonicalTitle, source: 'kitsu' } : null,
        ...Object.entries(attrs.titles || {}).map(([lang, val]) =>
          val ? { title: val, source: 'kitsu', lang } : null
        ),
        ...(Array.isArray(attrs.abbreviatedTitles)
          ? attrs.abbreviatedTitles.map((t) => ({ title: t, source: 'kitsu' }))
          : [])
      ];

      const rawRelations = [];
      const mediaRelRefs = best?.relationships?.mediaRelationships?.data;
      for (const relRef of Array.isArray(mediaRelRefs) ? mediaRelRefs : []) {
        const relItem = includedMap.get(`${relRef?.type}:${relRef?.id}`);
        const role = String(relItem?.attributes?.role || '').trim().toLowerCase();
        if (role !== 'sequel' && role !== 'prequel') continue;
        const destRef = relItem?.relationships?.destination?.data;
        if (!destRef?.id || (destRef.type && destRef.type !== 'manga')) continue;
        const dest = includedMap.get(`${destRef.type || 'manga'}:${destRef.id}`);
        const destAttrs = dest?.attributes || {};
        const relTitle =
          destAttrs.canonicalTitle ||
          destAttrs.titles?.en ||
          destAttrs.titles?.en_jp ||
          Object.values(destAttrs.titles || {})[0] ||
          '';
        if (!relTitle) continue;
        rawRelations.push({
          relation_type: role,
          title: relTitle,
          source: 'kitsu',
          external_id: String(dest.id),
          url: dest.id ? `https://kitsu.io/manga/${dest.id}` : ''
        });
      }

      const subtype = String(attrs.subtype || '').toLowerCase();
      const mappedType =
        subtype === 'manhwa' ? 'Manhwa' : subtype === 'manhua' ? 'Manhua' : subtype === 'novel' ? 'Novel' : 'Mangá';
      return {
        title: attrs.canonicalTitle || attrs.titles?.en || cleanTitle,
        type: mappedType,
        author: '',
        genres: '',
        coverUrl:
          attrs.posterImage?.large ||
          attrs.posterImage?.medium ||
          attrs.posterImage?.original ||
          attrs.posterImage?.small ||
          '',
        publisher: 'Kitsu',
        siteStatus: normalizeSiteStatus(attrs.status),
        siteRating: attrs.averageRating && Number.isFinite(Number(attrs.averageRating)) ? Number((Number(attrs.averageRating) / 10).toFixed(1)) : 0,
        latestChapter: attrs.chapterCount && Number.isFinite(Number(attrs.chapterCount)) && Number(attrs.chapterCount) > 0 ? String(attrs.chapterCount) : '',
        sourceUrl: best.id ? `https://kitsu.io/manga/${best.id}` : '',
        altTitles: normalizeAltTitles(rawAltTitles),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  Object.assign(X, {
    fetchAniListMetadata, fetchMangaDexMetadata, fetchJikanMetadata, fetchKitsuMetadata
  });
})();
