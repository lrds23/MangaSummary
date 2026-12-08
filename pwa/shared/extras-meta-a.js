(() => {
  const X = (globalThis.__CT_PwaExtras = globalThis.__CT_PwaExtras || {});
  const { normForDup, normalizeAltTitles, normalizeRelations, mapAniListType, extractAniListAuthor, normalizeSiteStatus, clampSiteRating } = X;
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
            meanScore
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
                relationType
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
      const rawScore = Number(m.averageScore) || Number(m.meanScore) || 0;
      const siteRating = rawScore > 0 ? clampSiteRating(rawScore / 10) : 0;
      const rawAltTitles = [
        m.title?.english ? { title: m.title.english, source: 'anilist', lang: 'en' } : null,
        m.title?.romaji ? { title: m.title.romaji, source: 'anilist' } : null,
        m.title?.native ? { title: m.title.native, source: 'anilist' } : null,
        ...(Array.isArray(m.synonyms) ? m.synonyms.map((s) => ({ title: s, source: 'anilist' })) : [])
      ].filter(Boolean);
      const rawRelations = (Array.isArray(m.relations?.edges) ? m.relations.edges : [])
        .filter((edge) => {
          const rt = String(edge?.relationType || '').toUpperCase();
          const nt = String(edge?.node?.type || 'MANGA').toUpperCase();
          return (rt === 'SEQUEL' || rt === 'PREQUEL') && nt === 'MANGA';
        })
        .map((edge) => {
          const n = edge.node || {};
          const relTitle = n.title?.english || n.title?.romaji || n.title?.native || '';
          return relTitle
            ? {
                relation_type: edge.relationType.toLowerCase(),
                title: relTitle,
                source: 'anilist',
                external_id: n.id ? String(n.id) : '',
                url: n.siteUrl || ''
              }
            : null;
        })
        .filter(Boolean);
      return {
        title: m.title?.english || m.title?.romaji || m.title?.native || cleanTitle,
        type: mapAniListType(m),
        author: extractAniListAuthor(m),
        genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
        coverUrl: m.coverImage?.large || m.coverImage?.medium || '',
        publisher: 'AniList',
        sourceUrl: m.siteUrl || '',
        siteStatus: normalizeSiteStatus(m.status),
        siteRating,
        latestChapter: m.chapters ? String(m.chapters) : '',
        altTitles: normalizeAltTitles(rawAltTitles, 'anilist'),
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
      const best =
        list.find((item) => {
          if (!targetNorm) return false;
          const titleVals = Object.values(item?.attributes?.title || {});
          const altVals = (Array.isArray(item?.attributes?.altTitles) ? item.attributes.altTitles : [])
            .flatMap((a) => Object.values(a || {}));
          return [...titleVals, ...altVals].some((t) => normForDup(t) === targetNorm);
        }) || list[0];

      const attrs = best.attributes || {};
      const titleObj = attrs.title || {};
      const resolvedTitle = titleObj.en || titleObj['pt-br'] || Object.values(titleObj)[0] || cleanTitle;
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

      const rawAltTitles = [];
      for (const [lang, t] of Object.entries(titleObj)) {
        if (t) rawAltTitles.push({ title: t, source: 'mangadex', lang });
      }
      if (Array.isArray(attrs.altTitles)) {
        for (const altObj of attrs.altTitles) {
          if (!altObj || typeof altObj !== 'object') continue;
          for (const [lang, t] of Object.entries(altObj)) {
            if (t) rawAltTitles.push({ title: t, source: 'mangadex', lang });
          }
        }
      }

      const rawRelations = [];
      const missingRelManga = [];
      for (const r of rels) {
        if (r?.type === 'manga' && (r.related === 'sequel' || r.related === 'prequel')) {
          const rTitleObj = r.attributes?.title || {};
          const rTitle = rTitleObj.en || rTitleObj['pt-br'] || Object.values(rTitleObj)[0] || '';
          if (rTitle) {
            rawRelations.push({
              relation_type: r.related,
              title: rTitle,
              source: 'mangadex',
              external_id: r.id || '',
              url: r.id ? `https://mangadex.org/title/${r.id}` : ''
            });
          } else if (r.id) {
            missingRelManga.push({ id: r.id, related: r.related });
          }
        }
      }
      if (missingRelManga.length > 0) {
        try {
          const idsQs = missingRelManga
            .slice(0, 6)
            .map((m) => `ids[]=${encodeURIComponent(m.id)}`)
            .join('&');
          const relRes = await fetch(`https://api.mangadex.org/manga?${idsQs}`, {
            headers: { Accept: 'application/json' }
          });
          if (relRes.ok) {
            const relJson = await relRes.json();
            const relData = Array.isArray(relJson?.data) ? relJson.data : [];
            const byId = new Map(relData.map((m) => [m.id, m]));
            for (const mRef of missingRelManga) {
              const mObj = byId.get(mRef.id);
              const tObj = mObj?.attributes?.title || {};
              const rTitle = tObj.en || tObj['pt-br'] || Object.values(tObj)[0] || '';
              if (rTitle) {
                rawRelations.push({
                  relation_type: mRef.related,
                  title: rTitle,
                  source: 'mangadex',
                  external_id: mRef.id,
                  url: `https://mangadex.org/title/${mRef.id}`
                });
              }
            }
          }
        } catch {
          // Ignore relation lookup errors
        }
      }

      return {
        title: resolvedTitle,
        type: mapMangaDexType(attrs.originalLanguage),
        author: authorRel?.attributes?.name || '',
        genres,
        coverUrl: coverRel ? `https://uploads.mangadex.org/covers/${best.id}/${coverRel.attributes.fileName}.256.jpg` : '',
        publisher: 'MangaDex',
        sourceUrl: `https://mangadex.org/title/${best.id}`,
        siteStatus: normalizeSiteStatus(attrs.status),
        siteRating: 0,
        latestChapter: attrs.lastChapter ? String(attrs.lastChapter) : '',
        altTitles: normalizeAltTitles(rawAltTitles, 'mangadex'),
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
          if (!targetNorm) return false;
          const candidates = [
            item.title,
            item.title_english,
            item.title_japanese,
            ...(item.title_synonyms || []),
            ...(Array.isArray(item.titles) ? item.titles.map((t) => t?.title) : [])
          ].filter(Boolean);
          return candidates.some((t) => normForDup(t) === targetNorm);
        }) || list[0];

      const authors = (best.authors || []).map((a) => a?.name).filter(Boolean);
      const genres = [...(best.genres || []), ...(best.themes || [])]
        .map((g) => g?.name)
        .filter(Boolean)
        .slice(0, 6)
        .join(', ');
      const rawType = String(best.type || '').toLowerCase();
      const mappedType =
        rawType === 'manhwa'
          ? 'Manhwa'
          : rawType === 'manhua'
          ? 'Manhua'
          : rawType === 'novel' || rawType === 'light novel'
          ? 'Novel'
          : 'Mangá';

      const rawAltTitles = [
        best.title_english ? { title: best.title_english, source: 'jikan', lang: 'en' } : null,
        best.title ? { title: best.title, source: 'jikan' } : null,
        best.title_japanese ? { title: best.title_japanese, source: 'jikan', lang: 'ja' } : null,
        ...(Array.isArray(best.title_synonyms)
          ? best.title_synonyms.map((s) => ({ title: s, source: 'jikan' }))
          : []),
        ...(Array.isArray(best.titles)
          ? best.titles.map((t) => (t?.title ? { title: t.title, source: 'jikan' } : null))
          : [])
      ].filter(Boolean);

      const rawRelations = [];
      if (best.mal_id) {
        try {
          const relRes = await fetch(`https://api.jikan.moe/v4/manga/${best.mal_id}/relations`, {
            headers: { Accept: 'application/json' }
          });
          if (relRes.ok) {
            const relJson = await relRes.json();
            const relGroups = Array.isArray(relJson?.data) ? relJson.data : [];
            for (const grp of relGroups) {
              const rt = String(grp?.relation || '').trim().toLowerCase();
              if (rt !== 'sequel' && rt !== 'prequel') continue;
              for (const entry of Array.isArray(grp?.entry) ? grp.entry : []) {
                if (entry?.type && String(entry.type).toLowerCase() !== 'manga') continue;
                const relTitle = String(entry?.name || '').trim();
                if (!relTitle) continue;
                rawRelations.push({
                  relation_type: rt,
                  title: relTitle,
                  source: 'jikan',
                  external_id: entry.mal_id ? String(entry.mal_id) : '',
                  url: entry.url || (entry.mal_id ? `https://myanimelist.net/manga/${entry.mal_id}` : '')
                });
              }
            }
          }
        } catch {
          // Ignore Jikan relations errors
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
        siteRating: best.score ? clampSiteRating(best.score) : 0,
        latestChapter: best.chapters ? String(best.chapters) : '',
        sourceUrl: best.url || '',
        altTitles: normalizeAltTitles(rawAltTitles, 'jikan'),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  Object.assign(X, { fetchAniListMetadata, fetchMangaDexMetadata, fetchJikanMetadata });
})();
