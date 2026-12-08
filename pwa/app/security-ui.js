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
      const normTitle = normalizeSearch(cleanTitle);
      const existing = readings.find(
        (r) =>
          r.url === baseUrl ||
          r.url === sharedUrl ||
          (normTitle &&
            (normalizeSearch(r.title) === normTitle ||
              (Array.isArray(r.altTitles) && r.altTitles.some((a) => normalizeSearch(a?.title) === normTitle))))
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
      pinStatusLabel.innerHTML = cfg.enabled
        ? `${heroIcon('lock', 14)} PIN ativo nesta sessão/dispositivo`
        : 'PIN desativado';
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
    const rawPin = String(pinUnlockInput.value || '').trim();
    const ok = await globalThis.SecuritySync.verifyPin(rawPin);
    if (ok) {
      cachedCloudPin = rawPin;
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
      cachedCloudPin = null;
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
      cachedCloudPin = null;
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
        const cleanPin = String(pinSetupInput.value || '').trim();
        await globalThis.SecuritySync.setPin(cleanPin);
        cachedCloudPin = cleanPin;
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
      cachedCloudPin = null;
      await globalThis.SecuritySync.removePin();
      const cs = getCloudSync();
      if (cs) {
        const cloudCfg = await cs.getConfig();
        if (cloudCfg.encryptWithPin) {
          await cs.saveConfig({ encryptWithPin: false });
          await renderCloudSettingsUI();
        }
      }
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
      summary.innerHTML =
        report.fixedCount > 0
          ? `${heroIcon('sparkles', 14)} ${report.total} obra(s) verificada(s) — ${report.fixedCount} registro(s) reparado(s).`
          : `${heroIcon('check', 14)} Biblioteca íntegra (${report.total} obra(s) verificada(s), nenhum problema encontrado).`;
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

  // Logs Viewer in Settings
  const renderSettingsLogs = async () => {
    if (!logsViewerPre) return;
    if (!globalThis.AppLogger?.formatLogs) {
      logsViewerPre.textContent = 'Logger indisponível.';
      return;
    }
    logsViewerPre.textContent = await globalThis.AppLogger.formatLogs();
  };

  if (copyLogsBtn) {
    copyLogsBtn.addEventListener('click', async () => {
      if (!globalThis.AppLogger?.formatLogs) return;
      const text = await globalThis.AppLogger.formatLogs();
      try {
        await navigator.clipboard.writeText(text);
        showToast('Logs copiados!');
      } catch {
        showToast('Não foi possível copiar os logs.');
      }
    });
  }

  if (downloadLogsBtn) {
    downloadLogsBtn.addEventListener('click', async () => {
      if (!globalThis.AppLogger?.formatLogs) return;
      const text = await globalThis.AppLogger.formatLogs();
      downloadFile('chaptrack-logs.txt', text, 'text/plain;charset=utf-8');
      showToast('Logs baixados!');
    });
  }

  if (clearLogsBtn) {
    clearLogsBtn.addEventListener('click', async () => {
      if (!globalThis.AppLogger?.clearLogs) return;
      await globalThis.AppLogger.clearLogs();
      await renderSettingsLogs();
      showToast('Logs limpos.');
    });
  }

  // Global Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (headerMenuDropdown && !headerMenuDropdown.classList.contains('hidden')) {
        closeHeaderMenu();
        return;
      }
      if (cloudLoginModal && !cloudLoginModal.classList.contains('hidden')) {
        closeCloudLoginModal();
        return;
      }
      if (coverRecoveryModal && !coverRecoveryModal.classList.contains('hidden')) {
        closeCoverRecoveryModal();
        return;
      }
      if (editModal && !editModal.classList.contains('hidden')) {
        if (isTitleComboboxOpen()) {
          closeTitleCombobox();
          return;
        }
        closeEditModal();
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
      if (scheduleModal && !scheduleModal.classList.contains('hidden')) {
        closeScheduleModal();
        return;
      }
      if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
        closeNotificationsModal();
        return;
      }
      if (document.getElementById('tab-settings')?.classList.contains('active')) {
        closeSettingsModal();
      }
      return;
    }

    const tag = (e.target?.tagName || '').toLowerCase();
    const isInput = tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(e.target?.isContentEditable);
    if (isInput) return;

    const isSlash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey;
    const isCtrlK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
    if (isSlash || isCtrlK) {
      e.preventDefault();
      if (!document.getElementById('tab-list')?.classList.contains('active')) {
        switchTab('list');
      }
      if (searchInput) {
        searchInput.focus();
        searchInput.select?.();
      }
    }
  });

  // Init
