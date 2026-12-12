(() => {
  const E = (globalThis.__CT_EX = globalThis.__CT_EX || {});
  const {
    cleanText, getMeta, jsonLdItems, resolveLdRef, jsonLdSiteName,
    url, hostname, siteInfo, getFromInfoMap, siteNameGlobal, hostCompactGlobal, title
  } = E;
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
  const normGenreCmp = (s) =>
    cleanText(s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const isValidGenreCandidate = (raw, seriesTitle = '') => {
    const txt = cleanText(raw);
    if (!txt || txt.length < 2 || txt.length > 40) return false;
    if (txt.split(/\s+/).filter(Boolean).length > 4) return false;
    if (
      /^(?:more|ver mais|see all|show all|\+|genres?|g[êe]neros?|tags?|all|todos|status|type|author|artist|read|ler|home|in[ií]cio|n\/a|none|unknown|-|—|\?)$/i.test(
        txt
      )
    ) {
      return false;
    }
    if (
      /\b(?:chapter|cap[ií]tulo|cap\.?|ch\.?|chap\.?|epis[oó]dio|episode|ep\.?|vol(?:ume)?\.?)\s*#?\d+/i.test(
        txt
      ) ||
      /^\d+(?:[.,]\d+)?$/.test(txt) ||
      /^#\d+$/.test(txt) ||
      /\s+\d+(?:[.,]\d+)?$/.test(txt) ||
      /\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/.test(txt)
    ) {
      return false;
    }
    const normTitle = normGenreCmp(seriesTitle).replace(/\s+\d+(?:[.,]\d+)?$/, '').trim();
    const normTxt = normGenreCmp(txt);
    if (normTitle && normTitle.length >= 3) {
      if (
        normTxt === normTitle ||
        normTxt.startsWith(normTitle + ' ') ||
        (normTxt.length >= 6 && normTitle.includes(normTxt))
      ) {
        return false;
      }
    }
    return true;
  };

  const isGenreNoiseEl = (el) => {
    if (!el) return true;
    if (
      el.closest &&
      el.closest(
        'nav, header, footer, aside, select, [role="navigation"], [aria-label*="breadcrumb" i], [class*="breadcrumb" i], [class*="chapter" i], [id*="chapter" i], [class*="author" i], [class*="artist" i], [class*="related" i], [class*="recommend" i], [class*="similar" i], [class*="popular" i], [class*="trending" i], [class*="sidebar" i], [class*="menu" i], [class*="nav" i], [class*="carousel" i], [class*="slider" i]'
      )
    ) {
      return true;
    }
    if (el.tagName === 'A') {
      const href = el.getAttribute('href') || '';
      if (/(?:^|[\/\-_])(?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[-_/]?\d+/i.test(href)) {
        return true;
      }
    }
    return false;
  };

  const extractGenres = () => {
    for (const ld of jsonLdItems) {
      const rawGenre = ld?.genre || ld?.keywords;
      if (!rawGenre) continue;
      const rawList = Array.isArray(rawGenre)
        ? rawGenre.map((g) => cleanText(typeof g === 'string' ? g : g?.name))
        : typeof rawGenre === 'string'
          ? rawGenre.split(/[,;|]/).map((g) => cleanText(g))
          : [];
      const list = rawList.filter((g) => isValidGenreCandidate(g, title));
      if (list.length > 0) return Array.from(new Set(list)).slice(0, 8).join(', ');
    }

    const set = new Set();
    const addGenreCandidate = (raw) => {
      const txt = cleanText(raw);
      if (isValidGenreCandidate(txt, title)) {
        set.add(txt);
      }
    };

    const genreEls = document.querySelectorAll(
      '.genres-content a, .mgen a, [class*="genre" i] a, [class*="genre" i] button, [class*="genre" i] span, [class*="tag" i] a, [rel="tag"], a[href*="/genre/"], a[href*="/genres/"], a[href*="genre="], a[href*="genres="], a[href*="/tag/"]'
    );
    genreEls.forEach((el) => {
      if (!isGenreNoiseEl(el)) addGenreCandidate(el.textContent);
    });

    // Look for a heading/label "Genres" / "Gêneros" and read chips from its sibling or tight parent container
    if (set.size === 0) {
      const labelNodes = document.querySelectorAll('h2, h3, h4, h5, span, p, strong, b, label, dt, th');
      for (const node of labelNodes) {
        if (isGenreNoiseEl(node)) continue;
        const txt = cleanText(node.textContent).replace(/[:：]$/, '');
        if (/^(?:genres?|g[êe]neros?|tags?)$/i.test(txt)) {
          const sibling = node.nextElementSibling;
          const parent = node.parentElement;
          const container =
            sibling && !isGenreNoiseEl(sibling)
              ? sibling
              : parent &&
                  !isGenreNoiseEl(parent) &&
                  (parent.textContent || '').length <= 350 &&
                  !parent.querySelector('[class*="chapter" i], [id*="chapter" i]')
                ? parent
                : null;
          if (container) {
            container.querySelectorAll('a, button, span').forEach((chip) => {
              if (chip !== node && chip.children.length === 0 && !isGenreNoiseEl(chip)) {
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
    if (infoGenres) {
      const filtered = infoGenres
        .split(/[,;|]/)
        .map((g) => cleanText(g))
        .filter((g) => isValidGenreCandidate(g, title));
      if (filtered.length > 0) return Array.from(new Set(filtered)).slice(0, 8).join(', ');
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
  Object.assign(E, { type, publisher, author, genres, coverUrl });
})();
