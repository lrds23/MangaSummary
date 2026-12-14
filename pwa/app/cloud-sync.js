  const CLOUD_TOMBSTONES_KEY = 'chaptrack_cloud_tombstones_v1';
  const TOMBSTONE_TTL_MS = 180 * 24 * 60 * 60 * 1000;
  let lastCloudSyncError = null;

  const pruneTombstones = (obj) => {
    const cutoff = Date.now() - TOMBSTONE_TTL_MS;
    return Object.fromEntries(Object.entries(obj || {}).filter(([, v]) => Number(v) > cutoff).map(([k, v]) => [k, Number(v)]));
  };

  const loadCloudTombstones = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(CLOUD_TOMBSTONES_KEY) || '{}');
      return {
        readings: raw?.readings && typeof raw.readings === 'object' ? { ...raw.readings } : {},
        searchEngines: raw?.searchEngines && typeof raw.searchEngines === 'object' ? { ...raw.searchEngines } : {},
        notifications: raw?.notifications && typeof raw.notifications === 'object' ? { ...raw.notifications } : {}
      };
    } catch { return { readings: {}, searchEngines: {}, notifications: {} }; }
  };

  const saveCloudTombstones = (tombstones) => {
    try {
      localStorage.setItem(CLOUD_TOMBSTONES_KEY, JSON.stringify({
        readings: pruneTombstones(tombstones.readings),
        searchEngines: pruneTombstones(tombstones.searchEngines),
        notifications: pruneTombstones(tombstones.notifications)
      }));
    } catch {}
  };

  const recordCloudTombstones = (ids, type = 'readings') => {
    const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
    if (!list.length) return;
    const tombstones = loadCloudTombstones();
    const bucket = tombstones[type] || (tombstones[type] = {});
    const now = Date.now();
    for (const id of list) bucket[String(id)] = now;
    saveCloudTombstones(tombstones);
  };

  const recordCloudTombstone = (id, type = 'readings') => recordCloudTombstones([id], type);

  const removeCloudTombstone = (id, type = 'readings') => {
    if (!id) return;
    const tombstones = loadCloudTombstones();
    if (tombstones[type]?.[String(id)]) { delete tombstones[type][String(id)]; saveCloudTombstones(tombstones); }
  };

  const updateCloudSyncStatus = (status, message = '') => {
    if (status === 'error') {
      lastCloudSyncError = message || 'Erro ao sincronizar.';
      if (syncDot) syncDot.className = 'sync-dot offline';
      if (syncStatusText) {
        syncStatusText.textContent = lastCloudSyncError;
        syncStatusText.title = lastCloudSyncError;
      }
      return;
    }
    lastCloudSyncError = null;
    if (syncStatusText) syncStatusText.title = '';
  };

  const formatCloudSyncError = (err, label = 'nuvem') => {
    if (err?.code === 'PIN_REQUIRED') return 'Arquivo criptografado: desbloqueie o PIN para sincronizar.';
    if (err?.code === 'INVALID_PIN') return 'PIN incorreto para o arquivo na nuvem.';
    const isAuthErr = err?.code === 'TOKEN_EXPIRED' || err?.status === 401 || /TOKEN_EXPIRED|unauthorized|401/i.test(String(err?.message || ''));
    return isAuthErr
      ? `Sessão expirada (${label}). Reconecte sua conta nas Configurações.`
      : err?.message || `Erro ao sincronizar com ${label}.`;
  };

  const getCloudSync = () => {
    if (cloudSyncInstance) return cloudSyncInstance;
    if (window.ChapTrackCloud?.createCloudSync) {
      cloudSyncInstance = window.ChapTrackCloud.createCloudSync({
        getPin: () => cachedCloudPin
      });
      return cloudSyncInstance;
    }
    return window.ChapTrackCloud?.CloudSync || null;
  };

  const getActiveCloudDestination = async () => {
    const cs = getCloudSync();
    if (!cs) return 'supabase';
    try {
      const cfg = await cs.getConfig();
      return cfg?.destination || 'supabase';
    } catch {
      return 'supabase';
    }
  };

  const obtainCloudPin = async (allowPrompt = true) => {
    if (cachedCloudPin) return cachedCloudPin;
    if (!allowPrompt) return null;
    const entered = window.prompt(
      'Digite seu PIN (4 a 6 dígitos) para criptografar/descriptografar o arquivo na nuvem:'
    );
    if (entered === null) return null;
    const clean = String(entered).trim();
    if (!clean) return null;
    if (globalThis.SecuritySync) {
      const pinCfg = await globalThis.SecuritySync.getPinConfig();
      if (pinCfg.enabled) {
        const ok = await globalThis.SecuritySync.verifyPin(clean);
        if (!ok) {
          showToast('PIN incorreto.');
          return null;
        }
      }
    }
    cachedCloudPin = clean;
    return clean;
  };

  const buildTombstoneEntries = (items, tombMap) => {
    const activeIds = new Set(items.map((x) => String(x.id)));
    return Object.entries(tombMap || {})
      .filter(([id]) => !activeIds.has(id))
      .map(([id, ts]) => ({ id, deletedAt: Number(ts) || Date.now(), updatedAt: Number(ts) || Date.now() }));
  };

  const mergeTombstoneList = (items, tombMap, transform) => {
    const nextItems = [];
    const nextTombs = { ...tombMap };
    for (const item of items) {
      if (!item || typeof item !== 'object' || !item.id) continue;
      if (Number(item.deletedAt) > 0) {
        nextTombs[String(item.id)] = Math.max(Number(nextTombs[String(item.id)]) || 0, Number(item.deletedAt) || Date.now());
      } else {
        delete nextTombs[String(item.id)];
        nextItems.push(transform ? transform(item) : item);
      }
    }
    return { nextItems, nextTombs };
  };

  const collectLocalCloudData = async () => {
    const tombstones = loadCloudTombstones();
    const searchEngines = globalThis.SearchEngines ? await globalThis.SearchEngines.getEngines() : [];
    const engTombs = globalThis.SearchEngines?.getTombstones ? await globalThis.SearchEngines.getTombstones() : {};
    for (const [id, v] of Object.entries(engTombs)) {
      tombstones.searchEngines[id] = Math.max(Number(tombstones.searchEngines[id]) || 0, Number(v?.deletedAt) || 0);
    }
    return {
      readings: [...readings, ...buildTombstoneEntries(readings, tombstones.readings)],
      searchEngines: [...searchEngines, ...buildTombstoneEntries(searchEngines, tombstones.searchEngines)],
      rules: getRulesSnapshot(),
      notifications: [...notifications, ...buildTombstoneEntries(notifications, tombstones.notifications)]
    };
  };

  const applyMergedCloudData = async (merged) => {
    if (!merged || typeof merged !== 'object') return;
    const tombstones = loadCloudTombstones();
    if (syncPrefs.syncReadings && Array.isArray(merged.readings)) {
      const res = mergeTombstoneList(merged.readings, tombstones.readings, (r) => ({
        ...r,
        altTitles: normalizeAltTitlesList(r.altTitles),
        relations: normalizeRelationsList(r.relations)
      }));
      tombstones.readings = res.nextTombs;
      readings = res.nextItems;
      saveReadings();
      renderList();
    }
    if (syncPrefs.syncSearchEngines && globalThis.SearchEngines && Array.isArray(merged.searchEngines)) {
      const res = mergeTombstoneList(merged.searchEngines, tombstones.searchEngines);
      tombstones.searchEngines = res.nextTombs;
      if (globalThis.SearchEngines.syncTombstones) await globalThis.SearchEngines.syncTombstones(res.nextTombs);
      await globalThis.SearchEngines.saveEngines(res.nextItems);
      await renderEngines();
    }
    if (syncPrefs.syncRules && merged.rules) {
      applyRulesSnapshot(merged.rules);
      renderSearchHistory();
      if (typeof renderGlobalMarinateUI === 'function') renderGlobalMarinateUI();
      await refreshAutoDomainsUI();
      await refreshSiteRulesUI();
    }
    if (Array.isArray(merged.notifications)) {
      const res = mergeTombstoneList(merged.notifications, tombstones.notifications);
      tombstones.notifications = res.nextTombs;
      notifications = res.nextItems;
      saveNotifications();
      if (typeof runChapterNotificationsCleanup === 'function') runChapterNotificationsCleanup({ render: true });
      if (typeof updateNotificationsBadge === 'function') updateNotificationsBadge();
      if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
        renderNotificationsModal();
      }
    }
    saveCloudTombstones(tombstones);
  };

  const executeFileCloudSync = async (mode = 'sync', silent = false) => {
    const cs = getCloudSync();
    if (!cs) {
      if (!silent) showToast('Módulo de sincronização em nuvem indisponível.');
      return { synced: false };
    }
    const cfg = await cs.getConfig();
    const label = cs.PROVIDER_LABELS?.[cfg.destination] || cfg.destination;
    const connected = await cs.isConnected(cfg.destination);
    if (!connected) {
      await updateSyncUI();
      if (!silent) {
        showToast(`Conecte sua conta ${label} em Configurações → Sincronização.`);
      }
      return { synced: false, reason: 'not_connected' };
    }

    let pin = cachedCloudPin;
    if (cfg.encryptWithPin && !pin) {
      pin = await obtainCloudPin(!silent);
      if (!pin) {
        const pinHint = 'PIN necessário: desbloqueie o PIN para sincronizar com criptografia.';
        updateCloudSyncStatus('error', pinHint);
        if (!silent) showToast(pinHint);
        return { synced: false, reason: 'pin_cancelled' };
      }
    }

    updateCloudSyncStatus('ok');
    await updateSyncUI('syncing');
    try {
      const localData = await collectLocalCloudData();
      let res;
      try {
        res = await cs.runSync({ localData, mode, pin });
      } catch (err) {
        if ((err?.code === 'PIN_REQUIRED' || err?.code === 'INVALID_PIN') && !silent) {
          cachedCloudPin = null;
          if (err.code === 'INVALID_PIN') {
            showToast('PIN incorreto para o arquivo na nuvem. Tente novamente.');
          }
          const retryPin = await obtainCloudPin(true);
          if (!retryPin) throw err;
          res = await cs.runSync({ localData, mode, pin: retryPin });
        } else {
          throw err;
        }
      }

      if (res?.synced && res.merged && (mode !== 'push' || res.localChanged)) {
        await applyMergedCloudData(res.merged);
      }

      if (res?.synced) {
        updateCloudSyncStatus('ok');
        if (!silent) {
          if (mode === 'push') showToast(`Enviado para ${label} (${readings.length} leituras)!`);
          else if (mode === 'pull') showToast(`Recebido de ${label} (${readings.length} leituras)!`);
          else showToast(`Sincronizado com ${label}!`);
        }
      } else if (res?.error) {
        const msg = formatCloudSyncError(new Error(res.error), label);
        updateCloudSyncStatus('error', msg);
        if (!silent) showToast(msg);
      }
      return res || { synced: false };
    } catch (err) {
      if (globalThis.AppLogger) {
        await globalThis.AppLogger.logError(`cloud:${mode}`, err);
      }
      const msg = formatCloudSyncError(err, label);
      updateCloudSyncStatus('error', msg);
      if (!silent) {
        showToast(msg);
        addSystemNotification({
          type: 'error',
          title: `Erro de sincronização (${label})`,
          message: msg
        });
      }
      return { synced: false, error: err };
    } finally {
      await updateSyncUI();
    }
  };

  // Sync UI
  const applySyncUIState = (isOnline, text) => {
    if (isOnline && lastCloudSyncError) {
      syncDot.className = 'sync-dot offline';
      syncStatusText.textContent = lastCloudSyncError;
      syncStatusText.title = lastCloudSyncError;
    } else {
      if (!isOnline) lastCloudSyncError = null;
      syncDot.className = isOnline ? 'sync-dot online' : 'sync-dot offline';
      syncStatusText.textContent = text;
      syncStatusText.title = '';
    }
    googleLoginBtn.classList.toggle('hidden', isOnline);
    syncNowBtn.classList.toggle('hidden', !isOnline);
    logoutBtn.classList.toggle('hidden', !isOnline);
  };

  const updateSyncUI = async (stateOverride = null) => {
    if (stateOverride === 'syncing') {
      syncDot.className = 'sync-dot syncing';
      syncStatusText.textContent = 'Sincronizando...';
      return;
    }
    const dest = await getActiveCloudDestination();
    if (dest !== 'supabase') {
      const cs = getCloudSync();
      const label = cs?.PROVIDER_LABELS?.[dest] || dest;
      const connected = cs ? await cs.isConnected(dest) : false;
      const account = connected && cs?.getAccountLabel ? await cs.getAccountLabel(dest) : '';
      applySyncUIState(connected, connected ? (account ? `${label} • ${account}` : `${label} conectado`) : `${label} (desconectado)`);
      return;
    }
    const cfg = await window.SupabaseSync.getConfig();
    const session = await window.SupabaseSync.getSession();
    const online = Boolean(session && session.user);
    applySyncUIState(online, online ? session.user.email || 'Conectado' : cfg.isConfigured ? 'Desconectado' : 'Modo local (configure ⚙)');
  };

  const runCloudSync = async (silent = false) => {
    const dest = await getActiveCloudDestination();
    if (dest !== 'supabase') {
      await executeFileCloudSync('sync', silent);
      return;
    }
    try {
      const ctx = await window.SupabaseSync.ensureValidSession();
      if (!ctx) {
        await updateSyncUI();
        return;
      }
      await updateSyncUI('syncing');
      updateCloudSyncStatus('ok');
      let anySynced = false;
      if (syncPrefs.syncReadings) {
        const result = await window.SupabaseSync.syncReadings(readings);
        if (result.synced) {
          readings = result.readings.map((r) => (r && typeof r === 'object'
            ? { ...r, altTitles: normalizeAltTitlesList(r.altTitles), relations: normalizeRelationsList(r.relations) }
            : r));
          saveReadings();
          renderList();
          anySynced = true;
        }
      }
      if (syncPrefs.syncSearchEngines && globalThis.SearchEngines && window.SupabaseSync.syncSearchEngines) {
        const engRes = await window.SupabaseSync.syncSearchEngines(await globalThis.SearchEngines.getEngines());
        if (engRes.synced) { await globalThis.SearchEngines.saveEngines(engRes.engines); await renderEngines(); anySynced = true; }
      }
      if (syncPrefs.syncAppearance && globalThis.AppPreferences && window.SupabaseSync.syncAppearance) {
        const appRes = await window.SupabaseSync.syncAppearance(await globalThis.AppPreferences.getAppearanceSnapshot());
        if (appRes.synced && appRes.appearance) {
          await globalThis.AppPreferences.applyAppearanceSnapshot(appRes.appearance);
          applyModeIcon(appRes.appearance.mode);
          appIcons = await globalThis.AppPreferences.getIcons();
          renderList();
          renderEngines();
          if ($('tab-settings').classList.contains('active')) renderThemesGrid();
          anySynced = true;
        }
      }
      if (syncPrefs.syncRules && window.SupabaseSync.syncRulesMetadata) {
        const rulesRes = await window.SupabaseSync.syncRulesMetadata(getRulesSnapshot());
        if (rulesRes.synced && rulesRes.rules) {
          if (rulesRes.source === 'remote') {
            applyRulesSnapshot(rulesRes.rules);
            renderSearchHistory();
            if (typeof renderGlobalMarinateUI === 'function') renderGlobalMarinateUI();
            await refreshAutoDomainsUI();
            await refreshSiteRulesUI();
          } else if (rulesRes.source === 'local' && rulesRes.rules.updatedAt) {
            localStorage.setItem('rules_updated_at', String(rulesRes.rules.updatedAt));
          }
          anySynced = true;
        }
      }
      if (typeof window.SupabaseSync.syncNotifications === 'function') {
        const notifRes = await window.SupabaseSync.syncNotifications(notifications);
        if (notifRes?.synced && Array.isArray(notifRes.notifications)) {
          notifications = notifRes.notifications;
          saveNotifications();
          if (typeof runChapterNotificationsCleanup === 'function') runChapterNotificationsCleanup({ render: true });
          if (notificationsModal && !notificationsModal.classList.contains('hidden')) renderNotificationsModal();
          anySynced = true;
        }
      }
      if (anySynced && !silent) showToast('Sincronizado com a nuvem!');
    } catch (err) {
      const msg = err?.message || 'Erro ao sincronizar.';
      updateCloudSyncStatus('error', msg);
      if (!silent) { showToast(msg); addSystemNotification({ type: 'error', title: 'Erro de sincronização', message: msg }); }
    } finally {
      await updateSyncUI();
    }
  };

