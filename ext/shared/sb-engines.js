(() => {
  const B = (globalThis.__CT_Supabase = globalThis.__CT_Supabase || {});
  const { storageGet, storageSet, ensureValidSession, readApiError } = B;
  const PENDING_ENGINE_DELETES_KEY = 'pending_engine_deletes';

  const getPendingEngineDeletes = async () => (await storageGet(PENDING_ENGINE_DELETES_KEY)) || [];
  const savePendingEngineDeletes = async (ids) => storageSet(PENDING_ENGINE_DELETES_KEY, ids);

  const toEngineRow = (eng, userId) => ({
    id: eng.id,
    user_id: userId,
    name: eng.name || eng.host || 'Site',
    host: eng.host || '',
    template: eng.template,
    enabled: eng.enabled !== false,
    updated_at: eng.updatedAt || Date.now()
  });

  const fromEngineRow = (row) => ({
    id: row.id,
    name: row.name,
    host: row.host || '',
    template: row.template,
    enabled: row.enabled !== false,
    updatedAt: Number(row.updated_at) || Date.now()
  });

  const upsertSearchEngine = async (eng) => {
    const ctx = await ensureValidSession();
    if (!ctx || !ctx.session.user?.id || !eng?.template) return false;

    const res = await fetch(`${ctx.cfg.url}/rest/v1/search_engines`, {
      method: 'POST',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(toEngineRow(eng, ctx.session.user.id))
    });
    if (!res.ok) {
      if (res.status === 404) return false;
      throw await readApiError(res, 'supabase:upsertSearchEngine');
    }
    return true;
  };

  const deleteSearchEngine = async (id) => {
    const ctx = await ensureValidSession();
    if (!ctx) {
      const ids = await getPendingEngineDeletes();
      if (!ids.includes(id)) {
        ids.push(id);
        await savePendingEngineDeletes(ids);
      }
      return false;
    }
    const res = await fetch(`${ctx.cfg.url}/rest/v1/search_engines?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`
      }
    });
    if (!res.ok && res.status !== 404) {
      const ids = await getPendingEngineDeletes();
      if (!ids.includes(id)) {
        ids.push(id);
        await savePendingEngineDeletes(ids);
      }
      return false;
    }
    return true;
  };

  const syncSearchEngines = async (localEngines) => {
    const ctx = await ensureValidSession();
    if (!ctx || !ctx.session.user?.id) return { synced: false, engines: localEngines };

    const pendingDeletes = await getPendingEngineDeletes();
    if (pendingDeletes.length > 0) {
      const remaining = [];
      for (const id of pendingDeletes) {
        const res = await fetch(`${ctx.cfg.url}/rest/v1/search_engines?id=eq.${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: {
            apikey: ctx.cfg.anonKey,
            Authorization: `Bearer ${ctx.session.access_token}`
          }
        });
        if (!res.ok && res.status !== 404) remaining.push(id);
      }
      await savePendingEngineDeletes(remaining);
    }

    const res = await fetch(`${ctx.cfg.url}/rest/v1/search_engines?select=*&order=updated_at.desc`, {
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`
      }
    });
    if (res.status === 404) {
      // Table not created yet — keep local engines without failing readings sync
      return { synced: false, engines: localEngines };
    }
    if (!res.ok) throw await readApiError(res, 'supabase:fetchSearchEngines');

    const remoteRows = res.status === 204 ? [] : await res.json();
    const safeRemote = Array.isArray(remoteRows) ? remoteRows : [];
    const pendingSet = new Set(await getPendingEngineDeletes());

    // Merge by host (avoid duplicate hosts across extension & PWA) or ID
    const mergedByHost = new Map();
    const toPush = [];

    for (const row of safeRemote) {
      if (pendingSet.has(row.id)) continue;
      const item = fromEngineRow(row);
      const key = item.host || item.id;
      mergedByHost.set(key, item);
    }

    for (const local of localEngines) {
      if (pendingSet.has(local.id) || !local.template) continue;
      const key = local.host || local.id;
      const remote = mergedByHost.get(key);
      if (!remote || (local.updatedAt || 0) > (remote.updatedAt || 0)) {
        const itemToUse = remote ? { ...local, id: remote.id } : local;
        mergedByHost.set(key, itemToUse);
        toPush.push(itemToUse);
      }
    }

    if (toPush.length > 0) {
      const rows = toPush.map((e) => toEngineRow(e, ctx.session.user.id));
      await fetch(`${ctx.cfg.url}/rest/v1/search_engines`, {
        method: 'POST',
        headers: {
          apikey: ctx.cfg.anonKey,
          Authorization: `Bearer ${ctx.session.access_token}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify(rows)
      });
    }

    const merged = Array.from(mergedByHost.values()).sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
    );
    return { synced: true, engines: merged };
  };

  // Notifications Sync
  Object.assign(B, { upsertSearchEngine, deleteSearchEngine, syncSearchEngines });
})();
