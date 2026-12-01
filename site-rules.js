(() => {
  const RULES_KEY = 'site_url_rules';

  const isExtension =
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined';

  const getHostname = (rawUrl) => {
    try {
      return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      return '';
    }
  };

  const normalizeTitle = (str) =>
    (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  // Return full base series URL (origin + path without chapter segment)
  const getSeriesUrl = (rawUrl) => {
    try {
      const u = new URL(rawUrl);
      let path = u.pathname.replace(/\/+$/, '');
      path = path
        .replace(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep|vol|volume)[-_/]?\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
        .replace(/\/c\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
        .replace(/[-_](?:chapter|capitulo|cap|chap|ch|ep)[-_/]?\d+(?:[.,]\d+)?$/i, '');

      const params = new URLSearchParams(u.search);
      for (const k of ['chapter', 'cap', 'ch', 'ep', 'episode']) {
        params.delete(k);
      }
      const qs = params.toString();
      return `${u.origin}${path || '/'}${qs ? '?' + qs : ''}`;
    } catch {
      return rawUrl;
    }
  };

  // Canonical series key: host + series path without trailing chapter/episode segment
  const getSeriesKey = (rawUrl) => {
    try {
      const u = new URL(rawUrl);
      const host = u.hostname.replace(/^www\./i, '').toLowerCase();
      let path = u.pathname.replace(/\/+$/, '').toLowerCase();
      path = path
        .replace(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep|vol|volume)[-_/]?\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
        .replace(/\/c\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
        .replace(/[-_](?:chapter|capitulo|cap|chap|ch|ep)[-_/]?\d+(?:[.,]\d+)?$/i, '');
      return `${host}${path}`;
    } catch {
      return '';
    }
  };

  // Extract main series slug on a host (stripping optional trailing short hash like -ce13e3a9)
  const getSeriesSlug = (rawUrl) => {
    const key = getSeriesKey(rawUrl);
    if (!key) return '';
    const parts = key.split('/').filter(Boolean);
    if (parts.length < 2) return '';
    const last = parts[parts.length - 1];
    return last.replace(/-[a-f0-9]{6,12}$/i, '');
  };

  // Match an existing reading by: 1) exact URL, 2) site + series path, 3) site + slug, 4) normalized title
  const findMatchingReading = (readings, candidate) => {
    if (!Array.isArray(readings) || !candidate) return null;
    const candUrl = (candidate.url || '').trim();
    const candKey = getSeriesKey(candUrl);
    const candHost = getHostname(candUrl);
    const candSlug = getSeriesSlug(candUrl);
    const candTitle = normalizeTitle(candidate.title);

    // 1. Exact URL
    if (candUrl) {
      const exact = readings.find((r) => r.url === candUrl);
      if (exact) return exact;
    }

    // 2. Site + Series Path (handles /comics/slug vs /comics/slug/chapter/77)
    if (candKey) {
      const byKey = readings.find((r) => getSeriesKey(r.url) === candKey);
      if (byKey) return byKey;
    }

    // 3. Same site + series slug (handles rotating hash suffixes or /series/ vs /comics/ on same site)
    if (candHost && candSlug && candSlug.length >= 4) {
      const bySlug = readings.find(
        (r) => getHostname(r.url) === candHost && getSeriesSlug(r.url) === candSlug
      );
      if (bySlug) return bySlug;
    }

    // 4. Normalized title
    if (candTitle) {
      const byTitle = readings.find((r) => normalizeTitle(r.title) === candTitle);
      if (byTitle) return byTitle;
    }

    return null;
  };

  const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const getAllRules = async () => {
    if (isExtension) {
      const res = await chrome.storage.local.get(RULES_KEY);
      return res[RULES_KEY] && typeof res[RULES_KEY] === 'object' ? res[RULES_KEY] : {};
    }
    try {
      const raw = localStorage.getItem(RULES_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };

  const saveAllRules = async (rules) => {
    if (isExtension) {
      await chrome.storage.local.set({ [RULES_KEY]: rules });
      return;
    }
    try {
      localStorage.setItem(RULES_KEY, JSON.stringify(rules));
    } catch {
      // Ignore storage errors
    }
  };

  const MAX_PATTERNS_PER_HOST = 5;

  // Normalize a host rule entry (legacy single-pattern or multi-pattern) into an array of patterns
  const normalizeHostPatterns = (entry) => {
    if (!entry || typeof entry !== 'object') return [];
    if (Array.isArray(entry.patterns) && entry.patterns.length > 0) {
      return entry.patterns
        .filter((p) => p && typeof p === 'object' && (p.template || p.regex))
        .slice(0, MAX_PATTERNS_PER_HOST);
    }
    if (entry.template || entry.regex) {
      return [
        {
          template: entry.template || '',
          regex: entry.regex || '',
          updatedAt: entry.updatedAt || 0
        }
      ];
    }
    return [];
  };

  const getRuleForUrl = async (rawUrl) => {
    const host = getHostname(rawUrl);
    if (!host) return null;
    const rules = await getAllRules();
    return rules[host] || null;
  };

  const getRulesForUrl = async (rawUrl) => {
    const host = getHostname(rawUrl);
    if (!host) return [];
    const rules = await getAllRules();
    return normalizeHostPatterns(rules[host]);
  };

  const removeRule = async (host) => {
    const rules = await getAllRules();
    delete rules[host];
    await saveAllRules(rules);
  };

  // Derive a reusable chapter URL pattern from a concrete URL + chapter number
  const derivePattern = (rawUrl, chapter) => {
    const cleanChap = String(chapter || '').trim().replace(',', '.');
    if (!/^\d+(?:\.\d+)?$/.test(cleanChap)) return null;

    let u;
    try {
      u = new URL(rawUrl);
    } catch {
      return null;
    }

    const target = `${u.pathname}${u.search}${u.hash}`;
    const escapedChap = escapeRegex(cleanChap);
    // Match prefix like "/chapter/", "/capitulo/", "/chap-", "?cap=", "/c", etc.
    const match = target.match(
      new RegExp(`([a-zA-Z0-9_-]*[\\/=\\-_#])${escapedChap}(?=$|[\\/?&#_\\-])`)
    );
    if (!match) return null;

    const prefix = match[1];
    // Avoid overly generic single-slash matches like "/100" without a keyword unless no keyword exists
    const template = `${prefix}{chapter}`;
    const regex = `${escapeRegex(prefix)}(\\d+(?:[.,]\\d+)?)(?=$|[\\/?&#_\\-])`;

    return {
      template,
      regex,
      updatedAt: Date.now()
    };
  };

  const learnFromUrl = async (rawUrl, chapter) => {
    const host = getHostname(rawUrl);
    if (!host) return null;
    const derived = derivePattern(rawUrl, chapter);
    if (!derived) return null;

    const rules = await getAllRules();
    const existing = normalizeHostPatterns(rules[host]);
    const deduped = existing.filter((p) => p.template !== derived.template);
    const patterns = [derived, ...deduped].slice(0, MAX_PATTERNS_PER_HOST);

    const entry = {
      patterns,
      template: patterns[0].template,
      regex: patterns[0].regex,
      updatedAt: patterns[0].updatedAt
    };
    rules[host] = entry;
    await saveAllRules(rules);
    return entry;
  };

  const applyRegexPattern = (rawUrl, cleanNew, pattern) => {
    if (!pattern || !pattern.regex) return null;
    try {
      const re = new RegExp(pattern.regex, 'i');
      const m = rawUrl.match(re);
      if (m && m[1]) {
        const fullMatch = m[0];
        const replaced = fullMatch.replace(m[1], cleanNew);
        return rawUrl.replace(fullMatch, replaced);
      }
    } catch {
      // Ignore invalid regex
    }
    return null;
  };

  const applyTemplatePattern = (rawUrl, cleanChap, template) => {
    if (!template) return null;
    const cleanTpl = template.replace('{chapter}', cleanChap);
    try {
      const u = new URL(rawUrl);
      if (cleanTpl.startsWith('?') || cleanTpl.startsWith('&')) {
        const sep = u.search ? '&' : '?';
        return `${u.origin}${u.pathname}${u.search}${sep}${cleanTpl.replace(/^[?&]/, '')}`;
      }
      const basePath = u.pathname.replace(/\/+$/, '');
      const suffix = cleanTpl.replace(/^\/+/, '');
      return `${u.origin}${basePath}/${suffix}`;
    } catch {
      return null;
    }
  };

  // Update a chapter URL to a new chapter number using the learned rule (or fallback)
  const buildChapterUrl = (rawUrl, newChapter, rule = null) => {
    const cleanNew = String(newChapter || '').trim();
    if (!rawUrl || !cleanNew) return rawUrl;

    const patterns = Array.isArray(rule) ? rule : normalizeHostPatterns(rule);
    for (const pattern of patterns) {
      const updated = applyRegexPattern(rawUrl, cleanNew, pattern);
      if (updated) return updated;
    }

    // Generic fallback for common patterns
    const genericPatterns = [
      /((?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[\/=\-_]+)(\d+(?:[.,]\d+)?)(?=$|[\/?&#_\-])/i,
      /([?&](?:chapter|cap|ch|ep|episode)=)(\d+(?:[.,]\d+)?)(?=$|&|#)/i
    ];
    for (const re of genericPatterns) {
      if (re.test(rawUrl)) {
        return rawUrl.replace(re, `$1${cleanNew}`);
      }
    }
    return rawUrl;
  };

  const hasChapterInUrl = (rawUrl) => {
    if (!rawUrl) return false;
    return (
      /(?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[\/=\-_]+\d+(?:[.,]\d+)?/i.test(rawUrl) ||
      /[?&](?:chapter|cap|ch|ep|episode)=\d+/i.test(rawUrl) ||
      /\/c\d+(?:[.,]\d+)?(?:\/|$|\?|#)/i.test(rawUrl)
    );
  };

  // If rawUrl is the series main page (no chapter in URL) and we have a chapter + site rule,
  // build the full chapter URL (e.g. seriesUrl + /chapter/77).
  const ensureChapterUrl = (rawUrl, chapter, rule = null, fallbackChapterUrl = '') => {
    const cleanChap = String(chapter || '').trim();
    if (!rawUrl || !cleanChap) return rawUrl;

    const patterns = Array.isArray(rule) ? rule : normalizeHostPatterns(rule);

    if (hasChapterInUrl(rawUrl)) {
      for (const pattern of patterns) {
        const updated = applyRegexPattern(rawUrl, cleanChap, pattern);
        if (updated) return updated;
      }
      return buildChapterUrl(rawUrl, cleanChap, null);
    }

    if (fallbackChapterUrl && hasChapterInUrl(fallbackChapterUrl)) {
      for (const pattern of patterns) {
        const updated = applyRegexPattern(fallbackChapterUrl, cleanChap, pattern);
        if (updated) return updated;
      }
      return buildChapterUrl(fallbackChapterUrl, cleanChap, null);
    }

    for (const pattern of patterns) {
      if (pattern && pattern.template) {
        const built = applyTemplatePattern(rawUrl, cleanChap, pattern.template);
        if (built) return built;
      }
    }

    return rawUrl;
  };

  globalThis.SiteRules = {
    getAllRules,
    getRuleForUrl,
    getRulesForUrl,
    removeRule,
    learnFromUrl,
    buildChapterUrl,
    hasChapterInUrl,
    ensureChapterUrl,
    getSeriesUrl,
    getSeriesKey,
    findMatchingReading
  };
})();
