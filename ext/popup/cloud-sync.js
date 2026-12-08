// Cloud File-Sync Facade & Tombstones
const CLOUD_TOMBSTONES_KEY = 'chaptrack_cloud_tombstones_v1';
const cloudSyncClient = window.ChapTrackCloud?.createCloudSync
  ? window.ChapTrackCloud.createCloudSync({
      getPin: () =>
        globalThis.SecuritySync?.getSessionPin ? globalThis.SecuritySync.getSessionPin() : null
    })
  : window.ChapTrackCloud?.CloudSync || null;

const isFileCloudDestination = async () => {
  if (!cloudSyncClient) return false;
  const cfg = await cloudSyncClient.getConfig();
  return Boolean(cfg && cfg.destination && cfg.destination !== 'supabase');
};

const loadCloudTombstones = async () => {
  const stored = await chrome.storage.local.get(CLOUD_TOMBSTONES_KEY);
  const raw = stored[CLOUD_TOMBSTONES_KEY];
  return {
    readings: raw && raw.readings && typeof raw.readings === 'object' ? { ...raw.readings } : {},
    notifications:
      raw && raw.notifications && typeof raw.notifications === 'object'
        ? { ...raw.notifications }
        : {}
  };
};

const saveCloudTombstones = async (tombstones) => {
  const cutoff = Date.now() - 180 * 24 * 60 * 60 * 1000;
  const prune = (obj) => {
    const out = {};
    for (const [k, v] of Object.entries(obj || {})) {
      const ts = Number(v) || 0;
      if (ts > cutoff) out[k] = ts;
    }
    return out;
  };
  await chrome.storage.local.set({
    [CLOUD_TOMBSTONES_KEY]: {
      readings: prune(tombstones.readings),
      notifications: prune(tombstones.notifications)
    }
  });
};

const recordCloudTombstone = async (type, id) => {
  if (!id) return;
  const tombstones = await loadCloudTombstones();
  if (!tombstones[type]) tombstones[type] = {};
  tombstones[type][String(id)] = Date.now();
  await saveCloudTombstones(tombstones);
};

const resolveCloudPin = async (cfg, { interactive = false } = {}) => {
  if (!cfg || !cfg.encryptWithPin) return null;
  const cached = globalThis.SecuritySync?.getSessionPin
    ? globalThis.SecuritySync.getSessionPin()
    : '';
  if (cached) return cached;
  if (!interactive) return null;
  const entered = window.prompt(
    'Digite seu PIN para criptografar/descriptografar o arquivo na nuvem:'
  );
  const clean = String(entered || '').trim();
  if (!clean) {
    throw new Error('PIN obrigatório para sincronizar o arquivo criptografado.');
  }
  if (globalThis.SecuritySync?.verifyPin) {
    const pinCfg = await globalThis.SecuritySync.getPinConfig();
    if (pinCfg.enabled) {
      const ok = await globalThis.SecuritySync.verifyPin(clean);
      if (!ok) throw new Error('PIN incorreto.');
    } else if (globalThis.SecuritySync.setSessionPin) {
      globalThis.SecuritySync.setSessionPin(clean);
    }
  }
  return clean;
};

const buildLocalCloudSnapshot = async () => {
  const tombstones = await loadCloudTombstones();
  const activeReadingIds = new Set(readings.map((r) => String(r.id)));
  const readingTombstones = Object.entries(tombstones.readings || {})
    .filter(([id]) => !activeReadingIds.has(id))
    .map(([id, ts]) => ({ id, deletedAt: Number(ts) || Date.now(), updatedAt: Number(ts) || Date.now() }));

  const activeNotifIds = new Set(notifications.map((n) => String(n.id)));
  const notifTombstones = Object.entries(tombstones.notifications || {})
    .filter(([id]) => !activeNotifIds.has(id))
    .map(([id, ts]) => ({ id, deletedAt: Number(ts) || Date.now(), updatedAt: Number(ts) || Date.now() }));

  const searchEngines = globalThis.SearchEngines ? await globalThis.SearchEngines.getEngines() : [];
  const appearance = globalThis.AppPreferences
    ? await globalThis.AppPreferences.getAppearanceSnapshot()
    : null;
  const rules = await getRulesMetadataSnapshot();

  return {
    readings: [...readings, ...readingTombstones],
    searchEngines,
    appearance,
    rules,
    notifications: [...notifications, ...notifTombstones]
  };
};

const applyMergedCloudSnapshot = async (merged) => {
  if (!merged || typeof merged !== 'object') return;
  const tombstones = await loadCloudTombstones();

  if (syncPrefs.syncReadings && Array.isArray(merged.readings)) {
    const nextReadings = [];
    const nextReadingTombstones = { ...tombstones.readings };
    for (const item of merged.readings) {
      if (!item || !item.id) continue;
      if (Number(item.deletedAt) > 0) {
        nextReadingTombstones[String(item.id)] = Math.max(
          Number(nextReadingTombstones[String(item.id)]) || 0,
          Number(item.deletedAt) || Date.now()
        );
      } else {
        delete nextReadingTombstones[String(item.id)];
        nextReadings.push(item);
      }
    }
    tombstones.readings = nextReadingTombstones;
    readings = nextReadings;
    await saveReadings();
    renderList();
  }

  if (syncPrefs.syncSearchEngines && globalThis.SearchEngines && Array.isArray(merged.searchEngines)) {
    await globalThis.SearchEngines.saveEngines(merged.searchEngines);
    await renderEngines();
  }

  if (syncPrefs.syncAppearance && globalThis.AppPreferences && merged.appearance) {
    await globalThis.AppPreferences.applyAppearanceSnapshot(merged.appearance);
    applyModeIcon(merged.appearance.mode);
    appIcons = await globalThis.AppPreferences.getIcons();
    applyIconsToStaticUI();
    renderList();
    renderEngines();
    if ($('tab-settings').classList.contains('active')) {
      renderThemesGrid();
    }
  }

  if (syncPrefs.syncRules && merged.rules && typeof merged.rules === 'object') {
    const r = merged.rules;
    await chrome.storage.local.set({
      [AUTO_DOMAINS_KEY]: Array.isArray(r.autoDomains) ? r.autoDomains : [],
      site_url_rules: r.siteRules && typeof r.siteRules === 'object' ? r.siteRules : {},
      [SEARCH_HISTORY_KEY]: Array.isArray(r.searchHistory) ? r.searchHistory : [],
      [RULES_UPDATED_AT_KEY]: Number(r.updatedAt) || Date.now()
    });
    if (globalThis.SiteRules) {
      siteRulesCache = await globalThis.SiteRules.getAllRules();
    }
    await renderSearchHistory();
    if ($('tab-settings').classList.contains('active')) {
      await refreshAutoDomainsUI();
      await refreshSiteRulesUI();
    }
  }

  if (Array.isArray(merged.notifications)) {
    const nextNotifs = [];
    const nextNotifTombstones = { ...tombstones.notifications };
    for (const n of merged.notifications) {
      if (!n || !n.id) continue;
      if (Number(n.deletedAt) > 0) {
        nextNotifTombstones[String(n.id)] = Math.max(
          Number(nextNotifTombstones[String(n.id)]) || 0,
          Number(n.deletedAt) || Date.now()
        );
      } else {
        delete nextNotifTombstones[String(n.id)];
        nextNotifs.push(n);
      }
    }
    tombstones.notifications = nextNotifTombstones;
    notifications = nextNotifs;
    await saveNotifications();
    updateNotificationsBadge();
    if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
      renderNotifications();
    }
  }

  await saveCloudTombstones(tombstones);
};

const runCloudFileSync = async (mode = 'sync', silent = false) => {
  if (!cloudSyncClient) return;
  try {
    const cfg = await cloudSyncClient.getConfig();
    const connected = await cloudSyncClient.isConnected(cfg.destination);
    if (!connected) {
      await updateSyncUI();
      if (!silent) {
        const label = cloudSyncClient.PROVIDER_LABELS[cfg.destination] || cfg.destination;
        showToast(`Conecte sua conta ${label} nas configurações para sincronizar.`);
      }
      return;
    }
    const pin = await resolveCloudPin(cfg, { interactive: !silent });
    if (cfg.encryptWithPin && !pin) {
      return;
    }
    await updateSyncUI('syncing');
    const localData = await buildLocalCloudSnapshot();
    const res = await cloudSyncClient.runSync({ localData, mode, pin });
    if (res && res.synced && res.merged) {
      await applyMergedCloudSnapshot(res.merged);
      if (!silent) {
        const label = res.label || cloudSyncClient.PROVIDER_LABELS[cfg.destination] || 'nuvem';
        if (mode === 'push') {
          showToast(`Biblioteca enviada para ${label}!`);
        } else if (mode === 'pull') {
          showToast(`Biblioteca recebida de ${label}!`);
        } else {
          showToast(`Sincronizado com ${label}!`);
        }
      }
    }
  } catch (err) {
    if (globalThis.AppLogger) {
      globalThis.AppLogger.logError(`popup:cloudFileSync:${mode}`, err);
    }
    if (!silent) showToast(err.message || 'Erro ao sincronizar na nuvem.');
  } finally {
    await updateSyncUI();
  }
};

