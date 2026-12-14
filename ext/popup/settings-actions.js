copyLogsBtn.addEventListener('click', async () => {
  if (!globalThis.AppLogger) return;
  const text = await globalThis.AppLogger.formatLogs();
  await navigator.clipboard.writeText(text);
  showToast('Logs copiados!');
});

downloadLogsBtn.addEventListener('click', async () => {
  if (!globalThis.AppLogger) return;
  const text = await globalThis.AppLogger.formatLogs();
  const date = new Date().toISOString().slice(0, 10);
  downloadFile(`chaptrack-logs-${date}.txt`, text, 'text/plain;charset=utf-8');
  showToast('Arquivo de log baixado!');
});

clearLogsBtn.addEventListener('click', async () => {
  if (!globalThis.AppLogger) return;
  await globalThis.AppLogger.clearLogs();
  await refreshLogsUI();
  showToast('Logs limpos.');
});

const closeSettingsModal = () => {
  switchTab(lastActiveTab || 'save');
};

settingsBtn.addEventListener('click', openSettingsModal);
promptNewMangaToggle.addEventListener('change', async () => {
  await chrome.storage.local.set({ [PROMPT_NEW_MANGA_KEY]: promptNewMangaToggle.checked });
  showToast(
    promptNewMangaToggle.checked
      ? 'Aviso para novos mangás ativado.'
      : 'Aviso desativado (apenas obras salvas serão atualizadas).'
  );
});
if (notifyChaptersToggle) {
  notifyChaptersToggle.addEventListener('change', async () => {
    await chrome.storage.local.set({ [NOTIFY_NEW_CHAPTERS_KEY]: notifyChaptersToggle.checked });
    showToast(
      notifyChaptersToggle.checked
        ? 'Notificações de novos capítulos ativadas.'
        : 'Notificações de novos capítulos desativadas.'
    );
  });
}

const saveGlobalMarinateFromUI = async () => {
  const stored = await chrome.storage.local.get(GLOBAL_MARINATE_KEY);
  const prev =
    stored[GLOBAL_MARINATE_KEY] && typeof stored[GLOBAL_MARINATE_KEY] === 'object'
      ? stored[GLOBAL_MARINATE_KEY]
      : {};
  const now = Date.now();
  const notificationsEnabled = globalNotificationsEnabledInput
    ? Boolean(globalNotificationsEnabledInput.checked)
    : prev.notificationsEnabled !== false;
  const marinateDays = Math.max(0, Math.floor(Number(globalMarinateDaysInput?.value) || 0));
  const marinateMinChapters = Math.max(0, Math.floor(Number(globalMarinateMinChaptersInput?.value) || 0));
  if (globalMarinateDaysInput) globalMarinateDaysInput.value = String(marinateDays);
  if (globalMarinateMinChaptersInput) globalMarinateMinChaptersInput.value = String(marinateMinChapters);
  let marinateUntil = 0;
  if (marinateDays > 0) {
    const prevDays = Math.max(0, Math.floor(Number(prev.marinateDays) || 0));
    const prevUntil = Number(prev.marinateUntil) || 0;
    marinateUntil = prevDays === marinateDays && prevUntil > now ? prevUntil : now + marinateDays * 86400000;
  }
  const nextRule = { notificationsEnabled, marinateDays, marinateUntil, marinateMinChapters };
  await chrome.storage.local.set({ [GLOBAL_MARINATE_KEY]: nextRule });
  if (typeof updateGlobalMarinateHint === 'function') updateGlobalMarinateHint(marinateUntil);
  await pushRulesIfEnabled();
  showToast('Regra global de notificação salva.');
};

[globalNotificationsEnabledInput, globalMarinateDaysInput, globalMarinateMinChaptersInput].forEach((el) => {
  if (el) el.addEventListener('change', saveGlobalMarinateFromUI);
});
closeSettingsBtn.addEventListener('click', closeSettingsModal);

if (resetIconsBtn) {
  resetIconsBtn.addEventListener('click', async () => {
    if (!globalThis.AppPreferences) return;
    appIcons = await globalThis.AppPreferences.resetIcons();
    applyIconsToStaticUI();
    renderList();
    renderEngines();
    pushAppearanceIfEnabled();
    showToast('Ícones restaurados!');
  });
}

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
    el.addEventListener('change', async () => {
      const shouldSync =
        el === prefSyncAppearance ? el.checked && !(await isFileCloudDestination()) : el.checked;
      await saveSyncPrefsFromUI(shouldSync);
    });
  });
[prefAutoSyncChange, prefSyncStartup].forEach((el) => {
  el.addEventListener('change', () => saveSyncPrefsFromUI(false));
});

if (cloudDestSelect && cloudSyncClient) {
  cloudDestSelect.addEventListener('change', async () => {
    try {
      await cloudSyncClient.setDestination(cloudDestSelect.value);
      await renderCloudDestinationUI();
      await updateSyncUI();
      const label =
        cloudSyncClient.PROVIDER_LABELS[cloudDestSelect.value] || cloudDestSelect.value;
      showToast(`Destino alterado para ${label}.`);
    } catch (err) {
      showToast(err.message || 'Erro ao alterar destino.');
    }
  });
}

[cloudClientIdInput, cloudClientSecretInput, webdavUrlInput, webdavUserInput, webdavPassInput]
  .filter(Boolean)
  .forEach((el) => {
    el.addEventListener('change', () => {
      saveCurrentCloudProviderInputs().catch(() => {});
    });
  });

if (copyCloudRedirectBtn && cloudRedirectUriInput) {
  copyCloudRedirectBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(cloudRedirectUriInput.value);
    showToast('Redirect URI copiada!');
  });
}

const getAppLoginHint = async (dest) => {
  if (dest !== 'google' && dest !== 'onedrive') return '';
  try {
    const session = window.SupabaseSync?.getSession
      ? await window.SupabaseSync.getSession()
      : null;
    return session?.user?.email || '';
  } catch {
    return '';
  }
};

if (cloudConnectBtn && cloudSyncClient) {
  cloudConnectBtn.addEventListener('click', async () => {
    const dest = cloudDestSelect ? cloudDestSelect.value : 'supabase';
    if (dest === 'supabase') return;
    const origLabel = cloudConnectBtn.textContent;
    cloudConnectBtn.disabled = true;
    cloudConnectBtn.textContent = 'Conectando...';
    try {
      await saveCurrentCloudProviderInputs();
      const loginHint = dest === 'webdav' ? '' : await getAppLoginHint(dest);
      const extraOpts =
        dest === 'webdav'
          ? {
              url: webdavUrlInput ? webdavUrlInput.value.trim() : '',
              username: webdavUserInput ? webdavUserInput.value.trim() : '',
              password: webdavPassInput ? webdavPassInput.value : ''
            }
          : {
              clientId: cloudClientIdInput ? cloudClientIdInput.value.trim() : '',
              clientSecret: cloudClientSecretInput ? cloudClientSecretInput.value.trim() : '',
              redirectUri: getCloudOAuthRedirectUri(),
              loginHint
            };
      await cloudSyncClient.connect(dest, extraOpts);
      await renderCloudDestinationUI();
      await updateSyncUI();
      const label = cloudSyncClient.PROVIDER_LABELS[dest] || dest;
      const accountLabel =
        typeof cloudSyncClient.getAccountLabel === 'function'
          ? await cloudSyncClient.getAccountLabel(dest)
          : '';
      showToast(accountLabel ? `Conectado ao ${label} (${accountLabel})!` : `Conectado ao ${label}!`);
      if (typeof runCloudSync === 'function') {
        await runCloudSync(false);
      }
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError(`popup:cloudConnect:${dest}`, err);
      }
      showToast(err.message || 'Erro ao conectar provedor.');
    } finally {
      cloudConnectBtn.disabled = false;
      cloudConnectBtn.textContent = origLabel;
    }
  });
}

if (cloudSwitchAccountBtn && cloudSyncClient) {
  cloudSwitchAccountBtn.addEventListener('click', async () => {
    const dest = cloudDestSelect ? cloudDestSelect.value : 'supabase';
    if (dest === 'supabase' || dest === 'webdav') return;
    const origLabel = cloudSwitchAccountBtn.textContent;
    cloudSwitchAccountBtn.disabled = true;
    cloudSwitchAccountBtn.textContent = 'Trocando...';
    try {
      await saveCurrentCloudProviderInputs();
      await cloudSyncClient.connect(dest, {
        clientId: cloudClientIdInput ? cloudClientIdInput.value.trim() : '',
        clientSecret: cloudClientSecretInput ? cloudClientSecretInput.value.trim() : '',
        redirectUri: getCloudOAuthRedirectUri(),
        switchAccount: true
      });
      await renderCloudDestinationUI();
      await updateSyncUI();
      const label = cloudSyncClient.PROVIDER_LABELS[dest] || dest;
      const accountLabel =
        typeof cloudSyncClient.getAccountLabel === 'function'
          ? await cloudSyncClient.getAccountLabel(dest)
          : '';
      showToast(
        accountLabel ? `${label} alterado para ${accountLabel}!` : `Conta do ${label} alterada!`
      );
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError(`popup:cloudSwitchAccount:${dest}`, err);
      }
      showToast(err.message || 'Erro ao trocar conta do provedor.');
    } finally {
      cloudSwitchAccountBtn.disabled = false;
      cloudSwitchAccountBtn.textContent = origLabel;
    }
  });
}

if (cloudDisconnectBtn && cloudSyncClient) {
  cloudDisconnectBtn.addEventListener('click', async () => {
    const dest = cloudDestSelect ? cloudDestSelect.value : 'supabase';
    if (dest === 'supabase') return;
    try {
      await cloudSyncClient.disconnect(dest);
      await renderCloudDestinationUI();
      await updateSyncUI();
      const label = cloudSyncClient.PROVIDER_LABELS[dest] || dest;
      showToast(`${label} desconectado.`);
    } catch (err) {
      showToast(err.message || 'Erro ao desconectar.');
    }
  });
}

if (cloudEncryptPinCheck && cloudSyncClient) {
  cloudEncryptPinCheck.addEventListener('change', async () => {
    if (cloudEncryptPinCheck.checked) {
      const pinCfg = globalThis.SecuritySync?.getPinConfig
        ? await globalThis.SecuritySync.getPinConfig()
        : { enabled: false };
      if (!pinCfg.enabled) {
        cloudEncryptPinCheck.checked = false;
        showToast('Crie um PIN na aba Segurança antes de ativar a criptografia.');
        return;
      }
    }
    await cloudSyncClient.saveConfig({ encryptWithPin: cloudEncryptPinCheck.checked });
    showToast(
      cloudEncryptPinCheck.checked
        ? 'Criptografia AES-GCM com PIN ativada para a nuvem.'
        : 'Criptografia na nuvem desativada.'
    );
  });
}

syncAllNowBtn.addEventListener('click', () => runCloudSync(false));
if (syncPushBtn) {
  syncPushBtn.addEventListener('click', async () => {
    if (await isFileCloudDestination()) {
      return runCloudFileSync('push', false);
    }
    if (!window.SupabaseSync?.pushReadingsOnly) return;
    try {
      const ctx = await window.SupabaseSync.ensureValidSession();
      if (!ctx) {
        showToast('Entre com Google para enviar para a nuvem.');
        return;
      }
      await updateSyncUI('syncing');
      const res = await window.SupabaseSync.pushReadingsOnly(readings);
      if (res.synced) {
        showToast(`${res.pushed} leitura(s) enviada(s) para a nuvem!`);
      }
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError('popup:syncPush', err);
      }
      showToast(err.message || 'Erro ao enviar para a nuvem.');
    } finally {
      await updateSyncUI();
    }
  });
}
if (syncPullBtn) {
  syncPullBtn.addEventListener('click', async () => {
    if (await isFileCloudDestination()) {
      return runCloudFileSync('pull', false);
    }
    if (!window.SupabaseSync?.pullReadingsOnly) return;
    try {
      const ctx = await window.SupabaseSync.ensureValidSession();
      if (!ctx) {
        showToast('Entre com Google para receber da nuvem.');
        return;
      }
      await updateSyncUI('syncing');
      const res = await window.SupabaseSync.pullReadingsOnly();
      if (res.synced) {
        readings = Array.isArray(res.readings) ? res.readings : [];
        await saveReadings();
        renderList();
        showToast(`${readings.length} leitura(s) recebida(s) da nuvem!`);
      }
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError('popup:syncPull', err);
      }
      showToast(err.message || 'Erro ao receber da nuvem.');
    } finally {
      await updateSyncUI();
    }
  });
}
if (copyRedirectBtn && redirectUrlInput) {
  copyRedirectBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(redirectUrlInput.value);
    showToast('Redirect URL copiada!');
  });
}

if (settingsForm && supabaseUrlInput && supabaseKeyInput) {
  settingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await window.SupabaseSync.saveConfig(supabaseUrlInput.value, supabaseKeyInput.value);
    closeSettingsModal();
    await updateSyncUI();
    showToast('Configuração do Supabase salva!');
  });
}

