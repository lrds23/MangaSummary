  // Settings Page
  const renderThemesGrid = () => {
    if (!globalThis.AppPreferences || !themesGrid) return;
    const currentPalette = document.documentElement.getAttribute('data-palette') || 'default';
    const currentMode = document.documentElement.getAttribute('data-mode') === 'light' ? 'light' : 'dark';
    themesGrid.innerHTML = '';
    for (const p of globalThis.AppPreferences.PALETTES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `theme-card${p.id === currentPalette ? ' active' : ''}`;
      const swatch = document.createElement('span');
      swatch.className = 'theme-swatch';
      swatch.style.background = currentMode === 'light' ? p.light : p.dark;
      swatch.style.borderColor = p.accent;
      const name = document.createElement('span');
      name.textContent = p.name;
      btn.append(swatch, name);
      btn.addEventListener('click', async () => {
        await globalThis.AppPreferences.setPalette(p.id);
        renderThemesGrid();
        pushAppearanceIfEnabled();
      });
      themesGrid.appendChild(btn);
    }
  };

  const renderSyncPrefsUI = () => {
    prefSyncReadings.checked = syncPrefs.syncReadings;
    prefSyncSearchEngines.checked = syncPrefs.syncSearchEngines;
    prefSyncAppearance.checked = syncPrefs.syncAppearance;
    if (prefSyncRules) prefSyncRules.checked = syncPrefs.syncRules !== false;
    prefAutoSyncChange.checked = syncPrefs.autoSyncOnChange;
    prefSyncStartup.checked = syncPrefs.syncOnStartup;
  };

  subtabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.subtab;
      subtabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      subtabPanels.forEach((p) => p.classList.toggle('active', p.id === `subtab-${target}`));
    });
  });

  const renderAutoBackups = async () => {
    if (!autoBackupsList || !backupsCount) return;
    const backups = globalThis.ReadingExtras?.getAutoBackups
      ? await globalThis.ReadingExtras.getAutoBackups()
      : [];
    backupsCount.textContent = String(backups.length);
    autoBackupsList.innerHTML = '';

    if (!backups.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhum backup automático salvo ainda.';
      autoBackupsList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const bkp of backups) {
      const row = document.createElement('div');
      row.className = 'auto-backup-item';

      const info = document.createElement('div');
      info.className = 'auto-backup-info';

      const title = document.createElement('span');
      title.className = 'auto-backup-title';
      const dateStr = bkp.createdAt ? new Date(bkp.createdAt).toLocaleString('pt-BR') : 'Data desconhecida';
      title.textContent = `${dateStr} • ${bkp.reason || 'Automático'}`;

      const meta = document.createElement('span');
      meta.className = 'auto-backup-meta';
      const count = bkp.count ?? (Array.isArray(bkp.readings) ? bkp.readings.length : 0);
      meta.textContent = `${count} obra(s)`;

      info.append(title, meta);

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'mini-btn';
      restoreBtn.textContent = 'Restaurar';
      restoreBtn.addEventListener('click', async () => {
        if (!Array.isArray(bkp.readings)) return;
        if (!window.confirm('Restaurar este backup substituirá sua lista local atual. Deseja continuar?')) return;
        readings = JSON.parse(JSON.stringify(bkp.readings)).map((r) =>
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
        await runCloudSync(true);
        await renderAutoBackups();
        showToast('Backup restaurado!');
      });

      row.append(info, restoreBtn);
      frag.appendChild(row);
    }
    autoBackupsList.appendChild(frag);
  };

  const scanAndRenderDuplicates = () => {
    if (!duplicatesList || !globalThis.ReadingExtras?.findDuplicateGroups) return;
    const groups = globalThis.ReadingExtras.findDuplicateGroups(readings);
    duplicatesList.innerHTML = '';

    if (!groups.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhuma obra duplicada ou parecida encontrada.';
      duplicatesList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const group of groups) {
      const row = document.createElement('div');
      row.className = 'auto-backup-item';

      const info = document.createElement('div');
      info.className = 'auto-backup-info';

      const title = document.createElement('span');
      title.className = 'auto-backup-title';
      title.textContent = group.map((g) => g.title).join(' / ');

      const meta = document.createElement('span');
      meta.className = 'auto-backup-meta';
      meta.textContent = group
        .map((g) => {
          const pub = g.publisher || 'Sem site';
          return g.chapter ? `${pub} (Cap. ${g.chapter})` : pub;
        })
        .join(' • ');

      info.append(title, meta);

      const mergeBtn = document.createElement('button');
      mergeBtn.type = 'button';
      mergeBtn.className = 'mini-btn';
      mergeBtn.textContent = 'Mesclar';
      mergeBtn.addEventListener('click', () => {
        const { mergedItem, removedIds } = globalThis.ReadingExtras.mergeDuplicateGroup(group);
        const removedSet = new Set(removedIds);
        readings = readings
          .filter((r) => !removedSet.has(r.id))
          .map((r) => (r.id === mergedItem.id ? mergedItem : r));
        if (typeof recordCloudTombstones === 'function') recordCloudTombstones(removedIds);
        saveReadings();
        renderList();
        syncCloudAction(
          async () => {
            await window.SupabaseSync.upsertReading(mergedItem);
            for (const rid of removedIds) {
              await window.SupabaseSync.deleteReading(rid);
            }
          },
          'pwa:mergeDuplicates',
          'readings',
          [
            { type: 'upsert', id: mergedItem.id, item: mergedItem },
            ...removedIds.map((rid) => ({ type: 'delete', id: rid }))
          ]
        );
        showToast(`"${mergedItem.title}" mesclada!`);
        scanAndRenderDuplicates();
      });

      row.append(info, mergeBtn);
      frag.appendChild(row);
    }
    duplicatesList.appendChild(frag);
  };

  if (scanDuplicatesBtn) {
    scanDuplicatesBtn.addEventListener('click', scanAndRenderDuplicates);
  }

  const renderCloudSettingsUI = async () => {
    const cs = getCloudSync();
    if (!cs || !cloudDestSelect) return;
    const cfg = await cs.getConfig();
    const dest = cfg.destination || 'supabase';
    cloudDestSelect.value = dest;

    if (!cloudProviderConfig) return;
    if (dest === 'supabase') {
      cloudProviderConfig.classList.add('hidden');
      return;
    }

    cloudProviderConfig.classList.remove('hidden');
    const isWebDav = dest === 'webdav';
    if (cloudOAuthFields) cloudOAuthFields.classList.toggle('hidden', isWebDav);
    if (cloudWebDavFields) cloudWebDavFields.classList.toggle('hidden', !isWebDav);

    const connected = await cs.isConnected(dest);
    const account = connected && cs.getAccountLabel ? await cs.getAccountLabel(dest) : '';
    const label = cs.PROVIDER_LABELS?.[dest] || dest;
    if (cloudProviderStatus) {
      cloudProviderStatus.textContent = connected
        ? account
          ? `● ${label} • ${account}`
          : `● ${label} conectado`
        : `○ ${label} desconectado`;
      cloudProviderStatus.classList.toggle('connected', connected);
    }
    if (cloudSwitchAccountBtn) {
      cloudSwitchAccountBtn.classList.toggle('hidden', !connected || isWebDav);
    }
    if (cloudDisconnectBtn) {
      cloudDisconnectBtn.classList.toggle('hidden', !connected);
    }
    if (cloudConnectBtn) {
      cloudConnectBtn.textContent = connected ? 'Reconectar' : 'Conectar';
    }
    if (cloudEncryptPinCheck) {
      cloudEncryptPinCheck.checked = Boolean(cfg.encryptWithPin);
    }

    if (isWebDav) {
      const w = cfg.providers?.webdav || {};
      if (cloudWebDavUrl) cloudWebDavUrl.value = w.url || '';
      if (cloudWebDavUser) cloudWebDavUser.value = w.username || '';
      if (cloudWebDavPass) cloudWebDavPass.value = w.password || '';
    } else {
      const p = cfg.providers?.[dest] || {};
      if (cloudOAuthClientId) cloudOAuthClientId.value = p.clientId || '';
      if (cloudOAuthClientSecret) cloudOAuthClientSecret.value = p.clientSecret || '';
      if (cloudOAuthRedirectUri && window.ChapTrackCloud?.oauth?.getDefaultRedirectUri) {
        cloudOAuthRedirectUri.value = window.ChapTrackCloud.oauth.getDefaultRedirectUri();
      }
    }
  };

  const renderGlobalMarinateUI = () => {
    if (typeof getGlobalMarinateRule !== 'function') return;
    const rule = getGlobalMarinateRule();
    if (globalNotificationsEnabledInput) {
      globalNotificationsEnabledInput.checked = rule.notificationsEnabled !== false;
    }
    if (globalMarinateDaysInput) {
      globalMarinateDaysInput.value = String(rule.marinateDays || 0);
    }
    if (globalMarinateMinChaptersInput) {
      globalMarinateMinChaptersInput.value = String(rule.marinateMinChapters || 0);
    }
    if (globalMarinateHoldInfo) {
      const mUntil = Number(rule.marinateUntil) || 0;
      if (mUntil > Date.now()) {
        const remDays = Math.ceil((mUntil - Date.now()) / 86400000);
        const dateStr = new Date(mUntil).toLocaleDateString('pt-BR');
        globalMarinateHoldInfo.textContent = `Pausa global ativa até ${dateStr} (${remDays} dia(s) restante(s)).`;
        globalMarinateHoldInfo.classList.remove('hidden');
      } else {
        globalMarinateHoldInfo.textContent = '';
        globalMarinateHoldInfo.classList.add('hidden');
      }
    }
  };

  const openSettingsModal = async () => {
    const cfg = await window.SupabaseSync.getConfig();
    if (supabaseUrlInput) supabaseUrlInput.value = cfg.url;
    if (supabaseKeyInput) supabaseKeyInput.value = cfg.anonKey;
    if (redirectUrlInput) redirectUrlInput.value = window.SupabaseSync.getRedirectUrl();
    renderThemesGrid();
    renderSyncPrefsUI();
    renderGlobalMarinateUI();
    await renderCloudSettingsUI();
    await renderAutoBackups();
    await refreshAutoDomainsUI();
    await refreshSiteRulesUI();
    await refreshPinUI();
    await renderSettingsLogs();
    switchTab('settings');
  };

  const closeSettingsModal = () => switchTab(lastActiveTab || 'list');

  settingsBtn.addEventListener('click', openSettingsModal);
  closeSettingsBtn.addEventListener('click', closeSettingsModal);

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
      el.addEventListener('change', () => saveSyncPrefsFromUI(el.checked));
    });
  [prefAutoSyncChange, prefSyncStartup].forEach((el) => {
    el.addEventListener('change', () => saveSyncPrefsFromUI(false));
  });

  const saveGlobalMarinateFromUI = () => {
    if (typeof saveGlobalMarinateRule !== 'function') return;
    saveGlobalMarinateRule({
      notificationsEnabled: globalNotificationsEnabledInput ? globalNotificationsEnabledInput.checked : true,
      marinateDays: Math.max(0, Math.floor(Number(globalMarinateDaysInput?.value) || 0)),
      marinateMinChapters: Math.max(0, Math.floor(Number(globalMarinateMinChaptersInput?.value) || 0))
    });
    renderGlobalMarinateUI();
    showToast('Regra global de notificações salva.');
  };

  [globalNotificationsEnabledInput, globalMarinateDaysInput, globalMarinateMinChaptersInput]
    .filter(Boolean)
    .forEach((el) => el.addEventListener('change', saveGlobalMarinateFromUI));

