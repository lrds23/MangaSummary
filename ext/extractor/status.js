(() => {
  const E = (globalThis.__CT_EX = globalThis.__CT_EX || {});
  const { cleanText, getMeta, jsonLdItems, url, hostname, getFromInfoMap, chapter, title } = E;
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
  Object.assign(E, { siteStatus, siteRating, latestChapter, latestChapterUrl });
})();
