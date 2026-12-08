  // Cloud Destination Settings Handlers
  const persistCurrentProviderInputs = async () => {
    const cs = getCloudSync();
    if (!cs || !cloudDestSelect) return;
    const dest = cloudDestSelect.value || 'supabase';
    if (dest === 'supabase') return;
    if (dest === 'webdav') {
      await cs.saveConfig({
        providers: {
          webdav: {
            url: (cloudWebDavUrl?.value || '').trim(),
            username: (cloudWebDavUser?.value || '').trim(),
            password: cloudWebDavPass?.value || ''
          }
        }
      });
    } else {
      await cs.saveConfig({
        providers: {
          [dest]: {
            clientId: (cloudOAuthClientId?.value || '').trim(),
            clientSecret: (cloudOAuthClientSecret?.value || '').trim()
          }
        }
      });
    }
  };

  if (cloudDestSelect) {
    cloudDestSelect.addEventListener('change', async () => {
      const cs = getCloudSync();
      if (!cs) return;
      try {
        await cs.setDestination(cloudDestSelect.value);
        await renderCloudSettingsUI();
        await updateSyncUI();
        const label = cs.PROVIDER_LABELS?.[cloudDestSelect.value] || cloudDestSelect.value;
        showToast(`Destino alterado para ${label}.`);
      } catch (err) {
        showToast(err?.message || 'Erro ao alterar destino.');
      }
    });
  }

  [cloudOAuthClientId, cloudOAuthClientSecret, cloudWebDavUrl, cloudWebDavUser, cloudWebDavPass]
    .filter(Boolean)
    .forEach((inputEl) => {
      inputEl.addEventListener('change', () => {
        persistCurrentProviderInputs();
      });
    });

  if (copyCloudRedirectBtn && cloudOAuthRedirectUri) {
    copyCloudRedirectBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(cloudOAuthRedirectUri.value);
        showToast('Redirect URI copiada!');
      } catch {
        showToast('Não foi possível copiar a Redirect URI.');
      }
    });
  }

  if (cloudEncryptPinCheck) {
    cloudEncryptPinCheck.addEventListener('change', async () => {
      const cs = getCloudSync();
      if (!cs) return;
      if (cloudEncryptPinCheck.checked) {
        const pinCfg = globalThis.SecuritySync
          ? await globalThis.SecuritySync.getPinConfig()
          : { enabled: false };
        if (!pinCfg.enabled) {
          cloudEncryptPinCheck.checked = false;
          showToast('Defina um PIN em Configurações → Geral (Segurança) antes de ativar a criptografia.');
          return;
        }
        const pin = await obtainCloudPin(true);
        if (!pin) {
          cloudEncryptPinCheck.checked = false;
          return;
        }
      }
      await cs.saveConfig({ encryptWithPin: cloudEncryptPinCheck.checked });
      showToast(
        cloudEncryptPinCheck.checked
          ? 'Criptografia com PIN (AES-GCM) ativada!'
          : 'Criptografia com PIN desativada.'
      );
    });
  }

  if (cloudConnectBtn) {
    cloudConnectBtn.addEventListener('click', async () => {
      const cs = getCloudSync();
      if (!cs || !cloudDestSelect) return;
      const dest = cloudDestSelect.value;
      if (dest === 'supabase') return;
      const originalText = cloudConnectBtn.textContent;
      cloudConnectBtn.disabled = true;
      cloudConnectBtn.textContent = 'Conectando...';
      try {
        await persistCurrentProviderInputs();
        let loginHint = '';
        if (dest === 'google' || dest === 'onedrive') {
          try {
            const session = await window.SupabaseSync?.getSession?.();
            loginHint = session?.user?.email || '';
          } catch {
            loginHint = '';
          }
        }
        const extraOpts =
          dest === 'webdav'
            ? {
                url: (cloudWebDavUrl?.value || '').trim(),
                username: (cloudWebDavUser?.value || '').trim(),
                password: cloudWebDavPass?.value || ''
              }
            : {
                clientId: (cloudOAuthClientId?.value || '').trim(),
                clientSecret: (cloudOAuthClientSecret?.value || '').trim(),
                ...(loginHint ? { loginHint } : {})
              };
        await cs.connect(dest, extraOpts);
        await renderCloudSettingsUI();
        await updateSyncUI();
        const label = cs.PROVIDER_LABELS?.[dest] || dest;
        showToast(`${label} conectado com sucesso!`);
        await executeFileCloudSync('sync', false);
      } catch (err) {
        if (globalThis.AppLogger) await globalThis.AppLogger.logError('cloud:connect', err);
        showToast(err?.message || 'Falha ao conectar provedor de nuvem.');
      } finally {
        cloudConnectBtn.disabled = false;
        cloudConnectBtn.textContent = originalText;
        await renderCloudSettingsUI();
      }
    });
  }

  if (cloudSwitchAccountBtn) {
    cloudSwitchAccountBtn.addEventListener('click', async () => {
      const cs = getCloudSync();
      if (!cs || !cloudDestSelect) return;
      const dest = cloudDestSelect.value;
      if (dest === 'supabase' || dest === 'webdav') return;
      const originalText = cloudSwitchAccountBtn.textContent;
      cloudSwitchAccountBtn.disabled = true;
      cloudSwitchAccountBtn.textContent = 'Trocando...';
      try {
        await persistCurrentProviderInputs();
        await cs.connect(dest, {
          clientId: (cloudOAuthClientId?.value || '').trim(),
          clientSecret: (cloudOAuthClientSecret?.value || '').trim(),
          switchAccount: true
        });
        await renderCloudSettingsUI();
        await updateSyncUI();
        const label = cs.PROVIDER_LABELS?.[dest] || dest;
        showToast(`Conta ${label} alterada com sucesso!`);
        await executeFileCloudSync('sync', false);
      } catch (err) {
        if (globalThis.AppLogger) await globalThis.AppLogger.logError('cloud:switchAccount', err);
        showToast(err?.message || 'Falha ao trocar conta do provedor.');
      } finally {
        cloudSwitchAccountBtn.disabled = false;
        cloudSwitchAccountBtn.textContent = originalText;
        await renderCloudSettingsUI();
      }
    });
  }

  if (cloudDisconnectBtn) {
    cloudDisconnectBtn.addEventListener('click', async () => {
      const cs = getCloudSync();
      if (!cs || !cloudDestSelect) return;
      const dest = cloudDestSelect.value;
      await cs.disconnect(dest);
      await renderCloudSettingsUI();
      await updateSyncUI();
      showToast('Provedor desconectado.');
    });
  }

  syncAllNowBtn.addEventListener('click', () => runCloudSync(false));

  if (syncPushBtn) {
    syncPushBtn.addEventListener('click', async () => {
      const originalText = syncPushBtn.textContent;
      syncPushBtn.disabled = true;
      syncPushBtn.textContent = 'Enviando...';
      try {
        const dest = await getActiveCloudDestination();
        if (dest !== 'supabase') {
          await executeFileCloudSync('push', false);
          return;
        }
        const ctx = await window.SupabaseSync.ensureValidSession();
        if (!ctx) {
          await updateSyncUI();
          showToast('Entre com Google para enviar para a nuvem.');
          return;
        }
        await updateSyncUI('syncing');
        const res = await window.SupabaseSync.pushReadingsOnly(readings);
        if (res.synced) {
          showToast(`Enviado para a nuvem (${res.pushed} leituras)!`);
        } else {
          showToast('Não foi possível enviar para a nuvem.');
        }
      } catch (err) {
        if (globalThis.AppLogger) await globalThis.AppLogger.logError('sync:push', err);
        showToast(err.message || 'Erro ao enviar para a nuvem.');
      } finally {
        syncPushBtn.disabled = false;
        syncPushBtn.textContent = originalText;
        await updateSyncUI();
      }
    });
  }

  if (syncPullBtn) {
    syncPullBtn.addEventListener('click', async () => {
      const originalText = syncPullBtn.textContent;
      syncPullBtn.disabled = true;
      syncPullBtn.textContent = 'Recebendo...';
      try {
        const dest = await getActiveCloudDestination();
        if (dest !== 'supabase') {
          await executeFileCloudSync('pull', false);
          return;
        }
        const ctx = await window.SupabaseSync.ensureValidSession();
        if (!ctx) {
          await updateSyncUI();
          showToast('Entre com Google para receber da nuvem.');
          return;
        }
        await updateSyncUI('syncing');
        const res = await window.SupabaseSync.pullReadingsOnly();
        if (res.synced) {
          readings = res.readings.map((r) =>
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
          showToast(`Recebido da nuvem (${res.readings.length} leituras)!`);
        } else {
          showToast('Não foi possível receber da nuvem.');
        }
      } catch (err) {
        if (globalThis.AppLogger) await globalThis.AppLogger.logError('sync:pull', err);
        showToast(err.message || 'Erro ao receber da nuvem.');
      } finally {
        syncPullBtn.disabled = false;
        syncPullBtn.textContent = originalText;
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
      showToast('Configuração salva!');
    });
  }

