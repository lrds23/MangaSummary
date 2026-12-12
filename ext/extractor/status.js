(() => {
  const E = (globalThis.__CT_EX = globalThis.__CT_EX || {});
  const { cleanText, getMeta, jsonLdItems, url, hostname, getFromInfoMap, chapter, title } = E;
  const normalizeSiteStatus = (raw) => {
    const clean = cleanText(raw);
    if (!clean || clean.length > 48) return '';
    if (/^(?:updating|n\/a|none|unknown|desconhecido|tba|soon|not_yet_released|-|—|_|\?)$/i.test(clean)) return '';
    if (
      /\b(?:chapter|cap[ií]tulo|cap\.?|ch\.?|ep\.?|episode|vol(?:ume)?\.?)\s*#?\d+/i.test(clean) ||
      /^\d+(?:[.,]\d+)?$/.test(clean) ||
      /\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b|\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/.test(clean) ||
      /\b\d+\s*(?:min|minute|hour|hr|day|week|month|year|hora|dia|semana|m[eê]s|ano)s?\s*(?:ago|atr[aá]s)\b/i.test(clean) ||
      /\d+(?:[.,]\d+)?\s*\/\s*\d+|[★⭐]/.test(clean) ||
      /\b\d+(?:[.,]\d+)?\s*[kmb]?\s*(?:views?|visualiza[çc][oõ]es|leituras?|reads?|followers?|bookmarks?)\b/i.test(clean) ||
      /^(?:read(?:\s+now|\s+first|\s+latest)?|ler(?:\s+agora)?|bookmark|follow|subscribe|login|sign\s*in|share|report)$/i.test(clean)
    ) {
      return '';
    }
    const norm = clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (/\b(?:ongoing|on[- ]?going|in progress|releasing|publishing|serializing|em andamento|em lancamento|publicando|lancando)\b/.test(norm)) {
      return 'On Going';
    }
    if (/\b(?:hiatus|em hiato|on hiatus|indefinite hiatus)\b/.test(norm)) {
      return 'Hiatus';
    }
    if (/\b(?:completed?|complete|finished|finalizado|finalizada|concluido|concluida|completo|completa|ended|encerrado|encerrada)\b/.test(norm)) {
      return 'Completa';
    }
    if (/\b(?:dropped|abandonado|abandonada|descontinuado|descontinuada|discontinued)\b/.test(norm)) {
      return 'Dropped';
    }
    if (/\b(?:stalled|parado|parada|pausado|pausada|paused|on hold)\b/.test(norm)) {
      return 'Parada';
    }
    if (/\b(?:axed)\b/.test(norm)) {
      return 'Axed';
    }
    if (/\b(?:cancell?ed|cancelado|cancelada)\b/.test(norm)) {
      return 'Cancelada';
    }
    return '';
  };

  const isStatusNoiseEl = (el) => {
    if (!el) return true;
    const tag = (el.tagName || '').toUpperCase();
    if (tag === 'BUTTON' || tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'OPTION') {
      return true;
    }
    return Boolean(
      el.closest &&
        el.closest(
          'nav, header, footer, aside, button, select, [class*="sidebar" i], [class*="related" i], [class*="recommend" i], [class*="comment" i], [class*="chapter" i], [class*="user" i], [class*="login" i], [class*="reading-list" i]'
        )
    );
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
      if (el && !isStatusNoiseEl(el)) {
        const raw = el.getAttribute('data-status') || el.getAttribute('content') || el.textContent;
        const normalized = normalizeSiteStatus(raw);
        if (normalized) return normalized;
      }
    }

    const statusNodes = document.querySelectorAll('[class*="status" i]');
    for (const el of statusNodes) {
      if (el.children.length > 0 || isStatusNoiseEl(el)) continue;
      const normalized = normalizeSiteStatus(el.textContent);
      if (normalized) return normalized;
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
    if (
      typeof globalThis.__MANGA_SITE_RULE__ === 'string' &&
      globalThis.__MANGA_SITE_RULE__.length <= 300 &&
      !/\([^)]*(?:[+*]|\{\d+,?\d*\})[^)]*\)[+*{]/.test(globalThis.__MANGA_SITE_RULE__)
    ) {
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
        if (m && m[1]) return m[1].replace(/-[a-f0-9]{6,}$/i, '').toLowerCase();
        const stripped = window.location.pathname
          .replace(/\/+$/, '')
          .replace(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep|vol|volume)[-_/]?\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
          .replace(/[-_](?:chapter|capitulo|cap|chap|ch|ep)[-_/]?\d+(?:[.,]\d+)?(?:[-_][a-z0-9-]+)?$/i, '');
        const seg = stripped.split('/').filter(Boolean).pop() || '';
        const cleanSeg = seg.replace(/-[a-f0-9]{6,}$/i, '').toLowerCase();
        return cleanSeg.length >= 4 && !/^(?:reader|read|en|pt|pt-br|es|latest|home)$/i.test(cleanSeg) ? cleanSeg : '';
      } catch {
        return '';
      }
    })();

    const isNoise = (el) =>
      Boolean(
        el &&
          el.closest &&
          el.closest(
            'aside, nav, footer, [class*="sidebar" i], [class*="popular" i], [class*="trending" i], [class*="related" i], [class*="recommend" i], [class*="carousel" i], [class*="slider" i]'
          )
      );

    const isSameSeriesUrl = (absHref) => {
      try {
        const u = new URL(absHref);
        const linkHost = u.hostname.replace(/^www\./i, '').toLowerCase();
        if (pageHost && linkHost && linkHost !== pageHost) return false;
        if (pageSlug && pageSlug.length >= 4 && !u.pathname.toLowerCase().includes(pageSlug)) return false;
        return true;
      } catch {
        return false;
      }
    };

    const parseChapHref = (rawHref, absHref) => {
      if (learnedRe) {
        const lm = absHref.match(learnedRe);
        if (lm && lm[1]) return lm[1];
      }
      const hm =
        rawHref.match(/(?:^|[\/\-_])(?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[\/=\-_]?(\d+(?:[.,]\d+)?)(?=$|[\/?&#_\-])/i) ||
        rawHref.match(/[?&](?:chapter|cap|ch|ep|episode)=(\d+(?:[.,]\d+)?)(?=$|[&#])/i) ||
        rawHref.match(/\/c(\d+(?:[.,]\d+)?)(?=$|[\/?&#])/i);
      return hm && hm[1] ? hm[1] : '';
    };

    const parseChapText = (txt) => {
      const m = cleanText(txt).match(
        /(?:^|\b)(?:chapter|cap[ií]tulo|cap\.?|ch\.?|ep\.?|episode|epis[oó]dio)\s*#?(\d+(?:[.,]\d+)?)\b/i
      );
      return m && m[1] ? m[1] : '';
    };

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

    // 1. All valid chapter links belonging to the current series
    for (const a of document.querySelectorAll('a[href]')) {
      if (isNoise(a)) continue;
      const rawHref = a.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || /^(?:javascript|mailto|tel):/i.test(rawHref)) continue;
      let absHref = '';
      try {
        absHref = new URL(rawHref, url).href;
      } catch {
        continue;
      }
      if (!/^https?:\/\//i.test(absHref) || absHref === url || !isSameSeriesUrl(absHref)) continue;
      const chapMatch = parseChapHref(rawHref, absHref) || parseChapText(a.textContent);
      if (chapMatch) consider(chapMatch, absHref);
    }

    // 2. <select> chapter dropdowns
    for (const sel of document.querySelectorAll('select')) {
      if (isNoise(sel)) continue;
      const idClass = `${sel.id || ''} ${sel.className || ''} ${sel.name || ''} ${sel.getAttribute('aria-label') || ''}`;
      const isChapSel = /(?:chapter|cap[ií]tulo|chap|epis[oó]dio|episode)/i.test(idClass);
      const opts = Array.from(sel.options || []);
      const chapHits = opts.filter((o) => parseChapText(o.textContent || o.label || '')).length;
      if (!isChapSel && chapHits < 2) continue;
      for (const o of opts) {
        const val = (o.value || '').trim();
        let absOptUrl = '';
        if (val && (/^https?:\/\//i.test(val) || val.startsWith('/'))) {
          try {
            const resolved = new URL(val, url).href;
            if (!isSameSeriesUrl(resolved)) continue;
            absOptUrl = resolved;
          } catch {
            absOptUrl = '';
          }
        }
        const rawTxt = cleanText(o.textContent || o.label || '');
        const chap =
          (absOptUrl && parseChapHref(val, absOptUrl)) ||
          parseChapText(rawTxt) ||
          (isChapSel && /^\d+(?:[.,]\d+)?$/.test(rawTxt) ? rawTxt : '') ||
          (isChapSel && /^\d+(?:[.,]\d+)?$/.test(val) ? val : '');
        if (chap) consider(chap, absOptUrl);
      }
    }

    // 3. Chapter list containers (data-chapter / text entries)
    const listEls = document.querySelectorAll(
      '[class*="chapter-list" i], [id*="chapter-list" i], [class*="chapterlist" i], [id*="chapterlist" i], ul.version-chap, .listing-chapters_wrap'
    );
    for (const box of listEls) {
      if (isNoise(box)) continue;
      for (const item of box.querySelectorAll('[data-chapter], [data-chap], [data-num], li, a')) {
        const attrChap = item.getAttribute('data-chapter') || item.getAttribute('data-chap') || item.getAttribute('data-num');
        if (attrChap && /^\d+(?:[.,]\d+)?$/.test(attrChap.trim())) consider(attrChap.trim());
        const txtChap = parseChapText(item.textContent);
        if (txtChap) consider(txtChap);
      }
    }

    // 4. Embedded state JSON (__NEXT_DATA__ / application/json)
    const jsonScripts = document.querySelectorAll('script#__NEXT_DATA__, script[type="application/json"]');
    for (const sc of jsonScripts) {
      const raw = (sc.textContent || '').trim();
      if (!raw || raw.length > 600000) continue;
      let parsed = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }
      const stack = [parsed];
      let visited = 0;
      while (stack.length && visited < 2500) {
        const node = stack.pop();
        visited++;
        if (!node || typeof node !== 'object') continue;
        if (Array.isArray(node)) {
          for (let i = 0; i < node.length && i < 1500; i++) stack.push(node[i]);
          continue;
        }
        const nodeSlug = String(node.slug || node.mangaSlug || node.seriesSlug || '').toLowerCase();
        if (pageSlug && pageSlug.length >= 4 && nodeSlug && !nodeSlug.includes(pageSlug) && !pageSlug.includes(nodeSlug)) {
          continue;
        }
        for (const k of ['latestChapter', 'latest_chapter', 'lastChapter', 'last_chapter', 'chapterNumber', 'chapter_number', 'chap', 'chapter']) {
          const v = node[k];
          if (typeof v === 'number' || (typeof v === 'string' && /^\d+(?:[.,]\d+)?$/.test(v.trim()))) {
            consider(v);
          }
        }
        for (const v of Object.values(node)) {
          if (v && typeof v === 'object') stack.push(v);
        }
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
