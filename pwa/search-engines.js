(() => {
  const ENGINES_KEY = 'search_engines';
  const TOMBSTONES_KEY = 'search_engine_tombstones';
  const TOMBSTONE_TTL_MS = 180 * 24 * 60 * 60 * 1000;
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

  const pruneTombstoneMap = (rawMap) => {
    const cutoff = Date.now() - TOMBSTONE_TTL_MS;
    const out = {};
    for (const [k, v] of Object.entries(rawMap || {})) {
      if (!v || typeof v !== 'object') continue;
      const deletedAt = Number(v.deletedAt) || 0;
      if (deletedAt > cutoff) {
        out[String(k)] = {
          id: String(v.id || k),
          host: String(v.host || '').replace(/^www\./i, '').toLowerCase(),
          deletedAt,
          updatedAt: Number(v.updatedAt) || deletedAt
        };
      }
    }
    return out;
  };

  const getTombstones = async () => {
    if (isExtension) {
      const res = await chrome.storage.local.get(TOMBSTONES_KEY);
      return pruneTombstoneMap(res[TOMBSTONES_KEY]);
    }
    try {
      const raw = localStorage.getItem(TOMBSTONES_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return pruneTombstoneMap(parsed);
    } catch {
      return {};
    }
  };

  const saveTombstones = async (map) => {
    const pruned = pruneTombstoneMap(map);
    if (isExtension) {
      await chrome.storage.local.set({ [TOMBSTONES_KEY]: pruned });
      return pruned;
    }
    try {
      localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(pruned));
    } catch {
      // Ignore storage errors
    }
    return pruned;
  };

  const findTombstone = (tombstones, id, host) => {
    if (id && tombstones[String(id)]) return tombstones[String(id)];
    const cleanHost = (host || '').replace(/^www\./i, '').toLowerCase();
    if (!cleanHost) return null;
    for (const entry of Object.values(tombstones)) {
      if (entry.host && entry.host === cleanHost) return entry;
    }
    return null;
  };

  const isTombstoned = (engine, tombstones) => {
    if (!engine || typeof engine !== 'object') return false;
    if (Number(engine.deletedAt) > 0) return true;
    const tomb = findTombstone(tombstones, engine.id, engine.host);
    if (!tomb) return false;
    const engUpdated = Number(engine.updatedAt) || 0;
    return tomb.deletedAt >= engUpdated;
  };

  const recordTombstone = async (engineOrId, host = '') => {
    const id = typeof engineOrId === 'object' ? engineOrId?.id : engineOrId;
    const rawHost = typeof engineOrId === 'object' ? engineOrId?.host : host;
    if (!id) return null;
    const tombstones = await getTombstones();
    const now = Date.now();
    tombstones[String(id)] = {
      id: String(id),
      host: String(rawHost || '').replace(/^www\./i, '').toLowerCase(),
      deletedAt: now,
      updatedAt: now
    };
    await saveTombstones(tombstones);
    return tombstones[String(id)];
  };

  const clearTombstone = async (id, host = '') => {
    const tombstones = await getTombstones();
    const cleanHost = String(host || '').replace(/^www\./i, '').toLowerCase();
    let changed = false;
    if (id && tombstones[String(id)]) {
      delete tombstones[String(id)];
      changed = true;
    }
    if (cleanHost) {
      for (const [k, v] of Object.entries(tombstones)) {
        if (v.host === cleanHost) {
          delete tombstones[k];
          changed = true;
        }
      }
    }
    if (changed) await saveTombstones(tombstones);
  };

  const syncTombstones = async (tsById = {}) => {
    const tombstones = await getTombstones();
    for (const [id, ts] of Object.entries(tsById || {})) {
      const deletedAt = Number(ts) || 0;
      if (deletedAt <= 0) continue;
      const prev = tombstones[String(id)];
      if (!prev || deletedAt > prev.deletedAt) {
        tombstones[String(id)] = {
          id: String(id),
          host: prev?.host || '',
          deletedAt,
          updatedAt: deletedAt
        };
      }
    }
    return saveTombstones(tombstones);
  };

  const readRawEngines = async () => {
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

  const getEngines = async () => {
    const [raw, tombstones] = await Promise.all([readRawEngines(), getTombstones()]);
    return raw.filter((e) => e && typeof e === 'object' && !isTombstoned(e, tombstones));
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

  const upsertEngine = async ({ id, name, host, template, enabled = true, updatedAt }) => {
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
      updatedAt: Number(updatedAt) || Date.now()
    };

    if (idx >= 0) {
      engines[idx] = { ...engines[idx], ...record };
    } else {
      engines.unshift(record);
    }

    await clearTombstone(record.id, cleanHost);
    await saveEngines(engines);
    return record;
  };

  const removeEngine = async (id) => {
    const raw = await readRawEngines();
    const target = raw.find((e) => e && e.id === id);
    await recordTombstone(target || id, target?.host || '');
    const next = raw.filter((e) => e && e.id !== id);
    await saveEngines(next);
    return getEngines();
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
    const [engines, tombstones] = await Promise.all([getEngines(), getTombstones()]);
    if (findTombstone(tombstones, null, host)) return null;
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

    const [engines, tombstones] = await Promise.all([getEngines(), getTombstones()]);
    if (findTombstone(tombstones, null, host)) return null;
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
    getTombstones,
    recordTombstone,
    syncTombstones,
    upsertEngine,
    removeEngine,
    toggleEngine,
    normalizeTemplate,
    registerFromReadingUrl,
    registerDiscoveredTemplate,
    buildSearchUrl
  };
})();
