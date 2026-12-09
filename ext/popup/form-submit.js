// Chapter Stepper
const stepChapter = (delta) => {
  const raw = (chapterInput.value || '').trim().replace(',', '.');
  if (!raw) {
    chapterInput.value = delta > 0 ? '1' : '0';
    return;
  }
  const num = parseFloat(raw);
  if (Number.isNaN(num)) return;
  const next = Math.max(0, Math.round((num + delta) * 100) / 100);
  chapterInput.value = String(next);
};

decChapterBtn.addEventListener('click', () => stepChapter(-1));
incChapterBtn.addEventListener('click', () => stepChapter(1));

if (enrichFormBtn) {
  enrichFormBtn.addEventListener('click', async () => {
    const title = titleInput.value.trim();
    if (!title) {
      showToast('Digite o nome da obra antes de buscar dados.');
      titleInput.focus();
      return;
    }
    if (!globalThis.ReadingExtras?.fetchMetadataByTitle) return;

    const origHtml = enrichFormBtn.innerHTML;
    enrichFormBtn.disabled = true;
    enrichFormBtn.innerHTML = `${heroIcon('clock', 14)} Buscando...`;
    try {
      const meta = await globalThis.ReadingExtras.fetchMetadataByTitle(title, urlInput.value.trim());
      if (!meta) {
        showToast('Nenhum dado encontrado para este título.');
        return;
      }
      let filled = 0;
      if (meta.coverUrl && String(meta.coverUrl).trim()) {
        const nextCover = String(meta.coverUrl).trim();
        const prevCover = coverUrlInput.value.trim();
        if (prevCover && prevCover !== nextCover) {
          await invalidateExtCoverCache(prevCover);
        }
        coverUrlInput.value = nextCover;
        updateCoverPreview(nextCover, prevCover !== nextCover);
        filled++;
      }
      if (meta.author && String(meta.author).trim()) {
        authorInput.value = String(meta.author).trim();
        filled++;
      }
      if (meta.genres && String(meta.genres).trim()) {
        genresInput.value = String(meta.genres).trim();
        filled++;
      }
      if (meta.type && String(meta.type).trim()) {
        const hasOpt = Array.from(typeInput.options).some((o) => o.value === meta.type);
        if (hasOpt) {
          typeInput.value = meta.type;
          filled++;
        }
      }
      if (siteStatusInput && meta.siteStatus && String(meta.siteStatus).trim()) {
        const ss = String(meta.siteStatus).trim();
        if (!Array.from(siteStatusInput.options).some((o) => o.value === ss)) {
          const opt = document.createElement('option');
          opt.value = ss;
          opt.textContent = ss;
          siteStatusInput.appendChild(opt);
        }
        siteStatusInput.value = ss;
        applyAutoHiatusIfNeeded();
        filled++;
      }
      if (siteRatingInput && Number(meta.siteRating) > 0) {
        siteRatingInput.value = String(meta.siteRating);
        filled++;
      }
      if (latestChapterInput && meta.latestChapter && String(meta.latestChapter).trim()) {
        latestChapterInput.value = String(meta.latestChapter).trim();
        filled++;
      }
      const prevAltsJson = JSON.stringify(currentAltTitles);
      const nextAlts = mergeAltTitles(
        currentAltTitles,
        title ? [{ title, source: 'site' }] : [],
        meta.altTitles
      );
      if (JSON.stringify(nextAlts) !== prevAltsJson) {
        filled++;
      }
      renderAltTitlesEditor(nextAlts);

      const prevRelsJson = JSON.stringify(currentRelations);
      const nextRels = mergeRelations(currentRelations, meta.relations);
      if (JSON.stringify(nextRels) !== prevRelsJson) {
        filled++;
      }
      renderRelationsEditor(nextRels);

      showToast(filled > 0 ? 'Dados preenchidos!' : 'Nenhum dado novo encontrado.');
    } catch {
      showToast('Erro ao buscar metadados online.');
    } finally {
      enrichFormBtn.disabled = false;
      enrichFormBtn.innerHTML = origHtml;
    }
  });
}

openSeriesUrlBtn.addEventListener('click', () => {
  const raw = urlInput.value.trim();
  if (!raw) return showToast('Nenhuma URL informada.');
  const target = globalThis.SiteRules ? globalThis.SiteRules.getSeriesUrl(raw) : raw;
  chrome.tabs.create({ url: target });
});

openChapterUrlBtn.addEventListener('click', async () => {
  const raw = urlInput.value.trim();
  if (!raw) return showToast('Nenhuma URL informada.');
  const chap = chapterInput.value.trim();
  let target = raw;
  if (chap && globalThis.SiteRules) {
    const rule = await globalThis.SiteRules.getRuleForUrl(raw);
    target = globalThis.SiteRules.ensureChapterUrl(raw, chap, rule);
  }
  chrome.tabs.create({ url: target });
});

coverUrlInput.addEventListener('input', () => {
  updateCoverPreview(coverUrlInput.value.trim());
});

if (pickCoverApiBtn) {
  pickCoverApiBtn.addEventListener('click', () => {
    openCoverRecoveryModal(
      { id: entryIdInput?.value || '', title: titleInput.value.trim(), coverUrl: coverUrlInput.value.trim() },
      { formMode: true, autoSearch: false }
    );
  });
}

if (refreshCoverBtn) {
  refreshCoverBtn.addEventListener('click', async () => {
    const url = coverUrlInput.value.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      showToast('Informe uma URL de capa válida para atualizar.');
      return;
    }
    refreshCoverBtn.disabled = true;
    try {
      await invalidateExtCoverCache(url);
      const refreshed = await warmExtCoverCache(url, true);
      updateCoverPreview(url, !refreshed);
      showToast(refreshed ? 'Capa recarregada!' : 'Tentando recarregar capa...');
    } finally {
      refreshCoverBtn.disabled = false;
    }
  });
}

copyUrlBtn.addEventListener('click', async () => {
  const val = urlInput.value.trim();
  if (!val) return;
  await navigator.clipboard.writeText(val);
  showToast('Link copiado!');
});

saveAsNewBtn.addEventListener('click', () => {
  forceSaveAsNew = true;
  entryIdInput.value = '';
  saveBtn.textContent = 'Salvar Leitura';
  setBanner('info', 'Modo novo registro ativado (forçar novo).');
});

resetBtn.addEventListener('click', clearForm);

enableAutoTrackBtn.addEventListener('click', async () => {
  if (!currentTabHost) return;
  const stored = await chrome.storage.local.get([AUTO_DOMAINS_KEY, IGNORED_DOMAINS_KEY]);
  const autoDomains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];
  const ignoredDomains = Array.isArray(stored[IGNORED_DOMAINS_KEY]) ? stored[IGNORED_DOMAINS_KEY] : [];
  if (!autoDomains.includes(currentTabHost)) autoDomains.push(currentTabHost);
  const nextIgnored = ignoredDomains.filter((d) => d !== currentTabHost);
  await chrome.storage.local.set({
    [AUTO_DOMAINS_KEY]: autoDomains,
    [IGNORED_DOMAINS_KEY]: nextIgnored
  });
  await pushRulesIfEnabled();
  autoTrackBanner.classList.add('hidden');
  showToast(`Auto-gravação ativada para ${currentTabHost}!`);
  if (titleInput.value.trim() && urlInput.value.trim()) {
    form.requestSubmit();
  }
});

dismissAutoTrackBtn.addEventListener('click', async () => {
  if (!currentTabHost) return;
  const stored = await chrome.storage.local.get(IGNORED_DOMAINS_KEY);
  const ignoredDomains = Array.isArray(stored[IGNORED_DOMAINS_KEY]) ? stored[IGNORED_DOMAINS_KEY] : [];
  if (!ignoredDomains.includes(currentTabHost)) ignoredDomains.push(currentTabHost);
  await chrome.storage.local.set({ [IGNORED_DOMAINS_KEY]: ignoredDomains });
  autoTrackBanner.classList.add('hidden');
});
reExtractBtn.addEventListener('click', () => {
  switchTab('save');
  extractFromActiveTab({ preferExtractedTitle: true });
});

if (refreshAllCoversBtn) {
  refreshAllCoversBtn.addEventListener('click', async () => {
    if (headerMenuDropdown && !headerMenuDropdown.classList.contains('hidden')) {
      headerMenuDropdown.classList.add('hidden');
      if (headerMenuBtn) headerMenuBtn.setAttribute('aria-expanded', 'false');
    }
    const itemsWithCover = readings.filter((r) => r.coverUrl && /^https?:\/\//i.test(r.coverUrl));
    for (const objUrl of coverBlobUrlMap.values()) {
      try { URL.revokeObjectURL(objUrl); } catch { /* ignore */ }
    }
    coverBlobUrlMap.clear();
    if (typeof caches !== 'undefined') {
      try { await caches.delete(EXT_COVER_CACHE); } catch { /* ignore */ }
    }
    const nonce = Date.now();
    for (const item of itemsWithCover) {
      if (item.id) coverRetryNonces.set(item.id, nonce);
    }
    renderList();
    if (coverUrlInput && coverUrlInput.value.trim()) {
      updateCoverPreview(coverUrlInput.value.trim(), true);
    }
    showToast(
      itemsWithCover.length
        ? `Cache limpo! Recarregando ${itemsWithCover.length} capa(s)...`
        : 'Cache de capas limpo!'
    );
  });
}

openFullTabBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?full=1') });
});

// Save Form Submit
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();
  const url = urlInput.value.trim();
  if (!title || !url) {
    showToast('Preencha Nome e Link.');
    return;
  }

  const now = Date.now();
  let existingId = entryIdInput.value.trim();
  let matchedExisting = null;

  // Prevent accidental duplicates unless the user explicitly forced "Salvar como novo"
  if (!existingId && !forceSaveAsNew) {
    matchedExisting = findExistingMatch({ url, title });
    if (matchedExisting) {
      existingId = matchedExisting.id;
    }
  } else if (existingId) {
    matchedExisting = readings.find((r) => r.id === existingId) || null;
  }

  const chapterVal = chapterInput.value.trim();
  let finalUrl = globalThis.SiteRules?.getSeriesUrl ? globalThis.SiteRules.getSeriesUrl(url) : url;

  if (matchedExisting && typeof resolveDomainConflictBeforeSubmit === 'function') {
    const conflict = await resolveDomainConflictBeforeSubmit({ matchedExisting, incomingUrl: finalUrl, formType: typeInput.value });
    if (conflict.action === 'cancel') return;
    if (conflict.action === 'alt') {
      await saveAltSourceFromConflict({ matchedExisting, finalUrl, publisherLabel: publisherInput.value.trim(), now });
      return;
    }
    if (conflict.action === 'create_new') {
      existingId = '';
      matchedExisting = null;
      entryIdInput.value = '';
    }
  }

  let learnedRuleFromSubmit = null;
  if (globalThis.SiteRules) {
    if (chapterVal) {
      learnedRuleFromSubmit = await globalThis.SiteRules.learnFromUrl(url, chapterVal);
      siteRulesCache = await globalThis.SiteRules.getAllRules();
    }
    finalUrl = globalThis.SiteRules.getSeriesUrl(url);
    urlInput.value = finalUrl;
  }

  const existingHistory = matchedExisting?.history;
  const nextHistory = globalThis.ReadingExtras?.recordHistory
    ? globalThis.ReadingExtras.recordHistory(existingHistory, chapterVal, finalUrl)
    : Array.isArray(existingHistory)
    ? existingHistory
    : [];

  applyAutoHiatusIfNeeded();
  const releaseDays = getReleaseDaysFromForm();
  const releasePeriodicity = releasePeriodicityInput ? releasePeriodicityInput.value : '';
  const parsedSiteRating = siteRatingInput ? parseFloat(String(siteRatingInput.value).replace(',', '.')) : NaN;
  const siteRating =
    Number.isFinite(parsedSiteRating) && parsedSiteRating > 0
      ? Math.round(Math.min(10, Math.max(0, parsedSiteRating)) * 10) / 10
      : Number(matchedExisting?.siteRating) > 0 && !siteRatingInput
      ? Number(matchedExisting.siteRating)
      : 0;

  const entryData = {
    id: existingId || generateId(),
    title,
    chapter: chapterVal,
    type: typeInput.value,
    url: finalUrl,
    publisher: publisherInput.value.trim(),
    status: statusInput.value,
    siteStatus: siteStatusInput ? siteStatusInput.value.trim() : '',
    author: authorInput.value.trim(),
    genres: genresInput.value.trim(),
    tags: tagsInput ? tagsInput.value.trim() : '',
    coverUrl: coverUrlInput.value.trim(),
    notes: notesInput.value.trim(),
    releaseDay: releaseDays.length ? releaseDays[0] : '',
    releaseDays,
    releasePeriodicity,
    siteRating,
    altUrls: getAltUrlsFromEditor(),
    altTitles: normalizeAltTitles(currentAltTitles),
    relations: normalizeRelations(currentRelations),
    rating: currentRating,
    isFavorite: Boolean(matchedExisting?.isFavorite),
    relatedIds: Array.isArray(matchedExisting?.relatedIds) ? matchedExisting.relatedIds : [],
    history: nextHistory,
    updatedAt: now
  };

  entryData.latestChapter = latestChapterInput ? latestChapterInput.value.trim() : '';
  if (matchedExisting?.latestChapterUrl) {
    entryData.latestChapterUrl = matchedExisting.latestChapterUrl;
  }

  if (entryData.latestChapter) {
    const savedNum = parseFloat(chapterVal.replace(',', '.'));
    const latestNum = parseFloat(String(entryData.latestChapter).replace(',', '.'));
    if (!Number.isNaN(savedNum) && !Number.isNaN(latestNum) && savedNum > latestNum) {
      entryData.latestChapter = chapterVal;
      entryData.latestChapterUrl = finalUrl || matchedExisting?.latestChapterUrl || '';
    }
  }

  const idx = readings.findIndex((r) => r.id === entryData.id);
  if (idx >= 0) {
    entryData.createdAt = readings[idx].createdAt || now;
    readings[idx] = entryData;
    showToast('Leitura atualizada!');
  } else {
    entryData.createdAt = now;
    readings.unshift(entryData);
    showToast('Leitura salva!');
  }

  await saveReadings();
  committedPrimaryTitle = title;
  forceSaveAsNew = false;
  if (learnedRuleFromSubmit) {
    await pushRulesIfEnabled();
  }
  if (globalThis.SearchEngines) {
    const reg = await globalThis.SearchEngines.registerFromReadingUrl(entryData.url);
    if (reg) {
      syncCloudAction(() => window.SupabaseSync.upsertSearchEngine(reg), 'popup:engineAutoSync', 'engines');
    }
    await renderEngines();
  }
  syncCloudAction(() => window.SupabaseSync.upsertReading(entryData), 'popup:autoUpsert', 'readings', {
    type: 'upsert',
    id: entryData.id,
    item: entryData
  });
  if (chrome?.runtime?.sendMessage) {
    chrome.runtime.sendMessage({ type: 'ENRICH_READING', id: entryData.id }).catch(() => {});
  }
  entryIdInput.value = entryData.id;
  renderRelatedEditor(entryData.id);
  saveBtn.textContent = 'Atualizar Leitura';
  setBanner('update', 'Salvo na sua lista.', true);
  renderList();
});


