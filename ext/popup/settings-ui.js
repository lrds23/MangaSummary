const refreshLogsUI = async () => {
  if (!globalThis.AppLogger) return;
  const logs = await globalThis.AppLogger.getLogs();
  logsCount.textContent = String(logs.length);
  logsViewer.textContent = await globalThis.AppLogger.formatLogs();
};

const refreshAutoDomainsUI = async () => {
  const stored = await chrome.storage.local.get([AUTO_DOMAINS_KEY, PROMPT_NEW_MANGA_KEY]);
  promptNewMangaToggle.checked = stored[PROMPT_NEW_MANGA_KEY] !== false;
  const domains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];
  autoDomainsCount.textContent = String(domains.length);
  autoDomainsList.innerHTML = '';
  if (!domains.length) {
    const empty = document.createElement('span');
    empty.className = 'sync-text';
    empty.textContent = 'Nenhum domínio ativado.';
    autoDomainsList.appendChild(empty);
    return;
  }
  for (const domain of domains) {
    const row = document.createElement('div');
    row.className = 'auto-domain-item';
    const label = document.createElement('span');
    label.textContent = domain;
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'small-icon-btn delete';
    rmBtn.innerHTML = heroIcon('close', 13);
    rmBtn.title = 'Remover domínio';
    rmBtn.addEventListener('click', async () => {
      const next = domains.filter((d) => d !== domain);
      await chrome.storage.local.set({ [AUTO_DOMAINS_KEY]: next });
      await pushRulesIfEnabled();
      await refreshAutoDomainsUI();
      showToast(`${domain} removido.`);
    });
    row.appendChild(label);
    row.appendChild(rmBtn);
    autoDomainsList.appendChild(row);
  }
};

const refreshSiteRulesUI = async () => {
  if (!globalThis.SiteRules) return;
  const rules = await globalThis.SiteRules.getAllRules();
  const entries = Object.entries(rules);
  siteRulesCount.textContent = String(entries.length);
  siteRulesList.innerHTML = '';
  if (!entries.length) {
    const empty = document.createElement('span');
    empty.className = 'sync-text';
    empty.textContent = 'Nenhuma regra aprendida ainda.';
    siteRulesList.appendChild(empty);
    return;
  }
  for (const [host, rule] of entries) {
    const row = document.createElement('div');
    row.className = 'auto-domain-item';
    const label = document.createElement('span');
    label.textContent = `${host} → ${rule.template}`;
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'small-icon-btn delete';
    rmBtn.innerHTML = heroIcon('close', 13);
    rmBtn.title = 'Remover regra';
    rmBtn.addEventListener('click', async () => {
      await globalThis.SiteRules.removeRule(host);
      siteRulesCache = await globalThis.SiteRules.getAllRules();
      await pushRulesIfEnabled();
      await refreshSiteRulesUI();
      showToast(`Regra de ${host} removida.`);
    });
    row.appendChild(label);
    row.appendChild(rmBtn);
    siteRulesList.appendChild(row);
  }
};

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

const refreshAutoBackupsUI = async () => {
  if (!globalThis.ReadingExtras?.getAutoBackups || !autoBackupsList || !backupsCount) return;
  const backups = await globalThis.ReadingExtras.getAutoBackups();
  backupsCount.textContent = String(backups.length);
  autoBackupsList.innerHTML = '';
  if (!backups.length) {
    const empty = document.createElement('span');
    empty.className = 'sync-text';
    empty.textContent = 'Nenhum backup automático salvo ainda.';
    autoBackupsList.appendChild(empty);
    return;
  }
  for (const b of backups) {
    const row = document.createElement('div');
    row.className = 'auto-domain-item';
    const label = document.createElement('span');
    const dateStr = b.createdAt
      ? new Date(b.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
      : '';
    label.textContent = `${dateStr} • ${b.reason || 'Automático'} (${b.count || 0})`;
    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'mini-btn';
    restoreBtn.textContent = 'Restaurar';
    restoreBtn.addEventListener('click', async () => {
      if (!confirm('Restaurar este backup substituirá sua lista local atual. Deseja continuar?')) {
        return;
      }
      readings = Array.isArray(b.readings) ? JSON.parse(JSON.stringify(b.readings)) : [];
      await saveReadings();
      renderList();
      await refreshAutoBackupsUI();
      await runCloudSync(true);
      showToast(`Backup restaurado (${readings.length} obras)!`);
    });
    row.append(label, restoreBtn);
    autoBackupsList.appendChild(row);
  }
};

const scanAndRenderDuplicates = () => {
  if (!duplicatesList || !globalThis.ReadingExtras?.findDuplicateGroups) return;
  const groups = globalThis.ReadingExtras.findDuplicateGroups(readings);
  duplicatesList.innerHTML = '';

  if (!groups.length) {
    const empty = document.createElement('span');
    empty.className = 'sync-text';
    empty.textContent = 'Nenhuma duplicata encontrada.';
    duplicatesList.appendChild(empty);
    return;
  }

  for (const group of groups) {
    const row = document.createElement('div');
    row.className = 'auto-domain-item';

    const label = document.createElement('span');
    label.textContent = group
      .map((g) => `${g.title}${g.publisher ? ` (${g.publisher})` : ''}`)
      .join(' • ');

    const mergeBtn = document.createElement('button');
    mergeBtn.type = 'button';
    mergeBtn.className = 'mini-btn';
    mergeBtn.textContent = 'Mesclar';
    mergeBtn.addEventListener('click', async () => {
      if (!globalThis.ReadingExtras?.mergeDuplicateGroup) return;
      const { mergedItem, removedIds } = globalThis.ReadingExtras.mergeDuplicateGroup(group);
      readings = readings
        .filter((r) => !removedIds.includes(r.id))
        .map((r) => (r.id === mergedItem.id ? mergedItem : r));
      for (const rid of removedIds) {
        await recordCloudTombstone('readings', rid);
      }
      await saveReadings();
      renderList();
      syncCloudAction(
        async () => {
          await window.SupabaseSync.upsertReading(mergedItem);
          for (const rid of removedIds) {
            await window.SupabaseSync.deleteReading(rid);
          }
        },
        'popup:mergeDuplicates',
        'readings',
        [
          { type: 'upsert', id: mergedItem.id, item: mergedItem },
          ...removedIds.map((rid) => ({ type: 'delete', id: rid }))
        ]
      );
      scanAndRenderDuplicates();
      showToast(`"${mergedItem.title}" mesclada!`);
    });

    row.append(label, mergeBtn);
    duplicatesList.appendChild(row);
  }
};

if (scanDuplicatesBtn) {
  scanDuplicatesBtn.addEventListener('click', scanAndRenderDuplicates);
}

const refreshPinSettingsUI = async () => {
  if (!globalThis.SecuritySync?.getPinConfig) return;
  const cfg = await globalThis.SecuritySync.getPinConfig();
  if (pinStatusLabel) {
    pinStatusLabel.textContent = cfg.enabled ? 'PIN ativado' : 'PIN desativado';
  }
  if (removePinBtn) {
    removePinBtn.classList.toggle('hidden', !cfg.enabled);
  }
  if (lockNowBtn) {
    lockNowBtn.classList.toggle('hidden', !cfg.enabled);
  }
};

const getCloudOAuthRedirectUri = () => {
  if (
    typeof chrome !== 'undefined' &&
    chrome.identity &&
    typeof chrome.identity.getRedirectURL === 'function'
  ) {
    return chrome.identity.getRedirectURL('cloud-oauth');
  }
  return window.ChapTrackCloud?.oauth?.getDefaultRedirectUri
    ? window.ChapTrackCloud.oauth.getDefaultRedirectUri()
    : '';
};

const renderCloudDestinationUI = async () => {
  if (!cloudSyncClient || !cloudDestSelect) return;
  const cfg = await cloudSyncClient.getConfig();
  const dest = cfg.destination || 'supabase';
  cloudDestSelect.value = dest;

  const isFile = dest !== 'supabase';
  if (cloudProviderConfig) {
    cloudProviderConfig.classList.toggle('hidden', !isFile);
  }
  if (!isFile) return;

  const isWebdav = dest === 'webdav';
  if (cloudOAuthFields) cloudOAuthFields.classList.toggle('hidden', isWebdav);
  if (cloudWebdavFields) cloudWebdavFields.classList.toggle('hidden', !isWebdav);

  if (isWebdav) {
    const w = cfg.providers.webdav || {};
    if (webdavUrlInput) webdavUrlInput.value = w.url || '';
    if (webdavUserInput) webdavUserInput.value = w.username || '';
    if (webdavPassInput) webdavPassInput.value = w.password || '';
    if (cloudConnectBtn) cloudConnectBtn.textContent = 'Conectar / Testar';
  } else {
    const p = cfg.providers[dest] || {};
    if (cloudClientIdInput) cloudClientIdInput.value = p.clientId || '';
    if (cloudClientSecretInput) cloudClientSecretInput.value = p.clientSecret || '';
    if (cloudRedirectUriInput) cloudRedirectUriInput.value = getCloudOAuthRedirectUri();
    if (cloudConnectBtn) cloudConnectBtn.textContent = 'Conectar';
  }

  const connected = await cloudSyncClient.isConnected(dest);
  const accountLabel =
    connected && typeof cloudSyncClient.getAccountLabel === 'function'
      ? await cloudSyncClient.getAccountLabel(dest)
      : '';
  if (cloudSwitchAccountBtn) {
    cloudSwitchAccountBtn.classList.toggle('hidden', !connected || isWebdav);
  }
  if (cloudDisconnectBtn) {
    cloudDisconnectBtn.classList.toggle('hidden', !connected);
  }
  if (cloudProviderStatus) {
    cloudProviderStatus.textContent = connected
      ? accountLabel
        ? `Conectado • ${accountLabel}`
        : 'Conectado'
      : 'Desconectado';
    cloudProviderStatus.title = accountLabel || '';
    cloudProviderStatus.classList.toggle('connected', connected);
    cloudProviderStatus.classList.toggle('disconnected', !connected);
  }
  if (cloudEncryptPinCheck) {
    cloudEncryptPinCheck.checked = Boolean(cfg.encryptWithPin);
  }
};

const saveCurrentCloudProviderInputs = async () => {
  if (!cloudSyncClient || !cloudDestSelect) return;
  const dest = cloudDestSelect.value;
  if (dest === 'supabase') return;
  if (dest === 'webdav') {
    await cloudSyncClient.saveConfig({
      providers: {
        webdav: {
          url: webdavUrlInput ? webdavUrlInput.value.trim() : '',
          username: webdavUserInput ? webdavUserInput.value.trim() : '',
          password: webdavPassInput ? webdavPassInput.value : ''
        }
      }
    });
  } else {
    await cloudSyncClient.saveConfig({
      providers: {
        [dest]: {
          clientId: cloudClientIdInput ? cloudClientIdInput.value.trim() : '',
          clientSecret: cloudClientSecretInput ? cloudClientSecretInput.value.trim() : ''
        }
      }
    });
  }
};

const openSettingsModal = async () => {
  const cfg = await window.SupabaseSync.getConfig();
  if (supabaseUrlInput) supabaseUrlInput.value = cfg.url;
  if (supabaseKeyInput) supabaseKeyInput.value = cfg.anonKey;
  if (redirectUrlInput) redirectUrlInput.value = window.SupabaseSync.getRedirectUrl();
  if (notifyChaptersToggle) {
    const storedNotify = await chrome.storage.local.get(NOTIFY_NEW_CHAPTERS_KEY);
    notifyChaptersToggle.checked = storedNotify[NOTIFY_NEW_CHAPTERS_KEY] !== false;
  }
  await refreshPinSettingsUI();
  await refreshAutoDomainsUI();
  await refreshSiteRulesUI();
  await refreshAutoBackupsUI();
  await refreshLogsUI();
  renderThemesGrid();
  renderSyncPrefsUI();
  await renderCloudDestinationUI();
  switchTab('settings');
};

