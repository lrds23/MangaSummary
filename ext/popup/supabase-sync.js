// Supabase & Cloud Sync UI & Actions
const updateSyncUI = async (stateOverride = null) => {
  if (stateOverride === 'syncing') {
    syncDot.className = 'sync-dot syncing';
    syncStatusText.textContent = 'Sincronizando...';
    return;
  }

  if (cloudSyncClient) {
    const cloudCfg = await cloudSyncClient.getConfig();
    if (cloudCfg && cloudCfg.destination && cloudCfg.destination !== 'supabase') {
      const label = cloudSyncClient.PROVIDER_LABELS[cloudCfg.destination] || cloudCfg.destination;
      const connected = await cloudSyncClient.isConnected(cloudCfg.destination);
      if (connected) {
        const accountLabel =
          typeof cloudSyncClient.getAccountLabel === 'function'
            ? await cloudSyncClient.getAccountLabel(cloudCfg.destination)
            : '';
        syncDot.className = 'sync-dot online';
        syncStatusText.textContent = accountLabel
          ? `${label} • ${accountLabel}`
          : `${label} • Conectado`;
        googleLoginBtn.classList.add('hidden');
        syncNowBtn.classList.remove('hidden');
        logoutBtn.classList.remove('hidden');
      } else {
        syncDot.className = 'sync-dot offline';
        syncStatusText.textContent = `${label} • Desconectado`;
        googleLoginBtn.classList.remove('hidden');
        syncNowBtn.classList.add('hidden');
        logoutBtn.classList.add('hidden');
      }
      return;
    }
  }

  if (!window.SupabaseSync) return;
  const cfg = await window.SupabaseSync.getConfig();
  const session = await window.SupabaseSync.getSession();

  if (session && session.user) {
    syncDot.className = 'sync-dot online';
    syncStatusText.textContent = session.user.email || 'Conectado';
    googleLoginBtn.classList.add('hidden');
    syncNowBtn.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
  } else {
    syncDot.className = 'sync-dot offline';
    syncStatusText.textContent = cfg.isConfigured ? 'Desconectado' : 'Modo local (configure)';
    googleLoginBtn.classList.remove('hidden');
    syncNowBtn.classList.add('hidden');
    logoutBtn.classList.add('hidden');
  }
};

const normalizeGlobalMarinateRule = (raw) => {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    notificationsEnabled: src.notificationsEnabled !== false,
    marinateDays: Math.max(0, Math.floor(Number(src.marinateDays) || 0)),
    marinateUntil: Math.max(0, Number(src.marinateUntil) || 0),
    marinateMinChapters: Math.max(0, Math.floor(Number(src.marinateMinChapters) || 0))
  };
};

const getRulesMetadataSnapshot = async () => {
  const stored = await chrome.storage.local.get([
    AUTO_DOMAINS_KEY,
    'site_url_rules',
    SEARCH_HISTORY_KEY,
    GLOBAL_MARINATE_KEY,
    RULES_UPDATED_AT_KEY
  ]);
  return {
    autoDomains: Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [],
    siteRules:
      stored.site_url_rules && typeof stored.site_url_rules === 'object' ? stored.site_url_rules : {},
    searchHistory: Array.isArray(stored[SEARCH_HISTORY_KEY]) ? stored[SEARCH_HISTORY_KEY] : [],
    globalMarinate: normalizeGlobalMarinateRule(stored[GLOBAL_MARINATE_KEY]),
    updatedAt: Number(stored[RULES_UPDATED_AT_KEY]) || 0
  };
};

const applyRulesMetadataSnapshot = async (r) => {
  if (!r || typeof r !== 'object') return;
  const payload = {
    [AUTO_DOMAINS_KEY]: Array.isArray(r.autoDomains) ? r.autoDomains : [],
    site_url_rules: r.siteRules && typeof r.siteRules === 'object' ? r.siteRules : {},
    [SEARCH_HISTORY_KEY]: Array.isArray(r.searchHistory) ? r.searchHistory : [],
    [RULES_UPDATED_AT_KEY]: Number(r.updatedAt) || Date.now()
  };
  if (r.globalMarinate && typeof r.globalMarinate === 'object') {
    payload[GLOBAL_MARINATE_KEY] = normalizeGlobalMarinateRule(r.globalMarinate);
  }
  await chrome.storage.local.set(payload);
  if (globalThis.SiteRules) {
    siteRulesCache = await globalThis.SiteRules.getAllRules();
  }
  await renderSearchHistory();
  if ($('tab-settings').classList.contains('active')) {
    await refreshAutoDomainsUI();
    await refreshSiteRulesUI();
    if (typeof refreshGlobalMarinateUI === 'function') await refreshGlobalMarinateUI();
  }
};

const pushRulesIfEnabled = async () => {
  await chrome.storage.local.set({ [RULES_UPDATED_AT_KEY]: Date.now() });
  const isFile = await isFileCloudDestination();
  if (!isFile && !window.SupabaseSync?.pushRulesMetadata) return;
  syncCloudAction(
    async () => {
      const snap = await getRulesMetadataSnapshot();
      await window.SupabaseSync.pushRulesMetadata(snap);
    },
    'popup:pushRules',
    'rules'
  );
};

const refreshOfflineQueueBadge = async () => {
  if (!offlineQueueBtn || !globalThis.SecuritySync?.getQueue) return;
  const queue = await globalThis.SecuritySync.getQueue();
  const count = Array.isArray(queue) ? queue.length : 0;
  if (count > 0) {
    offlineQueueBtn.innerHTML = `${heroIcon('signal', 14)}<span>${count}</span>`;
    offlineQueueBtn.title = `${count} alteração(ões) pendente(s) de sincronização (clique para reenviar)`;
    offlineQueueBtn.classList.remove('hidden');
  } else {
    offlineQueueBtn.innerHTML = `${heroIcon('signal', 14)}<span>0</span>`;
    offlineQueueBtn.classList.add('hidden');
  }
};

const enqueueSyncOps = async (queueOp) => {
  if (!globalThis.SecuritySync?.enqueueSyncOp || !queueOp) return;
  const ops = Array.isArray(queueOp) ? queueOp : [queueOp];
  for (const op of ops) {
    if (op && op.id && (op.type === 'upsert' || op.type === 'delete')) {
      await globalThis.SecuritySync.enqueueSyncOp(op);
    }
  }
  await refreshOfflineQueueBadge();
};

const flushOfflineQueue = async (manual = false) => {
  if (!globalThis.SecuritySync?.flushQueue || !window.SupabaseSync) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (manual) showToast('Sem conexão no momento.');
    return;
  }
  try {
    const ctx = await window.SupabaseSync.ensureValidSession();
    if (!ctx) {
      if (manual) showToast('Faça login para sincronizar a fila.');
      return;
    }
    const res = await globalThis.SecuritySync.flushQueue(window.SupabaseSync);
    await refreshOfflineQueueBadge();
    if (res.processed > 0) {
      showToast(`${res.processed} alteração(ões) pendente(s) sincronizada(s)!`);
      await updateSyncUI();
    } else if (manual && res.remaining > 0) {
      showToast('Algumas alterações ainda aguardam conexão.');
    } else if (manual && res.remaining === 0) {
      showToast('Nenhuma alteração pendente.');
    }
  } catch (err) {
    if (globalThis.AppLogger) {
      globalThis.AppLogger.logError('popup:flushOfflineQueue', err);
    }
    if (manual) showToast('Erro ao reenviar fila offline.');
  }
};

if (offlineQueueBtn) {
  offlineQueueBtn.addEventListener('click', () => flushOfflineQueue(true));
}
window.addEventListener('online', async () => {
  if (await isFileCloudDestination()) {
    await runCloudSync(true);
  } else {
    await flushOfflineQueue(false);
  }
});

const syncCloudAction = async (fn, source, category = 'readings', queueOp = null) => {
  if (!syncPrefs.autoSyncOnChange) return;
  if (category === 'readings' && !syncPrefs.syncReadings) return;
  if (category === 'engines' && !syncPrefs.syncSearchEngines) return;
  if (category === 'appearance' && !syncPrefs.syncAppearance) return;
  if (category === 'rules' && !syncPrefs.syncRules) return;

  if (await isFileCloudDestination()) {
    if (category === 'appearance') return;
    try {
      const cfg = await cloudSyncClient.getConfig();
      if (!(await cloudSyncClient.isConnected(cfg.destination))) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (cfg.encryptWithPin) {
        const pin = await resolveCloudPin(cfg, { interactive: false });
        if (!pin) return;
      }
      cloudSyncClient.scheduleAutoSync(
        buildLocalCloudSnapshot,
        async (err, res) => {
          try {
            if (err) {
              if (globalThis.AppLogger) {
                globalThis.AppLogger.logError(source || 'popup:cloudAutoSync', err);
              }
              showToast(err.message || 'Erro ao sincronizar na nuvem.');
            } else if (res && res.synced && res.merged && res.localChanged) {
              await applyMergedCloudSnapshot(res.merged);
            }
          } finally {
            await updateSyncUI();
          }
        },
        2000
      );
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError(source || 'popup:cloudAutoSync', err);
      }
    }
    return;
  }

  if (!window.SupabaseSync) return;
  try {
    const session = await window.SupabaseSync.getSession();
    if (!session || !session.user) return;
    if (queueOp && typeof navigator !== 'undefined' && navigator.onLine === false) {
      await enqueueSyncOps(queueOp);
      showToast('Offline: alteração salva na fila de sincronização.');
      return;
    }
    await updateSyncUI('syncing');
    await fn();
  } catch (err) {
    if (
      queueOp &&
      globalThis.SecuritySync &&
      (globalThis.SecuritySync.isNetworkError(err) ||
        (typeof navigator !== 'undefined' && navigator.onLine === false))
    ) {
      await enqueueSyncOps(queueOp);
      showToast('Sem conexão: alteração salva na fila.');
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

const runCloudSync = async (silent = false) => {
  if (await isFileCloudDestination()) {
    return runCloudFileSync('sync', silent);
  }
  if (!window.SupabaseSync) return;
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
        await saveReadings();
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
        applyIconsToStaticUI();
        renderList();
        renderEngines();
        if ($('tab-settings').classList.contains('active')) {
          renderThemesGrid();
        }
        anySynced = true;
      }
    }
    if (syncPrefs.syncRules && window.SupabaseSync.syncRulesMetadata) {
      const localRulesSnap = await getRulesMetadataSnapshot();
      const rulesRes = await window.SupabaseSync.syncRulesMetadata(localRulesSnap);
      if (rulesRes.synced && rulesRes.rules) {
        if (rulesRes.source === 'remote') {
          await applyRulesMetadataSnapshot(rulesRes.rules);
        } else if (rulesRes.source === 'local' && rulesRes.rules.updatedAt) {
          await chrome.storage.local.set({ [RULES_UPDATED_AT_KEY]: rulesRes.rules.updatedAt });
        }
        anySynced = true;
      }
    }
    if (window.SupabaseSync.syncNotifications) {
      const notifRes = await window.SupabaseSync.syncNotifications(notifications);
      if (notifRes.synced) {
        notifications = Array.isArray(notifRes.notifications) ? notifRes.notifications : [];
        await saveNotifications();
        updateNotificationsBadge();
        if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
          renderNotifications();
        }
        anySynced = true;
      }
    }
    if (anySynced && !silent) showToast('Sincronizado com a nuvem!');
  } catch (err) {
    if (globalThis.AppLogger) {
      globalThis.AppLogger.logError('popup:runCloudSync', err);
    }
    if (!silent) showToast(err.message || 'Erro ao sincronizar.');
  } finally {
    await updateSyncUI();
  }
};

