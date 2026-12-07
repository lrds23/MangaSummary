(() => {
  const cleanText = (str) => {
    if (!str || typeof str !== 'string') return '';
    return str.replace(/\s+/g, ' ').trim();
  };

  const getMeta = (selectors) => {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        const val = el.getAttribute('content') || el.getAttribute('value') || el.textContent;
        if (cleanText(val)) return cleanText(val);
      }
    }
    return '';
  };

  const parseJsonLd = () => {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    const rawNodes = [];
    const seen = new Set();
    const pushNode = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        node.forEach(pushNode);
        return;
      }
      if (seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node['@graph'])) {
        node['@graph'].forEach(pushNode);
      }
      rawNodes.push(node);
      for (const nestedKey of ['mainEntity', 'mainEntityOfPage', 'about', 'isPartOf', 'potentialAction']) {
        if (node[nestedKey] && typeof node[nestedKey] === 'object') {
          pushNode(node[nestedKey]);
        }
      }
    };
    for (const script of scripts) {
      try {
        const parsed = JSON.parse(script.textContent);
        pushNode(parsed);
      } catch {
        // Ignore malformed JSON-LD
      }
    }
    const byId = new Map();
    for (const n of rawNodes) {
      if (typeof n['@id'] === 'string' && n['@id']) {
        byId.set(n['@id'], n);
      }
    }
    const PRIORITY_TYPES = new Set([
      'ComicSeries',
      'Book',
      'CreativeWork',
      'VisualArtwork',
      'Article',
      'NewsArticle',
      'BlogPosting',
      'WebPage'
    ]);
    const hasPriorityType = (item) => {
      const t = item?.['@type'];
      if (Array.isArray(t)) return t.some((x) => PRIORITY_TYPES.has(x));
      return PRIORITY_TYPES.has(t);
    };
    const ordered = [
      ...rawNodes.filter(hasPriorityType),
      ...rawNodes.filter((n) => !hasPriorityType(n))
    ];
    return { items: ordered, byId };
  };

  const { items: jsonLdItems, byId: jsonLdById } = parseJsonLd();
  const resolveLdRef = (val) => {
    if (!val) return null;
    if (typeof val === 'string') return jsonLdById.get(val) || val;
    if (typeof val === 'object' && typeof val['@id'] === 'string' && jsonLdById.has(val['@id'])) {
      const target = jsonLdById.get(val['@id']);
      return Object.keys(val).length <= 1 ? target : { ...target, ...val };
    }
    return val;
  };
  const getLdTypes = (item) => {
    const t = item?.['@type'];
    return Array.isArray(t) ? t : t ? [t] : [];
  };
  const jsonLdSiteName = (() => {
    for (const item of jsonLdItems) {
      const types = getLdTypes(item);
      if (types.includes('WebSite') || types.includes('Organization')) {
        const n = cleanText(item.name || item.alternateName);
        if (n) return n;
      }
    }
    return '';
  })();
  const primaryLd = jsonLdItems[0] || {};

  const url = window.location.href;
  const hostname = window.location.hostname.replace(/^www\./i, '').toLowerCase();

  // Known site names & type hints
  const KNOWN_SITES = {
    'mangadex.org': { publisher: 'MangaDex', type: '' },
    'webtoons.com': { publisher: 'WEBTOON', type: 'Webtoon' },
    'tapas.io': { publisher: 'Tapas', type: 'Webtoon' },
    'mangaplus.shueisha.co.jp': { publisher: 'MANGA Plus (Shueisha)', type: 'Mangá' },
    'viz.com': { publisher: 'VIZ Media', type: 'Mangá' },
    'comick.io': { publisher: 'ComicK', type: '' },
    'bato.to': { publisher: 'Bato.to', type: '' },
    'toomics.com': { publisher: 'Toomics', type: 'Manhwa' },
    'tappytoon.com': { publisher: 'Tappytoon', type: 'Manhwa' },
    'lezhinus.com': { publisher: 'Lezhin Comics', type: 'Manhwa' },
    'marvel.com': { publisher: 'Marvel', type: 'HQ / Comic' },
    'dc.com': { publisher: 'DC Comics', type: 'HQ / Comic' },
    'myanimelist.net': { publisher: 'MyAnimeList', type: 'Mangá' },
    'anilist.co': { publisher: 'AniList', type: '' }
  };

  const findSiteInfo = () => {
    for (const [domain, info] of Object.entries(KNOWN_SITES)) {
      if (hostname === domain || hostname.endsWith('.' + domain)) {
        return info;
      }
    }
    return null;
  };

  const siteInfo = findSiteInfo();

  // Extract key-value pairs from common info tables/lists (Madara, MangaStream, etc.)
  const infoMap = {};
  const addInfoPair = (rawKey, rawVal) => {
    const key = cleanText(rawKey).toLowerCase().replace(/[:：]/g, '');
    const val = cleanText(rawVal);
    if (key && val && key.length < 40 && val.length < 200) {
      if (!infoMap[key]) infoMap[key] = val;
    }
  };

  // Madara / WP-Manga style: .post-content_item with .summary-heading and .summary-content
  document.querySelectorAll('.post-content_item, .info-item, .tsinfo .imptdt, .fmed').forEach((row) => {
    const heading = row.querySelector('.summary-heading, h5, b, strong, .label, dt');
    const content = row.querySelector('.summary-content, span, dd, a');
    if (heading && content && heading !== content) {
      addInfoPair(heading.textContent, content.textContent);
    } else if (row.children.length >= 2) {
      addInfoPair(row.children[0].textContent, row.children[1].textContent);
    }
  });

  // Definition lists & simple tables
  document.querySelectorAll('dl').forEach((dl) => {
    const dts = dl.querySelectorAll('dt');
    dts.forEach((dt) => {
      const dd = dt.nextElementSibling;
      if (dd && dd.tagName === 'DD') {
        addInfoPair(dt.textContent, dd.textContent);
      }
    });
  });

  document.querySelectorAll('table tr').forEach((tr) => {
    const cells = tr.querySelectorAll('th, td');
    if (cells.length === 2) {
      addInfoPair(cells[0].textContent, cells[1].textContent);
    }
  });

  // Generic modern 2-child key/value blocks (Tailwind / Next.js / React reader sites)
  const KNOWN_META_LABELS =
    /^(?:type|tipo|format|formato|origin|pa[ií]s|status|situa[çc][aã]o|estado|publication\s*status|release\s*status|obra\s*status|author|autor|artist|artista|writer|roteirista|publisher|publicadora|editora|serialization|revista|magazine|studio|est[uú]dio|scan|scanlator|genres?|g[êe]neros?|tags?|released|lan[çc]amento)$/i;

  document.querySelectorAll('div, li').forEach((el) => {
    if (el.children.length === 2) {
      const k = cleanText(el.children[0].textContent).replace(/[:：]$/, '');
      if (k && k.length <= 28 && KNOWN_META_LABELS.test(k)) {
        const v = cleanText(el.children[1].textContent);
        if (v && v.length <= 200) addInfoPair(k, v);
      }
    }
  });

  // Fallback: label element followed by nextElementSibling value (covers multi-child grids & flex rows)
  document.querySelectorAll('h2, h3, h4, h5, span, p, strong, b, label').forEach((node) => {
    if (node.children.length > 0) return;
    const k = cleanText(node.textContent).replace(/[:：]$/, '');
    if (k && k.length <= 28 && KNOWN_META_LABELS.test(k)) {
      const next = node.nextElementSibling;
      if (next && next !== node) {
        const v = cleanText(next.textContent);
        if (v && v.length <= 200 && !KNOWN_META_LABELS.test(v.replace(/[:：]$/, ''))) {
          addInfoPair(k, v);
        }
      }
    }
  });

  const getFromInfoMap = (keys) => {
    for (const k of keys) {
      for (const [mapKey, mapVal] of Object.entries(infoMap)) {
        if (mapKey === k || mapKey.includes(k)) {
          return mapVal;
        }
      }
    }
    return '';
  };

  // 1. Extract Chapter
  const extractChapter = () => {
    // 0. Check learned per-site URL rule first, if injected
    if (globalThis.__MANGA_SITE_RULE__) {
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
  const normalizeType = (raw) => {
    const s = (raw || '').toLowerCase();
    if (!s) return '';
    if (/\bmanhwa\b|korean|coreano/.test(s)) return 'Manhwa';
    if (/\bmanhua\b|chinese|chin[eê]s/.test(s)) return 'Manhua';
    if (/\bwebtoon\b/.test(s)) return 'Webtoon';
    if (/\bmang[aá]\b|japanese|japon[eê]s|oneshot|doujinshi/.test(s)) return 'Mangá';
    if (/\b(?:light\s*novel|web\s*novel|novel)\b/.test(s)) return 'Novel';
    if (/\b(?:comic|hq|graphic\s*novel|bande\s*dessin[eé]e|superhero)\b/.test(s)) return 'HQ / Comic';
    return '';
  };

  const extractType = () => {
    const infoType = getFromInfoMap(['type', 'tipo', 'format', 'formato', 'origin', 'país', 'pais', 'category', 'categoria']);
    const fromInfo = normalizeType(infoType);
    if (fromInfo) return fromInfo;

    if (siteInfo && siteInfo.type) return siteInfo.type;

    const metaCombined = [
      getMeta(['meta[name="keywords"]', 'meta[property="og:description"]', 'meta[name="description"]']),
      url,
      document.title
    ].join(' ');

    const fromMeta = normalizeType(metaCombined);
    if (fromMeta) return fromMeta;

    return 'Mangá';
  };

  const type = extractType();

  // 4. Extract Publisher / Platform / Scan
  const formatHostname = (host) => {
    const base = host.split('.')[0] || host;
    return base.charAt(0).toUpperCase() + base.slice(1);
  };

  const extractPublisher = () => {
    for (const ld of jsonLdItems) {
      if (!ld?.publisher) continue;
      const pub = resolveLdRef(ld.publisher);
      if (typeof pub === 'string' && cleanText(pub)) return cleanText(pub);
      if (typeof pub?.name === 'string' && cleanText(pub.name)) return cleanText(pub.name);
    }

    const infoPub = getFromInfoMap([
      'publisher',
      'publicadora',
      'editora',
      'serialization',
      'revista',
      'magazine',
      'studio',
      'estúdio',
      'estudio',
      'scanlator',
      'scan',
      'group',
      'grupo'
    ]);
    if (infoPub && infoPub.toLowerCase() !== 'updating' && infoPub.toLowerCase() !== 'n/a') {
      return infoPub;
    }

    if (siteInfo && siteInfo.publisher) return siteInfo.publisher;

    const ogSite = getMeta(['meta[property="og:site_name"]', 'meta[name="application-name"]']) || jsonLdSiteName;
    if (ogSite) return ogSite;

    return formatHostname(hostname);
  };

  const publisher = extractPublisher();

  // 5. Extract Author / Artist
  const isValidMetaVal = (val) =>
    Boolean(val) && !/^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?)$/i.test(val.trim());

  const isSiteOrInvalidAuthor = (val) => {
    if (!isValidMetaVal(val)) return true;
    const clean = cleanText(val);
    const norm = clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
    if (!norm || norm.length < 2) return true;
    if (/^(?:admin|staff|team|editor|redacao|scan|scans|uploader|unknown|anonimo|anonymous)$/i.test(norm)) {
      return true;
    }
    const compact = (s) =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
    const siteCompact = compact(siteNameGlobal);
    const pubCompact = compact(publisher);
    if (siteCompact && siteCompact.length >= 3 && (norm === siteCompact || norm.includes(siteCompact))) {
      return true;
    }
    if (hostCompactGlobal && hostCompactGlobal.length >= 4 && (norm === hostCompactGlobal || norm.includes(hostCompactGlobal))) {
      return true;
    }
    if (pubCompact && pubCompact.length >= 4 && norm === pubCompact) {
      return true;
    }
    return false;
  };

  const extractAuthor = () => {
    for (const ld of jsonLdItems) {
      const rawAuthor = ld?.author || ld?.creator;
      if (!rawAuthor) continue;
      const list = Array.isArray(rawAuthor) ? rawAuthor : [rawAuthor];
      const names = list
        .map((a) => {
          const resolved = resolveLdRef(a);
          return typeof resolved === 'string' ? cleanText(resolved) : cleanText(resolved?.name);
        })
        .filter((n) => !isSiteOrInvalidAuthor(n));
      if (names.length > 0) return Array.from(new Set(names)).join(', ');
    }

    const authorVal = getFromInfoMap(['author', 'autor', 'writer', 'roteirista', 'creator', 'criador', 'story']);
    const artistVal = getFromInfoMap(['artist', 'artista', 'illustrator', 'ilustrador', 'art']);
    const parts = [];
    if (!isSiteOrInvalidAuthor(authorVal)) parts.push(authorVal);
    if (!isSiteOrInvalidAuthor(artistVal) && artistVal.toLowerCase() !== (authorVal || '').toLowerCase()) {
      parts.push(artistVal);
    }
    if (parts.length > 0) return parts.join(' / ');

    const metaAuthor = getMeta(['meta[name="author"]']);
    return !isSiteOrInvalidAuthor(metaAuthor) ? metaAuthor : '';
  };

  const author = extractAuthor();

  // 6. Extract Genres
  const extractGenres = () => {
    for (const ld of jsonLdItems) {
      const rawGenre = ld?.genre || ld?.keywords;
      if (!rawGenre) continue;
      if (Array.isArray(rawGenre)) {
        const list = rawGenre.map((g) => cleanText(typeof g === 'string' ? g : g?.name)).filter(Boolean);
        if (list.length > 0) return list.slice(0, 8).join(', ');
      }
      if (typeof rawGenre === 'string' && cleanText(rawGenre)) {
        return rawGenre
          .split(/[,;|]/)
          .map((g) => cleanText(g))
          .filter(Boolean)
          .slice(0, 8)
          .join(', ');
      }
    }

    const set = new Set();
    const addGenreCandidate = (raw) => {
      const txt = cleanText(raw);
      if (
        txt &&
        txt.length >= 2 &&
        txt.length < 32 &&
        !/^(more|ver mais|\+|genres?|g[êe]neros?|tags?|all|todos)$/i.test(txt)
      ) {
        set.add(txt);
      }
    };

    const genreEls = document.querySelectorAll(
      '.genres-content a, .mgen a, [class*="genre"] a, [class*="genre"] button, [class*="genre"] span, [class*="tag"] a, [rel="tag"], a[href*="/genre/"], a[href*="/genres/"], a[href*="genre="], a[href*="genres="], a[href*="/tag/"]'
    );
    genreEls.forEach((el) => addGenreCandidate(el.textContent));

    // Look for a heading/label "Genres" / "Gêneros" and read chips from its sibling or parent container
    if (set.size === 0) {
      const labelNodes = document.querySelectorAll('h2, h3, h4, h5, span, p, strong, b, label');
      for (const node of labelNodes) {
        const txt = cleanText(node.textContent).replace(/[:：]$/, '');
        if (/^(?:genres?|g[êe]neros?|tags?)$/i.test(txt)) {
          const container = node.nextElementSibling || node.parentElement;
          if (container) {
            container.querySelectorAll('a, button, span').forEach((chip) => {
              if (chip !== node && chip.children.length === 0) {
                addGenreCandidate(chip.textContent);
              }
            });
          }
          if (set.size > 0) break;
        }
      }
    }

    if (set.size > 0) {
      return Array.from(set).slice(0, 8).join(', ');
    }

    const infoGenres = getFromInfoMap(['genre', 'genres', 'gênero', 'gêneros', 'genero', 'generos', 'tags']);
    if (infoGenres) return infoGenres;

    return '';
  };

  const genres = extractGenres();

  // 7. Extract Cover Image
  const isBadCoverUrl = (src) => {
    if (!src || /^data:/i.test(src) || /\.svg(?:\?|$)/i.test(src)) return true;
    return /(?:logo|favicon|avatar|badge|discord|patreon|paypal|ko-fi|banner|placeholder|default[-_]?og)/i.test(
      src
    );
  };

  const resolveUrl = (src) => {
    try {
      return new URL(src, window.location.href).href;
    } catch {
      return '';
    }
  };

  const pickImgUrl = (img) => {
    if (!img) return '';
    const candidates = [
      img.getAttribute('data-lazy-src'),
      img.getAttribute('data-src'),
      img.getAttribute('data-original'),
      img.getAttribute('data-cfsrc'),
      img.getAttribute('data-lazy'),
      img.getAttribute('data-srcset')?.split(',')[0]?.trim().split(/\s+/)[0],
      img.getAttribute('srcset')?.split(',')[0]?.trim().split(/\s+/)[0],
      img.currentSrc,
      img.getAttribute('src')
    ];
    for (const raw of candidates) {
      const resolved = resolveUrl(raw);
      if (resolved && /^https?:\/\//i.test(resolved) && !isBadCoverUrl(resolved)) {
        return resolved;
      }
    }
    return '';
  };

  const extractCover = () => {
    // 1. JSON-LD image / primaryImageOfPage / thumbnailUrl (first data source)
    for (const ld of jsonLdItems) {
      const candidates = [ld?.image, ld?.primaryImageOfPage, ld?.thumbnailUrl].filter(Boolean);
      for (const cand of candidates) {
        const list = Array.isArray(cand) ? cand : [cand];
        for (const item of list) {
          const resolvedObj = resolveLdRef(item);
          const ldImg =
            typeof resolvedObj === 'string'
              ? resolvedObj
              : resolvedObj?.url || resolvedObj?.contentUrl || '';
          const resolved = resolveUrl(ldImg);
          if (resolved && /^https?:\/\//i.test(resolved) && !isBadCoverUrl(resolved)) {
            return resolved;
          }
        }
      }
    }

    // 2. Prefer explicit cover/poster DOM elements on series pages
    const imgSelectors = [
      '.summary_image a img',
      '.summary_image img',
      '.tab-summary img',
      '.manga-info-pic img',
      '.post-thumb img',
      '.thumb img',
      '.series-thumb img',
      '.manga-cover img',
      'img[itemprop="image"]',
      'img[alt*="poster" i]',
      'img[alt*="cover" i]'
    ];
    for (const sel of imgSelectors) {
      const img = document.querySelector(sel);
      const picked = pickImgUrl(img);
      if (picked) return picked;
    }

    // 3. Fallback to og:image / twitter:image (filtering out site-wide logos/banners)
    const ogImg = getMeta(['meta[property="og:image"]', 'meta[name="twitter:image"]']);
    const resolvedOg = resolveUrl(ogImg);
    if (resolvedOg && /^https?:\/\//i.test(resolvedOg) && !isBadCoverUrl(resolvedOg)) {
      return resolvedOg;
    }

    return '';
  };

  const coverUrl = extractCover();

  // 8. Extract Site Status (publication status on source site)
  const normalizeSiteStatus = (raw) => {
    const clean = cleanText(raw);
    if (!clean) return '';
    if (/^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?)$/i.test(clean)) return '';
    const norm = clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (/\b(?:ongoing|on[- ]?going|releasing|publishing|em andamento|em lancamento|publicando)\b/.test(norm)) {
      return 'On Going';
    }
    if (/\b(?:hiatus|em hiato|on hiatus)\b/.test(norm)) {
      return 'Hiatus';
    }
    if (/\b(?:completed?|finished|finalizado|finalizada|concluido|concluida|completo|completa)\b/.test(norm)) {
      return 'Completa';
    }
    if (/\b(?:dropped|abandonado|abandonada)\b/.test(norm)) {
      return 'Dropped';
    }
    if (/\b(?:stalled|parado|parada|pausado|pausada)\b/.test(norm)) {
      return 'Parada';
    }
    if (/\b(?:axed)\b/.test(norm)) {
      return 'Axed';
    }
    if (/\b(?:cancell?ed|cancelado|cancelada)\b/.test(norm)) {
      return 'Cancelada';
    }
    return clean.length <= 32 ? clean : '';
  };

  const extractSiteStatus = () => {
    for (const ld of jsonLdItems) {
      if (!ld?.creativeWorkStatus) continue;
      const ldStatus =
        typeof ld.creativeWorkStatus === 'string'
          ? ld.creativeWorkStatus
          : ld.creativeWorkStatus?.name || '';
      const fromLd = normalizeSiteStatus(ldStatus);
      if (fromLd) return fromLd;
    }

    const infoStatus = getFromInfoMap([
      'status',
      'situação',
      'situacao',
      'estado',
      'publication status',
      'release status',
      'obra status'
    ]);
    const fromInfo = normalizeSiteStatus(infoStatus);
    if (fromInfo) return fromInfo;

    const badgeSelectors = [
      '.post-status .summary-content',
      '[itemprop="creativeWorkStatus"]',
      '.manga-status',
      '.series-status',
      '.work-status',
      '.status-badge',
      '[data-status]'
    ];
    for (const sel of badgeSelectors) {
      const el = document.querySelector(sel);
      if (el) {
        const raw = el.getAttribute('data-status') || el.getAttribute('content') || el.textContent;
        const normalized = normalizeSiteStatus(raw);
        if (normalized) return normalized;
      }
    }

    const CANONICAL_STATUSES = new Set([
      'On Going',
      'Hiatus',
      'Completa',
      'Dropped',
      'Parada',
      'Cancelada',
      'Axed'
    ]);
    const statusNodes = document.querySelectorAll('[class*="status" i]');
    for (const el of statusNodes) {
      if (el.children.length > 0) continue;
      const normalized = normalizeSiteStatus(el.textContent);
      if (CANONICAL_STATUSES.has(normalized)) return normalized;
    }

    return '';
  };

  const siteStatus = extractSiteStatus();

  // 9. Extract Site Rating (numeric score on source site, 0 if none)
  const parseSiteRating = (raw) => {
    if (raw === null || raw === undefined || raw === '') return 0;
    if (typeof raw === 'number') {
      return Number.isFinite(raw) && raw > 0 && raw <= 10 ? Number(raw.toFixed(1)) : 0;
    }
    const str = cleanText(String(raw));
    if (!str) return 0;
    const match = str.match(/(\d+(?:[.,]\d+)?)/);
    if (!match) return 0;
    const num = parseFloat(match[1].replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0 || num > 10) return 0;
    return Number(num.toFixed(1));
  };

  const extractSiteRating = () => {
    // 1. JSON-LD aggregateRating.ratingValue
    for (const ld of jsonLdItems) {
      const ldRating = parseSiteRating(ld?.aggregateRating?.ratingValue);
      if (ldRating > 0) return ldRating;
    }

    // 2. Meta tags
    const metaRating = getMeta([
      'meta[itemprop="ratingValue"]',
      'meta[property="og:rating"]',
      'meta[name="rating"]'
    ]);
    const fromMeta = parseSiteRating(metaRating);
    if (fromMeta > 0) return fromMeta;

    // 3. Common DOM rating elements
    const ratingSelectors = [
      '.post-total-rating .score',
      '[itemprop="ratingValue"]',
      '.rating .num',
      '.rating .score',
      '.rating',
      '.score',
      '.num'
    ];
    for (const sel of ratingSelectors) {
      const els = document.querySelectorAll(sel);
      for (const el of els) {
        if (
          el.closest &&
          el.closest(
            'aside, nav, footer, [class*="sidebar" i], [class*="popular" i], [class*="trending" i], [class*="related" i], [class*="recommend" i], [class*="carousel" i], [class*="slider" i]'
          )
        ) {
          continue;
        }
        const raw = el.getAttribute('content') || el.getAttribute('value') || el.textContent;
        const parsed = parseSiteRating(raw);
        if (parsed > 0) return parsed;
      }
    }

    return 0;
  };

  const siteRating = extractSiteRating();

  // 10. Extract Latest Chapter (highest chapter number on series/reader page)
  const extractLatestChapter = () => {
    let bestNum = 0;
    let bestStr = '';
    let bestUrl = '';
    let learnedRe = null;
    if (globalThis.__MANGA_SITE_RULE__) {
      try {
        learnedRe = new RegExp(globalThis.__MANGA_SITE_RULE__, 'i');
      } catch {
        learnedRe = null;
      }
    }

    const pageHost = (() => {
      try {
        return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
      } catch {
        return '';
      }
    })();

    const pageSlug = (() => {
      try {
        const m = window.location.pathname.match(
          /\/(?:comics|series|manga|manhwa|manhua|webtoon|title)\/([^/?#]+)/i
        );
        return m && m[1] ? m[1].replace(/-[a-f0-9]{6,}$/i, '').toLowerCase() : '';
      } catch {
        return '';
      }
    })();

    const consider = (rawChap, linkHref = '') => {
      if (!rawChap) return;
      const norm = String(rawChap).replace(',', '.').trim();
      const num = parseFloat(norm);
      if (!Number.isFinite(num) || num <= 0 || num >= 50000) return;
      if (num > bestNum) {
        bestNum = num;
        bestStr = norm;
        bestUrl = linkHref || '';
      }
    };

    const links = document.querySelectorAll('a[href]');
    for (const a of links) {
      if (
        a.closest &&
        a.closest(
          'aside, nav, footer, [class*="sidebar" i], [class*="popular" i], [class*="trending" i], [class*="related" i], [class*="recommend" i], [class*="carousel" i], [class*="slider" i]'
        )
      ) {
        continue;
      }
      const rawHref = a.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || /^(?:javascript|mailto|tel):/i.test(rawHref)) continue;
      let absHref = '';
      try {
        absHref = new URL(rawHref, url).href;
      } catch {
        continue;
      }
      if (!/^https?:\/\//i.test(absHref) || absHref === url) continue;
      try {
        const linkUrlObj = new URL(absHref);
        const linkHost = linkUrlObj.hostname.replace(/^www\./i, '').toLowerCase();
        if (pageHost && linkHost && linkHost !== pageHost) continue;
        if (pageSlug && pageSlug.length >= 4 && !linkUrlObj.pathname.toLowerCase().includes(pageSlug)) {
          continue;
        }
      } catch {
        continue;
      }

      let chapMatch = null;
      if (learnedRe) {
        const lm = absHref.match(learnedRe);
        if (lm && lm[1]) chapMatch = lm[1];
      }
      if (!chapMatch) {
        const hm =
          rawHref.match(/\/chapter[-_/]?(\d+(?:\.\d+)?)/i) ||
          rawHref.match(/cap[íi]tulo[-_/\s]*(\d+(?:\.\d+)?)/i) ||
          rawHref.match(/ch(?:ap)?\.?[-_/\s]*(\d+(?:\.\d+)?)/i);
        if (hm && hm[1]) chapMatch = hm[1];
      }
      if (!chapMatch) {
        const txt = cleanText(a.textContent);
        const tm = txt.match(/^(?:chapter|cap[íi]tulo|cap\.?|ch\.?)\s*#?(\d+(?:[.,]\d+)?)\b/i);
        if (tm && tm[1]) chapMatch = tm[1];
      }
      if (chapMatch) {
        consider(chapMatch, absHref);
      }
    }

    if (!bestStr) {
      for (const ld of jsonLdItems) {
        const ldCount = ld?.numberOfEpisodes || ld?.numberOfItems;
        if (ldCount !== undefined && ldCount !== null) {
          consider(ldCount);
          if (bestStr) break;
        }
      }
    }

    if (!bestStr) {
      const metaLatest = getMeta(['meta[name="latest_chapter"]', 'meta[property="og:latest_chapter"]']);
      if (metaLatest) consider(metaLatest);
    }

    return { latestChapter: bestStr, latestChapterUrl: bestUrl };
  };

  const { latestChapter, latestChapterUrl } = extractLatestChapter();

  // 11. Extract SearchAction template from JSON-LD
  const extractJsonLdSearchTemplate = () => {
    const SEARCH_PLACEHOLDER = '%termo-da-busca%';
    const actions = [];
    const seenActions = new Set();

    const addActionCandidate = (act) => {
      const resolved = resolveLdRef(act);
      if (!resolved || typeof resolved !== 'object') return;
      if (Array.isArray(resolved)) {
        resolved.forEach(addActionCandidate);
        return;
      }
      if (seenActions.has(resolved)) return;
      seenActions.add(resolved);
      const types = getLdTypes(resolved).map((t) => String(t || '').toLowerCase());
      if (types.includes('searchaction')) {
        actions.push(resolved);
      }
    };

    for (const node of jsonLdItems) {
      addActionCandidate(node);
      if (node?.potentialAction) {
        addActionCandidate(node.potentialAction);
      }
    }

    const resolveValidTemplate = (rawStr) => {
      const str = cleanText(rawStr);
      if (!str || !str.includes(SEARCH_PLACEHOLDER)) return '';
      try {
        const u = new URL(str, window.location.origin);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
        const href = u.href;
        return href.includes(SEARCH_PLACEHOLDER) ? href : '';
      } catch {
        return '';
      }
    };

    const extractQueryInputParam = (qiRaw) => {
      if (!qiRaw) return '';
      const list = Array.isArray(qiRaw) ? qiRaw : [qiRaw];
      for (const qi of list) {
        if (typeof qi === 'string') {
          const m = qi.match(/\bname=([a-zA-Z0-9_.-]+)/i);
          if (m && m[1]) return m[1];
        } else if (qi && typeof qi === 'object') {
          const nameVal = cleanText(qi.valueName || qi.name || '');
          if (nameVal) return nameVal;
        }
      }
      return '';
    };

    for (const action of actions) {
      const rawTargets = Array.isArray(action.target) ? action.target : [action.target];
      const candidates = [];
      for (const t of rawTargets) {
        const resolvedT = resolveLdRef(t);
        if (!resolvedT) continue;
        if (typeof resolvedT === 'string') {
          candidates.push(resolvedT);
        } else if (typeof resolvedT === 'object') {
          if (typeof resolvedT.urlTemplate === 'string') candidates.push(resolvedT.urlTemplate);
          if (typeof resolvedT.url === 'string') candidates.push(resolvedT.url);
        }
      }
      if (typeof action.urlTemplate === 'string') candidates.push(action.urlTemplate);

      for (const cand of candidates) {
        if (/\{[^}]+\}/.test(cand)) {
          const replaced = cand.replace(/\{[^}]+\}/g, SEARCH_PLACEHOLDER);
          const valid = resolveValidTemplate(replaced);
          if (valid) return valid;
        }
      }

      const qiParam = extractQueryInputParam(action['query-input']);
      if (qiParam) {
        const paramName = /^(?:search_term_string|search_term)$/i.test(qiParam) ? 'q' : qiParam;
        for (const cand of candidates) {
          const trimmed = cleanText(cand);
          if (!trimmed) continue;
          let withParam = '';
          if (trimmed.endsWith('=')) {
            withParam = `${trimmed}${SEARCH_PLACEHOLDER}`;
          } else {
            const sep = trimmed.includes('?') ? (/[?&]$/.test(trimmed) ? '' : '&') : '?';
            withParam = `${trimmed}${sep}${encodeURIComponent(paramName)}=${SEARCH_PLACEHOLDER}`;
          }
          const valid = resolveValidTemplate(withParam);
          if (valid) return valid;
        }
      }
    }

    return '';
  };

  const searchTemplate = extractJsonLdSearchTemplate();

  return {
    url,
    title,
    chapter,
    latestChapter,
    latestChapterUrl,
    type,
    publisher,
    siteName: siteNameGlobal || publisher || '',
    author,
    genres,
    coverUrl,
    siteStatus,
    siteRating,
    searchTemplate
  };
})();
