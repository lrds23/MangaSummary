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

  const MAX_PATTERNS_PER_HOST = 5;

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
    const match = target.match(
      new RegExp(`([a-zA-Z0-9_-]*[\\/=\\-_#])${escapedChap}(?=$|[\\/?&#_\\-])`)
    );
    if (!match) return null;

    const prefix = match[1];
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

  const buildChapterUrl = (rawUrl, newChapter, rule = null) => {
    const cleanNew = String(newChapter || '').trim();
    if (!rawUrl || !cleanNew) return rawUrl;

    const patterns = Array.isArray(rule) ? rule : normalizeHostPatterns(rule);
    for (const pattern of patterns) {
      const updated = applyRegexPattern(rawUrl, cleanNew, pattern);
      if (updated) return updated;
    }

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

    if (/\/(?:comics|series|manga|manhwa|manhua)\//i.test(rawUrl)) {
      const built = applyTemplatePattern(rawUrl, cleanChap, 'chapter/{chapter}');
      if (built) return built;
    }

    return rawUrl;
  };

  globalThis.SiteRules = {
    getAllRules,
    getRuleForUrl,
    getRulesForUrl,
    learnFromUrl,
    buildChapterUrl,
    hasChapterInUrl,
    ensureChapterUrl,
    getSeriesUrl
  };
})();
