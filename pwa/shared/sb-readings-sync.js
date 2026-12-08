(() => {
  const B = (globalThis.__CT_PwaSupabase = globalThis.__CT_PwaSupabase || {});
  const {
    getPendingDeletes, getKnownRemoteIds, saveKnownRemoteIds, ensureValidSession,
    mergeAltTitlesLocal, mergeRelationsSafe, fromDbRow, readApiError, upsertBatch, flushPendingDeletes
  } = B;
  const parseChapterNum = (val) => {
    const match = String(val || '').match(/\d+(?:[.,]\d+)?/);
    return match ? parseFloat(match[0].replace(',', '.')) : NaN;
  };

  const mergeLatestChapter = (winnerItem, localItem, remoteItem) => {
    const currentNum = parseChapterNum(winnerItem.chapter);
    const otherItem = winnerItem === localItem ? remoteItem : localItem;
    const winnerLatest = winnerItem.latestChapter || '';
    const otherLatest = otherItem.latestChapter || '';

    let latestChapter = '';
    let latestChapterUrl = '';

    if (winnerLatest) {
      latestChapter = winnerLatest;
      latestChapterUrl = winnerItem.latestChapterUrl || '';
    } else if (otherLatest) {
      const otherNum = parseChapterNum(otherLatest);
      if (Number.isNaN(currentNum) || Number.isNaN(otherNum) || otherNum > currentNum) {
        latestChapter = otherLatest;
        latestChapterUrl = otherItem.latestChapterUrl || '';
      }
    }

    return {
      ...winnerItem,
      latestChapter,
      latestChapterUrl,
      siteStatus: winnerItem.siteStatus || otherItem.siteStatus || '',
      altTitles: mergeAltTitlesLocal(winnerItem.altTitles, otherItem.altTitles),
      relations: mergeRelationsSafe(winnerItem.relations, otherItem.relations)
    };
  };

  const syncReadings = async (localReadings) => {
    const ctx = await ensureValidSession();
    if (!ctx) return { synced: false, readings: localReadings };

    // 1. Flush pending deletes
    await flushPendingDeletes(ctx);

    // 2. Fetch remote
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
      await saveKnownRemoteIds(new Set());
      return { synced: true, readings: [] };
    }

    const remoteMap = new Map(safeRemoteRows.map((r) => [r.id, fromDbRow(r)]));
    const knownRemoteIds = await getKnownRemoteIds();

    // 3. Merge local & remote by ID (newest updatedAt wins, respecting tombstones & remote deletes)
    const pendingDeleteSet = new Set(await getPendingDeletes());
    const mergedMap = new Map();
    const toPush = [];

    for (const [id, remoteItem] of remoteMap.entries()) {
      if (pendingDeleteSet.has(id)) continue;
      if (remoteItem.deletedAt > 0) continue; // Tombstone: do not resurrect
      mergedMap.set(id, remoteItem);
    }

    for (const localItem of localReadings) {
      if (pendingDeleteSet.has(localItem.id)) continue;
      const remoteItem = remoteMap.get(localItem.id);

      if (!remoteItem) {
        // If we previously knew this ID existed remotely and it's gone, treat as deleted on another device
        if (knownRemoteIds.has(localItem.id)) continue;
        mergedMap.set(localItem.id, localItem);
        toPush.push(localItem);
      } else if (remoteItem.deletedAt > 0) {
        // Remote tombstone: only resurrect if local was explicitly updated after deletion
        if (remoteItem.deletedAt >= (localItem.updatedAt || 0)) {
          continue;
        }
        const restoredItem = { ...localItem, deletedAt: 0 };
        mergedMap.set(localItem.id, restoredItem);
        toPush.push(restoredItem);
      } else if ((localItem.updatedAt || 0) > (remoteItem.updatedAt || 0)) {
        const mergedItem = mergeLatestChapter(localItem, localItem, remoteItem);
        mergedMap.set(localItem.id, mergedItem);
        toPush.push(mergedItem);
      } else {
        mergedMap.set(localItem.id, mergeLatestChapter(remoteItem, localItem, remoteItem));
      }
    }

    if (toPush.length > 0) {
      await upsertBatch(toPush);
    }

    await saveKnownRemoteIds(new Set(mergedMap.keys()));

    const merged = Array.from(mergedMap.values()).sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
    );

    return { synced: true, readings: merged };
  };

  const pushReadingsOnly = async (localReadings) => {
    const ctx = await ensureValidSession();
    if (!ctx) return { synced: false, pushed: 0 };

    await flushPendingDeletes(ctx);

    const itemsToPush = Array.isArray(localReadings)
      ? localReadings.filter((it) => it && !(it.deletedAt > 0))
      : [];

    if (itemsToPush.length > 0) {
      await upsertBatch(itemsToPush);
    }

    const knownIds = await getKnownRemoteIds();
    for (const item of itemsToPush) {
      knownIds.add(item.id);
    }
    await saveKnownRemoteIds(knownIds);

    return { synced: true, pushed: itemsToPush.length };
  };

  const pullReadingsOnly = async () => {
    const ctx = await ensureValidSession();
    if (!ctx) return { synced: false, readings: [] };

    const res = await fetch(`${ctx.cfg.url}/rest/v1/readings?select=*&order=updated_at.desc`, {
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`
      }
    });
    if (!res.ok) throw await readApiError(res, 'supabase:pullReadingsOnly');

    const remoteRows = res.status === 204 ? [] : await res.json();
    const safeRemoteRows = Array.isArray(remoteRows) ? remoteRows : [];
    const pendingDeleteSet = new Set(await getPendingDeletes());

    const activeRemote = safeRemoteRows
      .map((r) => fromDbRow(r))
      .filter((item) => !pendingDeleteSet.has(item.id) && !(item.deletedAt > 0))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    await saveKnownRemoteIds(new Set(activeRemote.map((item) => item.id)));

    return { synced: true, readings: activeRemote };
  };

  // Search Engines Sync
  Object.assign(B, { syncReadings, pushReadingsOnly, pullReadingsOnly });
})();
