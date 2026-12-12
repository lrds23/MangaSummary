(() => {
  const E = (globalThis.__CT_EX = globalThis.__CT_EX || {});
  const { cleanText, getMeta, jsonLdItems, resolveLdRef, getLdTypes, jsonLdSiteName, url, hostname } = E;
  const extractChapter = () => {
    // 0. Check learned per-site URL rule first, if injected
    if (
      typeof globalThis.__MANGA_SITE_RULE__ === 'string' &&
      globalThis.__MANGA_SITE_RULE__.length <= 300 &&
      !/\([^)]*(?:[+*]|\{\d+,?\d*\})[^)]*\)[+*{]/.test(globalThis.__MANGA_SITE_RULE__)
    ) {
      try {
        const learnedRe = new RegExp(globalThis.__MANGA_SITE_RULE__, 'i');
        const m = url.match(learnedRe);
        if (m && m[1]) return m[1].replace(',', '.');
      } catch {
        // Ignore invalid regex
      }
    }

    // Check active select option first (very accurate on reader pages)
    const selectSelectors = [
      'select[class*="chapter"] option:checked',
      'select[id*="chapter"] option:checked',
      'select.single-chapter-select option:checked',
      '.wp-manga-chapter.active a',
      '.chapter-title',
      '#chapter-heading'
    ];

    const candidates = [];
    for (const sel of selectSelectors) {
      const el = document.querySelector(sel);
      if (el && cleanText(el.textContent)) {
        candidates.push(cleanText(el.textContent));
      }
    }

    candidates.push(url);
    candidates.push(getMeta(['meta[property="og:title"]', 'meta[name="twitter:title"]']));
    const h1 = document.querySelector('h1');
    if (h1) candidates.push(cleanText(h1.textContent));
    candidates.push(document.title);

    const patterns = [
      /(?:chapter|cap[ií]tulo|cap\.?|ch\.?|epis[oó]dio|episode|ep\.?)\s*[-_:/# ]*\s*(\d+(?:[.,]\d+)?)/i,
      /[?&](?:chapter|cap|ch|ep|episode)=(\d+(?:[.,]\d+)?)/i,
      /\/(?:c|ch|cap|ep)[-_]?(\d+(?:[.,]\d+)?)(?:\/|$|\?|#)/i,
      /#(\d+(?:[.,]\d+)?)\b/
    ];

    for (const text of candidates) {
      if (!text) continue;
      for (const regex of patterns) {
        const match = text.match(regex);
        if (match && match[1]) {
          return match[1].replace(',', '.');
        }
      }
    }
    return '';
  };

  const chapter = extractChapter();

  // 2. Extract Title (Series Name)
  const siteNameGlobal =
    getMeta(['meta[property="og:site_name"]', 'meta[name="application-name"]']) || jsonLdSiteName;
  const hostCompactGlobal = hostname.replace(/\.[a-z]{2,}$/i, '').replace(/[^a-z0-9]/g, '');

  const cleanSeriesTitle = (raw) => {
    if (!raw) return '';
    let t = cleanText(raw);

    const normalizeCompact = (txt) =>
      String(txt || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');

    // Remove common site suffixes after | or - or —
    t = t.replace(
      /\s*[\|•·—–-]\s*(?:MangaDex|WEBTOON|Tapas|MANGA\s*Plus|Manhua\s*Plus|ToonGod|Bato\.to|ComicK|Asura(?:\s*Scans?)?|Flame(?:\s*Scans?)?|Reaper(?:\s*Scans?)?|Read .* Online|Ler .* Online|Mangá Online|Scan).*$/i,
      ''
    );

    // Also strip trailing " - SiteName" / " | HostName" dynamically
    const trailingSiteMatch = t.match(/^(.*?\S)\s+[\|•·—–-]\s+([^\|•·—–-]+)$/);
    if (trailingSiteMatch) {
      const suffixCompact = normalizeCompact(trailingSiteMatch[2]);
      const siteCompact = normalizeCompact(siteNameGlobal);
      if (
        suffixCompact &&
        ((siteCompact && (suffixCompact === siteCompact || suffixCompact.startsWith(siteCompact))) ||
          (hostCompactGlobal.length >= 4 && suffixCompact === hostCompactGlobal))
      ) {
        t = trailingSiteMatch[1];
      }
    }

    // Remove leading "[Manga]: Manga " / "[Manhwa] " / "Read Manga " / trailing " Read"
    const hadTypeBracket = /^\[(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic|Novel)\]/i.test(t);
    t = t.replace(/^\[(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic|Novel)\]\s*[:\-–—]?\s*/i, '');
    const hadTrailingRead = /\s+(?:Read|Ler)(?:\s+(?:Online|Free|Gr[áa]tis))?$/i.test(t);
    t = t.replace(/\s+(?:Read|Ler)(?:\s+(?:Online|Free|Gr[áa]tis))?$/i, '');
    // Remove "Read " / "Read Manga " prefix
    t = t.replace(/^(?:Read|Ler|Watch)\s+(?:(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic)\s+)?/i, '');
    if (hadTypeBracket || hadTrailingRead) {
      t = t.replace(/^(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic)\s+(?=\S)/i, '');
    }
    // Remove chapter/episode/volume suffixes
    t = t.replace(/\s*[-–—|:]?\s*(?:Vol(?:ume)?\.?\s*\d+\s*)?(?:Chapter|Cap[ií]tulo|Cap\.?|Ch\.?|Epis[oó]dio|Episode|Ep\.?)\s*\d+(?:[.,]\d+)?(?:\s*[-–—:].*)?$/i, '');
    // Remove leading "Ep. 12 - " style (common on Webtoons)
    t = t.replace(/^(?:Ep\.?|Episode|Cap\.?|Chapter)\s*\d+(?:[.,]\d+)?\s*[-–—:|]\s*/i, '');
    // Remove trailing " - Online" or " - Free"
    t = t.replace(/\s*[-–—|]\s*(?:Online|Free|Gr[áa]tis|PT-?BR|English|Eng|Raw)$/i, '');

    return cleanText(t);
  };

  const extractTitle = () => {
    const siteName = siteNameGlobal;
    const hostCompact = hostCompactGlobal;

    const isSiteOrGenericTitle = (txt) => {
      if (!txt) return true;
      const clean = cleanText(txt);
      if (!clean) return true;
      if (
        /^(?:chapter|cap[ií]tulo|cap\.?|ch\.?|epis[oó]dio|episode|ep\.?)\s*\d+(?:[.,]\d+)?$/i.test(clean) ||
        /^(?:home|in[ií]cio|comments?|coment[aá]rios|popular|trending|latest|updates?|just a moment\.{0,3}|attention required!?|cloudflare|access denied|403 forbidden|404 not found)$/i.test(
          clean
        )
      ) {
        return true;
      }
      const norm = clean
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
      if (!norm) return true;
      if (siteName) {
        const siteNorm = siteName
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]/g, '');
        if (siteNorm && norm === siteNorm) return true;
      }
      if (hostCompact.length >= 4 && (norm === hostCompact || (norm.length >= 4 && hostCompact === norm))) {
        return true;
      }
      return false;
    };

    const isInsideNoiseContainer = (el) =>
      Boolean(
        el &&
          el.closest &&
          el.closest(
            'aside, nav, footer, [class*="sidebar" i], [class*="popular" i], [class*="trending" i], [class*="related" i], [class*="recommend" i], [class*="carousel" i], [class*="slider" i]'
          )
      );

    let seriesSlug = '';
    let slugWords = [];
    try {
      const slugMatch = window.location.pathname.match(
        /\/(?:comics|series|manga|manhwa|manhua|webtoon|title)\/([^/?#]+)/i
      );
      seriesSlug = slugMatch && slugMatch[1] ? slugMatch[1] : '';
      if (seriesSlug) {
        slugWords = seriesSlug
          .toLowerCase()
          .replace(/-[a-f0-9]{6,}$/i, '')
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 3);
      }
    } catch {
      seriesSlug = '';
      slugWords = [];
    }

    const deriveTitleFromSlug = () => {
      if (!seriesSlug) return '';
      const base = seriesSlug.replace(/-[a-f0-9]{6,}$/i, '').replace(/^\d+-/, '');
      const words = base.split(/[-_]+/).filter(Boolean);
      if (words.length < 2) return '';
      return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    };

    const matchesSlug = (txt) => {
      if (!slugWords.length) return true;
      const lower = cleanText(txt)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const hits = slugWords.filter((w) => lower.includes(w)).length;
      return hits >= Math.min(2, slugWords.length);
    };

    // 1. JSON-LD (first data source across all ld+json blocks)
    const SKIP_TITLE_TYPES = new Set([
      'WebSite',
      'Organization',
      'Person',
      'ImageObject',
      'BreadcrumbList',
      'SearchAction',
      'ReadAction'
    ]);
    for (const ld of jsonLdItems) {
      const types = getLdTypes(ld);
      if (types.length > 0 && types.every((t) => SKIP_TITLE_TYPES.has(t))) continue;
      for (const rawCandidate of [ld.name, ld.headline]) {
        if (typeof rawCandidate !== 'string') continue;
        const cleaned = cleanSeriesTitle(rawCandidate);
        if (cleaned && !isSiteOrGenericTitle(cleaned)) return cleaned;
      }
    }
    if (seriesSlug) {
      for (const ld of jsonLdItems) {
        if (!getLdTypes(ld).includes('BreadcrumbList') || !Array.isArray(ld.itemListElement)) continue;
        for (const el of ld.itemListElement) {
          const itemObj = resolveLdRef(el?.item);
          const itemUrl = typeof itemObj === 'string' ? itemObj : itemObj?.['@id'] || itemObj?.url || '';
          const rawName = el?.name || (typeof itemObj === 'object' ? itemObj?.name : '');
          if (itemUrl && itemUrl.includes(seriesSlug) && !/\/(?:chapter|cap|ch|ep)\b/i.test(itemUrl) && rawName) {
            const cleaned = cleanSeriesTitle(rawName);
            if (cleaned && !isSiteOrGenericTitle(cleaned)) return cleaned;
          }
        }
      }
    }

    // 2. Prefer main H1 and explicit series title selectors outside sidebars/trending widgets
    const seriesSelectors = [
      '.subj', // WEBTOON
      '.post-title h1',
      '.infox h1.entry-title',
      'h1[itemprop="name"]',
      '[data-testid="manga-title"]',
      'main h1',
      'article h1',
      'h1',
      '.series-title',
      '.manga-title'
    ];

    for (const sel of seriesSelectors) {
      const els = Array.from(document.querySelectorAll(sel));
      for (const el of els) {
        if (isInsideNoiseContainer(el)) continue;
        const raw = cleanText(el.textContent);
        if (!raw) continue;
        const cleaned = cleanSeriesTitle(raw);
        if (cleaned && !isSiteOrGenericTitle(cleaned) && matchesSlug(cleaned)) {
          return cleaned;
        }
      }
    }

    // 3. Meta og:title / twitter:title (reliable for the current page's series)
    const metaTitle = getMeta(['meta[property="og:title"]', 'meta[name="twitter:title"]', 'meta[name="title"]']);
    if (metaTitle) {
      const cleaned = cleanSeriesTitle(metaTitle);
      if (cleaned && !isSiteOrGenericTitle(cleaned)) return cleaned;
    }

    // 4. Link matching the current series slug (useful on chapter pages)
    if (seriesSlug) {
      try {
        const matchingLinks = Array.from(document.querySelectorAll('a[href]')).filter((a) => {
          if (isInsideNoiseContainer(a)) return false;
          const href = a.getAttribute('href') || '';
          return href.includes(seriesSlug) && !/\/(?:chapter|cap|ch|ep)\b/i.test(href);
        });
        for (const a of matchingLinks) {
          const cleaned = cleanSeriesTitle(a.textContent);
          if (cleaned && !isSiteOrGenericTitle(cleaned) && cleaned.length > 1) {
            return cleaned;
          }
        }
      } catch {
        // Ignore URL/DOM errors
      }
    }

    // 5. Breadcrumbs often hold the series title right before the chapter
    const breadcrumbLinks = Array.from(
      document.querySelectorAll('.breadcrumb a, nav[aria-label="breadcrumb"] a, .breadcrumbs a')
    )
      .map((a) => cleanText(a.textContent))
      .filter(
        (txt) =>
          txt &&
          !/^(home|in[ií]cio|manga|mang[aá]s|manhwa|comics?|series|all|genre|g[êe]neros?)$/i.test(txt)
      );

    if (breadcrumbLinks.length > 0 && chapter) {
      const candidate = cleanSeriesTitle(breadcrumbLinks[breadcrumbLinks.length - 1]);
      if (candidate && candidate.length > 1 && !isSiteOrGenericTitle(candidate)) return candidate;
    }

    // 6. Second pass on H1 without strict slug check (e.g. localized/romanized title)
    const h1 = document.querySelector('h1');
    if (h1 && !isInsideNoiseContainer(h1) && cleanText(h1.textContent)) {
      const cleaned = cleanSeriesTitle(h1.textContent);
      if (cleaned && !isSiteOrGenericTitle(cleaned)) return cleaned;
    }

    const docTitleCleaned = cleanSeriesTitle(document.title);
    if (docTitleCleaned && !isSiteOrGenericTitle(docTitleCleaned)) {
      return docTitleCleaned;
    }

    return deriveTitleFromSlug() || docTitleCleaned;
  };

  const title = extractTitle();

  // 3. Extract Type (Mangá, Manhwa, Manhua, Webtoon, HQ / Comic, Novel, Outro)
  Object.assign(E, { chapter, siteNameGlobal, hostCompactGlobal, title });
})();
