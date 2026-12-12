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
    loadNotifications();
    renderList();
    if (globalThis.SecuritySync) {
      await refreshPinUI();
    }
    renderSearchHistory();
    if (globalThis.ReadingExtras?.maybeDailyBackup) {
      await globalThis.ReadingExtras.maybeDailyBackup(readings);
    }
    await renderAutoBackups();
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

  enableHorizontalDragScroll(document.getElementById('statusChips'));
  init();
