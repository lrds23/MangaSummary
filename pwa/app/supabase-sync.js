  const refreshOfflineQueueBadge = async () => {
    if (!offlineQueueBtn || !globalThis.SecuritySync) return;
    const queue = await globalThis.SecuritySync.getQueue();
    if (queue.length > 0) {
      offlineQueueBtn.innerHTML = `${heroIcon('refresh', 14)} ${queue.length} pendentes`;
      offlineQueueBtn.classList.remove('hidden');
    } else {
      offlineQueueBtn.innerHTML = `${heroIcon('refresh', 14)} 0`;
      offlineQueueBtn.classList.add('hidden');
    }
  };

  const flushOfflineQueue = async () => {
    if (!globalThis.SecuritySync || !window.SupabaseSync) return;
    const queue = await globalThis.SecuritySync.getQueue();
    if (!queue.length) {
      await refreshOfflineQueueBadge();
      return;
    }
    const ctx = await window.SupabaseSync.ensureValidSession();
    if (!ctx) return;
    const res = await globalThis.SecuritySync.flushQueue(window.SupabaseSync);
    await refreshOfflineQueueBadge();
    if (res.processed > 0) {
      showToast(`Fila offline sincronizada (${res.processed} alteração(ões)).`);
      addSystemNotification({
        type: 'sync',
        title: 'Fila offline sincronizada',
        message: `${res.processed} alteração(ões) pendente(s) enviada(s) para a nuvem.`
      });
    }
  };

  if (offlineQueueBtn) {
    offlineQueueBtn.addEventListener('click', async () => {
      if (!navigator.onLine) {
        showToast('Você está offline. Conecte-se para sincronizar.');
        return;
      }
      await flushOfflineQueue();
    });
  }

  window.addEventListener('online', async () => {
    const dest = await getActiveCloudDestination();
    if (dest !== 'supabase') {
      const cs = getCloudSync();
      if (cs && (await cs.isConnected(dest))) {
        const cfg = await cs.getConfig();
        if (!cfg.encryptWithPin || cachedCloudPin) {
          await executeFileCloudSync('sync', true);
        }
      }
      return;
    }
    flushOfflineQueue();
  });

  const enqueueOfflineOps = async (queueOp) => {
    if (!queueOp || !globalThis.SecuritySync) return;
    const ops = Array.isArray(queueOp) ? queueOp : [queueOp];
    for (const op of ops) {
      if (op) await globalThis.SecuritySync.enqueueSyncOp(op);
    }
    await refreshOfflineQueueBadge();
  };

  const syncCloudAction = async (fn, source, category = 'readings', queueOp = null) => {
    if (!syncPrefs.autoSyncOnChange) return;
    if (category === 'readings' && !syncPrefs.syncReadings) return;
    if (category === 'engines' && !syncPrefs.syncSearchEngines) return;
    if (category === 'appearance' && !syncPrefs.syncAppearance) return;
    if (category === 'rules' && !syncPrefs.syncRules) return;

    const dest = await getActiveCloudDestination();
    if (dest !== 'supabase') {
      if (category === 'appearance') return;
      const cs = getCloudSync();
      if (!cs) return;
      if (!(await cs.isConnected(dest))) return;
      const cfg = await cs.getConfig();
      if (cfg.encryptWithPin && !cachedCloudPin) {
        updateCloudSyncStatus('error', 'PIN necessário: desbloqueie o PIN para sincronizar com criptografia.');
        return;
      }
      cs.scheduleAutoSync(
        collectLocalCloudData,
        async (err, res) => {
          if (err) {
            if (globalThis.AppLogger) globalThis.AppLogger.logError(source, err);
            const label = cs.PROVIDER_LABELS?.[dest] || dest;
            const errMsg = typeof formatCloudSyncError === 'function'
              ? formatCloudSyncError(err, label)
              : err.message || 'Erro ao sincronizar alteração na nuvem.';
            updateCloudSyncStatus('error', errMsg);
            showToast(errMsg);
            addSystemNotification({
              type: 'error',
              title: 'Erro ao sincronizar alteração',
              message: errMsg
            });
          } else {
            updateCloudSyncStatus('ok');
            if (res?.localChanged && res?.merged) {
              await applyMergedCloudData(res.merged);
            }
          }
          await updateSyncUI();
        },
        2000
      );
      return;
    }

    try {
      const session = await window.SupabaseSync.getSession();
      if (!session || !session.user) return;
      if (queueOp && globalThis.SecuritySync && !navigator.onLine) {
        await enqueueOfflineOps(queueOp);
        showToast('Sem conexão — alteração salva na fila offline.');
        return;
      }
      await updateSyncUI('syncing');
      await fn();
    } catch (err) {
      if (
        queueOp &&
        globalThis.SecuritySync &&
        (globalThis.SecuritySync.isNetworkError(err) || !navigator.onLine)
      ) {
        await enqueueOfflineOps(queueOp);
        showToast('Sem conexão — alteração salva na fila offline.');
        return;
      }
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError(source, err);
      }
      const errMsg = err.message || 'Erro ao sincronizar alteração.';
      showToast(errMsg);
      addSystemNotification({
        type: 'error',
        title: 'Erro ao sincronizar alteração',
        message: errMsg
      });
    } finally {
      await updateSyncUI();
    }
  };

