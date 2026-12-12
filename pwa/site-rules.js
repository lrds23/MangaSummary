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
      new RegExp(`([a-zA-Z0-9_-]*[\\/=\\-_#])${escapedChap}([a-zA-Z0-9_-]*)(?=$|[\\/?&#])`)
    );
    if (!match) return null;

    const prefix = match[1];
    const suffix = match[2] || '';
    const template = `${prefix}{chapter}${suffix}`;
    const regex = `${escapeRegex(prefix)}(\\d+(?:[.,]\\d+)?)${escapeRegex(suffix)}(?=$|[\\/?&#_\\-])`;

    return {
      template,
      regex,
      updatedAt: Date.now()
    };
  };

  const normalizeHost = (raw) => {
    let val = String(raw || '').trim().toLowerCase();
    if (!val) return '';
    if (/^https?:\/\//i.test(val)) {
      try {
        val = new URL(val).hostname.toLowerCase();
      } catch {
        return '';
      }
    } else {
      val = val.split(/[/?#]/)[0].split(':')[0];
    }
    val = val.replace(/^www\./i, '').trim();
    if (!val || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(val)) return '';
    return val;
  };

  const isRuleLocked = (entry) => Boolean(entry && (entry.manual === true || entry.locked === true));

  const learnFromUrl = async (rawUrl, chapter) => {
    const host = getHostname(rawUrl);
    if (!host) return null;
    const rules = await getAllRules();
    if (isRuleLocked(rules[host])) return null;

    const derived = derivePattern(rawUrl, chapter);
    if (!derived) return null;

    const existing = normalizeHostPatterns(rules[host]);
    const isTruncatedPrefixOf = (oldTpl, newTpl) =>
      Boolean(oldTpl && newTpl && newTpl !== oldTpl && newTpl.startsWith(oldTpl));
    if (existing.some((p) => isTruncatedPrefixOf(derived.template, p.template))) {
      return rules[host];
    }
    const deduped = existing.filter(
      (p) => p.template !== derived.template && !isTruncatedPrefixOf(p.template, derived.template)
    );
    const patterns = [derived, ...deduped].slice(0, MAX_PATTERNS_PER_HOST);

    const entry = {
      ...(rules[host] && typeof rules[host] === 'object' ? rules[host] : {}),
      patterns,
      template: patterns[0].template,
      regex: patterns[0].regex,
      manual: false,
      locked: false,
      updatedAt: patterns[0].updatedAt
    };
    rules[host] = entry;
    await saveAllRules(rules);
    return entry;
  };

  const saveRule = async (host, ruleData = {}) => {
    const cleanHost = normalizeHost(host);
    if (!cleanHost) return null;

    const rules = await getAllRules();
    const existingEntry = rules[cleanHost] && typeof rules[cleanHost] === 'object' ? rules[cleanHost] : {};
    const now = Date.now();
    const template = String(ruleData.template ?? existingEntry.template ?? '').trim();
    const regex = String(ruleData.regex ?? existingEntry.regex ?? '').trim();
    const existingPatterns = normalizeHostPatterns(existingEntry);
    const primary = template || regex ? [{ template, regex, updatedAt: now }] : [];
    const rest = existingPatterns.filter((p) => p.template !== template || p.regex !== regex);
    const patterns = [...primary, ...rest].slice(0, MAX_PATTERNS_PER_HOST);

    const manual = ruleData.manual !== undefined ? Boolean(ruleData.manual) : true;
    const locked = ruleData.locked !== undefined ? Boolean(ruleData.locked) : manual;

    const entry = {
      patterns,
      template,
      regex,
      basePattern: String(ruleData.basePattern ?? existingEntry.basePattern ?? '').trim(),
      sampleUrl: String(ruleData.sampleUrl ?? existingEntry.sampleUrl ?? '').trim(),
      workType: String(ruleData.workType ?? existingEntry.workType ?? '').trim(),
      manual,
      locked,
      updatedAt: now
    };
    rules[cleanHost] = entry;
    await saveAllRules(rules);
    return entry;
  };

  const unlockRule = async (host) => {
    const cleanHost = normalizeHost(host);
    if (!cleanHost) return null;
    const rules = await getAllRules();
    const existing = rules[cleanHost];
    if (!existing || typeof existing !== 'object') return null;
    const updated = {
      ...existing,
      manual: false,
      locked: false,
      updatedAt: Date.now()
    };
    rules[cleanHost] = updated;
    await saveAllRules(rules);
    return updated;
  };

  const removeRule = async (host) => {
    const cleanHost = normalizeHost(host) || String(host || '').trim().toLowerCase();
    if (!cleanHost) return false;
    const rules = await getAllRules();
    if (!Object.prototype.hasOwnProperty.call(rules, cleanHost)) return false;
    delete rules[cleanHost];
    await saveAllRules(rules);
    return true;
  };

  const isSafeRegex = (pattern) => {
    if (typeof pattern !== 'string' || pattern.length > 300) return false;
    if (!pattern) return true;
    // Reject nested or adjacent quantifiers that can trigger catastrophic backtracking (ReDoS)
    if (/([+*]|\{\d+,?\d*\})\s*([+*]|\{\d+,?\d*\})/.test(pattern)) return false;
    if (/\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,?\d*\})/.test(pattern)) return false;
    try {
      new RegExp(pattern, 'i');
      return true;
    } catch {
      return false;
    }
  };

  const applyRegexPattern = (rawUrl, cleanNew, pattern) => {
    if (!pattern || !pattern.regex || String(rawUrl || '').length > 2048) return null;
    if (!isSafeRegex(pattern.regex)) return null;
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
    saveRule,
    unlockRule,
    removeRule,
    isRuleLocked,
    normalizeHost,
    buildChapterUrl,
    hasChapterInUrl,
    ensureChapterUrl,
    getSeriesUrl,
    isSafeRegex
  };
})();
