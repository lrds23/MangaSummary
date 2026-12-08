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

  const initDragScroll = (el) => {
    if (!el || el.dataset.dragScrollBound) return;
    el.dataset.dragScrollBound = '1';
    let isDown = false;
    let startX = 0;
    let startScrollLeft = 0;
    let didDrag = false;

    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDown = true;
      didDrag = false;
      startX = e.pageX;
      startScrollLeft = el.scrollLeft;
      el.classList.add('is-dragging');
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      const dx = e.pageX - startX;
      if (Math.abs(dx) > 5) didDrag = true;
      if (didDrag) {
        e.preventDefault();
        el.scrollLeft = startScrollLeft - dx;
      }
    });

    const stopDrag = () => {
      if (!isDown) return;
      isDown = false;
      el.classList.remove('is-dragging');
    };

    window.addEventListener('mouseup', stopDrag);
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

  initDragScroll(document.getElementById('statusChips'));
  init();
