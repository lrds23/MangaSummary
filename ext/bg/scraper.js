const extractSeriesMetadataFromHtml = (html, baseUrl) => {
  const result = {
    title: '',
    type: '',
    author: '',
    genres: '',
    publisher: '',
    coverUrl: '',
    siteStatus: '',
    siteRating: 0,
    latestChapter: '',
    latestChapterUrl: ''
  };
  if (!html) return result;

  const siteNameMatch = html.match(
    /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:site_name["']/i
  );
  let siteName = decodeHtmlEntities((siteNameMatch && (siteNameMatch[1] || siteNameMatch[2])) || '');

  // 1. JSON-LD (read all ld+json blocks, flatten @graph & resolve @id refs as first data source)
  const ldMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  const ldRawNodes = [];
  const ldSeen = new Set();
  const pushLdNode = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(pushLdNode);
      return;
    }
    if (ldSeen.has(node)) return;
    ldSeen.add(node);
    if (Array.isArray(node['@graph'])) node['@graph'].forEach(pushLdNode);
    ldRawNodes.push(node);
    for (const k of ['mainEntity', 'mainEntityOfPage', 'about', 'isPartOf']) {
      if (node[k] && typeof node[k] === 'object') pushLdNode(node[k]);
    }
  };
  for (const m of ldMatches) {
    try {
      pushLdNode(JSON.parse(m[1]));
    } catch {
      // Ignore malformed JSON-LD
    }
  }
  const ldById = new Map();
  for (const n of ldRawNodes) {
    if (typeof n['@id'] === 'string' && n['@id']) ldById.set(n['@id'], n);
  }
  const resolveLdRef = (val) => {
    if (!val) return null;
    if (typeof val === 'string') return ldById.get(val) || val;
    if (typeof val === 'object' && typeof val['@id'] === 'string' && ldById.has(val['@id'])) {
      const target = ldById.get(val['@id']);
      return Object.keys(val).length <= 1 ? target : { ...target, ...val };
    }
    return val;
  };
  const getLdTypes = (item) => {
    const t = item?.['@type'];
    return Array.isArray(t) ? t : t ? [t] : [];
  };
  if (!siteName) {
    for (const n of ldRawNodes) {
      const types = getLdTypes(n);
      if ((types.includes('WebSite') || types.includes('Organization')) && (n.name || n.alternateName)) {
        siteName = String(n.name || n.alternateName).trim();
        break;
      }
    }
  }
  const LD_PRIORITY_TYPES = new Set([
    'ComicSeries',
    'Book',
    'CreativeWork',
    'VisualArtwork',
    'Article',
    'NewsArticle',
    'BlogPosting',
    'WebPage'
  ]);
  const ldOrdered = [
    ...ldRawNodes.filter((n) => getLdTypes(n).some((t) => LD_PRIORITY_TYPES.has(t))),
    ...ldRawNodes.filter((n) => !getLdTypes(n).some((t) => LD_PRIORITY_TYPES.has(t)))
  ];
  const LD_SKIP_TITLE_TYPES = new Set([
    'WebSite',
    'Organization',
    'Person',
    'ImageObject',
    'BreadcrumbList',
    'SearchAction',
    'ReadAction'
  ]);
  for (const item of ldOrdered) {
    const types = getLdTypes(item);
    if (!result.title && !(types.length > 0 && types.every((t) => LD_SKIP_TITLE_TYPES.has(t)))) {
      for (const rawCand of [item.name, item.headline]) {
        if (typeof rawCand !== 'string') continue;
        const cleaned = cleanSeriesTitle(rawCand, baseUrl, siteName);
        if (cleaned && !isSiteOrGenericTitle(cleaned, baseUrl, siteName)) {
          result.title = cleaned;
          break;
        }
      }
    }
    if (!result.author && (item.author || item.creator)) {
      const rawAuthor = item.author || item.creator;
      const list = Array.isArray(rawAuthor) ? rawAuthor : [rawAuthor];
      const names = list
        .map((a) => {
          const r = resolveLdRef(a);
          return typeof r === 'string' ? r.trim() : String(r?.name || '').trim();
        })
        .filter((n) => !isSiteOrInvalidAuthor(n, siteName, baseUrl, result.publisher));
      if (names.length > 0) result.author = Array.from(new Set(names)).join(', ');
    }
    if (!result.genres && (item.genre || item.keywords)) {
      const rawGenre = item.genre || item.keywords;
      result.genres = Array.isArray(rawGenre)
        ? rawGenre.map((g) => (typeof g === 'string' ? g : g?.name || '')).filter(Boolean).slice(0, 8).join(', ')
        : String(rawGenre).split(/[,;|]/).map((s) => s.trim()).filter(Boolean).slice(0, 8).join(', ');
    }
    if (!result.publisher && item.publisher) {
      const pub = resolveLdRef(item.publisher);
      const pubName = typeof pub === 'string' ? pub.trim() : String(pub?.name || '').trim();
      if (pubName) result.publisher = pubName;
    }
    if (!result.coverUrl) {
      for (const cand of [item.image, item.primaryImageOfPage, item.thumbnailUrl].filter(Boolean)) {
        const list = Array.isArray(cand) ? cand : [cand];
        for (const c of list) {
          const resolvedObj = resolveLdRef(c);
          const rawImg =
            typeof resolvedObj === 'string'
              ? resolvedObj
              : resolvedObj?.url || resolvedObj?.contentUrl || '';
          if (rawImg && !/^data:/i.test(rawImg) && !/(?:logo|favicon|avatar|banner|placeholder|\.svg)/i.test(rawImg)) {
            try {
              result.coverUrl = new URL(rawImg, baseUrl).href;
              break;
            } catch {
              // Ignore invalid URL
            }
          }
        }
        if (result.coverUrl) break;
      }
    }
    if (!result.siteStatus && item.creativeWorkStatus) {
      const rawStatus =
        typeof item.creativeWorkStatus === 'string'
          ? item.creativeWorkStatus
          : item.creativeWorkStatus?.name || '';
      const normStatus = normalizeSiteStatus(rawStatus);
      if (normStatus) result.siteStatus = normStatus;
    }
    if (!result.siteRating && item.aggregateRating?.ratingValue !== undefined) {
      const parsedRating = parseSiteRating(item.aggregateRating.ratingValue);
      if (parsedRating > 0) result.siteRating = parsedRating;
    }
    if (!result.latestChapter && (item.numberOfEpisodes || item.numberOfItems)) {
      const rawCount = String(item.numberOfEpisodes || item.numberOfItems).replace(',', '.').trim();
      const numCount = parseFloat(rawCount);
      if (Number.isFinite(numCount) && numCount > 0 && numCount < 50000) {
        result.latestChapter = rawCount;
      }
    }
  }

  // 1b. Title fallback (og:title -> h1 -> <title>)
  if (!result.title) {
    const ogTitleMatch = html.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i
    );
    const h1Matches = Array.from(html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)).map((m) => m[1]);
    const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const titleCandidates = [
      ogTitleMatch && (ogTitleMatch[1] || ogTitleMatch[2]),
      ...h1Matches,
      titleTagMatch && titleTagMatch[1]
    ];
    for (const rawTitle of titleCandidates) {
      if (!rawTitle) continue;
      const cleaned = cleanSeriesTitle(decodeHtmlEntities(stripTags(rawTitle)), baseUrl, siteName);
      if (cleaned && !isSiteOrGenericTitle(cleaned, baseUrl, siteName)) {
        result.title = cleaned;
        break;
      }
    }
  }

  // 2. Genres from links/chips
  if (!result.genres) {
    const genreSet = new Set();
    const linkMatches = html.matchAll(
      /<a[^>]*href=["'][^"']*(?:\/genres?\/|genres?=|\/tag\/)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi
    );
    for (const m of linkMatches) {
      const txt = decodeHtmlEntities(stripTags(m[1]));
      if (txt && txt.length >= 2 && txt.length < 32 && !/^(more|ver mais|\+|all|todos)$/i.test(txt)) {
        genreSet.add(txt);
      }
    }

    // Fallback: chips right after a "Genres" / "Gêneros" heading
    if (genreSet.size === 0) {
      const blockMatch = html.match(
        /<(?:h[1-6]|span|p|strong|b|div)[^>]*>\s*(?:Genres?|G[êe]neros?|Tags?)\s*:?\s*<\/(?:h[1-6]|span|p|strong|b|div)>([\s\S]{0,1500})/i
      );
      if (blockMatch) {
        const chipMatches = blockMatch[1].matchAll(/<(?:a|button|span)[^>]*>([^<]{2,30})<\/(?:a|button|span)>/gi);
        for (const cm of chipMatches) {
          const txt = decodeHtmlEntities(stripTags(cm[1]));
          if (txt && !/^(more|ver mais|\+|all|todos|status|type|author|artist)$/i.test(txt)) {
            genreSet.add(txt);
            if (genreSet.size >= 8) break;
          }
        }
      }
    }

    if (genreSet.size > 0) {
      result.genres = Array.from(genreSet).slice(0, 8).join(', ');
    }
  }

  // 3. Key-value pairs in HTML (Type, Author, Artist, Publisher)
  const findField = (labelRegex) => {
    const re = new RegExp(
      `<(?:h[1-6]|span|p|strong|b|th|dt|div)[^>]*>\\s*(?:${labelRegex})\\s*:?\\s*<\\/(?:h[1-6]|span|p|strong|b|th|dt|div)>\\s*(?:<[^>]+>\\s*)*([^<]{2,80})`,
      'i'
    );
    const m = html.match(re);
    const val = m ? decodeHtmlEntities(m[1].trim()) : '';
    return /^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?)$/i.test(val) ? '' : val;
  };

  if (!result.author) {
    const a1 = findField('Author|Autor|Writer|Roteirista|Creator|Criador|Story');
    const a2 = findField('Artist|Artista|Illustrator|Ilustrador|Art');
    const parts = [];
    if (a1 && !isSiteOrInvalidAuthor(a1, siteName, baseUrl, result.publisher)) parts.push(a1);
    if (a2 && a2.toLowerCase() !== a1.toLowerCase() && !isSiteOrInvalidAuthor(a2, siteName, baseUrl, result.publisher)) {
      parts.push(a2);
    }
    if (parts.length) result.author = parts.join(' / ');
  }

  if (!result.publisher) {
    const rawPub = findField('Publisher|Publicadora|Editora|Serialization|Revista|Magazine|Studio|Est[uú]dio');
    if (rawPub && !/^(updating|n\/a|-|—)$/i.test(rawPub)) {
      result.publisher = rawPub;
    }
  }

  if (!result.siteStatus) {
    const rawStatus = findField('Status|Situa[çc][aã]o|Estado|Publication\\s*Status|Release\\s*Status|Obra\\s*Status');
    const normStatus = normalizeSiteStatus(rawStatus);
    if (normStatus) result.siteStatus = normStatus;
  }

  const rawType = findField('Type|Tipo|Format|Formato|Origin|Pa[ií]s');
  if (rawType) {
    const s = rawType.toLowerCase();
    if (/\bmanhwa\b|korean|coreano/.test(s)) result.type = 'Manhwa';
    else if (/\bmanhua\b|chinese|chin[eê]s/.test(s)) result.type = 'Manhua';
    else if (/\bwebtoon\b/.test(s)) result.type = 'Webtoon';
    else if (/\bmang[aá]\b|japanese|japon[eê]s/.test(s)) result.type = 'Mangá';
    else if (/\bnovel\b/.test(s)) result.type = 'Novel';
    else if (/\b(?:comic|hq|graphic)\b/.test(s)) result.type = 'HQ / Comic';
  }

  // 4. Cover image (summary_image, poster/cover img with lazy-load attrs, or og:image)
  if (!result.coverUrl) {
    const ogMatch = html.match(
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i
    );
    const ogSrc = ogMatch ? ogMatch[1] || ogMatch[2] : '';
    const summaryImgMatch = html.match(/class=["'][^"']*summary_image[^"']*["'][\s\S]{0,400}?<img([^>]+)>/i);
    const attrImgMatch = html.match(
      /<img([^>]+(?:alt|class)=["'][^"']*(?:poster|cover|thumb)[^"']*["'][^>]*)>/i
    );
    const extractAttrUrl = (attrs) => {
      if (!attrs) return '';
      for (const attr of ['data-lazy-src', 'data-src', 'data-original', 'data-cfsrc', 'src']) {
        const m = attrs.match(new RegExp(`${attr}=["']([^"']+)["']`, 'i'));
        if (m && m[1] && !/^data:/i.test(m[1]) && !/(?:logo|favicon|avatar|banner|placeholder|\.svg)/i.test(m[1])) {
          return m[1];
        }
      }
      return '';
    };
    const rawCover =
      extractAttrUrl(summaryImgMatch?.[1]) ||
      extractAttrUrl(attrImgMatch?.[1]) ||
      ogSrc;
    if (rawCover && !/^data:/i.test(rawCover) && !/(?:logo|favicon|avatar|banner|placeholder|\.svg)/i.test(rawCover)) {
      try {
        result.coverUrl = new URL(rawCover, baseUrl).href;
      } catch {
        // Ignore invalid URL
      }
    }
  }

  // 5. Site Rating (meta tags or common rating elements)
  if (!result.siteRating) {
    const metaRatingMatch = html.match(
      /<meta[^>]+(?:itemprop=["']ratingValue["']|property=["']og:rating["']|name=["']rating["'])[^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+(?:itemprop=["']ratingValue["']|property=["']og:rating["']|name=["']rating["'])/i
    );
    if (metaRatingMatch) {
      const parsed = parseSiteRating(metaRatingMatch[1] || metaRatingMatch[2]);
      if (parsed > 0) result.siteRating = parsed;
    }
  }
  if (!result.siteRating) {
    const ratingRegexes = [
      /<[^>]+class=["'][^"']*post-total-rating[^"']*["'][^>]*>[\s\S]{0,300}?<[^>]+class=["'][^"']*score[^"']*["'][^>]*>([^<]{1,24})<\//i,
      /<[^>]+itemprop=["']ratingValue["'][^>]*>([^<]{1,24})<\//i,
      /<[^>]+class=["'][^"']*\b(?:rating|score|num)\b[^"']*["'][^>]*>([^<]{1,24})<\//i
    ];
    for (const re of ratingRegexes) {
      const rm = html.match(re);
      if (rm && rm[1]) {
        const parsed = parseSiteRating(decodeHtmlEntities(rm[1]));
        if (parsed > 0) {
          result.siteRating = parsed;
          break;
        }
      }
    }
  }

  // 6. Latest chapter from series-page chapter links (only links belonging to this series)
  const baseHost = getHostname(baseUrl);
  const seriesMatchSlug = getSeriesMatchSlug(baseUrl);
  const linkMatches = html.matchAll(/<a\b[^>]*href=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi);
  let maxChapNum = parseFloat(String(result.latestChapter || '').replace(',', '.')) || 0;
  let maxChapStr = result.latestChapter || '';
  let maxChapUrl = '';
  for (const m of linkMatches) {
    const rawHref = m[1].trim();
    if (!rawHref || /^(?:javascript|mailto|tel):/i.test(rawHref)) continue;
    let absUrl = '';
    try {
      absUrl = new URL(rawHref, baseUrl).href;
    } catch {
      continue;
    }
    if (!/^https?:\/\//i.test(absUrl) || absUrl === baseUrl) continue;
    const linkHost = getHostname(absUrl);
    if (baseHost && linkHost && linkHost !== baseHost) continue;
    if (seriesMatchSlug && seriesMatchSlug.length >= 4) {
      try {
        if (!new URL(absUrl).pathname.toLowerCase().includes(seriesMatchSlug)) continue;
      } catch {
        continue;
      }
    }

    let chapStr = '';
    const hrefMatch =
      rawHref.match(/\/chapter[-_/]?(\d+(?:\.\d+)?)/i) ||
      rawHref.match(/cap[íi]tulo[-_/\s]*(\d+(?:\.\d+)?)/i) ||
      rawHref.match(/ch(?:ap)?\.?[-_/\s]*(\d+(?:\.\d+)?)/i);
    if (hrefMatch) {
      chapStr = hrefMatch[1];
    } else {
      const linkText = decodeHtmlEntities(stripTags(m[2]));
      const textMatch = linkText.match(
        /(?:^|\b)(?:chapter|cap[íi]tulo|cap\.?|ch\.?)\s*#?(\d+(?:[.,]\d+)?)\b/i
      );
      if (textMatch) chapStr = textMatch[1];
    }
    if (!chapStr) continue;
    const norm = String(chapStr).replace(',', '.');
    const num = parseFloat(norm);
    if (Number.isFinite(num) && num > 0 && num < 50000 && num > maxChapNum) {
      maxChapNum = num;
      maxChapStr = norm;
      maxChapUrl = absUrl;
    }
  }
  if (maxChapStr) {
    result.latestChapter = maxChapStr;
    if (maxChapUrl) result.latestChapterUrl = maxChapUrl;
  }

  return result;
};

