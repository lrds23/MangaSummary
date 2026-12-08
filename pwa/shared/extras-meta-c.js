(() => {
  const X = (globalThis.__CT_PwaExtras = globalThis.__CT_PwaExtras || {});
  const {
    normalizeAltTitles, mergeAltTitles, mergeRelations, clampSiteRating, parseChapNum,
    normalizeSiteStatus, fetchAniListMetadata, fetchMangaDexMetadata, fetchJikanMetadata,
    fetchKitsuMetadata, fetchMangaUpdatesMetadata, fetchMetronMetadata
  } = X;
  const inferAltTitleSource = (publisher) => {
    const p = String(publisher || '').trim().toLowerCase();
    if (p.includes('anilist')) return 'anilist';
    if (p.includes('mangadex')) return 'mangadex';
    if (p.includes('myanimelist') || p.includes('jikan')) return 'jikan';
    if (p.includes('mangaupdates')) return 'mangaupdates';
    if (p.includes('kitsu')) return 'kitsu';
    if (p.includes('metron')) return 'metron';
    return 'site';
  };

  const mergeMetaResult = (base, extra) => {
    if (!base) return extra;
    if (!extra) return base;
    return {
      title: base.title || extra.title || '',
      type: base.type || extra.type || '',
      author: base.author || extra.author || '',
      genres: base.genres || extra.genres || '',
      coverUrl: base.coverUrl || extra.coverUrl || '',
      publisher: base.publisher || extra.publisher || '',
      siteStatus: base.siteStatus || extra.siteStatus || '',
      siteRating: Number(base.siteRating) > 0 ? clampSiteRating(base.siteRating) : clampSiteRating(extra.siteRating),
      latestChapter: base.latestChapter || extra.latestChapter || '',
      sourceUrl: base.sourceUrl || extra.sourceUrl || '',
      altTitles: mergeAltTitles(
        base.altTitles,
        base.title ? [{ title: base.title, source: inferAltTitleSource(base.publisher) }] : [],
        extra.altTitles,
        extra.title ? [{ title: extra.title, source: inferAltTitleSource(extra.publisher) }] : []
      ),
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
      { source: 'MangaUpdates', fn: fetchMangaUpdatesMetadata },
      { source: 'Metron', fn: fetchMetronMetadata }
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
