const confirmBatchCapture = async () => {
  const selected = batchCandidates.filter((c) => c.checked);
  if (!selected.length) {
    showToast('Selecione ao menos uma obra.');
    return;
  }

  const now = Date.now();
  const savedItems = [];
  const newlyCreatedIds = [];
  let anyRuleLearned = false;
  let addedCount = 0;
  let updatedCount = 0;

  for (const cand of selected) {
    const { data, existingId } = cand;
    const rawUrl = data.url || cand.tab.url;
    let seriesUrl = rawUrl;

    if (data.searchTemplate && globalThis.SearchEngines?.registerDiscoveredTemplate) {
      globalThis.SearchEngines.registerDiscoveredTemplate({
        url: rawUrl,
        name: data.siteName || data.publisher || '',
        template: data.searchTemplate
      })
        .then((res) => {
          if (res?.created && res.engine && window.SupabaseSync?.upsertSearchEngine) {
            syncCloudAction(
              () => window.SupabaseSync.upsertSearchEngine(res.engine),
              'popup:engineAutoSync',
              'engines'
            );
          }
          return renderEngines();
        })
        .catch(() => {});
    }

    if (globalThis.SiteRules) {
      if (data.chapter && rawUrl) {
        const learned = await globalThis.SiteRules.learnFromUrl(rawUrl, data.chapter);
        if (learned) anyRuleLearned = true;
      }
      seriesUrl = globalThis.SiteRules.getSeriesUrl(rawUrl);
    }

    const existingIdx = existingId ? readings.findIndex((r) => r.id === existingId) : -1;
    if (existingIdx >= 0) {
      const existing = readings[existingIdx];
      const nextChap = data.chapter || existing.chapter || '';
      const nextHistory = globalThis.ReadingExtras?.recordHistory
        ? globalThis.ReadingExtras.recordHistory(existing.history, nextChap, seriesUrl || existing.url)
        : Array.isArray(existing.history)
        ? existing.history
        : [];

      const updated = {
        ...existing,
        chapter: nextChap,
        url: seriesUrl || existing.url,
        publisher: existing.publisher || data.publisher || '',
        author: existing.author || data.author || '',
        genres: existing.genres || data.genres || '',
        coverUrl: existing.coverUrl || data.coverUrl || '',
        altTitles: mergeAltTitles(
          existing.altTitles,
          existing.title ? [{ title: existing.title, source: 'site' }] : [],
          data.title ? [{ title: data.title, source: 'site' }] : []
        ),
        relations: mergeRelations(existing.relations, data.relations),
        history: nextHistory,
        updatedAt: now
      };

      if (updated.latestChapter) {
        const nextNum = parseFloat(String(nextChap).replace(',', '.'));
        const latNum = parseFloat(String(updated.latestChapter).replace(',', '.'));
        if (!Number.isNaN(nextNum) && !Number.isNaN(latNum) && nextNum > latNum) {
          updated.latestChapter = nextChap;
          updated.latestChapterUrl = data.url || updated.latestChapterUrl || '';
        } else if (data.latestChapter) {
          const dataLatNum = parseFloat(String(data.latestChapter).replace(',', '.'));
          if (!Number.isNaN(dataLatNum) && (Number.isNaN(latNum) || dataLatNum > latNum)) {
            updated.latestChapter = data.latestChapter;
            updated.latestChapterUrl = data.latestChapterUrl || updated.latestChapterUrl || '';
          }
        }
      } else if (data.latestChapter) {
        updated.latestChapter = data.latestChapter;
        updated.latestChapterUrl = data.latestChapterUrl || '';
      }

      readings[existingIdx] = updated;
      savedItems.push(updated);
      updatedCount++;
    } else {
      const nextHistory = globalThis.ReadingExtras?.recordHistory
        ? globalThis.ReadingExtras.recordHistory([], data.chapter, seriesUrl)
        : [];
      const newItem = {
        id: generateId(),
        title: data.title,
        chapter: data.chapter || '',
        ...(data.latestChapter
          ? {
              latestChapter: data.latestChapter,
              latestChapterUrl: data.latestChapterUrl || ''
            }
          : {}),
        type: data.type || 'Mangá',
        url: seriesUrl,
        publisher: data.publisher || '',
        status: 'Lendo',
        siteStatus: data.siteStatus || '',
        author: data.author || '',
        genres: data.genres || '',
        tags: '',
        coverUrl: data.coverUrl || '',
        notes: '',
        releaseDay: '',
        altUrls: [],
        altTitles: data.title ? normalizeAltTitles([{ title: data.title, source: 'site' }]) : [],
        relations: normalizeRelations(data.relations),
        relatedIds: [],
        rating: 0,
        isFavorite: false,
        history: nextHistory,
        createdAt: now,
        updatedAt: now
      };
      readings.unshift(newItem);
      savedItems.push(newItem);
      newlyCreatedIds.push(newItem.id);
      addedCount++;
    }
  }

  if (anyRuleLearned && globalThis.SiteRules) {
    siteRulesCache = await globalThis.SiteRules.getAllRules();
    await pushRulesIfEnabled();
  }

  await saveReadings();
  renderList();
  syncCloudAction(
    async () => {
      for (const it of savedItems) {
        await window.SupabaseSync.upsertReading(it);
      }
    },
    'popup:batchCaptureSync',
    'readings',
    savedItems.map((it) => ({ type: 'upsert', id: it.id, item: it }))
  );

  closeBatchCaptureModal();
  for (const newId of newlyCreatedIds) {
    chrome.runtime.sendMessage({ type: 'ENRICH_READING', id: newId }).catch(() => {});
  }
  showToast(`Lote concluído: ${addedCount} nova(s), ${updatedCount} atualizada(s).`);
  await addSystemNotification({
    type: 'capture',
    title: 'Captura de abas concluída',
    message: `${addedCount} nova(s) leitura(s) salva(s) e ${updatedCount} leitura(s) atualizada(s).`
  });
};

