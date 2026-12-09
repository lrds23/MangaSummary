// Cross-Site / Domain Overwrite Protection
let activeDomainConflictResolver = null;

const normalizeConflictHost = (rawUrl) => {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    return new URL(s).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
};

const formatConflictWorkType = (rawType) => {
  const clean = String(rawType || '').trim();
  if (!clean || /^outro$/i.test(clean)) return 'obra';
  if (/^hq/i.test(clean)) return 'HQ';
  return clean.toLowerCase();
};

const closeDomainConflictModal = (result = 'cancel') => {
  const modal = $('domainConflictModal');
  if (modal) modal.classList.add('hidden');
  if (activeDomainConflictResolver) {
    const resolve = activeDomainConflictResolver;
    activeDomainConflictResolver = null;
    resolve(result);
  }
};

const promptDomainConflict = ({ workType, existingHost, incomingHost }) => {
  const modal = $('domainConflictModal');
  const msgEl = $('domainConflictMessage');
  const sitesEl = $('domainConflictSites');
  const overwriteBtn = $('domainConflictOverwriteBtn');
  const altBtn = $('domainConflictAltBtn');
  const newBtn = $('domainConflictNewBtn');
  const cancelBtn = $('domainConflictCancelBtn');
  const closeBtn = $('closeDomainConflictBtn');

  if (!modal || !overwriteBtn || !altBtn || !newBtn) {
    return Promise.resolve('overwrite');
  }

  if (activeDomainConflictResolver) {
    closeDomainConflictModal('cancel');
  }

  if (msgEl) {
    const tipo = formatConflictWorkType(workType);
    msgEl.textContent = `Esse(a) ${tipo} está salvo em outro site. Deseja sobrescrever os dados dessa obra?`;
  }
  if (sitesEl) {
    sitesEl.textContent = `Salvo em: ${existingHost} • Novo link: ${incomingHost}`;
  }

  return new Promise((resolve) => {
    const cleanup = () => {
      overwriteBtn.removeEventListener('click', onOverwrite);
      altBtn.removeEventListener('click', onAlt);
      newBtn.removeEventListener('click', onCreateNew);
      if (cancelBtn) cancelBtn.removeEventListener('click', onCancel);
      if (closeBtn) closeBtn.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
    };

    const finish = (choice) => {
      cleanup();
      modal.classList.add('hidden');
      activeDomainConflictResolver = null;
      resolve(choice);
    };

    const onOverwrite = () => finish('overwrite');
    const onAlt = () => finish('alt');
    const onCreateNew = () => finish('create_new');
    const onCancel = () => finish('cancel');
    const onBackdrop = (e) => {
      if (e.target === modal) finish('cancel');
    };

    activeDomainConflictResolver = (choice) => {
      cleanup();
      resolve(choice);
    };

    overwriteBtn.addEventListener('click', onOverwrite);
    altBtn.addEventListener('click', onAlt);
    newBtn.addEventListener('click', onCreateNew);
    if (cancelBtn) cancelBtn.addEventListener('click', onCancel);
    if (closeBtn) closeBtn.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);

    modal.classList.remove('hidden');
    overwriteBtn.focus();
  });
};

const normalizeComparableUrl = (rawUrl) => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  const series = globalThis.SiteRules?.getSeriesUrl
    ? globalThis.SiteRules.getSeriesUrl(trimmed)
    : trimmed;
  return String(series || trimmed).trim().replace(/\/+$/, '').toLowerCase();
};

const appendAltUrlWithoutDuplicate = (existingAltUrls, primaryUrl, incomingUrl, incomingLabel) => {
  const list = Array.isArray(existingAltUrls) ? existingAltUrls.map((a) => ({ ...a })) : [];
  const normIncoming = normalizeComparableUrl(incomingUrl);
  if (!normIncoming) return list;

  const normPrimary = normalizeComparableUrl(primaryUrl);
  if (normPrimary && normIncoming === normPrimary) return list;

  const alreadyExists = list.some((a) => normalizeComparableUrl(a?.url) === normIncoming);
  if (alreadyExists) return list;

  const host = normalizeConflictHost(incomingUrl);
  const label = String(incomingLabel || '').trim() || host || 'Alternativo';
  list.push({ label, url: String(incomingUrl || '').trim() });
  return list;
};

const resolveDomainConflictBeforeSubmit = async ({ matchedExisting, incomingUrl, formType }) => {
  if (!matchedExisting) return { action: 'overwrite' };
  const existingUrl = matchedExisting.url || matchedExisting.source_url || '';
  const existingHost = normalizeConflictHost(existingUrl);
  const incomingHost = normalizeConflictHost(incomingUrl);
  if (!existingHost || !incomingHost || existingHost === incomingHost) {
    return { action: 'overwrite', existingHost, incomingHost };
  }
  const action = await promptDomainConflict({
    workType: matchedExisting.type || formType,
    existingHost,
    incomingHost
  });
  return { action, existingHost, incomingHost };
};

const buildAltSourceEntry = (matchedExisting, incomingUrl, publisherLabel, now) => {
  const prevAltUrls = Array.isArray(matchedExisting.altUrls) ? matchedExisting.altUrls : [];
  const primaryUrl = matchedExisting.url || matchedExisting.source_url || '';
  const nextAltUrls = appendAltUrlWithoutDuplicate(prevAltUrls, primaryUrl, incomingUrl, publisherLabel);
  const added = nextAltUrls.length > prevAltUrls.length;
  return {
    added,
    entryData: {
      ...matchedExisting,
      altUrls: nextAltUrls,
      updatedAt: now
    }
  };
};

const saveAltSourceFromConflict = async ({ matchedExisting, finalUrl, publisherLabel, now }) => {
  const { added, entryData: altEntry } = buildAltSourceEntry(
    matchedExisting,
    finalUrl,
    publisherLabel,
    now
  );
  const altIdx = readings.findIndex((r) => r.id === altEntry.id);
  if (altIdx >= 0) readings[altIdx] = altEntry;
  else readings.unshift(altEntry);
  populateForm(altEntry);
  await saveReadings();
  committedPrimaryTitle = altEntry.title || '';
  forceSaveAsNew = false;
  syncCloudAction(
    () => window.SupabaseSync.upsertReading(altEntry),
    'popup:autoUpsert',
    'readings',
    { type: 'upsert', id: altEntry.id, item: altEntry }
  );
  showToast(added ? 'Fonte alternativa adicionada!' : 'Fonte já cadastrada nesta obra.');
  setBanner('update', added ? 'Fonte alternativa adicionada à obra.' : 'Fonte já estava salva na obra.', true);
  renderList();
};
