// Init
const init = async () => {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('full') === '1') {
      document.body.classList.add('full-page');
      openFullTabBtn.classList.add('hidden');
      switchTab('list');
    }

    await initTheme();

    let isLockedOnStartup = false;
    if (globalThis.SecuritySync?.getPinConfig) {
      const pinCfg = await globalThis.SecuritySync.getPinConfig();
      if (pinCfg.enabled) {
        if (lockNowBtn) lockNowBtn.classList.remove('hidden');
        if (!globalThis.SecuritySync.isSessionUnlocked()) {
          isLockedOnStartup = true;
          showPinOverlay();
        }
      }
    }

    await loadReadings();
    await loadNotifications();
    if (globalThis.ReadingExtras?.maybeDailyBackup) {
      globalThis.ReadingExtras.maybeDailyBackup(readings);
    }
    await preloadAllCachedCovers();
    renderList();
    await renderEngines();
    await renderSearchHistory();
    await updateSyncUI();
    await refreshOfflineQueueBadge();
    if (!isLockedOnStartup) {
      flushOfflineQueue(false);
    }
    if (syncPrefs.syncOnStartup) {
      runCloudSync(true);
    }
    if (params.get('full') !== '1') {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.url || isNonReadingPage(activeTab.url)) {
        switchTab('list');
      } else {
        await extractFromActiveTab({ autoSwitchToList: true });
      }
    }
  } finally {
    hideExtLoadingOverlay();
  }
};

window.addEventListener('error', (e) => {
  if (globalThis.AppLogger) {
    globalThis.AppLogger.logError('popup:windowError', e.error || e.message);
  }
});

window.addEventListener('unhandledrejection', (e) => {
  if (globalThis.AppLogger) {
    globalThis.AppLogger.logError('popup:unhandledRejection', e.reason);
  }
});

// Global Keyboard Shortcuts & Modal Ergonomics
document.addEventListener('keydown', (e) => {
  if (pinLockOverlay && !pinLockOverlay.classList.contains('hidden')) return;

  if (e.key === 'Escape') {
    if (isTitleDropdownOpen) {
      closeTitleCombobox();
      return;
    }
    if (headerMenuDropdown && !headerMenuDropdown.classList.contains('hidden')) {
      closeHeaderMenu();
      return;
    }
    if (engineModal && !engineModal.classList.contains('hidden')) {
      closeEngineModal();
      return;
    }
    if (historyModal && !historyModal.classList.contains('hidden')) {
      closeHistoryModal();
      return;
    }
    if (batchCaptureModal && !batchCaptureModal.classList.contains('hidden')) {
      closeBatchCaptureModal();
      return;
    }
    if (scheduleModal && !scheduleModal.classList.contains('hidden')) {
      closeScheduleModal();
      return;
    }
    if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
      closeNotificationsModal();
      return;
    }
    if (coverRecoveryModal && !coverRecoveryModal.classList.contains('hidden')) {
      closeCoverRecoveryModal();
      return;
    }
    const domainConflictModal = $('domainConflictModal');
    if (domainConflictModal && !domainConflictModal.classList.contains('hidden')) {
      if (typeof closeDomainConflictModal === 'function') closeDomainConflictModal('cancel');
      return;
    }
    if (cloudLoginModal && !cloudLoginModal.classList.contains('hidden')) {
      closeCloudLoginModal();
      return;
    }
    const settingsPanel = $('tab-settings');
    if (settingsPanel && settingsPanel.classList.contains('active')) {
      closeSettingsModal();
    }
    return;
  }

  const active = document.activeElement;
  const tag = active ? active.tagName : '';
  const isTyping =
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    Boolean(active && active.isContentEditable);

  const isSearchShortcut =
    (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping) ||
    ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !isTyping);

  if (isSearchShortcut && searchInput) {
    e.preventDefault();
    switchTab('list');
    searchInput.focus();
    searchInput.select();
  }
});

if (chrome?.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY]) {
      readings = Array.isArray(changes[STORAGE_KEY].newValue) ? changes[STORAGE_KEY].newValue : [];
      listCountBadge.textContent = String(readings.length);
      renderList();
    }
    if (area === 'local' && changes[NOTIFICATIONS_KEY]) {
      notifications = Array.isArray(changes[NOTIFICATIONS_KEY].newValue)
        ? changes[NOTIFICATIONS_KEY].newValue
        : [];
      updateNotificationsBadge();
      if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
        renderNotifications();
      }
    }
  });
}

init();
