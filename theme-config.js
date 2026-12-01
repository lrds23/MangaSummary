(() => {
  const PALETTE_KEY = 'app_palette';
  const MODE_KEY = 'app_mode';
  const ICONS_KEY = 'app_icons';
  const SYNC_PREFS_KEY = 'sync_prefs';
  const APPEARANCE_TS_KEY = 'app_appearance_updated_at';

  const PALETTES = [
    { id: 'default', name: 'Padrão (Roxo)', dark: '#0f1117', light: '#ebeef4', accent: '#7c5cff' },
    { id: 'midnight', name: 'Oceano (Azul)', dark: '#05060a', light: '#e2e8f4', accent: '#3b82f6' },
    { id: 'sepia', name: 'Sépia Leitura', dark: '#1c1610', light: '#efe6d5', accent: '#d97706' },
    { id: 'sakura', name: 'Sakura (Rosa)', dark: '#140d14', light: '#f3e8ee', accent: '#ec4899' }
  ];

  const DEFAULT_ICONS = {
    series: '🏠',
    chapter: '📖',
    edit: '✏️',
    delete: '🗑️',
    search: '🔍'
  };

  const ICON_PRESETS = {
    series: ['🏠', '📘', '🌐', '🔖', '⭐'],
    chapter: ['📖', '📑', '▶️', '⚡', '📄'],
    edit: ['✏️', '📝', '🔧', '⚙️', '🖊️'],
    delete: ['🗑️', '❌', '✖️', '🚫', '🧹'],
    search: ['🔍', '🔎', '🧭', '✨', '🎯']
  };

  const DEFAULT_SYNC_PREFS = {
    syncReadings: true,
    syncSearchEngines: true,
    syncAppearance: true,
    syncRules: true,
    autoSyncOnChange: true,
    syncOnStartup: true
  };

  const isExtension =
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined';

  const storageGet = async (key) => {
    if (isExtension) {
      const res = await chrome.storage.local.get(key);
      return res[key] ?? null;
    }
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const storageSet = async (key, val) => {
    if (isExtension) {
      await chrome.storage.local.set({ [key]: val });
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore storage errors
    }
  };

  const getPalette = async () => {
    const saved = await storageGet(PALETTE_KEY);
    return saved && PALETTES.some((p) => p.id === saved) ? saved : 'default';
  };

  const getMode = async () => {
    const saved = await storageGet(MODE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    const prefersLight =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: light)').matches;
    return prefersLight ? 'light' : 'dark';
  };

  const applyToDom = (palette, mode) => {
    const p = PALETTES.some((x) => x.id === palette) ? palette : 'default';
    const m = mode === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-palette', p);
    document.documentElement.setAttribute('data-mode', m);
    return { palette: p, mode: m };
  };

  const touchAppearanceTimestamp = async (ts = Date.now()) => {
    await storageSet(APPEARANCE_TS_KEY, ts);
    return ts;
  };

  const setPalette = async (paletteId, updateTs = true) => {
    const mode = await getMode();
    const { palette } = applyToDom(paletteId, mode);
    await storageSet(PALETTE_KEY, palette);
    if (updateTs) await touchAppearanceTimestamp();
    return palette;
  };

  const setMode = async (mode, updateTs = true) => {
    const palette = await getPalette();
    const { mode: m } = applyToDom(palette, mode);
    await storageSet(MODE_KEY, m);
    if (updateTs) await touchAppearanceTimestamp();
    return m;
  };

  const getIcons = async () => {
    const saved = await storageGet(ICONS_KEY);
    return { ...DEFAULT_ICONS, ...(saved && typeof saved === 'object' ? saved : {}) };
  };

  const setIcons = async (icons, updateTs = true) => {
    const merged = { ...DEFAULT_ICONS, ...(icons || {}) };
    await storageSet(ICONS_KEY, merged);
    if (updateTs) await touchAppearanceTimestamp();
    return merged;
  };

  const resetIcons = async () => {
    await storageSet(ICONS_KEY, DEFAULT_ICONS);
    await touchAppearanceTimestamp();
    return { ...DEFAULT_ICONS };
  };

  const getAppearanceSnapshot = async () => ({
    palette: await getPalette(),
    mode: await getMode(),
    icons: await getIcons(),
    updatedAt: (await storageGet(APPEARANCE_TS_KEY)) || 0
  });

  const applyAppearanceSnapshot = async (snap) => {
    if (!snap || typeof snap !== 'object') return;
    const p = snap.palette || 'default';
    const m = snap.mode || 'dark';
    applyToDom(p, m);
    await storageSet(PALETTE_KEY, p);
    await storageSet(MODE_KEY, m);
    if (snap.icons) {
      await storageSet(ICONS_KEY, { ...DEFAULT_ICONS, ...snap.icons });
    }
    if (snap.updatedAt) {
      await storageSet(APPEARANCE_TS_KEY, snap.updatedAt);
    }
  };

  const getSyncPrefs = async () => {
    const saved = await storageGet(SYNC_PREFS_KEY);
    return { ...DEFAULT_SYNC_PREFS, ...(saved && typeof saved === 'object' ? saved : {}) };
  };

  const setSyncPrefs = async (prefs) => {
    const merged = { ...DEFAULT_SYNC_PREFS, ...(prefs || {}) };
    await storageSet(SYNC_PREFS_KEY, merged);
    return merged;
  };

  globalThis.AppPreferences = {
    PALETTES,
    DEFAULT_ICONS,
    ICON_PRESETS,
    DEFAULT_SYNC_PREFS,
    getPalette,
    setPalette,
    getMode,
    setMode,
    applyToDom,
    getIcons,
    setIcons,
    resetIcons,
    getAppearanceSnapshot,
    applyAppearanceSnapshot,
    getSyncPrefs,
    setSyncPrefs
  };
})();
