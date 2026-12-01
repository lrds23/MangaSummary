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

  const getRuleForUrl = async (rawUrl) => {
    const host = getHostname(rawUrl);
    if (!host) return null;
    const rules = await getAllRules();
    return rules[host] || null;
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
    rules[host] = derived;
    await saveAllRules(rules);
    return derived;
  };

  // Update a chapter URL to a new chapter number using the learned rule (or fallback)
  const buildChapterUrl = (rawUrl, newChapter, rule = null) => {
    const cleanNew = String(newChapter || '').trim();
    if (!rawUrl || !cleanNew) return rawUrl;

    if (rule && rule.regex) {
      try {
        const re = new RegExp(rule.regex, 'i');
        const m = rawUrl.match(re);
        if (m && m[1]) {
          const fullMatch = m[0];
          const replaced = fullMatch.replace(m[1], cleanNew);
          return rawUrl.replace(fullMatch, replaced);
        }
      } catch {
        // Fallback below
      }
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

  globalThis.SiteRules = {
    getAllRules,
    getRuleForUrl,
    removeRule,
    learnFromUrl,
    buildChapterUrl,
    getSeriesKey,
    findMatchingReading
  };
})();
