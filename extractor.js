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
    const results = [];
    for (const script of scripts) {
      try {
        const parsed = JSON.parse(script.textContent);
        if (Array.isArray(parsed)) {
          results.push(...parsed);
        } else if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed['@graph'])) {
            results.push(...parsed['@graph']);
          } else {
            results.push(parsed);
          }
        }
      } catch {
        // Ignore malformed JSON-LD
      }
    }
    return results;
  };

  const jsonLdItems = parseJsonLd();
  const primaryLd =
    jsonLdItems.find((item) =>
      ['ComicSeries', 'Book', 'CreativeWork', 'VisualArtwork', 'Article', 'NewsArticle'].includes(
        item['@type']
      )
    ) || jsonLdItems[0] || {};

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
    /^(?:type|tipo|format|formato|origin|pa[ií]s|status|author|autor|artist|artista|writer|roteirista|publisher|publicadora|editora|serialization|revista|magazine|studio|est[uú]dio|scan|scanlator|genres?|g[êe]neros?|tags?|released|lan[çc]amento)$/i;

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
  const cleanSeriesTitle = (raw) => {
    if (!raw) return '';
    let t = cleanText(raw);

    // Remove common site suffixes after | or - or —
    t = t.replace(/\s*[\|•·—–]\s*(?:MangaDex|WEBTOON|Tapas|MANGA Plus|Bato\.to|ComicK|Read .* Online|Ler .* Online|Mangá Online|Scan).*$/i, '');
    // Remove "Read " prefix
    t = t.replace(/^(?:Read|Ler|Watch)\s+/i, '');
    // Remove chapter/episode/volume suffixes
    t = t.replace(/\s*[-–—|:]?\s*(?:Vol(?:ume)?\.?\s*\d+\s*)?(?:Chapter|Cap[ií]tulo|Cap\.?|Ch\.?|Epis[oó]dio|Episode|Ep\.?)\s*\d+(?:[.,]\d+)?(?:\s*[-–—:].*)?$/i, '');
    // Remove leading "Ep. 12 - " style (common on Webtoons)
    t = t.replace(/^(?:Ep\.?|Episode|Cap\.?|Chapter)\s*\d+(?:[.,]\d+)?\s*[-–—:|]\s*/i, '');
    // Remove trailing " - Online" or " - Free"
    t = t.replace(/\s*[-–—|]\s*(?:Online|Free|Gr[áa]tis|PT-?BR|English|Eng|Raw)$/i, '');

    return cleanText(t);
  };

  const extractTitle = () => {
    // Specific series title selectors
    const seriesSelectors = [
      '.subj', // WEBTOON
      '.post-title h1',
      '.series-title',
      '.manga-title',
      '.infox h1.entry-title',
      'h1[itemprop="name"]',
      '[data-testid="manga-title"]',
      'a[href*="/title/"][class*="title" i]',
      'a[href*="/comics/"]:not([href*="/chapter/"])'
    ];

    for (const sel of seriesSelectors) {
      const el = document.querySelector(sel);
      if (el && cleanText(el.textContent)) {
        const cleaned = cleanSeriesTitle(el.textContent);
        if (cleaned) return cleaned;
      }
    }

    // Breadcrumbs often hold the series title right before the chapter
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
      if (candidate && candidate.length > 1) return candidate;
    }

    // JSON-LD name
    if (primaryLd && typeof primaryLd.name === 'string') {
      const cleaned = cleanSeriesTitle(primaryLd.name);
      if (cleaned) return cleaned;
    }

    // Meta og:title / twitter:title
    const metaTitle = getMeta(['meta[property="og:title"]', 'meta[name="twitter:title"]', 'meta[name="title"]']);
    if (metaTitle) {
      const cleaned = cleanSeriesTitle(metaTitle);
      if (cleaned) return cleaned;
    }

    // Fallback to H1 or document.title
    const h1 = document.querySelector('h1');
    if (h1 && cleanText(h1.textContent)) {
      const cleaned = cleanSeriesTitle(h1.textContent);
      if (cleaned) return cleaned;
    }

    return cleanSeriesTitle(document.title);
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

    if (primaryLd && primaryLd.publisher) {
      if (typeof primaryLd.publisher === 'string') return cleanText(primaryLd.publisher);
      if (typeof primaryLd.publisher.name === 'string') return cleanText(primaryLd.publisher.name);
    }

    if (siteInfo && siteInfo.publisher) return siteInfo.publisher;

    const ogSite = getMeta(['meta[property="og:site_name"]', 'meta[name="application-name"]']);
    if (ogSite) return ogSite;

    return formatHostname(hostname);
  };

  const publisher = extractPublisher();

  // 5. Extract Author / Artist
  const isValidMetaVal = (val) =>
    Boolean(val) && !/^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?)$/i.test(val.trim());

  const extractAuthor = () => {
    const authorVal = getFromInfoMap(['author', 'autor', 'writer', 'roteirista', 'creator', 'criador', 'story']);
    const artistVal = getFromInfoMap(['artist', 'artista', 'illustrator', 'ilustrador', 'art']);
    const parts = [];
    if (isValidMetaVal(authorVal)) parts.push(authorVal);
    if (isValidMetaVal(artistVal) && artistVal.toLowerCase() !== (authorVal || '').toLowerCase()) {
      parts.push(artistVal);
    }
    if (parts.length > 0) return parts.join(' / ');

    if (primaryLd && primaryLd.author) {
      if (typeof primaryLd.author === 'string') return cleanText(primaryLd.author);
      if (Array.isArray(primaryLd.author)) {
        return primaryLd.author.map((a) => (typeof a === 'string' ? a : a?.name)).filter(Boolean).join(', ');
      }
      if (typeof primaryLd.author.name === 'string') return cleanText(primaryLd.author.name);
    }

    return getMeta(['meta[name="author"]']);
  };

  const author = extractAuthor();

  // 6. Extract Genres
  const extractGenres = () => {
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

    if (primaryLd && primaryLd.genre) {
      if (Array.isArray(primaryLd.genre)) return primaryLd.genre.slice(0, 8).join(', ');
      if (typeof primaryLd.genre === 'string') return cleanText(primaryLd.genre);
    }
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

  const extractCover = () => {
    // 1. Prefer explicit cover/poster DOM elements on series pages
    const imgSelectors = [
      '.summary_image img',
      '.thumb img',
      '.series-thumb img',
      '.manga-cover img',
      'img[itemprop="image"]',
      'img[alt*="poster" i]',
      'img[alt*="cover" i]'
    ];
    for (const sel of imgSelectors) {
      const img = document.querySelector(sel);
      if (img) {
        const rawSrc = img.getAttribute('data-src') || img.getAttribute('src');
        const resolved = resolveUrl(rawSrc);
        if (resolved && /^https?:\/\//i.test(resolved) && !isBadCoverUrl(resolved)) {
          return resolved;
        }
      }
    }

    // 2. JSON-LD image
    if (primaryLd && primaryLd.image) {
      const ldImg = typeof primaryLd.image === 'string' ? primaryLd.image : primaryLd.image?.url;
      const resolved = resolveUrl(ldImg);
      if (resolved && /^https?:\/\//i.test(resolved) && !isBadCoverUrl(resolved)) {
        return resolved;
      }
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

  return {
    url,
    title,
    chapter,
    type,
    publisher,
    author,
    genres,
    coverUrl
  };
})();
