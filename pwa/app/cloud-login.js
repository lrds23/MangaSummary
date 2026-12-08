  const openCloudLoginModal = () => {
    if (!cloudLoginModal) return;
    cloudLoginModal.classList.remove('hidden');
  };

  const closeCloudLoginModal = () => {
    if (!cloudLoginModal) return;
    cloudLoginModal.classList.add('hidden');
  };

  const setCloudLoginModalBusy = (busy) => {
    if (!cloudLoginModal) return;
    cloudLoginModal.querySelectorAll('button').forEach((btn) => {
      btn.disabled = busy;
    });
  };

  const runSupabaseGoogleLogin = async () => {
    const cfg = await window.SupabaseSync.getConfig();
    if (!cfg.isConfigured) {
      await openSettingsModal();
      showToast('Informe a URL e Anon Key do Supabase.');
      return;
    }
    try {
      await window.SupabaseSync.signInWithGoogle();
    } catch (err) {
      showToast(err?.message || 'Erro ao iniciar login.');
    }
  };

  googleLoginBtn.addEventListener('click', () => {
    if (cloudLoginModal) {
      openCloudLoginModal();
    } else {
      runSupabaseGoogleLogin();
    }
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
        const provider = btn.getAttribute('data-cloud-login');
        if (!provider) return;
        const cs = getCloudSync();
        if (!cs) {
          showToast('Módulo de sincronização em nuvem indisponível.');
          return;
        }
        setCloudLoginModalBusy(true);
        try {
          await cs.setDestination(provider);
          await cs.connect(provider, {});
          closeCloudLoginModal();
          await renderCloudSettingsUI();
          await updateSyncUI();
          const label = cs.PROVIDER_LABELS?.[provider] || provider;
          showToast(`${label} conectado com sucesso!`);
          await executeFileCloudSync('sync', false);
        } catch (err) {
          if (globalThis.AppLogger) await globalThis.AppLogger.logError('cloud:login', err);
          showToast(err?.message || 'Falha ao conectar provedor de nuvem.');
        } finally {
          setCloudLoginModalBusy(false);
        }
      });
    });
  }

  if (cloudLoginSupabaseBtn) {
    cloudLoginSupabaseBtn.addEventListener('click', async () => {
      closeCloudLoginModal();
      const cs = getCloudSync();
      if (cs) {
        try {
          await cs.setDestination('supabase');
          await renderCloudSettingsUI();
          await updateSyncUI();
        } catch (err) {
          if (globalThis.AppLogger) await globalThis.AppLogger.logError('cloud:supabaseDest', err);
        }
      }
      await runSupabaseGoogleLogin();
    });
  }

  if (cloudLoginSettingsBtn) {
    cloudLoginSettingsBtn.addEventListener('click', async () => {
      closeCloudLoginModal();
      await openSettingsModal();
    });
  }

  syncNowBtn.addEventListener('click', () => runCloudSync(false));

  logoutBtn.addEventListener('click', async () => {
    const dest = await getActiveCloudDestination();
    if (dest !== 'supabase') {
      const cs = getCloudSync();
      if (cs) await cs.disconnect(dest);
      await renderCloudSettingsUI();
      await updateSyncUI();
      showToast('Desconectado.');
      return;
    }
    await window.SupabaseSync.signOut();
    await updateSyncUI();
    showToast('Desconectado.');
  });

