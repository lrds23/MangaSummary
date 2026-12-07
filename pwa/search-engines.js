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

  const normalizeTemplate = (rawTemplate) => {
    let t = (rawTemplate || '').trim();
    if (!t) return '';
    if (!t.includes(PLACEHOLDER)) {
      if (t.includes('%s')) {
        t = t.replace(/%s/g, PLACEHOLDER);
      }
      if (/\{[^}]+\}/.test(t)) {
        t = t.replace(/\{[^}]+\}/g, PLACEHOLDER);
      }
    }
    return t;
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

  const registerDiscoveredTemplate = async ({ url = '', name = '', template = '' } = {}) => {
    const normTemplate = normalizeTemplate(template);
    const host = getHostname(url) || getHostname(normTemplate);
    if (!host || !normTemplate) return null;

    const engines = await getEngines();
    const existing = engines.find((e) => e.host === host);
    if (existing && existing.template) return null;

    return upsertEngine({
      id: existing?.id,
      host,
      name: (name || '').trim() || existing?.name || formatHostLabel(host),
      template: normTemplate,
      enabled: existing ? existing.enabled : true
    });
  };

  const buildSearchUrl = (template, term) => {
    const cleanTerm = (term || '').trim();
    const encoded = encodeURIComponent(cleanTerm);
    const norm = normalizeTemplate(template);
    if (!norm) return '';
    if (norm.includes(PLACEHOLDER)) {
      return norm.split(PLACEHOLDER).join(encoded);
    }
    return norm + (norm.includes('?') ? '&q=' : '?q=') + encoded;
  };

  globalThis.SearchEngines = {
    PLACEHOLDER,
    getEngines,
    saveEngines,
    upsertEngine,
    removeEngine,
    toggleEngine,
    normalizeTemplate,
    registerFromReadingUrl,
    registerDiscoveredTemplate,
    buildSearchUrl
  };
})();
