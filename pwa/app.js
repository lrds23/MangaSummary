(() => {
  const STORAGE_KEY = 'readings';
  let readings = [];
  let appIcons = { series: '🏠', chapter: '📖', edit: '✏️', delete: '🗑️', search: '🔍' };
  let syncPrefs = {
    syncReadings: true,
    syncSearchEngines: true,
    syncAppearance: true,
    syncRules: true,
    autoSyncOnChange: true,
    syncOnStartup: true
  };
  let lastActiveTab = 'list';
  let filterFavOnly = false;
  let filterTodayOnly = false;
  let filterStalledOnly = false;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  const totalCount = $('totalCount');
  const installPwaBtn = $('installPwaBtn');
  const offlineQueueBtn = $('offlineQueueBtn');
  const lockNowBtn = $('lockNowBtn');
  const addNewBtn = $('addNewBtn');
  const globalHistoryBtn = $('globalHistoryBtn');
  const themeToggleBtn = $('themeToggleBtn');
  const settingsBtn = $('settingsBtn');
  const headerMenuBtn = $('headerMenuBtn');
  const headerMenuDropdown = $('headerMenuDropdown');
  const statusChips = document.querySelectorAll('#statusChips .chip[data-status]');
  const filterFavChip = $('filterFavChip');
  const filterTodayChip = $('filterTodayChip');
  const filterStalledChip = $('filterStalledChip');
  const toggleStatsBtn = $('toggleStatsBtn');
  const statsPanel = $('statsPanel');

  const syncDot = $('syncDot');
  const syncStatusText = $('syncStatusText');
  const googleLoginBtn = $('googleLoginBtn');
  const syncNowBtn = $('syncNowBtn');
  const logoutBtn = $('logoutBtn');

  const searchInput = $('searchInput');
  const filterType = $('filterType');
  const filterStatus = $('filterStatus');
  const filterTag = $('filterTag');
  const sortBy = $('sortBy');
  const listContainer = $('listContainer');
  const emptyState = $('emptyState');

  const exportJsonBtn = $('exportJsonBtn');
  const exportCsvBtn = $('exportCsvBtn');
  const exportMdBtn = $('exportMdBtn');
  const printPdfBtn = $('printPdfBtn');
  const importJsonBtn = $('importJsonBtn');
  const importFileInput = $('importFileInput');
  const importMalBtn = $('importMalBtn');
  const aniListUserInput = $('aniListUserInput');
  const importAniListBtn = $('importAniListBtn');

  // History Modal Elements
  const historyModal = $('historyModal');
  const historyModalTitle = $('historyModalTitle');
  const closeHistoryModalBtn = $('closeHistoryModalBtn');
  const historyList = $('historyList');

  // Tabs & Search Engines Elements
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  const enginesCountBadge = $('enginesCountBadge');
  const multiSearchForm = $('multiSearchForm');
  const multiSearchInput = $('multiSearchInput');
  const searchHistoryBar = $('searchHistoryBar');
  const searchHistoryChips = $('searchHistoryChips');
  const clearSearchHistoryBtn = $('clearSearchHistoryBtn');
  const searchResultsHeader = $('searchResultsHeader');
  const searchResultsCount = $('searchResultsCount');
  const openAllResultsBtn = $('openAllResultsBtn');
  const searchResultsList = $('searchResultsList');
  const searchPromptEmpty = $('searchPromptEmpty');
  const addEngineBtn = $('addEngineBtn');
  const enginesList = $('enginesList');
  const enginesEmptyState = $('enginesEmptyState');
  const engineModal = $('engineModal');
  const engineModalTitle = $('engineModalTitle');
  const closeEngineModalBtn = $('closeEngineModalBtn');
  const engineForm = $('engineForm');
  const engineIdInput = $('engineIdInput');
  const engineNameInput = $('engineNameInput');
  const engineTemplateInput = $('engineTemplateInput');
  const insertPlaceholderBtn = $('insertPlaceholderBtn');
  const cancelEngineBtn = $('cancelEngineBtn');
  const saveEngineBtn = $('saveEngineBtn');
  let lastGeneratedUrls = [];

  // Edit Modal Elements
  const editModal = $('editModal');
  const editModalTitle = $('editModalTitle');
  const closeEditModalBtn = $('closeEditModalBtn');
  const cancelEditBtn = $('cancelEditBtn');
  const readingForm = $('readingForm');
  const entryIdInput = $('entryId');
  const titleInput = $('titleInput');
  const chapterInput = $('chapterInput');
  const typeInput = $('typeInput');
  const urlInput = $('urlInput');
  const publisherInput = $('publisherInput');
  const statusInput = $('statusInput');
  const authorInput = $('authorInput');
  const genresInput = $('genresInput');
  const tagsInput = $('tagsInput');
  const releaseDayInput = $('releaseDayInput');
  const altUrlsList = $('altUrlsList');
  const addAltUrlBtn = $('addAltUrlBtn');
  const relatedSection = $('relatedSection');
  const relatedChipsList = $('relatedChipsList');
  const relatedSelect = $('relatedSelect');
  const linkRelatedBtn = $('linkRelatedBtn');
  const coverUrlInput = $('coverUrlInput');
  const ratingPicker = $('ratingPicker');
  const notesInput = $('notesInput');
  let currentEditRating = 0;

  // Settings Page Elements
  const closeSettingsBtn = $('closeSettingsBtn');
  const settingsForm = $('settingsForm');
  const supabaseUrlInput = $('supabaseUrlInput');
  const supabaseKeyInput = $('supabaseKeyInput');
  const redirectUrlInput = $('redirectUrlInput');
  const copyRedirectBtn = $('copyRedirectBtn');
  const subtabBtns = document.querySelectorAll('.subtab-btn');
  const subtabPanels = document.querySelectorAll('.subtab-panel');
  const themesGrid = $('themesGrid');
  const iconsConfigList = $('iconsConfigList');
  const resetIconsBtn = $('resetIconsBtn');
  const prefSyncReadings = $('prefSyncReadings');
  const prefSyncSearchEngines = $('prefSyncSearchEngines');
  const prefSyncAppearance = $('prefSyncAppearance');
  const prefSyncRules = $('prefSyncRules');
  const prefAutoSyncChange = $('prefAutoSyncChange');
  const prefSyncStartup = $('prefSyncStartup');
  const syncAllNowBtn = $('syncAllNowBtn');
  const backupsCount = $('backupsCount');
  const autoBackupsList = $('autoBackupsList');
  const scanDuplicatesBtn = $('scanDuplicatesBtn');
  const duplicatesList = $('duplicatesList');

  // Security (PIN) & Integrity Elements
  const pinLockOverlay = $('pinLockOverlay');
  const pinUnlockInput = $('pinUnlockInput');
  const pinUnlockBtn = $('pinUnlockBtn');
  const pinUnlockError = $('pinUnlockError');
  const pinForgotBtn = $('pinForgotBtn');
  const pinStatusLabel = $('pinStatusLabel');
  const pinSetupInput = $('pinSetupInput');
  const savePinBtn = $('savePinBtn');
  const removePinBtn = $('removePinBtn');
  const runIntegrityCheckBtn = $('runIntegrityCheckBtn');
  const integrityReportBox = $('integrityReportBox');

  const toastEl = $('toast');
  const toastText = $('toastText');
  const toastUndoBtn = $('toastUndoBtn');
  let pendingUndoDelete = null;
  let deferredInstallPrompt = null;

  const applyModeIcon = (mode) => {
    if (!themeToggleBtn) return;
    const iconEl = themeToggleBtn.querySelector('.menu-ico');
    (iconEl || themeToggleBtn).textContent = mode === 'light' ? '🌙' : '☀️';
  };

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

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !headerMenuDropdown.classList.contains('hidden')) {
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

  const generateId = () =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

  const loadReadings = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      readings = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(readings)) readings = [];
    } catch {
      readings = [];
    }
    totalCount.textContent = String(readings.length);
  };

  const saveReadings = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(readings));
    totalCount.textContent = String(readings.length);
  };

  // Sync UI
  const updateSyncUI = async (stateOverride = null) => {
    const cfg = await window.SupabaseSync.getConfig();
    const session = await window.SupabaseSync.getSession();

    if (stateOverride === 'syncing') {
      syncDot.className = 'sync-dot syncing';
      syncStatusText.textContent = 'Sincronizando...';
      return;
    }

    if (session && session.user) {
      syncDot.className = 'sync-dot online';
      syncStatusText.textContent = session.user.email || 'Conectado';
      googleLoginBtn.classList.add('hidden');
      syncNowBtn.classList.remove('hidden');
      logoutBtn.classList.remove('hidden');
    } else {
      syncDot.className = 'sync-dot offline';
      syncStatusText.textContent = cfg.isConfigured ? 'Desconectado' : 'Modo local (configure ⚙)';
      googleLoginBtn.classList.remove('hidden');
      syncNowBtn.classList.add('hidden');
      logoutBtn.classList.add('hidden');
    }
  };

  const runCloudSync = async (silent = false) => {
    try {
      const ctx = await window.SupabaseSync.ensureValidSession();
      if (!ctx) {
        await updateSyncUI();
        return;
      }
      await updateSyncUI('syncing');
      let anySynced = false;
      if (syncPrefs.syncReadings) {
        const result = await window.SupabaseSync.syncReadings(readings);
        if (result.synced) {
          readings = result.readings;
          saveReadings();
          renderList();
          anySynced = true;
        }
      }
      if (syncPrefs.syncSearchEngines && globalThis.SearchEngines && window.SupabaseSync.syncSearchEngines) {
        const localEngines = await globalThis.SearchEngines.getEngines();
        const engRes = await window.SupabaseSync.syncSearchEngines(localEngines);
        if (engRes.synced) {
          await globalThis.SearchEngines.saveEngines(engRes.engines);
          await renderEngines();
          anySynced = true;
        }
      }
      if (syncPrefs.syncAppearance && globalThis.AppPreferences && window.SupabaseSync.syncAppearance) {
        const localSnap = await globalThis.AppPreferences.getAppearanceSnapshot();
        const appRes = await window.SupabaseSync.syncAppearance(localSnap);
        if (appRes.synced && appRes.appearance) {
          await globalThis.AppPreferences.applyAppearanceSnapshot(appRes.appearance);
          applyModeIcon(appRes.appearance.mode);
          appIcons = await globalThis.AppPreferences.getIcons();
          renderList();
          renderEngines();
          if ($('tab-settings').classList.contains('active')) {
            renderThemesGrid();
            renderIconsConfig();
          }
          anySynced = true;
        }
      }
      if (syncPrefs.syncRules && window.SupabaseSync.syncRulesMetadata) {
        const localRules = getRulesSnapshot();
        const rulesRes = await window.SupabaseSync.syncRulesMetadata(localRules);
        if (rulesRes.synced && rulesRes.rules) {
          if (rulesRes.source === 'remote') {
            applyRulesSnapshot(rulesRes.rules);
            renderSearchHistory();
          } else if (rulesRes.source === 'local' && rulesRes.rules.updatedAt) {
            localStorage.setItem('rules_updated_at', String(rulesRes.rules.updatedAt));
          }
          anySynced = true;
        }
      }
      if (anySynced && !silent) showToast('Sincronizado com a nuvem!');
    } catch (err) {
      if (!silent) showToast(err.message || 'Erro ao sincronizar.');
    } finally {
      await updateSyncUI();
    }
  };

  const refreshOfflineQueueBadge = async () => {
    if (!offlineQueueBtn || !globalThis.SecuritySync) return;
    const queue = await globalThis.SecuritySync.getQueue();
    if (queue.length > 0) {
      offlineQueueBtn.textContent = `📡 ${queue.length} pendentes`;
      offlineQueueBtn.classList.remove('hidden');
    } else {
      offlineQueueBtn.textContent = '📡 0';
      offlineQueueBtn.classList.add('hidden');
    }
  };

  const flushOfflineQueue = async () => {
    if (!globalThis.SecuritySync || !window.SupabaseSync) return;
    const queue = await globalThis.SecuritySync.getQueue();
    if (!queue.length) {
      await refreshOfflineQueueBadge();
      return;
    }
    const ctx = await window.SupabaseSync.ensureValidSession();
    if (!ctx) return;
    const res = await globalThis.SecuritySync.flushQueue(window.SupabaseSync);
    await refreshOfflineQueueBadge();
    if (res.processed > 0) {
      showToast(`Fila offline sincronizada (${res.processed} alteração(ões)).`);
    }
  };

  if (offlineQueueBtn) {
    offlineQueueBtn.addEventListener('click', async () => {
      if (!navigator.onLine) {
        showToast('Você está offline. Conecte-se para sincronizar.');
        return;
      }
      await flushOfflineQueue();
    });
  }

  window.addEventListener('online', () => {
    flushOfflineQueue();
  });

  const enqueueOfflineOps = async (queueOp) => {
    if (!queueOp || !globalThis.SecuritySync) return;
    const ops = Array.isArray(queueOp) ? queueOp : [queueOp];
    for (const op of ops) {
      if (op) await globalThis.SecuritySync.enqueueSyncOp(op);
    }
    await refreshOfflineQueueBadge();
  };

  const syncCloudAction = async (fn, source, category = 'readings', queueOp = null) => {
    if (!syncPrefs.autoSyncOnChange) return;
    if (category === 'readings' && !syncPrefs.syncReadings) return;
    if (category === 'engines' && !syncPrefs.syncSearchEngines) return;
    if (category === 'appearance' && !syncPrefs.syncAppearance) return;
    if (category === 'rules' && !syncPrefs.syncRules) return;
    try {
      const session = await window.SupabaseSync.getSession();
      if (!session || !session.user) return;
      if (queueOp && globalThis.SecuritySync && !navigator.onLine) {
        await enqueueOfflineOps(queueOp);
        showToast('Sem conexão — alteração salva na fila offline.');
        return;
      }
      await updateSyncUI('syncing');
      await fn();
    } catch (err) {
      if (
        queueOp &&
        globalThis.SecuritySync &&
        (globalThis.SecuritySync.isNetworkError(err) || !navigator.onLine)
      ) {
        await enqueueOfflineOps(queueOp);
        showToast('Sem conexão — alteração salva na fila offline.');
        return;
      }
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError(source, err);
      }
      showToast(err.message || 'Erro ao sincronizar alteração.');
    } finally {
      await updateSyncUI();
    }
  };

  const setRatingPicker = (val) => {
    currentEditRating = Math.max(0, Math.min(5, Number(val) || 0));
    if (!ratingPicker) return;
    ratingPicker.querySelectorAll('.star-btn').forEach((btn) => {
      const starVal = Number(btn.dataset.value);
      btn.classList.toggle('active', starVal <= currentEditRating);
    });
  };

  if (ratingPicker) {
    ratingPicker.querySelectorAll('.star-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.value);
        setRatingPicker(val === currentEditRating ? 0 : val);
      });
    });
  }

  const renderAltUrlRow = (label = '', url = '') => {
    if (!altUrlsList) return;
    const row = document.createElement('div');
    row.className = 'alt-url-row';

    const labelInp = document.createElement('input');
    labelInp.type = 'text';
    labelInp.className = 'alt-url-label';
    labelInp.placeholder = 'Site (ex: MangaDex)';
    labelInp.value = label || '';

    const urlInp = document.createElement('input');
    urlInp.type = 'url';
    urlInp.className = 'alt-url-href';
    urlInp.placeholder = 'https://...';
    urlInp.value = url || '';

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'small-icon-btn alt-url-remove';
    removeBtn.textContent = '✕';
    removeBtn.title = 'Remover fonte';
    removeBtn.setAttribute('aria-label', 'Remover fonte');
    removeBtn.addEventListener('click', () => row.remove());

    row.append(labelInp, urlInp, removeBtn);
    altUrlsList.appendChild(row);
  };

  const getAltUrlsFromForm = () => {
    if (!altUrlsList) return [];
    const rows = altUrlsList.querySelectorAll('.alt-url-row');
    const result = [];
    rows.forEach((row) => {
      const label = row.querySelector('.alt-url-label')?.value.trim() || '';
      const url = row.querySelector('.alt-url-href')?.value.trim() || '';
      if (!url) return;
      let resolvedLabel = label;
      if (!resolvedLabel) {
        try {
          resolvedLabel = new URL(url).hostname.replace(/^www\./i, '');
        } catch {
          resolvedLabel = 'Alternativo';
        }
      }
      result.push({ label: resolvedLabel, url });
    });
    return result;
  };

  if (addAltUrlBtn) {
    addAltUrlBtn.addEventListener('click', () => renderAltUrlRow('', ''));
  }

  const syncRelatedPair = (idA, idB) => {
    const itemA = readings.find((r) => r.id === idA);
    const itemB = readings.find((r) => r.id === idB);
    const queueOps = [];
    if (itemA) queueOps.push({ type: 'upsert', id: itemA.id, item: itemA });
    if (itemB) queueOps.push({ type: 'upsert', id: itemB.id, item: itemB });
    syncCloudAction(
      async () => {
        if (itemA) await window.SupabaseSync.upsertReading(itemA);
        if (itemB) await window.SupabaseSync.upsertReading(itemB);
      },
      'pwa:relatedSync',
      'readings',
      queueOps
    );
  };

  const renderRelatedModalSection = (currentId) => {
    if (!relatedSection || !relatedChipsList || !relatedSelect || !linkRelatedBtn) return;
    const currentItem = readings.find((r) => r.id === currentId);
    if (!currentId || !currentItem || !globalThis.ReadingExtras) {
      relatedSection.classList.add('hidden');
      return;
    }

    relatedSection.classList.remove('hidden');
    relatedChipsList.innerHTML = '';

    const linked = globalThis.ReadingExtras.getRelatedReadings(readings, currentItem);
    const linkedIds = new Set(linked.map((r) => r.id));

    for (const rel of linked) {
      const chip = document.createElement('span');
      chip.className = 'related-chip';
      const label = document.createElement('span');
      label.textContent = `📚 ${rel.title}`;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'related-chip-remove';
      removeBtn.textContent = '✕';
      removeBtn.title = `Desvincular ${rel.title}`;
      removeBtn.setAttribute('aria-label', `Desvincular ${rel.title}`);
      removeBtn.addEventListener('click', () => {
        readings = globalThis.ReadingExtras.unlinkRelatedReadings(readings, currentId, rel.id);
        saveReadings();
        renderList();
        renderRelatedModalSection(currentId);
        syncRelatedPair(currentId, rel.id);
        showToast(`"${rel.title}" desvinculada.`);
      });
      chip.append(label, removeBtn);
      relatedChipsList.appendChild(chip);
    }

    const candidates = readings
      .filter((r) => r.id && r.id !== currentId && !linkedIds.has(r.id))
      .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'));

    relatedSelect.innerHTML = '';
    if (!candidates.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Nenhuma outra obra disponível';
      relatedSelect.appendChild(opt);
      relatedSelect.disabled = true;
      linkRelatedBtn.disabled = true;
    } else {
      relatedSelect.disabled = false;
      linkRelatedBtn.disabled = false;
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = 'Selecionar obra...';
      relatedSelect.appendChild(placeholder);
      for (const c of candidates) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.title || 'Sem título';
        relatedSelect.appendChild(opt);
      }
    }
  };

  if (linkRelatedBtn) {
    linkRelatedBtn.addEventListener('click', () => {
      const currentId = entryIdInput.value.trim();
      const targetId = relatedSelect?.value || '';
      if (!currentId || !targetId || !globalThis.ReadingExtras) return;
      readings = globalThis.ReadingExtras.linkRelatedReadings(readings, currentId, targetId);
      saveReadings();
      renderList();
      renderRelatedModalSection(currentId);
      syncRelatedPair(currentId, targetId);
      showToast('Obra vinculada!');
    });
  }

  // Edit Modal
  const openEditModal = (item = null) => {
    if (altUrlsList) altUrlsList.innerHTML = '';
    if (item) {
      editModalTitle.textContent = 'Editar Leitura';
      entryIdInput.value = item.id || '';
      titleInput.value = item.title || '';
      chapterInput.value = item.chapter || '';
      typeInput.value = item.type || 'Mangá';
      urlInput.value = item.url || '';
      publisherInput.value = item.publisher || '';
      statusInput.value = item.status || 'Lendo';
      authorInput.value = item.author || '';
      genresInput.value = item.genres || '';
      if (tagsInput) tagsInput.value = item.tags || '';
      if (releaseDayInput) releaseDayInput.value = item.releaseDay != null ? String(item.releaseDay) : '';
      if (Array.isArray(item.altUrls)) {
        for (const alt of item.altUrls) {
          if (alt?.url) renderAltUrlRow(alt.label || '', alt.url);
        }
      }
      coverUrlInput.value = item.coverUrl || '';
      setRatingPicker(item.rating || 0);
      notesInput.value = item.notes || '';
      renderRelatedModalSection(item.id);
    } else {
      editModalTitle.textContent = 'Nova Leitura';
      readingForm.reset();
      entryIdInput.value = '';
      typeInput.value = 'Mangá';
      statusInput.value = 'Lendo';
      if (releaseDayInput) releaseDayInput.value = '';
      setRatingPicker(0);
      if (relatedSection) relatedSection.classList.add('hidden');
    }
    editModal.classList.remove('hidden');
  };

  const closeEditModal = () => editModal.classList.add('hidden');

  addNewBtn.addEventListener('click', () => openEditModal(null));
  closeEditModalBtn.addEventListener('click', closeEditModal);
  cancelEditBtn.addEventListener('click', closeEditModal);

  readingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const url = urlInput.value.trim();
    if (!title || !url) return;

    const now = Date.now();
    const existingId = entryIdInput.value.trim();
    const entry = {
      id: existingId || generateId(),
      title,
      chapter: chapterInput.value.trim(),
      type: typeInput.value,
      url,
      publisher: publisherInput.value.trim(),
      status: statusInput.value,
      author: authorInput.value.trim(),
      genres: genresInput.value.trim(),
      tags: tagsInput ? tagsInput.value.trim() : '',
      releaseDay: releaseDayInput ? releaseDayInput.value : '',
      altUrls: getAltUrlsFromForm(),
      coverUrl: coverUrlInput.value.trim(),
      rating: currentEditRating,
      notes: notesInput.value.trim(),
      updatedAt: now
    };

    const idx = readings.findIndex((r) => r.id === entry.id);
    const existingHistory = idx >= 0 ? readings[idx].history : [];
    entry.isFavorite = idx >= 0 ? Boolean(readings[idx].isFavorite) : false;
    if (idx >= 0 && Array.isArray(readings[idx].relatedIds)) {
      entry.relatedIds = readings[idx].relatedIds;
    }
    entry.history = globalThis.ReadingExtras
      ? globalThis.ReadingExtras.recordHistory(existingHistory, entry.chapter, entry.url)
      : existingHistory || [];

    if (idx >= 0) {
      entry.createdAt = readings[idx].createdAt || now;
      if (readings[idx].latestChapter) {
        const newChapNum = parseFloat(String(entry.chapter || '0').replace(',', '.'));
        const latestNum = parseFloat(String(readings[idx].latestChapter).replace(',', '.'));
        if (Number.isNaN(latestNum) || Number.isNaN(newChapNum) || newChapNum < latestNum) {
          entry.latestChapter = readings[idx].latestChapter;
        }
      }
      readings[idx] = entry;
      showToast('Leitura atualizada!');
    } else {
      entry.createdAt = now;
      readings.unshift(entry);
      showToast('Leitura salva!');
    }

    saveReadings();
    renderList();
    closeEditModal();
    if (globalThis.SearchEngines) {
      await globalThis.SearchEngines.registerFromReadingUrl(entry.url);
      await renderEngines();
    }
    syncCloudAction(
      () => window.SupabaseSync.upsertReading(entry),
      'pwa:autoUpsert',
      'readings',
      { type: 'upsert', id: entry.id, item: entry }
    );
  });

  // Settings Page
  const renderThemesGrid = () => {
    if (!globalThis.AppPreferences || !themesGrid) return;
    const currentPalette = document.documentElement.getAttribute('data-palette') || 'default';
    const currentMode = document.documentElement.getAttribute('data-mode') === 'light' ? 'light' : 'dark';
    themesGrid.innerHTML = '';
    for (const p of globalThis.AppPreferences.PALETTES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `theme-card${p.id === currentPalette ? ' active' : ''}`;
      const swatch = document.createElement('span');
      swatch.className = 'theme-swatch';
      swatch.style.background = currentMode === 'light' ? p.light : p.dark;
      swatch.style.borderColor = p.accent;
      const name = document.createElement('span');
      name.textContent = p.name;
      btn.append(swatch, name);
      btn.addEventListener('click', async () => {
        await globalThis.AppPreferences.setPalette(p.id);
        renderThemesGrid();
        pushAppearanceIfEnabled();
      });
      themesGrid.appendChild(btn);
    }
  };

  const renderIconsConfig = () => {
    if (!globalThis.AppPreferences || !iconsConfigList) return;
    const labels = {
      series: 'Página do Mangá',
      chapter: 'Capítulo Salvo',
      edit: 'Editar',
      delete: 'Excluir'
    };
    iconsConfigList.innerHTML = '';
    for (const [key, label] of Object.entries(labels)) {
      const row = document.createElement('div');
      row.className = 'icon-config-row';
      const lbl = document.createElement('span');
      lbl.className = 'icon-config-label';
      lbl.textContent = label;

      const presetsWrap = document.createElement('div');
      presetsWrap.className = 'icon-presets';
      for (const ico of globalThis.AppPreferences.ICON_PRESETS[key] || []) {
        const pBtn = document.createElement('button');
        pBtn.type = 'button';
        pBtn.className = `icon-preset-btn${appIcons[key] === ico ? ' active' : ''}`;
        pBtn.textContent = ico;
        pBtn.addEventListener('click', async () => {
          appIcons = await globalThis.AppPreferences.setIcons({ ...appIcons, [key]: ico });
          renderList();
          renderEngines();
          renderIconsConfig();
          pushAppearanceIfEnabled();
        });
        presetsWrap.appendChild(pBtn);
      }

      const customInp = document.createElement('input');
      customInp.type = 'text';
      customInp.className = 'icon-custom-input';
      customInp.maxLength = 4;
      customInp.value = appIcons[key] || '';
      customInp.title = 'Emoji ou ícone personalizado';
      customInp.addEventListener('change', async () => {
        const val = customInp.value.trim();
        if (!val) return;
        appIcons = await globalThis.AppPreferences.setIcons({ ...appIcons, [key]: val });
        renderList();
        renderEngines();
        renderIconsConfig();
        pushAppearanceIfEnabled();
      });
      presetsWrap.appendChild(customInp);

      row.append(lbl, presetsWrap);
      iconsConfigList.appendChild(row);
    }
  };

  const renderSyncPrefsUI = () => {
    prefSyncReadings.checked = syncPrefs.syncReadings;
    prefSyncSearchEngines.checked = syncPrefs.syncSearchEngines;
    prefSyncAppearance.checked = syncPrefs.syncAppearance;
    if (prefSyncRules) prefSyncRules.checked = syncPrefs.syncRules !== false;
    prefAutoSyncChange.checked = syncPrefs.autoSyncOnChange;
    prefSyncStartup.checked = syncPrefs.syncOnStartup;
  };

  subtabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.subtab;
      subtabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      subtabPanels.forEach((p) => p.classList.toggle('active', p.id === `subtab-${target}`));
    });
  });

  const renderAutoBackups = async () => {
    if (!autoBackupsList || !backupsCount) return;
    const backups = globalThis.ReadingExtras?.getAutoBackups
      ? await globalThis.ReadingExtras.getAutoBackups()
      : [];
    backupsCount.textContent = String(backups.length);
    autoBackupsList.innerHTML = '';

    if (!backups.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhum backup automático salvo ainda.';
      autoBackupsList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const bkp of backups) {
      const row = document.createElement('div');
      row.className = 'auto-backup-item';

      const info = document.createElement('div');
      info.className = 'auto-backup-info';

      const title = document.createElement('span');
      title.className = 'auto-backup-title';
      const dateStr = bkp.createdAt ? new Date(bkp.createdAt).toLocaleString('pt-BR') : 'Data desconhecida';
      title.textContent = `${dateStr} • ${bkp.reason || 'Automático'}`;

      const meta = document.createElement('span');
      meta.className = 'auto-backup-meta';
      const count = bkp.count ?? (Array.isArray(bkp.readings) ? bkp.readings.length : 0);
      meta.textContent = `${count} obra(s)`;

      info.append(title, meta);

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'mini-btn';
      restoreBtn.textContent = 'Restaurar';
      restoreBtn.addEventListener('click', async () => {
        if (!Array.isArray(bkp.readings)) return;
        readings = JSON.parse(JSON.stringify(bkp.readings));
        saveReadings();
        renderList();
        await runCloudSync(true);
        await renderAutoBackups();
        showToast('Backup restaurado!');
      });

      row.append(info, restoreBtn);
      frag.appendChild(row);
    }
    autoBackupsList.appendChild(frag);
  };

  const scanAndRenderDuplicates = () => {
    if (!duplicatesList || !globalThis.ReadingExtras?.findDuplicateGroups) return;
    const groups = globalThis.ReadingExtras.findDuplicateGroups(readings);
    duplicatesList.innerHTML = '';

    if (!groups.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhuma obra duplicada ou parecida encontrada.';
      duplicatesList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const group of groups) {
      const row = document.createElement('div');
      row.className = 'auto-backup-item';

      const info = document.createElement('div');
      info.className = 'auto-backup-info';

      const title = document.createElement('span');
      title.className = 'auto-backup-title';
      title.textContent = group.map((g) => g.title).join(' / ');

      const meta = document.createElement('span');
      meta.className = 'auto-backup-meta';
      meta.textContent = group
        .map((g) => {
          const pub = g.publisher || 'Sem site';
          return g.chapter ? `${pub} (Cap. ${g.chapter})` : pub;
        })
        .join(' • ');

      info.append(title, meta);

      const mergeBtn = document.createElement('button');
      mergeBtn.type = 'button';
      mergeBtn.className = 'mini-btn';
      mergeBtn.textContent = 'Mesclar';
      mergeBtn.addEventListener('click', () => {
        const { mergedItem, removedIds } = globalThis.ReadingExtras.mergeDuplicateGroup(group);
        const removedSet = new Set(removedIds);
        readings = readings
          .filter((r) => !removedSet.has(r.id))
          .map((r) => (r.id === mergedItem.id ? mergedItem : r));
        saveReadings();
        renderList();
        syncCloudAction(
          async () => {
            await window.SupabaseSync.upsertReading(mergedItem);
            for (const rid of removedIds) {
              await window.SupabaseSync.deleteReading(rid);
            }
          },
          'pwa:mergeDuplicates',
          'readings',
          [
            { type: 'upsert', id: mergedItem.id, item: mergedItem },
            ...removedIds.map((rid) => ({ type: 'delete', id: rid }))
          ]
        );
        showToast(`"${mergedItem.title}" mesclada!`);
        scanAndRenderDuplicates();
      });

      row.append(info, mergeBtn);
      frag.appendChild(row);
    }
    duplicatesList.appendChild(frag);
  };

  if (scanDuplicatesBtn) {
    scanDuplicatesBtn.addEventListener('click', scanAndRenderDuplicates);
  }

  const openSettingsModal = async () => {
    const cfg = await window.SupabaseSync.getConfig();
    supabaseUrlInput.value = cfg.url;
    supabaseKeyInput.value = cfg.anonKey;
    redirectUrlInput.value = window.SupabaseSync.getRedirectUrl();
    renderThemesGrid();
    renderIconsConfig();
    renderSyncPrefsUI();
    await renderAutoBackups();
    await refreshPinUI();
    switchTab('settings');
  };

  const closeSettingsModal = () => switchTab(lastActiveTab || 'list');

  settingsBtn.addEventListener('click', openSettingsModal);
  closeSettingsBtn.addEventListener('click', closeSettingsModal);

  resetIconsBtn.addEventListener('click', async () => {
    if (!globalThis.AppPreferences) return;
    appIcons = await globalThis.AppPreferences.resetIcons();
    renderList();
    renderEngines();
    renderIconsConfig();
    pushAppearanceIfEnabled();
    showToast('Ícones restaurados!');
  });

  const saveSyncPrefsFromUI = async (triggerSync = false) => {
    if (!globalThis.AppPreferences) return;
    syncPrefs = await globalThis.AppPreferences.setSyncPrefs({
      syncReadings: prefSyncReadings.checked,
      syncSearchEngines: prefSyncSearchEngines.checked,
      syncAppearance: prefSyncAppearance.checked,
      syncRules: prefSyncRules ? prefSyncRules.checked : true,
      autoSyncOnChange: prefAutoSyncChange.checked,
      syncOnStartup: prefSyncStartup.checked
    });
    if (triggerSync) {
      await runCloudSync(false);
    } else {
      showToast('Preferências de sincronização salvas.');
    }
  };

  [prefSyncReadings, prefSyncSearchEngines, prefSyncAppearance, prefSyncRules]
    .filter(Boolean)
    .forEach((el) => {
      el.addEventListener('change', () => saveSyncPrefsFromUI(el.checked));
    });
  [prefAutoSyncChange, prefSyncStartup].forEach((el) => {
    el.addEventListener('change', () => saveSyncPrefsFromUI(false));
  });

  syncAllNowBtn.addEventListener('click', () => runCloudSync(false));
  copyRedirectBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(redirectUrlInput.value);
    showToast('Redirect URL copiada!');
  });

  settingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await window.SupabaseSync.saveConfig(supabaseUrlInput.value, supabaseKeyInput.value);
    closeSettingsModal();
    await updateSyncUI();
    showToast('Configuração salva!');
  });

  googleLoginBtn.addEventListener('click', async () => {
    const cfg = await window.SupabaseSync.getConfig();
    if (!cfg.isConfigured) {
      await openSettingsModal();
      showToast('Informe a URL e Anon Key do Supabase.');
      return;
    }
    try {
      await window.SupabaseSync.signInWithGoogle();
    } catch (err) {
      showToast(err.message || 'Erro ao iniciar login.');
    }
  });

  syncNowBtn.addEventListener('click', () => runCloudSync(false));

  logoutBtn.addEventListener('click', async () => {
    await window.SupabaseSync.signOut();
    await updateSyncUI();
    showToast('Desconectado.');
  });

  const renderStats = () => {
    if (!statsPanel || !globalThis.ReadingExtras) return;
    const stats = globalThis.ReadingExtras.computeStats(readings);
    statsPanel.innerHTML = '';

    const grid = document.createElement('div');
    grid.className = 'stats-grid';
    const boxes = [
      { value: stats.total, label: 'Obras' },
      { value: stats.totalChapters, label: 'Capítulos lidos' },
      { value: stats.favorites, label: 'Favoritos' }
    ];
    for (const b of boxes) {
      const box = document.createElement('div');
      box.className = 'stat-box';
      const val = document.createElement('span');
      val.className = 'stat-value';
      val.textContent = String(b.value);
      const lbl = document.createElement('span');
      lbl.className = 'stat-label';
      lbl.textContent = b.label;
      box.append(val, lbl);
      grid.appendChild(box);
    }
    statsPanel.appendChild(grid);

    const bars = document.createElement('div');
    bars.className = 'stat-bars';
    const maxCount = Math.max(1, stats.total);
    for (const [status, count] of Object.entries(stats.byStatus)) {
      const row = document.createElement('div');
      row.className = 'stat-bar-row';
      const lbl = document.createElement('span');
      lbl.textContent = status;
      const track = document.createElement('div');
      track.className = 'stat-bar-track';
      const fill = document.createElement('div');
      fill.className = 'stat-bar-fill';
      fill.style.width = `${Math.round((count / maxCount) * 100)}%`;
      track.appendChild(fill);
      const num = document.createElement('span');
      num.textContent = String(count);
      row.append(lbl, track, num);
      bars.appendChild(row);
    }
    statsPanel.appendChild(bars);

    if (globalThis.ReadingExtras?.generateSummaryCardDataUrl) {
      const cardActions = document.createElement('div');
      cardActions.className = 'stats-card-actions';

      const genBtn = document.createElement('button');
      genBtn.type = 'button';
      genBtn.className = 'btn btn-secondary btn-sm';
      genBtn.textContent = '🖼️ Gerar Card PNG';

      const previewWrap = document.createElement('div');
      previewWrap.className = 'summary-card-preview hidden';

      const previewImg = document.createElement('img');
      previewImg.className = 'summary-card-img';
      previewImg.alt = 'Resumo da Biblioteca';

      const downloadLink = document.createElement('a');
      downloadLink.className = 'btn btn-primary btn-sm summary-card-download';
      downloadLink.download = 'leituras-hq-resumo.png';
      downloadLink.textContent = '⬇️ Baixar PNG';

      genBtn.addEventListener('click', () => {
        const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#7c5cff';
        const dataUrl = globalThis.ReadingExtras.generateSummaryCardDataUrl(readings, { accentColor: accent });
        if (!dataUrl) {
          showToast('Não foi possível gerar a imagem.');
          return;
        }
        previewImg.src = dataUrl;
        downloadLink.href = dataUrl;
        previewWrap.classList.remove('hidden');
        showToast('Card resumo gerado!');
      });

      previewWrap.append(previewImg, downloadLink);
      cardActions.append(genBtn, previewWrap);
      statsPanel.appendChild(cardActions);
    }
  };

  const renderGlobalHistory = (query = '') => {
    if (!historyList) return;
    historyList.innerHTML = '';

    const allEntries = [];
    for (const item of readings) {
      const hist = Array.isArray(item.history) ? item.history : [];
      for (const h of hist) {
        allEntries.push({
          title: item.title || 'Sem título',
          seriesUrl: item.url || '',
          chapter: h.chapter || '',
          url: h.url || '',
          readAt: Number(h.readAt) || 0
        });
      }
    }

    allEntries.sort((a, b) => b.readAt - a.readAt);

    const q = normalizeText(query);
    const filtered = allEntries.filter((e) => {
      if (!q) return true;
      const dateStr = e.readAt ? new Date(e.readAt).toLocaleString('pt-BR') : '';
      return normalizeText(`${e.title} cap ${e.chapter} ${e.chapter} ${dateStr}`).includes(q);
    });

    if (!filtered.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = allEntries.length
        ? 'Nenhum registro encontrado para essa busca.'
        : 'Nenhum capítulo registrado ainda.';
      historyList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const h of filtered.slice(0, 200)) {
      const row = document.createElement('div');
      row.className = 'history-item';

      const left = document.createElement('span');
      left.className = 'history-chap';
      left.textContent = `${h.title} — Cap. ${h.chapter}`;

      const right = document.createElement('span');
      right.className = 'history-date';
      right.textContent = h.readAt ? new Date(h.readAt).toLocaleString('pt-BR') : '';
      row.append(left, right);

      const targetUrl =
        h.url ||
        (globalThis.SiteRules && h.seriesUrl
          ? globalThis.SiteRules.ensureChapterUrl(h.seriesUrl, h.chapter, null)
          : h.seriesUrl);
      if (targetUrl) {
        const link = document.createElement('a');
        link.className = 'history-item-link';
        link.href = targetUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Abrir ↗';
        row.appendChild(link);
      }
      frag.appendChild(row);
    }
    historyList.appendChild(frag);
  };

  const openGlobalHistoryModal = () => {
    if (!historyModal || !historyList) return;
    if (historyModalTitle) historyModalTitle.textContent = 'Histórico Geral de Leituras';
    const historySearchInput = $('historySearchInput');
    if (historySearchInput) {
      historySearchInput.value = '';
      historySearchInput.oninput = () => renderGlobalHistory(historySearchInput.value);
    }
    renderGlobalHistory('');
    historyModal.classList.remove('hidden');
  };

  if (globalHistoryBtn) {
    globalHistoryBtn.addEventListener('click', openGlobalHistoryModal);
  }

  const closeHistoryModal = () => {
    if (historyModal) historyModal.classList.add('hidden');
  };

  if (closeHistoryModalBtn) closeHistoryModalBtn.addEventListener('click', closeHistoryModal);
  if (historyModal) {
    historyModal.addEventListener('click', (e) => {
      if (e.target === historyModal) closeHistoryModal();
    });
  }

  const parseTags = (raw) =>
    String(raw || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

  const populateTagFilter = () => {
    if (!filterTag) return;
    const prev = filterTag.value;
    const tagMap = new Map();
    for (const item of readings) {
      for (const tag of parseTags(item.tags)) {
        const key = tag.toLowerCase();
        if (!tagMap.has(key)) tagMap.set(key, tag);
      }
    }
    const sorted = Array.from(tagMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    filterTag.innerHTML = '<option value="">Todas as tags</option>';
    for (const tag of sorted) {
      const opt = document.createElement('option');
      opt.value = tag;
      opt.textContent = tag;
      filterTag.appendChild(opt);
    }
    const hasPrev = sorted.some((t) => t.toLowerCase() === prev.toLowerCase());
    filterTag.value = hasPrev ? sorted.find((t) => t.toLowerCase() === prev.toLowerCase()) : '';
  };

  // Render List
  const jumpToReading = (targetId, targetTitle = '') => {
    if (!targetId) return;
    let targetCard = Array.from(listContainer.children).find((el) => el.dataset?.readingId === targetId);
    if (!targetCard) {
      searchInput.value = '';
      filterType.value = '';
      filterStatus.value = '';
      if (filterTag) filterTag.value = '';
      filterFavOnly = false;
      filterTodayOnly = false;
      filterStalledOnly = false;
      statusChips.forEach((c) => c.classList.toggle('active', c.dataset.status === ''));
      if (filterFavChip) filterFavChip.classList.remove('active');
      if (filterTodayChip) filterTodayChip.classList.remove('active');
      if (filterStalledChip) filterStalledChip.classList.remove('active');
      renderList();
      targetCard = Array.from(listContainer.children).find((el) => el.dataset?.readingId === targetId);
    }
    if (!targetCard) {
      showToast(targetTitle ? `Obra "${targetTitle}" não encontrada.` : 'Obra não encontrada.');
      return;
    }
    targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    targetCard.classList.remove('card-highlight');
    void targetCard.offsetWidth;
    targetCard.classList.add('card-highlight');
    setTimeout(() => targetCard.classList.remove('card-highlight'), 1800);
  };

  const renderList = () => {
    populateTagFilter();
    const query = normalizeText(searchInput.value);
    const fType = filterType.value;
    const fStatus = filterStatus.value;
    const fTag = filterTag ? filterTag.value : '';
    const sortMode = sortBy.value;

    if (statsPanel && !statsPanel.classList.contains('hidden')) {
      renderStats();
    }

    const filtered = readings
      .filter((item) => {
        if (filterFavOnly && !item.isFavorite) return false;
        if (filterTodayOnly && String(item.releaseDay ?? '') !== String(new Date().getDay())) return false;
        if (
          filterStalledOnly &&
          (!globalThis.ReadingExtras?.isStalledReading || !globalThis.ReadingExtras.isStalledReading(item, 30))
        ) {
          return false;
        }
        if (fType && item.type !== fType) return false;
        if (fStatus && item.status !== fStatus) return false;
        if (fTag) {
          const itemTags = parseTags(item.tags).map((t) => t.toLowerCase());
          if (!itemTags.includes(fTag.toLowerCase())) return false;
        }
        if (query) {
          const hay = normalizeText(
            `${item.title} ${item.publisher} ${item.author} ${item.genres} ${item.tags} ${item.notes}`
          );
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const favDiff = (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0);
        if (favDiff !== 0) return favDiff;
        if (sortMode === 'title') return (a.title || '').localeCompare(b.title || '', 'pt-BR');
        if (sortMode === 'chapter') return (parseFloat(b.chapter) || 0) - (parseFloat(a.chapter) || 0);
        if (sortMode === 'rating') return (b.rating || 0) - (a.rating || 0);
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });

    listContainer.innerHTML = '';
    if (filtered.length === 0) {
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();
    for (const item of filtered) {
      const itemHost = (() => {
        try {
          return new URL(item.url).hostname.replace(/^www\./i, '').toLowerCase();
        } catch {
          return '';
        }
      })();
      const cardHref =
        globalThis.SiteRules && item.chapter
          ? globalThis.SiteRules.ensureChapterUrl(item.url, item.chapter, null)
          : item.url;

      const card = document.createElement('article');
      card.className = 'card';
      if (item.id) card.dataset.readingId = item.id;
      card.addEventListener('click', (e) => {
        if (e.target.closest('a, button, input, .card-actions')) return;
        if (cardHref) window.open(cardHref, '_blank', 'noopener');
      });

      // Cover + Quick Icon Links inside same column div
      const coverCol = document.createElement('div');
      coverCol.className = 'card-cover-col';

      const coverDiv = document.createElement('div');
      coverDiv.className = 'card-cover';
      if (item.coverUrl && /^https?:\/\//i.test(item.coverUrl)) {
        const img = document.createElement('img');
        img.referrerPolicy = 'no-referrer';
        img.src = item.coverUrl;
        img.alt = '';
        img.loading = 'lazy';
        img.onerror = () => { coverDiv.textContent = '📖'; };
        coverDiv.appendChild(img);
      } else {
        coverDiv.textContent = '📖';
      }
      coverCol.appendChild(coverDiv);

      const quickLinks = document.createElement('div');
      quickLinks.className = 'card-quick-links';

      const seriesHref = globalThis.SiteRules ? globalThis.SiteRules.getSeriesUrl(item.url) : item.url;
      const seriesBtn = document.createElement('a');
      seriesBtn.className = 'card-link-btn';
      seriesBtn.href = seriesHref;
      seriesBtn.target = '_blank';
      seriesBtn.rel = 'noopener noreferrer';
      seriesBtn.textContent = appIcons.series || '🏠';
      seriesBtn.title = 'Abrir página inicial do mangá';
      seriesBtn.setAttribute('aria-label', 'Abrir página inicial do mangá');
      quickLinks.appendChild(seriesBtn);

      const chapLinkBtn = document.createElement('a');
      chapLinkBtn.className = 'card-link-btn';
      chapLinkBtn.href = cardHref;
      chapLinkBtn.target = '_blank';
      chapLinkBtn.rel = 'noopener noreferrer';
      chapLinkBtn.textContent = appIcons.chapter || '📖';
      chapLinkBtn.title = item.chapter ? `Abrir capítulo ${item.chapter}` : 'Abrir capítulo salvo';
      chapLinkBtn.setAttribute('aria-label', chapLinkBtn.title);
      quickLinks.appendChild(chapLinkBtn);

      coverCol.appendChild(quickLinks);
      card.appendChild(coverCol);

      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'card-body';

      const titleLink = document.createElement('a');
      titleLink.className = 'card-title';
      titleLink.href = cardHref;
      titleLink.target = '_blank';
      titleLink.rel = 'noopener noreferrer';
      titleLink.textContent = item.title;
      bodyDiv.appendChild(titleLink);

      const metaDiv = document.createElement('div');
      metaDiv.className = 'card-meta';

      const typePill = document.createElement('span');
      typePill.className = 'pill pill-type';
      typePill.textContent = item.type || 'Mangá';
      metaDiv.appendChild(typePill);

      const statusPill = document.createElement('span');
      statusPill.className = `pill pill-status-${item.status || 'Lendo'}`;
      statusPill.textContent = item.status || 'Lendo';
      metaDiv.appendChild(statusPill);

      if (item.rating > 0) {
        const ratingPill = document.createElement('span');
        ratingPill.className = 'pill pill-rating';
        ratingPill.textContent = `★ ${item.rating}`;
        metaDiv.appendChild(ratingPill);
      }

      if (item.publisher) {
        const pubPill = document.createElement('span');
        pubPill.className = 'pill';
        pubPill.textContent = item.publisher;
        metaDiv.appendChild(pubPill);
      }

      const rDay = item.releaseDay != null ? String(item.releaseDay) : '';
      if (rDay !== '') {
        const dayObj = globalThis.ReadingExtras?.RELEASE_DAYS?.find((d) => d.value === rDay);
        if (dayObj) {
          const dayPill = document.createElement('span');
          dayPill.className = 'pill pill-day';
          dayPill.textContent = `📅 ${dayObj.short}`;
          metaDiv.appendChild(dayPill);
        }
      }

      if (Array.isArray(item.altUrls) && item.altUrls.length > 0) {
        for (const alt of item.altUrls) {
          if (!alt?.url) continue;
          const altLink = document.createElement('a');
          altLink.className = 'pill pill-alt-link';
          altLink.href = alt.url;
          altLink.target = '_blank';
          altLink.rel = 'noopener noreferrer';
          altLink.textContent = `🔗 ${alt.label || 'Fonte'}`;
          metaDiv.appendChild(altLink);
        }
      }

      for (const tag of parseTags(item.tags)) {
        const tagPill = document.createElement('span');
        tagPill.className = 'pill pill-tag';
        tagPill.textContent = tag;
        metaDiv.appendChild(tagPill);
      }

      if (item.latestChapter) {
        const latestNum = parseFloat(String(item.latestChapter).replace(',', '.'));
        const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
        if (!Number.isNaN(latestNum) && latestNum > (Number.isNaN(curNum) ? 0 : curNum)) {
          const newPill = document.createElement('a');
          newPill.className = 'pill pill-new-chap';
          newPill.href = globalThis.SiteRules
            ? globalThis.SiteRules.ensureChapterUrl(item.url, item.latestChapter, null)
            : item.url;
          newPill.target = '_blank';
          newPill.rel = 'noopener noreferrer';
          newPill.textContent = `🆕 Cap. ${item.latestChapter}`;
          metaDiv.appendChild(newPill);
        }
      }

      const isStalled = globalThis.ReadingExtras?.isStalledReading
        ? globalThis.ReadingExtras.isStalledReading(item, 30)
        : false;
      if (isStalled) {
        const days = globalThis.ReadingExtras.getDaysSinceUpdate(item);
        const stalledPill = document.createElement('span');
        stalledPill.className = 'pill pill-stalled';
        stalledPill.textContent = `⏳ ${days}d`;
        stalledPill.title = `Sem atualização há ${days} dias`;
        metaDiv.appendChild(stalledPill);
      }
      bodyDiv.appendChild(metaDiv);

      if (item.author || item.genres) {
        const subDiv = document.createElement('div');
        subDiv.className = 'card-sub';
        subDiv.textContent = [item.author, item.genres].filter(Boolean).join(' • ');
        bodyDiv.appendChild(subDiv);
      }

      const relatedList = globalThis.ReadingExtras?.getRelatedReadings
        ? globalThis.ReadingExtras.getRelatedReadings(readings, item)
        : [];
      if (relatedList.length > 0) {
        const relRow = document.createElement('div');
        relRow.className = 'card-related';
        for (const rel of relatedList) {
          const relBtn = document.createElement('button');
          relBtn.type = 'button';
          relBtn.className = 'pill pill-related';
          relBtn.textContent = `📚 ${rel.title}`;
          relBtn.title = `Ir para ${rel.title}`;
          relBtn.addEventListener('click', () => jumpToReading(rel.id, rel.title));
          relRow.appendChild(relBtn);
        }
        bodyDiv.appendChild(relRow);
      }

      if (isStalled) {
        const stalledActions = document.createElement('div');
        stalledActions.className = 'stalled-actions';

        const pauseBtn = document.createElement('button');
        pauseBtn.type = 'button';
        pauseBtn.className = 'stalled-action-btn';
        pauseBtn.textContent = 'Pausar';
        pauseBtn.addEventListener('click', () => {
          item.status = 'Em Pausa';
          item.updatedAt = Date.now();
          saveReadings();
          renderList();
          syncCloudAction(
            () => window.SupabaseSync.upsertReading(item),
            'pwa:stalledPauseSync',
            'readings',
            { type: 'upsert', id: item.id, item }
          );
          showToast(`"${item.title}" marcada como Em Pausa.`);
        });

        const dropBtn = document.createElement('button');
        dropBtn.type = 'button';
        dropBtn.className = 'stalled-action-btn stalled-action-btn--drop';
        dropBtn.textContent = 'Dropar';
        dropBtn.addEventListener('click', () => {
          item.status = 'Dropado';
          item.updatedAt = Date.now();
          saveReadings();
          renderList();
          syncCloudAction(
            () => window.SupabaseSync.upsertReading(item),
            'pwa:stalledDropSync',
            'readings',
            { type: 'upsert', id: item.id, item }
          );
          showToast(`"${item.title}" marcada como Dropado.`);
        });

        stalledActions.append(pauseBtn, dropBtn);
        bodyDiv.appendChild(stalledActions);
      }
      card.appendChild(bodyDiv);

      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'card-actions';

      const chapGroup = document.createElement('div');
      chapGroup.className = 'chap-group';

      const chapBadge = document.createElement('span');
      chapBadge.className = 'chap-badge';
      chapBadge.textContent = item.chapter ? `Cap. ${item.chapter}` : 'Cap. —';
      chapGroup.appendChild(chapBadge);

      const plusBtn = document.createElement('button');
      plusBtn.type = 'button';
      plusBtn.className = 'plus-one-btn';
      plusBtn.textContent = '+1';
      plusBtn.addEventListener('click', () => {
        const nextChapter = globalThis.ReadingExtras?.incrementChapterString
          ? globalThis.ReadingExtras.incrementChapterString(item.chapter)
          : String((parseFloat(String(item.chapter || '0').replace(',', '.')) || 0) + 1);
        item.chapter = nextChapter;
        if (item.latestChapter) {
          const nextNum = parseFloat(String(nextChapter).replace(',', '.'));
          const latestNum = parseFloat(String(item.latestChapter).replace(',', '.'));
          if (!Number.isNaN(latestNum) && !Number.isNaN(nextNum) && nextNum >= latestNum) {
            delete item.latestChapter;
            delete item.latestChapterUrl;
          }
        }
        item.updatedAt = Date.now();
        if (globalThis.ReadingExtras?.recordHistory) {
          item.history = globalThis.ReadingExtras.recordHistory(item.history, nextChapter, item.url);
        }
        saveReadings();
        renderList();
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'pwa:plusOneSync',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
        showToast(`${item.title}: Cap. ${item.chapter}`);
      });
      chapGroup.appendChild(plusBtn);
      actionsDiv.appendChild(chapGroup);

      const btnsDiv = document.createElement('div');
      btnsDiv.className = 'card-btns';

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `fav-btn${item.isFavorite ? ' active' : ''}`;
      favBtn.textContent = item.isFavorite ? '⭐' : '☆';
      favBtn.title = item.isFavorite ? 'Remover dos favoritos' : 'Favoritar';
      favBtn.setAttribute('aria-label', favBtn.title);
      favBtn.addEventListener('click', () => {
        item.isFavorite = !item.isFavorite;
        item.updatedAt = Date.now();
        saveReadings();
        renderList();
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'pwa:favSync',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'small-icon-btn';
      editBtn.textContent = appIcons.edit || '✏️';
      editBtn.addEventListener('click', () => openEditModal(item));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-icon-btn';
      delBtn.textContent = appIcons.delete || '🗑️';
      delBtn.addEventListener('click', () => {
        const deletedItem = item;
        const deletedIdx = readings.findIndex((r) => r.id === item.id);
        readings = readings.filter((r) => r.id !== item.id);
        saveReadings();
        renderList();

        if (pendingUndoDelete) {
          clearTimeout(pendingUndoDelete.timer);
          const pendingId = pendingUndoDelete.id;
          syncCloudAction(
            () => window.SupabaseSync.deleteReading(pendingId),
            'pwa:deleteSync',
            'readings',
            { type: 'delete', id: pendingId }
          );
        }

        const timer = setTimeout(() => {
          pendingUndoDelete = null;
          syncCloudAction(
            () => window.SupabaseSync.deleteReading(deletedItem.id),
            'pwa:deleteSync',
            'readings',
            { type: 'delete', id: deletedItem.id }
          );
        }, 4500);

        pendingUndoDelete = { id: deletedItem.id, timer };

        showToast(`"${deletedItem.title}" removida.`, () => {
          clearTimeout(timer);
          pendingUndoDelete = null;
          readings.splice(Math.max(0, deletedIdx), 0, deletedItem);
          saveReadings();
          renderList();
          showToast('Exclusão desfeita!');
        });
      });

      btnsDiv.appendChild(favBtn);
      btnsDiv.appendChild(editBtn);
      btnsDiv.appendChild(delBtn);
      actionsDiv.appendChild(btnsDiv);

      card.appendChild(actionsDiv);
      frag.appendChild(card);
    }

    listContainer.appendChild(frag);
  };

  searchInput.addEventListener('input', renderList);
  filterType.addEventListener('change', renderList);
  filterStatus.addEventListener('change', () => {
    statusChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.status === filterStatus.value);
    });
    renderList();
  });
  if (filterTag) filterTag.addEventListener('change', renderList);
  sortBy.addEventListener('change', renderList);

  statusChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      filterStatus.value = chip.dataset.status;
      statusChips.forEach((c) => c.classList.toggle('active', c === chip));
      renderList();
    });
  });

  if (filterFavChip) {
    filterFavChip.addEventListener('click', () => {
      filterFavOnly = !filterFavOnly;
      filterFavChip.classList.toggle('active', filterFavOnly);
      renderList();
    });
  }

  if (filterTodayChip) {
    filterTodayChip.addEventListener('click', () => {
      filterTodayOnly = !filterTodayOnly;
      filterTodayChip.classList.toggle('active', filterTodayOnly);
      renderList();
    });
  }

  if (filterStalledChip) {
    filterStalledChip.addEventListener('click', () => {
      filterStalledOnly = !filterStalledOnly;
      filterStalledChip.classList.toggle('active', filterStalledOnly);
      renderList();
    });
  }

  if (toggleStatsBtn && statsPanel) {
    toggleStatsBtn.addEventListener('click', () => {
      const isHidden = statsPanel.classList.toggle('hidden');
      toggleStatsBtn.classList.toggle('active', !isHidden);
      if (!isHidden) renderStats();
    });
  }

  // Export & Import
  const downloadFile = (filename, content, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  exportJsonBtn.addEventListener('click', () => {
    if (!readings.length) return showToast('Lista vazia.');
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(`leituras-hq-${date}.json`, JSON.stringify(readings, null, 2), 'application/json');
    showToast('JSON exportado!');
  });

  exportCsvBtn.addEventListener('click', () => {
    if (!readings.length) return showToast('Lista vazia.');
    const headers = ['Nome', 'Capítulo', 'Tipo', 'Status', 'Publicadora', 'Autor', 'Gêneros', 'Link', 'Notas'];
    const esc = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = readings.map((r) =>
      [r.title, r.chapter, r.type, r.status, r.publisher, r.author, r.genres, r.url, r.notes].map(esc).join(',')
    );
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n');
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(`leituras-hq-${date}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('CSV exportado!');
  });

  if (exportMdBtn) {
    exportMdBtn.addEventListener('click', () => {
      if (!readings.length) return showToast('Lista vazia.');
      if (!globalThis.ReadingExtras?.generateMarkdownExport) return;
      const md = globalThis.ReadingExtras.generateMarkdownExport(readings);
      const date = new Date().toISOString().slice(0, 10);
      downloadFile(`leituras-hq-${date}.md`, md, 'text/markdown;charset=utf-8');
      showToast('Markdown exportado!');
    });
  }

  if (printPdfBtn) {
    printPdfBtn.addEventListener('click', () => {
      window.print();
    });
  }

  const mergeImportedReadings = async (imported) => {
    if (globalThis.ReadingExtras?.saveAutoBackup) {
      await globalThis.ReadingExtras.saveAutoBackup(readings, 'Pré-importação');
    }
    let added = 0;
    let updated = 0;
    for (const item of imported) {
      if (!item || !item.title || !item.url) continue;
      const idx = readings.findIndex(
        (r) => (item.id && r.id === item.id) || normalizeText(r.title) === normalizeText(item.title)
      );
      const cleanItem = {
        id: item.id || generateId(),
        title: String(item.title),
        chapter: String(item.chapter || ''),
        type: String(item.type || 'Mangá'),
        url: String(item.url),
        publisher: String(item.publisher || ''),
        status: String(item.status || 'Lendo'),
        author: String(item.author || ''),
        genres: String(item.genres || ''),
        tags: String(item.tags || ''),
        releaseDay: item.releaseDay != null ? String(item.releaseDay) : '',
        altUrls: Array.isArray(item.altUrls)
          ? item.altUrls.filter((a) => a && a.url).map((a) => ({ label: String(a.label || ''), url: String(a.url) }))
          : [],
        coverUrl: String(item.coverUrl || ''),
        rating: Math.max(0, Math.min(5, Number(item.rating) || 0)),
        notes: String(item.notes || ''),
        isFavorite: Boolean(item.isFavorite),
        relatedIds: Array.isArray(item.relatedIds) ? item.relatedIds : [],
        history: Array.isArray(item.history) ? item.history : [],
        createdAt: item.createdAt || Date.now(),
        updatedAt: item.updatedAt || Date.now()
      };
      if (idx >= 0) {
        const existing = readings[idx];
        const mergedAltMap = new Map();
        for (const a of Array.isArray(existing.altUrls) ? existing.altUrls : []) {
          if (a?.url) mergedAltMap.set(a.url, a);
        }
        for (const a of cleanItem.altUrls) {
          if (a?.url && !mergedAltMap.has(a.url)) mergedAltMap.set(a.url, a);
        }
        readings[idx] = {
          ...existing,
          ...cleanItem,
          id: existing.id,
          tags: cleanItem.tags || existing.tags || '',
          releaseDay: cleanItem.releaseDay !== '' ? cleanItem.releaseDay : (existing.releaseDay ?? ''),
          altUrls: Array.from(mergedAltMap.values()),
          rating: cleanItem.rating || existing.rating || 0,
          isFavorite: existing.isFavorite || cleanItem.isFavorite,
          relatedIds: Array.isArray(existing.relatedIds) && existing.relatedIds.length ? existing.relatedIds : cleanItem.relatedIds,
          history: existing.history?.length ? existing.history : cleanItem.history
        };
        updated++;
      } else {
        readings.push(cleanItem);
        added++;
      }
    }
    saveReadings();
    renderList();
    await renderAutoBackups();
    await runCloudSync(true);
    showToast(`Importado: ${added} novos, ${updated} atualizados.`);
  };

  importJsonBtn.addEventListener('click', () => importFileInput.click());
  if (importMalBtn) importMalBtn.addEventListener('click', () => importFileInput.click());

  importFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const isXml = file.name.toLowerCase().endsWith('.xml') || file.type.includes('xml');
      const imported = isXml && globalThis.ReadingExtras
        ? globalThis.ReadingExtras.parseMalXml(text)
        : JSON.parse(text);
      if (!Array.isArray(imported)) return showToast('Arquivo inválido.');
      await mergeImportedReadings(imported);
    } catch {
      showToast('Erro ao importar arquivo.');
    } finally {
      importFileInput.value = '';
    }
  });

  if (importAniListBtn && aniListUserInput) {
    importAniListBtn.addEventListener('click', async () => {
      if (!globalThis.ReadingExtras) return;
      const username = aniListUserInput.value.trim();
      if (!username) return showToast('Informe o usuário do AniList.');
      importAniListBtn.disabled = true;
      const prevText = importAniListBtn.textContent;
      importAniListBtn.textContent = '...';
      try {
        const imported = await globalThis.ReadingExtras.fetchAniListMangaList(username);
        await mergeImportedReadings(imported);
      } catch (err) {
        showToast(err.message || 'Erro ao importar do AniList.');
      } finally {
        importAniListBtn.disabled = false;
        importAniListBtn.textContent = prevText;
      }
    });
  }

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
    if (tabName === 'sites') renderEngines();
  };

  tabBtns.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  // Search Engines & Modal
  const openEngineModal = (eng = null) => {
    if (eng) {
      engineModalTitle.textContent = 'Editar Site de Busca';
      engineIdInput.value = eng.id || '';
      engineNameInput.value = eng.name || '';
      engineTemplateInput.value = eng.template || '';
      saveEngineBtn.textContent = 'Atualizar Site';
    } else {
      engineModalTitle.textContent = 'Cadastrar Site de Busca';
      engineIdInput.value = '';
      engineNameInput.value = '';
      engineTemplateInput.value = '';
      saveEngineBtn.textContent = 'Salvar Site';
    }
    engineModal.classList.remove('hidden');
    engineNameInput.focus();
  };

  const closeEngineModal = () => {
    engineModal.classList.add('hidden');
  };

  addEngineBtn.addEventListener('click', () => openEngineModal(null));
  closeEngineModalBtn.addEventListener('click', closeEngineModal);
  cancelEngineBtn.addEventListener('click', closeEngineModal);

  const renderEngines = async () => {
    if (!globalThis.SearchEngines) return;
    const engines = await globalThis.SearchEngines.getEngines();
    enginesCountBadge.textContent = String(engines.length);
    enginesList.innerHTML = '';

    if (!engines.length) {
      enginesEmptyState.classList.remove('hidden');
      return;
    }
    enginesEmptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();
    for (const eng of engines) {
      const card = document.createElement('div');
      card.className = 'engine-card';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'engine-check';
      cb.checked = eng.enabled !== false;
      cb.addEventListener('change', async () => {
        await globalThis.SearchEngines.toggleEngine(eng.id, cb.checked);
        syncCloudAction(
          () => window.SupabaseSync.upsertSearchEngine({ ...eng, enabled: cb.checked, updatedAt: Date.now() }),
          'pwa:engineToggleSync',
          'engines'
        );
        if (multiSearchInput.value.trim()) {
          await renderSearchResults(multiSearchInput.value.trim());
        }
      });
      card.appendChild(cb);

      const info = document.createElement('div');
      info.className = 'engine-info';
      const nameEl = document.createElement('span');
      nameEl.className = 'engine-name';
      nameEl.textContent = eng.name || eng.host;
      const urlEl = document.createElement('span');
      urlEl.className = 'engine-url';
      urlEl.textContent = eng.template;
      info.appendChild(nameEl);
      info.appendChild(urlEl);
      card.appendChild(info);

      const actions = document.createElement('div');
      actions.className = 'engine-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'small-icon-btn';
      editBtn.textContent = appIcons.edit || '✏️';
      editBtn.addEventListener('click', () => openEngineModal(eng));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-icon-btn';
      delBtn.textContent = appIcons.delete || '🗑️';
      delBtn.addEventListener('click', async () => {
        await globalThis.SearchEngines.removeEngine(eng.id);
        syncCloudAction(() => window.SupabaseSync.deleteSearchEngine(eng.id), 'pwa:engineDeleteSync', 'engines');
        await renderEngines();
        if (multiSearchInput.value.trim()) {
          await renderSearchResults(multiSearchInput.value.trim());
        }
        showToast('Site removido.');
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      card.appendChild(actions);
      frag.appendChild(card);
    }
    enginesList.appendChild(frag);
  };

  const renderSearchResults = async (term) => {
    const cleanTerm = (term || '').trim();
    searchResultsList.innerHTML = '';
    lastGeneratedUrls = [];

    if (!cleanTerm) {
      searchResultsHeader.classList.add('hidden');
      searchPromptEmpty.classList.remove('hidden');
      return;
    }

    const engines = await globalThis.SearchEngines.getEngines();
    const active = engines.filter((eng) => eng.enabled !== false && eng.template);

    if (!active.length) {
      searchResultsHeader.classList.add('hidden');
      searchPromptEmpty.classList.remove('hidden');
      return showToast('Marque ou cadastre ao menos um site.');
    }

    searchPromptEmpty.classList.add('hidden');
    searchResultsHeader.classList.remove('hidden');
    searchResultsCount.textContent = `${active.length} site(s) para "${cleanTerm}"`;

    const frag = document.createDocumentFragment();
    for (const eng of active) {
      const targetUrl = globalThis.SearchEngines.buildSearchUrl(eng.template, cleanTerm);
      if (!targetUrl) continue;
      lastGeneratedUrls.push(targetUrl);

      const card = document.createElement('article');
      card.className = 'g-card';
      card.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        window.open(targetUrl, '_blank', 'noopener');
      });

      const siteLine = document.createElement('div');
      siteLine.className = 'g-card-site';
      const siteName = document.createElement('span');
      siteName.textContent = eng.name || eng.host;
      const dot = document.createElement('span');
      dot.textContent = '•';
      const hostEl = document.createElement('span');
      hostEl.className = 'g-card-host';
      hostEl.textContent = eng.host || '';
      siteLine.appendChild(siteName);
      siteLine.appendChild(dot);
      siteLine.appendChild(hostEl);
      card.appendChild(siteLine);

      const link = document.createElement('a');
      link.className = 'g-card-title';
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `Buscar "${cleanTerm}" em ${eng.name || eng.host}`;
      card.appendChild(link);

      const urlLine = document.createElement('div');
      urlLine.className = 'g-card-url';
      urlLine.textContent = targetUrl;
      card.appendChild(urlLine);

      const snippet = document.createElement('div');
      snippet.className = 'g-card-snippet';
      snippet.textContent = `Pesquisa direta no catálogo de ${eng.name || eng.host}.`;
      card.appendChild(snippet);

      frag.appendChild(card);
    }
    searchResultsList.appendChild(frag);
  };

  openAllResultsBtn.addEventListener('click', () => {
    let blocked = false;
    for (const u of lastGeneratedUrls) {
      const win = window.open(u, '_blank', 'noopener');
      if (!win) blocked = true;
    }
    if (blocked) {
      showToast('Navegador bloqueou múltiplas abas — libere pop-ups para este site.');
    }
  });

  insertPlaceholderBtn.addEventListener('click', () => {
    const ph = globalThis.SearchEngines.PLACEHOLDER;
    if (!engineTemplateInput.value.includes(ph)) {
      engineTemplateInput.value += ph;
    }
    engineTemplateInput.focus();
  });

  engineForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = engineNameInput.value.trim();
    const template = engineTemplateInput.value.trim();
    if (!name || !template) return;

    const savedEng = await globalThis.SearchEngines.upsertEngine({
      id: engineIdInput.value.trim() || undefined,
      name,
      template
    });
    syncCloudAction(() => window.SupabaseSync.upsertSearchEngine(savedEng), 'pwa:engineUpsertSync', 'engines');
    closeEngineModal();
    await renderEngines();
    if (multiSearchInput.value.trim()) {
      await renderSearchResults(multiSearchInput.value.trim());
    }
    showToast('Site de busca salvo!');
  });

  const SEARCH_HISTORY_KEY = 'search_history';
  const AUTO_DOMAINS_KEY = 'auto_track_domains';
  const SITE_RULES_KEY = 'site_url_rules';
  const RULES_TS_KEY = 'rules_updated_at';
  const MAX_SEARCH_HISTORY = 15;

  const readJsonLocal = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const getSearchHistory = () => {
    const list = readJsonLocal(SEARCH_HISTORY_KEY, []);
    return Array.isArray(list) ? list : [];
  };

  const getRulesSnapshot = () => ({
    autoDomains: readJsonLocal(AUTO_DOMAINS_KEY, []),
    siteRules: readJsonLocal(SITE_RULES_KEY, {}),
    searchHistory: getSearchHistory(),
    updatedAt: Number(localStorage.getItem(RULES_TS_KEY) || 0)
  });

  const applyRulesSnapshot = (snap) => {
    if (!snap || typeof snap !== 'object') return;
    if (Array.isArray(snap.autoDomains)) {
      localStorage.setItem(AUTO_DOMAINS_KEY, JSON.stringify(snap.autoDomains));
    }
    if (snap.siteRules && typeof snap.siteRules === 'object') {
      localStorage.setItem(SITE_RULES_KEY, JSON.stringify(snap.siteRules));
    }
    if (Array.isArray(snap.searchHistory)) {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(snap.searchHistory.slice(0, MAX_SEARCH_HISTORY)));
    }
    if (snap.updatedAt) {
      localStorage.setItem(RULES_TS_KEY, String(snap.updatedAt));
    }
  };

  const pushRulesMetadataIfEnabled = () => {
    if (!window.SupabaseSync?.pushRulesMetadata) return;
    syncCloudAction(
      () => window.SupabaseSync.pushRulesMetadata(getRulesSnapshot()),
      'pwa:pushRules',
      'rules'
    );
  };

  const renderSearchHistory = () => {
    if (!searchHistoryBar || !searchHistoryChips) return;
    const history = getSearchHistory();
    searchHistoryChips.innerHTML = '';
    if (!history.length) {
      searchHistoryBar.classList.add('hidden');
      return;
    }
    searchHistoryBar.classList.remove('hidden');
    const frag = document.createDocumentFragment();
    for (const term of history) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'search-history-chip';
      chip.textContent = term;
      chip.title = term;
      chip.addEventListener('click', async () => {
        multiSearchInput.value = term;
        await renderSearchResults(term);
      });
      frag.appendChild(chip);
    }
    searchHistoryChips.appendChild(frag);
  };

  const addSearchHistoryTerm = (term) => {
    const clean = (term || '').trim();
    if (!clean) return;
    const prev = getSearchHistory().filter((t) => t.toLowerCase() !== clean.toLowerCase());
    const next = [clean, ...prev].slice(0, MAX_SEARCH_HISTORY);
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
    localStorage.setItem(RULES_TS_KEY, String(Date.now()));
    renderSearchHistory();
    pushRulesMetadataIfEnabled();
  };

  if (clearSearchHistoryBtn) {
    clearSearchHistoryBtn.addEventListener('click', () => {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify([]));
      localStorage.setItem(RULES_TS_KEY, String(Date.now()));
      renderSearchHistory();
      pushRulesMetadataIfEnabled();
    });
  }

  multiSearchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    addSearchHistoryTerm(multiSearchInput.value);
    await renderSearchResults(multiSearchInput.value);
  });

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Handle Android Web Share Target (?share_title=...&share_text=...&share_url=...)
  const handleShareTarget = () => {
    const params = new URLSearchParams(window.location.search);
    const sUrl = params.get('share_url') || '';
    const sText = params.get('share_text') || '';
    const sTitle = params.get('share_title') || '';
    if (!sUrl && !sText && !sTitle) return;

    const urlMatch = `${sUrl} ${sText}`.match(/https?:\/\/[^\s]+/i);
    const sharedUrl = urlMatch ? urlMatch[0] : '';
    const chapMatch = sharedUrl.match(
      /(?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[\/=\-_]+(\d+(?:[.,]\d+)?)/i
    );
    const sharedChap = chapMatch ? chapMatch[1].replace(',', '.') : '';
    const cleanTitle = (sTitle || sText.replace(sharedUrl, ''))
      .replace(/\s*[-–—|:]?\s*(?:Chapter|Cap[ií]tulo|Cap\.?|Ch\.?)\s*\d+.*$/i, '')
      .trim();

    window.history.replaceState(null, '', window.location.pathname);

    if (sharedUrl) {
      const baseUrl = globalThis.SiteRules ? globalThis.SiteRules.getSeriesUrl(sharedUrl) : sharedUrl;
      const normTitle = normalizeText(cleanTitle);
      const existing = readings.find(
        (r) => r.url === baseUrl || r.url === sharedUrl || (normTitle && normalizeText(r.title) === normTitle)
      );
      if (existing) {
        openEditModal({
          ...existing,
          chapter: sharedChap || existing.chapter,
          url: baseUrl || existing.url
        });
      } else {
        openEditModal(null);
        titleInput.value = cleanTitle;
        urlInput.value = baseUrl;
        chapterInput.value = sharedChap;
      }
      showToast('Link compartilhado carregado!');
    }
  };

  // PIN Lock & Data Integrity
  const refreshPinUI = async () => {
    if (!globalThis.SecuritySync) return;
    const cfg = await globalThis.SecuritySync.getPinConfig();
    if (lockNowBtn) {
      lockNowBtn.classList.toggle('hidden', !cfg.enabled);
    }
    if (pinStatusLabel) {
      pinStatusLabel.textContent = cfg.enabled ? '🔒 PIN ativo nesta sessão/dispositivo' : '🔓 PIN desativado';
    }
    if (removePinBtn) {
      removePinBtn.classList.toggle('hidden', !cfg.enabled);
    }
  };

  const showPinLockOverlay = () => {
    if (!pinLockOverlay) return;
    if (pinUnlockError) {
      pinUnlockError.textContent = '';
      pinUnlockError.classList.add('hidden');
    }
    if (pinUnlockInput) {
      pinUnlockInput.value = '';
    }
    pinLockOverlay.classList.remove('hidden');
    if (pinUnlockInput) {
      setTimeout(() => pinUnlockInput.focus(), 50);
    }
  };

  const hidePinLockOverlay = () => {
    if (!pinLockOverlay) return;
    pinLockOverlay.classList.add('hidden');
    if (pinUnlockError) {
      pinUnlockError.textContent = '';
      pinUnlockError.classList.add('hidden');
    }
    if (pinUnlockInput) pinUnlockInput.value = '';
  };

  const handlePinUnlock = async () => {
    if (!globalThis.SecuritySync || !pinUnlockInput) return;
    const ok = await globalThis.SecuritySync.verifyPin(pinUnlockInput.value);
    if (ok) {
      hidePinLockOverlay();
      return;
    }
    if (pinUnlockError) {
      pinUnlockError.textContent = 'PIN incorreto. Tente novamente.';
      pinUnlockError.classList.remove('hidden');
    }
    pinUnlockInput.value = '';
    pinUnlockInput.focus();
  };

  if (pinUnlockBtn) {
    pinUnlockBtn.addEventListener('click', handlePinUnlock);
  }
  if (pinUnlockInput) {
    pinUnlockInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handlePinUnlock();
      }
    });
  }
  if (lockNowBtn) {
    lockNowBtn.addEventListener('click', () => {
      if (!globalThis.SecuritySync) return;
      globalThis.SecuritySync.lockSession();
      showPinLockOverlay();
    });
  }
  if (pinForgotBtn) {
    pinForgotBtn.addEventListener('click', async () => {
      if (!globalThis.SecuritySync) return;
      const confirmed = window.confirm(
        'Redefinir o PIN irá apagar todas as leituras salvas localmente neste dispositivo. Deseja continuar?'
      );
      if (!confirmed) return;
      await globalThis.SecuritySync.removePin();
      readings = [];
      saveReadings();
      renderList();
      hidePinLockOverlay();
      await refreshPinUI();
      showToast('PIN redefinido e dados locais limpos.');
    });
  }
  if (savePinBtn && pinSetupInput) {
    savePinBtn.addEventListener('click', async () => {
      if (!globalThis.SecuritySync) return;
      try {
        await globalThis.SecuritySync.setPin(pinSetupInput.value);
        pinSetupInput.value = '';
        await refreshPinUI();
        showToast('PIN definido com sucesso!');
      } catch (err) {
        showToast(err.message || 'PIN inválido. Use 4 a 6 dígitos numéricos.');
      }
    });
  }
  if (removePinBtn) {
    removePinBtn.addEventListener('click', async () => {
      if (!globalThis.SecuritySync) return;
      await globalThis.SecuritySync.removePin();
      if (pinSetupInput) pinSetupInput.value = '';
      await refreshPinUI();
      showToast('PIN removido.');
    });
  }

  if (runIntegrityCheckBtn && integrityReportBox) {
    runIntegrityCheckBtn.addEventListener('click', () => {
      if (!globalThis.SecuritySync?.auditAndRepairReadings) return;
      const { readings: repaired, report } = globalThis.SecuritySync.auditAndRepairReadings(readings);
      if (report.fixedCount > 0) {
        readings = repaired;
        saveReadings();
        renderList();
      }
      integrityReportBox.innerHTML = '';
      const summary = document.createElement('p');
      summary.className = 'integrity-summary';
      summary.textContent =
        report.fixedCount > 0
          ? `🩺 ${report.total} obra(s) verificada(s) — ${report.fixedCount} registro(s) reparado(s).`
          : `✅ Biblioteca íntegra (${report.total} obra(s) verificada(s), nenhum problema encontrado).`;
      integrityReportBox.appendChild(summary);

      if (report.issues.length > 0) {
        const ul = document.createElement('ul');
        ul.className = 'integrity-issues-list';
        for (const issue of report.issues) {
          const li = document.createElement('li');
          li.textContent = issue;
          ul.appendChild(li);
        }
        integrityReportBox.appendChild(ul);
      }
      integrityReportBox.classList.remove('hidden');
      showToast(report.fixedCount > 0 ? 'Biblioteca reparada!' : 'Nenhum problema encontrado.');
    });
  }

  // Init
  const init = async () => {
    await initTheme();
    if (globalThis.SecuritySync) {
      const pinCfg = await globalThis.SecuritySync.getPinConfig();
      if (pinCfg.enabled && !globalThis.SecuritySync.isSessionUnlocked()) {
        showPinLockOverlay();
      }
      await refreshPinUI();
    }
    loadReadings();
    if (globalThis.ReadingExtras?.maybeDailyBackup) {
      await globalThis.ReadingExtras.maybeDailyBackup(readings);
    }
    await renderAutoBackups();
    if (globalThis.SearchEngines) {
      for (const r of readings) {
        await globalThis.SearchEngines.registerFromReadingUrl(r.url);
      }
      await renderEngines();
    }
    renderList();
    renderSearchHistory();
    try {
      await window.SupabaseSync.handleWebOAuthCallback();
    } catch {
      showToast('Erro ao finalizar login Google.');
    }
    await updateSyncUI();
    await refreshOfflineQueueBadge();
    await flushOfflineQueue();
    handleShareTarget();
    if (syncPrefs.syncOnStartup) {
      await runCloudSync(true);
    }
    if (globalThis.SearchEngines) {
      for (const r of readings) {
        await globalThis.SearchEngines.registerFromReadingUrl(r.url);
      }
      await renderEngines();
    }
  };

  init();
})();
