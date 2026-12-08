(() => {
  const B = (globalThis.__CT_PwaSupabase = globalThis.__CT_PwaSupabase || {});
  const { storageGet, storageSet, saveSession, fetchUser, ensureValidSession, readApiError } = B;
  const PENDING_NOTIF_DELETES_KEY = 'pending_notification_deletes';

  const getPendingNotifDeletes = async () => (await storageGet(PENDING_NOTIF_DELETES_KEY)) || [];
  const savePendingNotifDeletes = async (ids) => storageSet(PENDING_NOTIF_DELETES_KEY, ids);

  const toNotifRow = (notif, userId) => ({
    id: notif.id,
    user_id: userId,
    type: notif.type || 'chapter',
    title: notif.title || '',
    message: notif.message || '',
    url: notif.url || '',
    reading_id: notif.readingId || '',
    chapter: notif.chapter || '',
    is_read: Boolean(notif.isRead ?? notif.read),
    created_at: notif.createdAt || Date.now(),
    updated_at: notif.updatedAt || notif.createdAt || Date.now()
  });

  const fromNotifRow = (row) => ({
    id: row.id,
    type: row.type || 'chapter',
    title: row.title || '',
    message: row.message || '',
    url: row.url || '',
    readingId: row.reading_id || '',
    chapter: row.chapter || '',
    isRead: Boolean(row.is_read),
    createdAt: Number(row.created_at) || Date.now(),
    updatedAt: Number(row.updated_at) || Number(row.created_at) || Date.now()
  });

  const upsertNotification = async (notif) => {
    const ctx = await ensureValidSession();
    if (!ctx || !ctx.session.user?.id || !notif?.id) return false;

    const res = await fetch(`${ctx.cfg.url}/rest/v1/notifications`, {
      method: 'POST',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(toNotifRow(notif, ctx.session.user.id))
    });
    if (!res.ok) {
      if (res.status === 404) return false;
      throw await readApiError(res, 'supabase:upsertNotification');
    }
    return true;
  };

  const deleteNotification = async (id) => {
    const ctx = await ensureValidSession();
    if (!ctx) {
      const ids = await getPendingNotifDeletes();
      if (!ids.includes(id)) {
        ids.push(id);
        await savePendingNotifDeletes(ids);
      }
      return false;
    }
    const res = await fetch(`${ctx.cfg.url}/rest/v1/notifications?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`
      }
    });
    if (!res.ok && res.status !== 404) {
      const ids = await getPendingNotifDeletes();
      if (!ids.includes(id)) {
        ids.push(id);
        await savePendingNotifDeletes(ids);
      }
      return false;
    }
    return true;
  };

  const syncNotifications = async (localNotifications) => {
    const safeLocal = Array.isArray(localNotifications) ? localNotifications : [];
    const ctx = await ensureValidSession();
    if (!ctx || !ctx.session.user?.id) return { synced: false, notifications: safeLocal };

    const pendingDeletes = await getPendingNotifDeletes();
    if (pendingDeletes.length > 0) {
      const remaining = [];
      for (const id of pendingDeletes) {
        const res = await fetch(`${ctx.cfg.url}/rest/v1/notifications?id=eq.${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: {
            apikey: ctx.cfg.anonKey,
            Authorization: `Bearer ${ctx.session.access_token}`
          }
        });
        if (!res.ok && res.status !== 404) remaining.push(id);
      }
      await savePendingNotifDeletes(remaining);
    }

    const res = await fetch(`${ctx.cfg.url}/rest/v1/notifications?select=*&order=updated_at.desc`, {
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`
      }
    });
    if (res.status === 404) {
      return { synced: false, notifications: safeLocal };
    }
    if (!res.ok) throw await readApiError(res, 'supabase:fetchNotifications');

    const remoteRows = res.status === 204 ? [] : await res.json();
    const safeRemote = Array.isArray(remoteRows) ? remoteRows : [];
    const pendingSet = new Set(await getPendingNotifDeletes());

    const mergedById = new Map();
    const toPush = [];

    for (const row of safeRemote) {
      if (pendingSet.has(row.id)) continue;
      const item = fromNotifRow(row);
      mergedById.set(item.id, item);
    }

    for (const local of safeLocal) {
      if (!local?.id || pendingSet.has(local.id)) continue;
      const remote = mergedById.get(local.id);
      if (!remote || (local.updatedAt || 0) > (remote.updatedAt || 0)) {
        mergedById.set(local.id, local);
        toPush.push(local);
      }
    }

    if (toPush.length > 0) {
      const rows = toPush.map((n) => toNotifRow(n, ctx.session.user.id));
      await fetch(`${ctx.cfg.url}/rest/v1/notifications`, {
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

    const merged = Array.from(mergedById.values()).sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
    );
    return { synced: true, notifications: merged };
  };

  // Appearance Sync via Supabase Auth user_metadata (no extra table needed)
  const pushAppearance = async (snapshot) => {
    const ctx = await ensureValidSession();
    if (!ctx || !snapshot) return false;
    const res = await fetch(`${ctx.cfg.url}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        data: { manga_summary_appearance: snapshot }
      })
    });
    if (!res.ok) return false;
    const updatedUser = await res.json();
    ctx.session.user = updatedUser;
    await saveSession(ctx.session);
    return true;
  };

  const syncAppearance = async (localSnapshot) => {
    const ctx = await ensureValidSession();
    if (!ctx) return { synced: false, appearance: localSnapshot };

    const user = await fetchUser(ctx.cfg.url, ctx.cfg.anonKey, ctx.session.access_token);
    ctx.session.user = user;
    await saveSession(ctx.session);

    const remote = user?.user_metadata?.manga_summary_appearance || null;
    const localTs = Number(localSnapshot?.updatedAt || 0);
    const remoteTs = Number(remote?.updatedAt || 0);

    if (remote && remoteTs > localTs) {
      return { synced: true, appearance: remote, source: 'remote' };
    }
    if (!remote || localTs > remoteTs) {
      const toPush = { ...localSnapshot, updatedAt: localTs || Date.now() };
      await pushAppearance(toPush);
      return { synced: true, appearance: toPush, source: 'local' };
    }
    return { synced: true, appearance: localSnapshot, source: 'equal' };
  };

  // Rules & Search History Sync via Supabase Auth user_metadata
  const pushRulesMetadata = async (snapshot) => {
    const ctx = await ensureValidSession();
    if (!ctx || !snapshot) return false;
    const res = await fetch(`${ctx.cfg.url}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        data: { manga_summary_rules: snapshot }
      })
    });
    if (!res.ok) return false;
    const updatedUser = await res.json();
    ctx.session.user = updatedUser;
    await saveSession(ctx.session);
    return true;
  };

  const syncRulesMetadata = async (localSnapshot) => {
    const ctx = await ensureValidSession();
    if (!ctx) return { synced: false, rules: localSnapshot };

    const user = await fetchUser(ctx.cfg.url, ctx.cfg.anonKey, ctx.session.access_token);
    ctx.session.user = user;
    await saveSession(ctx.session);

    const remote = user?.user_metadata?.manga_summary_rules || null;
    const localTs = Number(localSnapshot?.updatedAt || 0);
    const remoteTs = Number(remote?.updatedAt || 0);

    if (remote && remoteTs > localTs) {
      return { synced: true, rules: remote, source: 'remote' };
    }
    if (!remote || localTs > remoteTs) {
      const toPush = { ...localSnapshot, updatedAt: localTs || Date.now() };
      await pushRulesMetadata(toPush);
      return { synced: true, rules: toPush, source: 'local' };
    }
    return { synced: true, rules: localSnapshot, source: 'equal' };
  };

  Object.assign(B, {
    upsertNotification, deleteNotification, syncNotifications,
    pushAppearance, syncAppearance, pushRulesMetadata, syncRulesMetadata
  });
})();
