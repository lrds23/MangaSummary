(() => {
  const X = (globalThis.__CT_Extras = globalThis.__CT_Extras || {});
  const {
    normForDup,
    normalizeAltTitles, normalizeRelations, mergeRelations, mergeAltTitles,
    parseChapNum, normalizeSiteStatus, fetchAniListMetadata, fetchMangaDexMetadata,
    fetchJikanMetadata, fetchKitsuMetadata
  } = X;
  const fetchMangaUpdatesMetadata = async (cleanTitle) => {
    try {
      const res = await fetch('https://api.mangaupdates.com/v1/series/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ search: cleanTitle, perpage: 3 })
      });
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json?.results) ? json.results : [];
      if (!list.length) return null;

      const targetNorm = normForDup(cleanTitle);
      const hit =
        list.find((r) => normForDup(r?.record?.title || r?.hit_title || '') === targetNorm) || list[0];
      const rec = hit?.record || {};
      const seriesId = rec.series_id;

      let detail = null;
      if (seriesId) {
        try {
          const dRes = await fetch(`https://api.mangaupdates.com/v1/series/${seriesId}`, {
            headers: { Accept: 'application/json' }
          });
          if (dRes.ok) detail = await dRes.json();
        } catch {
          // Ignore detail fetch errors
        }
      }

      const src = detail || rec;
      const rawAltTitles = [
        src.title ? { title: src.title, source: 'mangaupdates' } : null,
        ...(Array.isArray(src.associated)
          ? src.associated.map((a) => (a?.title ? { title: a.title, source: 'mangaupdates' } : null))
          : [])
      ];

      const authors = Array.isArray(src.authors) ? src.authors.map((a) => a?.name).filter(Boolean) : [];
      const genres = Array.isArray(src.genres)
        ? src.genres.map((g) => g?.genre).filter(Boolean).slice(0, 8).join(', ')
        : '';
      const rawType = String(src.type || '').toLowerCase();
      const mappedType =
        rawType.includes('manhwa')
          ? 'Manhwa'
          : rawType.includes('manhua')
          ? 'Manhua'
          : rawType.includes('novel')
          ? 'Novel'
          : 'Mangá';

      const rawRelations = [];
      for (const r of Array.isArray(src.related_series) ? src.related_series : []) {
        if (!r || typeof r !== 'object') continue;
        if (!/^(?:sequel|prequel)$/i.test(String(r.relation_type || '').trim())) continue;
        if (!r.related_series_name) continue;
        const extId = r.related_series_id ? String(r.related_series_id) : '';
        rawRelations.push({
          relation_type: String(r.relation_type).trim().toLowerCase(),
          title: r.related_series_name,
          source: 'mangaupdates',
          external_id: extId,
          url: r.related_series_url || (extId ? `https://www.mangaupdates.com/series/${extId}` : '')
        });
      }

      return {
        title: src.title || cleanTitle,
        type: mappedType,
        author: Array.from(new Set(authors)).slice(0, 3).join(', '),
        genres,
        coverUrl: src.image?.url?.original || src.image?.url?.thumb || '',
        publisher: 'MangaUpdates',
        siteStatus: normalizeSiteStatus(src.status),
        siteRating: src.bayesian_rating && Number.isFinite(Number(src.bayesian_rating)) ? Number(Number(src.bayesian_rating).toFixed(1)) : 0,
        latestChapter: src.latest_chapter && Number.isFinite(Number(src.latest_chapter)) && Number(src.latest_chapter) > 0 ? String(src.latest_chapter) : '',
        sourceUrl: src.url || '',
        altTitles: normalizeAltTitles(rawAltTitles),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const fetchMetronMetadata = async (cleanTitle) => {
    try {
      if (typeof chrome === 'undefined' || !chrome.storage?.local) return null;
      const stored = await chrome.storage.local.get('metron_creds');
      const creds = stored?.metron_creds;
      if (!creds || typeof creds !== 'object') return null;
      const username = String(creds.username || creds.user || '').trim();
      const password = String(creds.password || creds.pass || '').trim();
      if (!username || !password) return null;

      const authHeader = 'Basic ' + btoa(`${username}:${password}`);
      const res = await fetch(
        `https://metron.cloud/api/series/?name=${encodeURIComponent(cleanTitle)}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: authHeader
          }
        }
      );
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json?.results) ? json.results : [];
      if (!list.length) return null;

      const targetNorm = normForDup(cleanTitle);
      const best = list.find((s) => normForDup(s?.name || '') === targetNorm) || list[0];

      let detail = null;
      if (best?.id) {
        try {
          const dRes = await fetch(`https://metron.cloud/api/series/${best.id}/`, {
            headers: {
              Accept: 'application/json',
              Authorization: authHeader
            }
          });
          if (dRes.ok) detail = await dRes.json();
        } catch {
          // Ignore detail fetch errors
        }
      }

      const src = detail || best;
      const rawAltTitles = [
        src.name ? { title: src.name, source: 'metron' } : null,
        src.sort_name ? { title: src.sort_name, source: 'metron' } : null
      ];
      const genres = Array.isArray(src.genres)
        ? src.genres.map((g) => g?.name).filter(Boolean).slice(0, 6).join(', ')
        : '';
      const issueCount = src.issue_count;

      const rawRelations = [];
      for (const arr of [src.associated, src.relations]) {
        if (!Array.isArray(arr)) continue;
        for (const r of arr) {
          if (!r || typeof r !== 'object') continue;
          const relType = String(r.relation_type || r.relation || r.type || '').trim().toLowerCase();
          if (relType !== 'sequel' && relType !== 'prequel') continue;
          const relTitle = String(r.title || r.name || r.series?.name || '').trim();
          if (!relTitle) continue;
          const extId = r.id || r.series?.id || '';
          rawRelations.push({
            relation_type: relType,
            title: relTitle,
            source: 'metron',
            external_id: extId ? String(extId) : '',
            url: r.url || (extId ? `https://metron.cloud/series/${extId}/` : '')
          });
        }
      }

      return {
        title: src.name || cleanTitle,
        type: 'HQ / Comic',
        author: '',
        genres,
        coverUrl: src.image || '',
        publisher: src.publisher?.name || 'Metron',
        siteStatus: '',
        siteRating: 0,
        latestChapter: issueCount && Number.isFinite(Number(issueCount)) && Number(issueCount) > 0 ? String(issueCount) : '',
        sourceUrl: src.id ? `https://metron.cloud/series/${src.id}/` : '',
        altTitles: normalizeAltTitles(rawAltTitles),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const mergeMetaResult = (base, extra) => {
    if (!base) {
      return extra
        ? {
            ...extra,
            altTitles: normalizeAltTitles(extra.altTitles),
            relations: normalizeRelations(extra.relations)
          }
        : null;
    }
    if (!extra) {
      return {
        ...base,
        altTitles: normalizeAltTitles(base.altTitles),
        relations: normalizeRelations(base.relations)
      };
    }
    return {
      title: base.title || extra.title || '',
      type: base.type || extra.type || '',
      author: base.author || extra.author || '',
      genres: base.genres || extra.genres || '',
      coverUrl: base.coverUrl || extra.coverUrl || '',
      publisher: base.publisher || extra.publisher || '',
      siteStatus: base.siteStatus || extra.siteStatus || '',
      siteRating: Number(base.siteRating) > 0 ? Number(base.siteRating) : Number(extra.siteRating) || 0,
      latestChapter: base.latestChapter || extra.latestChapter || '',
      latestChapterUrl: base.latestChapterUrl || extra.latestChapterUrl || '',
      sourceUrl: base.sourceUrl || extra.sourceUrl || '',
      altTitles: mergeAltTitles(base.altTitles, extra.altTitles),
      relations: mergeRelations(base.relations, extra.relations)
    };
  };

  const fetchMetadataByTitle = async (title, currentUrl = '') => {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return null;
    const preferMangaDex = /mangadex\.org/i.test(String(currentUrl || ''));
    const providers = preferMangaDex
      ? [
          fetchMangaDexMetadata,
          fetchAniListMetadata,
          fetchJikanMetadata,
          fetchMangaUpdatesMetadata,
          fetchKitsuMetadata,
          fetchMetronMetadata
        ]
      : [
          fetchAniListMetadata,
          fetchMangaDexMetadata,
          fetchJikanMetadata,
          fetchMangaUpdatesMetadata,
          fetchKitsuMetadata,
          fetchMetronMetadata
        ];
    const settled = await Promise.allSettled(providers.map((fn) => fn(cleanTitle)));
    let combined = null;
    for (const res of settled) {
      if (res.status === 'fulfilled' && res.value) {
        combined = mergeMetaResult(combined, res.value);
      }
    }
    return combined;
  };

  const fetchCoversByTitle = async (title) => {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return [];
    const providers = [
      { source: 'AniList', fn: fetchAniListMetadata },
      { source: 'MangaDex', fn: fetchMangaDexMetadata },
      { source: 'MyAnimeList', fn: fetchJikanMetadata },
      { source: 'Kitsu', fn: fetchKitsuMetadata },
      { source: 'MangaUpdates', fn: fetchMangaUpdatesMetadata }
    ];
    const settled = await Promise.allSettled(providers.map((p) => p.fn(cleanTitle)));
    const seen = new Set();
    const covers = [];
    settled.forEach((res, idx) => {
      if (res.status !== 'fulfilled' || !res.value?.coverUrl) return;
      const url = String(res.value.coverUrl).trim();
      if (!url || seen.has(url)) return;
      seen.add(url);
      covers.push({
        source: providers[idx].source,
        title: res.value.title || cleanTitle,
        coverUrl: url
      });
    });
    return covers;
  };

  const checkMangaDexChapter = async (reading) => {
    try {
      const urls = [
        reading?.url,
        ...(Array.isArray(reading?.altUrls) ? reading.altUrls.map((a) => a?.url) : [])
      ].filter(Boolean);

      let mangaId = '';
      let chapterId = '';
      for (const u of urls) {
        const titleMatch = String(u).match(/mangadex\.org\/title\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
        if (titleMatch) {
          mangaId = titleMatch[1];
          break;
        }
        const chapMatch = String(u).match(/mangadex\.org\/chapter\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
        if (chapMatch && !chapterId) {
          chapterId = chapMatch[1];
        }
      }

      if (!mangaId && chapterId) {
        const chRes = await fetch(`https://api.mangadex.org/chapter/${chapterId}`, {
          headers: { Accept: 'application/json' }
        });
        if (chRes.ok) {
          const chJson = await chRes.json();
          const rels = Array.isArray(chJson?.data?.relationships) ? chJson.data.relationships : [];
          const mangaRel = rels.find((r) => r.type === 'manga' && r.id);
          if (mangaRel) mangaId = mangaRel.id;
        }
      }

      if (!mangaId) return null;

      const currentNum = parseChapNum(reading?.chapter);
      const minNum = Number.isFinite(currentNum) ? currentNum : 0;

      const fetchFeedPage = async (offset = 0) => {
        const feedUrl = `https://api.mangadex.org/manga/${mangaId}/feed?translatedLanguage[]=pt-br&translatedLanguage[]=en&order[chapter]=asc&limit=100&offset=${offset}`;
        const res = await fetch(feedUrl, { headers: { Accept: 'application/json' } });
        if (!res.ok) return null;
        return res.json();
      };

      const pickNext = (entries) => {
        let next = null;
        let nextNum = Infinity;
        for (const ch of entries) {
          const num = parseChapNum(ch?.attributes?.chapter);
          if (!Number.isFinite(num) || num <= minNum) continue;
          if (
            num < nextNum ||
            (num === nextNum &&
              ch?.attributes?.translatedLanguage === 'pt-br' &&
              next?.attributes?.translatedLanguage !== 'pt-br')
          ) {
            nextNum = num;
            next = ch;
          }
        }
        return next;
      };

      const firstPage = await fetchFeedPage(0);
      if (!firstPage) return null;
      const total = Number(firstPage.total) || 0;
      let candidate = pickNext(Array.isArray(firstPage.data) ? firstPage.data : []);

      if (!candidate && total > 100) {
        let lo = 100;
        let hi = Math.max(100, total - 1);
        for (let step = 0; step < 6 && lo <= hi; step++) {
          const mid = Math.floor((lo + hi) / 200) * 100 || lo;
          const page = await fetchFeedPage(mid);
          if (!page) break;
          const entries = Array.isArray(page.data) ? page.data : [];
          const nums = entries.map((e) => parseChapNum(e?.attributes?.chapter)).filter(Number.isFinite);
          const minOnPage = nums.length ? Math.min(...nums) : Infinity;
          const maxOnPage = nums.length ? Math.max(...nums) : -Infinity;

          const found = pickNext(entries);
          if (found) {
            candidate = found;
            if (minOnPage <= minNum || mid <= 100) break;
            hi = mid - 100;
          } else if (maxOnPage <= minNum) {
            lo = mid + 100;
          } else {
            break;
          }
        }
      }

      if (!candidate) return null;

      return {
        latestChapter: String(candidate.attributes.chapter),
        latestChapterUrl: `https://mangadex.org/chapter/${candidate.id}`
      };
    } catch {
      return null;
    }
  };

  Object.assign(X, { fetchMetadataByTitle, fetchCoversByTitle, checkMangaDexChapter });
})();
