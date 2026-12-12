  const applyModeIcon = (mode) => {
    if (!themeToggleBtn) return;
    const iconEl = themeToggleBtn.querySelector('.menu-ico');
    (iconEl || themeToggleBtn).innerHTML = heroIcon(mode === 'light' ? 'moon' : 'sun', 16);
  };

  const syncModalBodyScrollLock = () => {
    const hasOpenModal = Array.from(
      document.querySelectorAll('.modal-backdrop, .pin-lock-overlay')
    ).some((el) => !el.classList.contains('hidden'));
    document.documentElement.classList.toggle('modal-open', hasOpenModal);
    document.body.classList.toggle('modal-open', hasOpenModal);
  };

  if (typeof MutationObserver !== 'undefined') {
    const modalScrollObserver = new MutationObserver(syncModalBodyScrollLock);
    document.querySelectorAll('.modal-backdrop, .pin-lock-overlay').forEach((el) => {
      modalScrollObserver.observe(el, { attributes: true, attributeFilter: ['class'] });
    });
  }
  syncModalBodyScrollLock();

  const closeHeaderMenu = () => {
    if (!headerMenuDropdown || !headerMenuBtn) return;
    headerMenuDropdown.classList.add('hidden');
    headerMenuBtn.setAttribute('aria-expanded', 'false');
  };

  if (headerMenuBtn && headerMenuDropdown) {
    headerMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = headerMenuDropdown.classList.contains('hidden');
      headerMenuDropdown.classList.toggle('hidden', !willOpen);
      headerMenuBtn.setAttribute('aria-expanded', String(willOpen));
    });

    headerMenuDropdown.addEventListener('click', (e) => {
      if (e.target.closest('.header-menu-item')) {
        closeHeaderMenu();
      }
    });

    document.addEventListener('click', (e) => {
      if (!headerMenuDropdown.classList.contains('hidden') && !e.target.closest('.header-menu-wrap')) {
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
    }
  };

  const pushAppearanceIfEnabled = () => {
    if (!globalThis.AppPreferences || !window.SupabaseSync?.pushAppearance) return;
    syncCloudAction(async () => {
      const snap = await globalThis.AppPreferences.getAppearanceSnapshot();
      await window.SupabaseSync.pushAppearance(snap);
    }, 'pwa:pushAppearance', 'appearance');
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

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (installPwaBtn) installPwaBtn.classList.remove('hidden');
  });

  if (installPwaBtn) {
    installPwaBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installPwaBtn.classList.add('hidden');
    });
  }

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (installPwaBtn) installPwaBtn.classList.add('hidden');
    showToast('App instalado com sucesso!');
  });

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

  const normalizeSearch = (str) => {
    if (globalThis.ReadingExtras?.normalizeSearchText) {
      return globalThis.ReadingExtras.normalizeSearchText(str);
    }
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  };

  const ALLOWED_ALT_TITLE_SOURCES = new Set([
    'site',
    'anilist',
    'mangadex',
    'jikan',
    'mangaupdates',
    'kitsu',
    'metron',
    'manual'
  ]);

  const normalizeAltTitlesList = (list, fallbackSource = 'manual') => {
    if (globalThis.ReadingExtras?.normalizeAltTitles) {
      return globalThis.ReadingExtras.normalizeAltTitles(list, fallbackSource);
    }
    if (!Array.isArray(list)) return [];
    const safeFallback = ALLOWED_ALT_TITLE_SOURCES.has(fallbackSource) ? fallbackSource : 'manual';
    const seen = new Map();
    const result = [];
    for (const item of list) {
      if (!item) continue;
      const title = String(typeof item === 'string' ? item : item.title || '').trim();
      if (!title) continue;
      const rawSource = typeof item === 'object' ? String(item.source || '').trim().toLowerCase() : '';
      const source = ALLOWED_ALT_TITLE_SOURCES.has(rawSource) ? rawSource : safeFallback;
      const lang = typeof item === 'object' && item.lang != null ? String(item.lang).trim() : '';
      const key = title.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, result.length);
        result.push(lang ? { title, source, lang } : { title, source });
      } else if (lang) {
        const existing = result[seen.get(key)];
        if (existing && !existing.lang) existing.lang = lang;
      }
    }
    return result;
  };

  const mergeAltTitlesList = (...lists) => {
    if (globalThis.ReadingExtras?.mergeAltTitles) {
      return globalThis.ReadingExtras.mergeAltTitles(...lists);
    }
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeAltTitlesList(combined);
  };

  const normalizeRelationsList = (raw) => {
    if (globalThis.ReadingExtras?.normalizeRelations) {
      return globalThis.ReadingExtras.normalizeRelations(raw);
    }
    if (!Array.isArray(raw)) return [];
    const seen = new Map();
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const rt = String(entry.relation_type || entry.relationType || entry.type || '').trim().toLowerCase();
      if (rt !== 'sequel' && rt !== 'prequel') continue;
      const title = String(entry.title || '').trim();
      if (!title) continue;
      const key = `${rt}|${normalizeText(title) || title.toLowerCase()}`;
      if (!seen.has(key)) {
        const clean = { relation_type: rt, title };
        if (entry.source) clean.source = String(entry.source).trim().toLowerCase();
        if (entry.external_id) clean.external_id = String(entry.external_id).trim();
        if (entry.url) clean.url = String(entry.url).trim();
        seen.set(key, clean);
      }
    }
    return Array.from(seen.values());
  };

  const mergeRelationsList = (...lists) => {
    if (globalThis.ReadingExtras?.mergeRelations) {
      return globalThis.ReadingExtras.mergeRelations(...lists);
    }
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeRelationsList(combined);
  };

  const enableHorizontalDragScroll = (el) => {
    if (!el) return;
    el.addEventListener(
      'wheel',
      (e) => {
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta !== 0) {
          e.preventDefault();
          el.scrollLeft += delta;
        }
      },
      { passive: false }
    );

    let isDragging = false;
    let dragStartX = 0;
    let dragStartScrollLeft = 0;
    let didDrag = false;

    const onMouseMove = (e) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartX;
      if (Math.abs(dx) > 4) didDrag = true;
      el.scrollLeft = dragStartScrollLeft - dx;
    };

    const onMouseUp = () => {
      if (!isDragging) return;
      isDragging = false;
      el.classList.remove('dragging');
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDragging = true;
      didDrag = false;
      dragStartX = e.clientX;
      dragStartScrollLeft = el.scrollLeft;
      el.classList.add('dragging');
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });

    el.addEventListener(
      'click',
      (e) => {
        if (didDrag) {
          e.preventDefault();
          e.stopPropagation();
          didDrag = false;
        }
      },
      true
    );
  };

  const escapeHtml = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const getSafeHttpUrl = (rawUrl) => {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
    } catch {
      return '';
    }
  };

  const safeOpenUrl = (rawUrl) => {
    const safeUrl = getSafeHttpUrl(rawUrl);
    if (!safeUrl) return null;
    return window.open(safeUrl, '_blank', 'noopener,noreferrer');
  };

  const generateId = () =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

  const loadReadings = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      readings = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(readings)) readings = [];
      readings = readings.map((r) =>
        r && typeof r === 'object'
          ? {
              ...r,
              altTitles: normalizeAltTitlesList(r.altTitles),
              relations: normalizeRelationsList(r.relations)
            }
          : r
      );
    } catch {
      readings = [];
    }
    totalCount.textContent = String(readings.length);
    if (navListCount) navListCount.textContent = String(readings.length);
  };

  const saveReadings = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(readings));
    totalCount.textContent = String(readings.length);
    if (navListCount) navListCount.textContent = String(readings.length);
  };

  // Cover Cache & Strategy Helpers
