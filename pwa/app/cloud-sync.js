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

  const collectLocalCloudData = async () => {
    const searchEngines = globalThis.SearchEngines
      ? await globalThis.SearchEngines.getEngines()
      : [];
    const appearance = globalThis.AppPreferences
      ? await globalThis.AppPreferences.getAppearanceSnapshot()
      : null;
    const rules = getRulesSnapshot();
    return {
      readings,
      searchEngines,
      appearance,
      rules,
      notifications
    };
  };

  const applyMergedCloudData = async (merged) => {
    if (!merged || typeof merged !== 'object') return;
    if (syncPrefs.syncReadings && Array.isArray(merged.readings)) {
      readings = merged.readings.map((r) =>
        r && typeof r === 'object'
          ? {
              ...r,
              altTitles: normalizeAltTitlesList(r.altTitles),
              relations: normalizeRelationsList(r.relations)
            }
          : r
      );
      saveReadings();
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
      renderList();
      renderEngines();
      if ($('tab-settings')?.classList.contains('active')) {
        renderThemesGrid();
      }
    }
    if (syncPrefs.syncRules && merged.rules) {
      applyRulesSnapshot(merged.rules);
      renderSearchHistory();
      await refreshAutoDomainsUI();
      await refreshSiteRulesUI();
    }
    if (Array.isArray(merged.notifications)) {
      notifications = merged.notifications;
      saveNotifications();
      if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
        renderNotificationsModal();
      }
    }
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
        if (!silent) showToast('PIN obrigatório para sincronizar com criptografia.');
        return { synced: false, reason: 'pin_cancelled' };
      }
    }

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

      if (res?.synced && !silent) {
        if (mode === 'push') {
          showToast(`Enviado para ${label} (${readings.length} leituras)!`);
        } else if (mode === 'pull') {
          showToast(`Recebido de ${label} (${readings.length} leituras)!`);
        } else {
          showToast(`Sincronizado com ${label}!`);
        }
      }
      return res || { synced: false };
    } catch (err) {
      if (globalThis.AppLogger) {
        await globalThis.AppLogger.logError(`cloud:${mode}`, err);
      }
      if (!silent) {
        const msg = err?.message || `Erro ao sincronizar com ${label}.`;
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
      if (connected) {
        const account = cs?.getAccountLabel ? await cs.getAccountLabel(dest) : '';
        syncDot.className = 'sync-dot online';
        syncStatusText.textContent = account ? `${label} • ${account}` : `${label} conectado`;
        googleLoginBtn.classList.add('hidden');
        syncNowBtn.classList.remove('hidden');
        logoutBtn.classList.remove('hidden');
      } else {
        syncDot.className = 'sync-dot offline';
        syncStatusText.textContent = `${label} (desconectado)`;
        googleLoginBtn.classList.remove('hidden');
        syncNowBtn.classList.add('hidden');
        logoutBtn.classList.add('hidden');
      }
      return;
    }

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
      syncStatusText.textContent = cfg.isConfigured ? 'Desconectado' : 'Modo local (configure ⚙)';
      googleLoginBtn.classList.remove('hidden');
      syncNowBtn.classList.add('hidden');
      logoutBtn.classList.add('hidden');
    }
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
      let anySynced = false;
      if (syncPrefs.syncReadings) {
        const result = await window.SupabaseSync.syncReadings(readings);
        if (result.synced) {
          readings = result.readings.map((r) =>
            r && typeof r === 'object'
              ? {
                  ...r,
                  altTitles: normalizeAltTitlesList(r.altTitles),
                  relations: normalizeRelationsList(r.relations)
                }
              : r
          );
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
          if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
            renderNotificationsModal();
          }
          anySynced = true;
        }
      }
      if (anySynced && !silent) showToast('Sincronizado com a nuvem!');
    } catch (err) {
      if (!silent) {
        const msg = err.message || 'Erro ao sincronizar.';
        showToast(msg);
        addSystemNotification({
          type: 'error',
          title: 'Erro de sincronização',
          message: msg
        });
      }
    } finally {
      await updateSyncUI();
    }
  };

