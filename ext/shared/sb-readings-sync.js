(() => {
  const B = (globalThis.__CT_Supabase = globalThis.__CT_Supabase || {});
  const {
    getPendingDeletes, getKnownRemoteIds, saveKnownRemoteIds, ensureValidSession,
    mergeAltTitlesSafe, mergeRelationsSafe, fromDbRow, readApiError, upsertBatch, flushPendingDeletes
  } = B;
  const parseChapterNum = (val) => {
    const match = String(val || '').match(/\d+(?:[.,]\d+)?/);
    return match ? parseFloat(match[0].replace(',', '.')) : NaN;
  };

  const mergeLatestChapter = (winnerItem, localItem, remoteItem) => {
    const otherItem = winnerItem === localItem ? remoteItem : localItem;
    const winnerLatest = winnerItem.latestChapter || '';
    const otherLatest = otherItem.latestChapter || '';

    let latestChapter = winnerLatest;
    let latestChapterUrl = winnerItem.latestChapterUrl || '';

    if (!latestChapter && otherLatest) {
      latestChapter = otherLatest;
      latestChapterUrl = otherItem.latestChapterUrl || '';
    } else if (winnerLatest && otherLatest) {
      const winnerNum = parseChapterNum(winnerLatest);
      const otherNum = parseChapterNum(otherLatest);
      if (!Number.isNaN(otherNum) && (Number.isNaN(winnerNum) || otherNum > winnerNum)) {
        latestChapter = otherLatest;
        latestChapterUrl = otherItem.latestChapterUrl || '';
      }
    }

    return {
      ...winnerItem,
      siteStatus: winnerItem.siteStatus || otherItem.siteStatus || '',
      siteRating: Number(winnerItem.siteRating) || Number(otherItem.siteRating) || 0,
      altTitles: mergeAltTitlesSafe(winnerItem.altTitles, otherItem.altTitles),
      relations: mergeRelationsSafe(winnerItem.relations, otherItem.relations),
      latestChapter,
      latestChapterUrl
    };
  };

  const syncReadings = async (localReadings) => {
    const ctx = await ensureValidSession();
    if (!ctx) return { synced: false, readings: localReadings };

    // 1. Flush pending deletes (soft-delete)
    await flushPendingDeletes(ctx);

    // 2. Fetch remote (including soft-deleted tombstones)
    const res = await fetch(`${ctx.cfg.url}/rest/v1/readings?select=*&order=updated_at.desc`, {
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`
      }
    });
    if (!res.ok) throw await readApiError(res, 'supabase:fetchReadings');

    const remoteRows = res.status === 204 ? [] : await res.json();
    const safeRemoteRows = Array.isArray(remoteRows) ? remoteRows : [];

    // Se não houver nada na nuvem nem local, encerra sem trabalho extra
    if (safeRemoteRows.length === 0 && localReadings.length === 0) {
      await saveKnownRemoteIds([]);
      return { synced: true, readings: [] };
    }

    const remoteMap = new Map();
    const remoteDeletedMap = new Map();
    for (const r of safeRemoteRows) {
      const item = fromDbRow(r);
      if (item.deletedAt > 0) {
        remoteDeletedMap.set(item.id, item.deletedAt);
      } else {
        remoteMap.set(item.id, item);
      }
    }

    // 3. Merge local & remote by ID (newest updatedAt wins)
    const pendingDeleteSet = new Set(await getPendingDeletes());
    const knownRemoteIds = await getKnownRemoteIds();
    const mergedMap = new Map();
    const toPush = [];

    for (const [id, remoteItem] of remoteMap.entries()) {
      if (!pendingDeleteSet.has(id)) {
        mergedMap.set(id, remoteItem);
      }
    }

    for (const localItem of localReadings) {
      if (pendingDeleteSet.has(localItem.id)) continue;

      const remoteDeletedAt = remoteDeletedMap.get(localItem.id);
      if (remoteDeletedAt && remoteDeletedAt >= (localItem.updatedAt || 0)) {
        continue;
      }

      const remoteItem = mergedMap.get(localItem.id);
      if (!remoteItem) {
        if (!remoteDeletedAt && knownRemoteIds.has(localItem.id)) {
          continue;
        }
        const itemToPush = { ...localItem, deletedAt: 0 };
        mergedMap.set(localItem.id, itemToPush);
        toPush.push(itemToPush);
      } else if ((localItem.updatedAt || 0) > (remoteItem.updatedAt || 0)) {
        const mergedItem = mergeLatestChapter({ ...localItem, deletedAt: 0 }, localItem, remoteItem);
        mergedMap.set(localItem.id, mergedItem);
        toPush.push(mergedItem);
      } else {
        mergedMap.set(localItem.id, mergeLatestChapter(remoteItem, localItem, remoteItem));
      }
    }

    if (toPush.length > 0) {
      await upsertBatch(toPush);
    }

    const nextKnownIds = new Set(mergedMap.keys());
    await saveKnownRemoteIds(nextKnownIds);

    const merged = Array.from(mergedMap.values()).sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
    );

    return { synced: true, readings: merged };
  };

  const pushReadingsOnly = async (localReadings) => {
    const ctx = await ensureValidSession();
    if (!ctx) return { synced: false, pushed: 0 };

    await flushPendingDeletes(ctx);
    const safeLocal = Array.isArray(localReadings) ? localReadings : [];
    const pendingDeleteSet = new Set(await getPendingDeletes());
    const itemsToPush = safeLocal
      .filter((item) => item && item.id && !pendingDeleteSet.has(item.id))
      .map((item) => ({ ...item, deletedAt: 0 }));

    if (itemsToPush.length > 0) {
      await upsertBatch(itemsToPush);
    }

    const knownIds = await getKnownRemoteIds();
    for (const item of itemsToPush) {
      knownIds.add(item.id);
    }
    for (const id of pendingDeleteSet) {
      knownIds.delete(id);
    }
    await saveKnownRemoteIds(knownIds);

    return { synced: true, pushed: itemsToPush.length };
  };

  const pullReadingsOnly = async () => {
    const ctx = await ensureValidSession();
    if (!ctx) return { synced: false, readings: [] };

    const res = await fetch(
      `${ctx.cfg.url}/rest/v1/readings?select=*&deleted_at=eq.0&order=updated_at.desc`,
      {
        headers: {
          apikey: ctx.cfg.anonKey,
          Authorization: `Bearer ${ctx.session.access_token}`
        }
      }
    );
    if (!res.ok) throw await readApiError(res, 'supabase:pullReadingsOnly');

    const remoteRows = res.status === 204 ? [] : await res.json();
    const safeRemoteRows = Array.isArray(remoteRows) ? remoteRows : [];
    const remoteReadings = safeRemoteRows
      .map(fromDbRow)
      .filter((item) => !item.deletedAt)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    await saveKnownRemoteIds(remoteReadings.map((r) => r.id));

    return { synced: true, readings: remoteReadings };
  };

  // Search Engines Sync
  Object.assign(B, { syncReadings, pushReadingsOnly, pullReadingsOnly });
})();
