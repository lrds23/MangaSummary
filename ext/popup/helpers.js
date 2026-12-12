const applyIconsToStaticUI = () => {};

const applyModeIcon = (mode) => {
  if (!themeToggleBtn) return;
  const ico = themeToggleBtn.querySelector('.menu-ico');
  const iconSvg = heroIcon(mode === 'light' ? 'moon' : 'sun', ico ? 15 : 16);
  if (ico) {
    ico.innerHTML = iconSvg;
  } else {
    themeToggleBtn.innerHTML = iconSvg;
  }
};

// Header Hamburger Menu
const closeHeaderMenu = () => {
  if (!headerMenuDropdown || !headerMenuBtn) return;
  headerMenuDropdown.classList.add('hidden');
  headerMenuBtn.setAttribute('aria-expanded', 'false');
};

const toggleHeaderMenu = () => {
  if (!headerMenuDropdown || !headerMenuBtn) return;
  const isHidden = headerMenuDropdown.classList.toggle('hidden');
  headerMenuBtn.setAttribute('aria-expanded', String(!isHidden));
};

if (headerMenuBtn && headerMenuDropdown) {
  headerMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleHeaderMenu();
  });

  headerMenuDropdown.addEventListener('click', (e) => {
    if (e.target.closest('.header-menu-item')) {
      closeHeaderMenu();
    }
  });

  document.addEventListener('click', (e) => {
    if (
      !headerMenuDropdown.classList.contains('hidden') &&
      !headerMenuDropdown.contains(e.target) &&
      !headerMenuBtn.contains(e.target)
    ) {
      closeHeaderMenu();
    }
  });
}

const initTheme = async () => {
  if (globalThis.AppPreferences) {
    const palette = await globalThis.AppPreferences.getPalette();
    const mode = await globalThis.AppPreferences.getMode();
    globalThis.AppPreferences.applyToDom(palette, mode);
    applyModeIcon(mode);
    appIcons = await globalThis.AppPreferences.getIcons();
    syncPrefs = await globalThis.AppPreferences.getSyncPrefs();
    applyIconsToStaticUI();
  }
};

const pushAppearanceIfEnabled = async () => {
  if (await isFileCloudDestination()) return;
  if (!globalThis.AppPreferences || !window.SupabaseSync?.pushAppearance) return;
  syncCloudAction(async () => {
    const snap = await globalThis.AppPreferences.getAppearanceSnapshot();
    await window.SupabaseSync.pushAppearance(snap);
  }, 'popup:pushAppearance', 'appearance');
};

if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', async () => {
    const currentMode = document.documentElement.getAttribute('data-mode') === 'light' ? 'light' : 'dark';
    const nextMode = currentMode === 'light' ? 'dark' : 'light';
    if (globalThis.AppPreferences) {
      await globalThis.AppPreferences.setMode(nextMode);
    } else {
      document.documentElement.setAttribute('data-mode', nextMode);
    }
    applyModeIcon(nextMode);
    pushAppearanceIfEnabled();
  });
}

const showToast = (msg, undoCallback = null) => {
  toastText.textContent = msg;
  if (undoCallback) {
    toastUndoBtn.classList.remove('hidden');
    toastUndoBtn.onclick = () => {
      clearTimeout(toastTimer);
      toastEl.classList.add('hidden');
      undoCallback();
    };
  } else {
    toastUndoBtn.classList.add('hidden');
    toastUndoBtn.onclick = null;
  }
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
    toastUndoBtn.classList.add('hidden');
    toastUndoBtn.onclick = null;
  }, undoCallback ? 4500 : 2400);
};

const normalizeText = (str) =>
  (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const normalizeSearch = (str) =>
  globalThis.ReadingExtras?.normalizeSearchText
    ? globalThis.ReadingExtras.normalizeSearchText(str)
    : String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

const normalizeAltTitles = (raw) => {
  if (globalThis.ReadingExtras?.normalizeAltTitles) {
    return globalThis.ReadingExtras.normalizeAltTitles(raw);
  }
  if (!Array.isArray(raw)) return [];
  const allowed = new Set(['site', 'anilist', 'mangadex', 'jikan', 'mangaupdates', 'kitsu', 'metron', 'manual']);
  const map = new Map();
  for (const entry of raw) {
    if (!entry) continue;
    const t = String(typeof entry === 'string' ? entry : entry.title || '').trim();
    if (!t) continue;
    const key = t.toLowerCase();
    const rawSrc = typeof entry === 'object' ? String(entry.source || '').trim().toLowerCase() : 'manual';
    const source = allowed.has(rawSrc) ? rawSrc : 'manual';
    const lang = typeof entry === 'object' && entry.lang ? String(entry.lang).trim() : '';
    const existing = map.get(key);
    if (!existing) {
      map.set(key, lang ? { title: t, source, lang } : { title: t, source });
    } else if (!existing.lang && lang) {
      existing.lang = lang;
    }
  }
  return Array.from(map.values());
};

const mergeAltTitles = (...lists) => {
  if (globalThis.ReadingExtras?.mergeAltTitles) {
    return globalThis.ReadingExtras.mergeAltTitles(...lists);
  }
  const combined = [];
  for (const list of lists) {
    if (Array.isArray(list)) combined.push(...list);
  }
  return normalizeAltTitles(combined);
};

const getWorkStatusCategoryFallback = (raw) => {
  const s = normalizeSearch(raw);
  if (!s) return '';
  if (s.includes('hiat') || s.includes('parad') || s.includes('paus') || s.includes('stall')) return 'hiatus';
  if (s.includes('going') || s.includes('andamento') || s.includes('lancamento') || s.includes('releasing') || s.includes('publish')) {
    return 'ongoing';
  }
  if (s.includes('complet') || s.includes('finish') || s.includes('finaliz') || s.includes('conclu')) {
    return 'completed';
  }
  if (s.includes('drop') || s.includes('abandon')) return 'dropped';
  if (s.includes('axed') || s.includes('cancel') || s.includes('machad')) return 'axed';
  return '';
};

const getWorkStatusCategorySafe = (raw) => {
  return globalThis.ReadingExtras?.getWorkStatusCategory
    ? globalThis.ReadingExtras.getWorkStatusCategory(raw)
    : getWorkStatusCategoryFallback(raw);
};

const isCompletedAndFullyRead = (item) => {
  if (!item) return false;
  const wsCat = getWorkStatusCategorySafe(item.siteStatus || item.work_status);
  if (wsCat !== 'completed') return false;
  const cur = parseFloat(String(item.chapter ?? item.current_chapter ?? '').replace(',', '.'));
  const total = parseFloat(String(item.latestChapter ?? item.total_chapters ?? '').replace(',', '.'));
  return Number.isFinite(total) && total > 0 && Number.isFinite(cur) && cur >= total;
};

const normalizeRelations = (raw) => {
  if (globalThis.ReadingExtras?.normalizeRelations) {
    return globalThis.ReadingExtras.normalizeRelations(raw);
  }
  if (!Array.isArray(raw)) return [];
  const allowedTypes = new Set(['sequel', 'prequel']);
  const map = new Map();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rawType = String(entry.relation_type || entry.relationType || entry.type || '')
      .trim()
      .toLowerCase();
    const relationType = allowedTypes.has(rawType) ? rawType : '';
    const title = String(entry.title || '').replace(/\s+/g, ' ').trim();
    if (!relationType || !title) continue;
    const url = String(entry.url || '').trim();
    const source = entry.source ? String(entry.source).trim().toLowerCase() : '';
    const key = `${relationType}|${title.toLowerCase()}`;
    const existing = map.get(key);
    if (!existing) {
      const next = { relation_type: relationType, title };
      if (source) next.source = source;
      if (url) next.url = url;
      map.set(key, next);
    } else {
      if (!existing.url && url) existing.url = url;
      if (!existing.source && source) existing.source = source;
    }
  }
  return Array.from(map.values());
};

const mergeRelations = (...lists) => {
  if (globalThis.ReadingExtras?.mergeRelations) {
    return globalThis.ReadingExtras.mergeRelations(...lists);
  }
  const combined = [];
  for (const list of lists) {
    if (Array.isArray(list)) combined.push(...list);
  }
  return normalizeRelations(combined);
};

const parseTags = (str) =>
  Array.from(
    new Set(
      String(str || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    )
  );


const isNonReadingPage = (rawUrl) => {
  try {
    const u = new URL(rawUrl);
    if (!/^https?:$/i.test(u.protocol)) return true;
    const path = u.pathname.replace(/\/+$/, '') || '/';
    const hasHashRoute = /^#\/.+/.test(u.hash || '');
    const hasQuery = Boolean(u.search && u.search.length > 1);
    if (path === '/' && !hasQuery && !hasHashRoute) return true;
    if (
      /^\/(?:home|index(?:\.html?)?|latest|popular|trending|updates|comics|series|manga|manhwa|manhua|webtoons?|genres?|tags?|search|login|register|signup|account|profile|bookmarks?|library|history|about|contact|dmca|privacy|terms)$/i.test(
        path
      ) &&
      !hasQuery
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
};

const generateId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

const isSafeHttpUrl = (raw) => {
  try {
    const u = new URL(String(raw || '').trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};


const setBanner = (type, text, showSaveAsNew = false) => {
  if (!text) {
    extractBanner.classList.add('hidden');
    return;
  }
  extractBanner.className = `banner banner-${type}`;
  extractBannerText.textContent = text;
  saveAsNewBtn.classList.toggle('hidden', !showSaveAsNew);
  extractBanner.classList.remove('hidden');
};

// Storage
const loadReadings = async () => {
  const res = await chrome.storage.local.get(STORAGE_KEY);
  readings = Array.isArray(res[STORAGE_KEY]) ? res[STORAGE_KEY] : [];
  listCountBadge.textContent = String(readings.length);
  if (globalThis.SiteRules) {
    siteRulesCache = await globalThis.SiteRules.getAllRules();
  }
};

const saveReadings = async () => {
  await chrome.storage.local.set({ [STORAGE_KEY]: readings });
  listCountBadge.textContent = String(readings.length);
};


// Tabs
const switchTab = (tabName) => {
  if (tabName !== 'settings') {
    lastActiveTab = tabName;
  }
  tabBtns.forEach((btn) => {
    const isTarget = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isTarget);
    btn.setAttribute('aria-selected', String(isTarget));
  });
  tabPanels.forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });
  if (tabName === 'list') {
    renderList({ skipIfUnchanged: true });
  } else if (tabName === 'sites') {
    renderEngines();
  }
};

tabBtns.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});


