(() => {
  const E = (globalThis.__CT_EX = {});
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
  Object.assign(E, {
    cleanText, getMeta, jsonLdItems, resolveLdRef, getLdTypes,
    jsonLdSiteName, url, hostname, siteInfo, getFromInfoMap
  });
})();
