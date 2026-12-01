(() => {
  const THEME_KEY = 'app_theme';
  const ICONS_KEY = 'app_icons';
  const SYNC_PREFS_KEY = 'sync_prefs';

  const THEMES = [
    { id: 'dark', name: 'Escuro Padrão', preview: '#0f1117', accent: '#7c5cff' },
    { id: 'light', name: 'Claro Suave', preview: '#ebeef4', accent: '#6842ff' },
    { id: 'midnight', name: 'Meia-Noite', preview: '#07090f', accent: '#3b82f6' },
    { id: 'sepia', name: 'Sépia Leitura', preview: '#efe6d5', accent: '#b45309' },
    { id: 'sakura', name: 'Sakura Mangá', preview: '#1a1118', accent: '#ec4899' }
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

  const getTheme = async () => {
    const saved = await storageGet(THEME_KEY);
    if (saved && THEMES.some((t) => t.id === saved)) return saved;
    const prefersLight =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: light)').matches;
    return prefersLight ? 'light' : 'dark';
  };

  const setTheme = async (themeId) => {
    const valid = THEMES.some((t) => t.id === themeId) ? themeId : 'dark';
    document.documentElement.setAttribute('data-theme', valid);
    await storageSet(THEME_KEY, valid);
    return valid;
  };

  const getIcons = async () => {
    const saved = await storageGet(ICONS_KEY);
    return { ...DEFAULT_ICONS, ...(saved && typeof saved === 'object' ? saved : {}) };
  };

  const setIcons = async (icons) => {
    const merged = { ...DEFAULT_ICONS, ...(icons || {}) };
    await storageSet(ICONS_KEY, merged);
    return merged;
  };

  const resetIcons = async () => {
    await storageSet(ICONS_KEY, DEFAULT_ICONS);
    return { ...DEFAULT_ICONS };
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
    THEMES,
    DEFAULT_ICONS,
    ICON_PRESETS,
    DEFAULT_SYNC_PREFS,
    getTheme,
    setTheme,
    getIcons,
    setIcons,
    resetIcons,
    getSyncPrefs,
    setSyncPrefs
  };
})();
