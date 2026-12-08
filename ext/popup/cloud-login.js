const setCloudLoginModalBusy = (busy) => {
  if (!cloudLoginModal) return;
  cloudLoginModal.querySelectorAll('button').forEach((btn) => {
    btn.disabled = busy;
  });
};

const closeCloudLoginModal = () => {
  if (!cloudLoginModal) return;
  cloudLoginModal.classList.add('hidden');
};

const openCloudLoginModal = async () => {
  if (!cloudLoginModal) return;
  let activeDest = 'supabase';
  if (cloudSyncClient) {
    try {
      const cfg = await cloudSyncClient.getConfig();
      if (cfg && cfg.destination) activeDest = cfg.destination;
    } catch {
      // ignore config read error
    }
  }
  cloudLoginModal.querySelectorAll('[data-cloud-login]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.cloudLogin === activeDest);
  });
  if (cloudLoginSupabaseBtn) {
    cloudLoginSupabaseBtn.classList.toggle('is-active', activeDest === 'supabase');
  }
  setCloudLoginModalBusy(false);
  cloudLoginModal.classList.remove('hidden');
};

const runSupabaseGoogleSignIn = async () => {
  const cfg = await window.SupabaseSync.getConfig();
  if (!cfg.isConfigured) {
    await openSettingsModal();
    showToast('Informe a URL e Anon Key do Supabase.');
    return;
  }
  try {
    await updateSyncUI('syncing');
    await window.SupabaseSync.signInWithGoogle();
    await runCloudSync(false);
  } catch (err) {
    if (globalThis.AppLogger) {
      globalThis.AppLogger.logError('popup:googleLogin', err);
    }
    await updateSyncUI();
    showToast(err.message || 'Falha no login Google.');
  }
};

googleLoginBtn.addEventListener('click', () => {
  openCloudLoginModal();
});

if (closeCloudLoginModalBtn) {
  closeCloudLoginModalBtn.addEventListener('click', closeCloudLoginModal);
}

if (cloudLoginModal) {
  cloudLoginModal.addEventListener('click', (e) => {
    if (e.target === cloudLoginModal) {
      closeCloudLoginModal();
    }
  });

  cloudLoginModal.querySelectorAll('[data-cloud-login]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const provider = btn.dataset.cloudLogin;
      if (!provider || !cloudSyncClient) return;
      setCloudLoginModalBusy(true);
      try {
        await cloudSyncClient.setDestination(provider);
        await cloudSyncClient.connect(provider, {});
        closeCloudLoginModal();
        await renderCloudDestinationUI();
        await updateSyncUI();
        await runCloudSync(false);
        const label = cloudSyncClient.PROVIDER_LABELS[provider] || provider;
        const accountLabel =
          typeof cloudSyncClient.getAccountLabel === 'function'
            ? await cloudSyncClient.getAccountLabel(provider)
            : '';
        showToast(accountLabel ? `Conectado ao ${label} (${accountLabel})!` : `Conectado ao ${label}!`);
      } catch (err) {
        if (globalThis.AppLogger) {
          globalThis.AppLogger.logError(`popup:cloudLoginModal:${provider}`, err);
        }
        await updateSyncUI();
        showToast(err.message || 'Erro ao conectar provedor.');
      } finally {
        setCloudLoginModalBusy(false);
      }
    });
  });
}

if (cloudLoginSupabaseBtn) {
  cloudLoginSupabaseBtn.addEventListener('click', async () => {
    closeCloudLoginModal();
    if (cloudSyncClient) {
      try {
        await cloudSyncClient.setDestination('supabase');
        await renderCloudDestinationUI();
      } catch {
        // ignore
      }
    }
    await runSupabaseGoogleSignIn();
  });
}

if (cloudLoginSettingsBtn) {
  cloudLoginSettingsBtn.addEventListener('click', async () => {
    closeCloudLoginModal();
    await openSettingsModal();
    subtabBtns.forEach((b) => b.classList.toggle('active', b.dataset.subtab === 'sync'));
    subtabPanels.forEach((p) => p.classList.toggle('active', p.id === 'subtab-sync'));
  });
}

syncNowBtn.addEventListener('click', () => runCloudSync(false));

logoutBtn.addEventListener('click', async () => {
  if (cloudSyncClient) {
    const cloudCfg = await cloudSyncClient.getConfig();
    if (cloudCfg && cloudCfg.destination && cloudCfg.destination !== 'supabase') {
      try {
        await cloudSyncClient.disconnect(cloudCfg.destination);
        await renderCloudDestinationUI();
        await updateSyncUI();
        showToast('Desconectado.');
      } catch (err) {
        showToast(err.message || 'Erro ao desconectar.');
      }
      return;
    }
  }
  await window.SupabaseSync.signOut();
  await updateSyncUI();
  showToast('Desconectado.');
});


