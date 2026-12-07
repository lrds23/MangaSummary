(() => {
  const ENGINES_KEY = 'search_engines';
  const PLACEHOLDER = '%termo-da-busca%';

  const isExtension =
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined';

  const KNOWN_SEARCH_TEMPLATES = {
    'mangadex.org': `https://mangadex.org/search?q=${PLACEHOLDER}`,
    'asurascans.com': `https://asurascans.com/browse/comics?search=${PLACEHOLDER}`,
    'asuracomic.net': `https://asuracomic.net/series?name=${PLACEHOLDER}`,
    'webtoons.com': `https://www.webtoons.com/en/search?keyword=${PLACEHOLDER}`,
    'comick.io': `https://comick.io/search?q=${PLACEHOLDER}`,
    'bato.to': `https://bato.to/search?word=${PLACEHOLDER}`,
    'tapas.io': `https://tapas.io/search?q=${PLACEHOLDER}`,
    'mangaplus.shueisha.co.jp': `https://mangaplus.shueisha.co.jp/search_result?keyword=${PLACEHOLDER}`
  };

  const getHostname = (rawUrl) => {
    try {
      return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      return '';
    }
  };

  const formatHostLabel = (host) => {
    const base = (host || '').split('.')[0] || host;
    return base ? base.charAt(0).toUpperCase() + base.slice(1) : '';
  };

  const getEngines = async () => {
    if (isExtension) {
      const res = await chrome.storage.local.get(ENGINES_KEY);
      return Array.isArray(res[ENGINES_KEY]) ? res[ENGINES_KEY] : [];
    }
    try {
      const raw = localStorage.getItem(ENGINES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveEngines = async (engines) => {
    if (isExtension) {
      await chrome.storage.local.set({ [ENGINES_KEY]: engines });
      return;
    }
    try {
      localStorage.setItem(ENGINES_KEY, JSON.stringify(engines));
    } catch {
      // Ignore storage errors
    }
  };

  // Normalize user-entered template: ensure %termo-da-busca% is used
  const normalizeTemplate = (rawTemplate) => {
    let t = (rawTemplate || '').trim();
    if (!t) return '';
    if (t.includes('%s') && !t.includes(PLACEHOLDER)) {
      t = t.replace(/%s/g, PLACEHOLDER);
    }
    if (/\{[^}]+\}/.test(t) && !t.includes(PLACEHOLDER)) {
      t = t.replace(/\{[^}]+\}/g, PLACEHOLDER);
    }
    return t;
  };

  const canonicalizeTemplate = (tmpl) => {
    try {
      const u = new URL(tmpl);
      const path = u.pathname.replace(/\/+$/, '');
      return `${u.origin.toLowerCase()}${path}${u.search}${u.hash}`;
    } catch {
      return String(tmpl || '').trim().replace(/\/+$/, '');
    }
  };

  // Detect a search URL pattern from an actual browser search URL
  const detectSearchTemplateFromUrl = (rawUrl) => {
    let u;
    try {
      u = new URL(rawUrl);
    } catch {
      return '';
    }

    const searchParamNames = ['search', 'q', 's', 'query', 'keyword', 'keywords', 'name', 'title', 'word', 'term', 'texto'];
    for (const key of searchParamNames) {
      if (u.searchParams.has(key)) {
        const val = u.searchParams.get(key);
        if (val && val.trim().length > 0) {
          const clone = new URL(u.toString());
          clone.searchParams.set(key, '__SEARCH_PLACEHOLDER__');
          return clone.toString().replace('__SEARCH_PLACEHOLDER__', PLACEHOLDER);
        }
      }
    }

    // Path-based search: /search/<term> or /buscar/<term>
    const pathMatch = u.pathname.match(/(\/(?:search|buscar|pesquisar)\/)([^/?#]+)/i);
    if (pathMatch && pathMatch[2]) {
      const clone = new URL(u.toString());
      clone.pathname = u.pathname.replace(pathMatch[0], `${pathMatch[1]}__SEARCH_PLACEHOLDER__`);
      return clone.toString().replace('__SEARCH_PLACEHOLDER__', PLACEHOLDER);
    }

    return '';
  };

  const upsertEngine = async ({ id, name, host, template, enabled = true }) => {
    const engines = await getEngines();
    const normTemplate = normalizeTemplate(template);
    const derivedHost = host || getHostname(normTemplate);
    const cleanHost = (derivedHost || '').replace(/^www\./i, '').toLowerCase();
    const cleanName = (name || '').trim() || formatHostLabel(cleanHost) || 'Site';

    const idx = engines.findIndex(
      (e) => (id && e.id === id) || (cleanHost && e.host === cleanHost)
    );

    const record = {
      id: (idx >= 0 ? engines[idx].id : id) || 'eng_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: cleanName,
      host: cleanHost,
      template: normTemplate,
      enabled: typeof enabled === 'boolean' ? enabled : true,
      updatedAt: Date.now()
    };

    if (idx >= 0) {
      engines[idx] = { ...engines[idx], ...record };
    } else {
      engines.unshift(record);
    }

    await saveEngines(engines);
    return record;
  };

  const removeEngine = async (id) => {
    const engines = await getEngines();
    const next = engines.filter((e) => e.id !== id);
    await saveEngines(next);
    return next;
  };

  const toggleEngine = async (id, enabled) => {
    const engines = await getEngines();
    const target = engines.find((e) => e.id === id);
    if (target) {
      target.enabled = Boolean(enabled);
      target.updatedAt = Date.now();
      await saveEngines(engines);
    }
    return engines;
  };

  // Auto-capture search template from a visited URL (only if host is known/saved or has a search query)
  const captureFromUrl = async (rawUrl, knownHosts = []) => {
    const host = getHostname(rawUrl);
    if (!host) return null;

    const detected = detectSearchTemplateFromUrl(rawUrl);
    const knownDefault = KNOWN_SEARCH_TEMPLATES[host] || '';
    const template = detected || (knownHosts.includes(host) ? knownDefault : '');
    if (!template) return null;

    const engines = await getEngines();
    const existing = engines.find((e) => e.host === host);
    // Do not overwrite a manually edited template unless we actually detected a live search URL
    if (existing && existing.template && !detected) {
      return existing;
    }

    return upsertEngine({
      host,
      name: existing?.name || formatHostLabel(host),
      template,
      enabled: existing ? existing.enabled : true
    });
  };

  // Ensure a reading's domain is registered (using known template if available)
  const registerFromReadingUrl = async (rawUrl) => {
    const host = getHostname(rawUrl);
    if (!host) return null;
    const engines = await getEngines();
    if (engines.some((e) => e.host === host)) return null;

    const known = KNOWN_SEARCH_TEMPLATES[host];
    if (!known) return null;

    return upsertEngine({
      host,
      name: formatHostLabel(host),
      template: known,
      enabled: true
    });
  };

  const registerDiscoveredTemplate = async ({ url, name, template } = {}) => {
    const normTemplate = normalizeTemplate(template);
    if (!normTemplate || !/^https?:\/\//i.test(normTemplate) || !normTemplate.includes(PLACEHOLDER)) {
      return { engine: null, created: false };
    }
    const cleanHost = getHostname(normTemplate || url);
    if (!cleanHost) return { engine: null, created: false };

    const canonTarget = canonicalizeTemplate(normTemplate);
    const engines = await getEngines();
    const existing = engines.find(
      (e) =>
        (e.host && e.host === cleanHost) ||
        (e.template && canonicalizeTemplate(normalizeTemplate(e.template)) === canonTarget)
    );
    if (existing) {
      return { engine: existing, created: false };
    }

    const record = await upsertEngine({
      host: cleanHost,
      name: (name || '').trim() || formatHostLabel(cleanHost),
      template: normTemplate,
      enabled: true
    });
    return { engine: record, created: true };
  };

  const buildSearchUrl = (template, term) => {
    const cleanTerm = (term || '').trim();
    const encoded = encodeURIComponent(cleanTerm);
    const norm = normalizeTemplate(template);
    if (!norm) return '';
    if (norm.includes(PLACEHOLDER)) {
      return norm.split(PLACEHOLDER).join(encoded);
    }
    // Fallback: append query param if user forgot placeholder
    return norm + (norm.includes('?') ? '&q=' : '?q=') + encoded;
  };

  globalThis.SearchEngines = {
    PLACEHOLDER,
    getEngines,
    saveEngines,
    upsertEngine,
    removeEngine,
    toggleEngine,
    detectSearchTemplateFromUrl,
    captureFromUrl,
    registerFromReadingUrl,
    registerDiscoveredTemplate,
    buildSearchUrl
  };
})();
