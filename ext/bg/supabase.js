let cachedSupabaseJsonConfig = null;
const loadSupabaseJsonConfig = async () => {
  if (cachedSupabaseJsonConfig) return cachedSupabaseJsonConfig;
  try {
    const res = await fetch(chrome.runtime.getURL('cloud/supabase-config.json'));
    if (res.ok) {
      cachedSupabaseJsonConfig = (await res.json()) || {};
      return cachedSupabaseJsonConfig;
    }
  } catch {
    // Fallback to stored config
  }
  return {};
};

const getValidSupabaseContext = async () => {
  const [jsonCfg, stored] = await Promise.all([
    loadSupabaseJsonConfig(),
    chrome.storage.local.get([CONFIG_KEY, SESSION_KEY])
  ]);
  const cfg = stored[CONFIG_KEY] || {};
  let session = stored[SESSION_KEY];
  const rawUrl = jsonCfg.SUPABASE_URL || cfg.url || '';
  const rawAnonKey = jsonCfg.SUPABASE_ANON_KEY || cfg.anonKey || '';
  if (!rawUrl || !rawAnonKey || !session?.access_token) return null;

  const url = rawUrl.trim().replace(/\/+$/, '');
  const anonKey = rawAnonKey.trim();

  if (session.expires_at && Date.now() > session.expires_at - 60000 && session.refresh_token) {
    const refRes = await fetchWithTimeout(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    if (!refRes.ok) {
      return { refreshFailed: true, status: refRes.status };
    }
    const refData = await refRes.json();
    session = {
      access_token: refData.access_token,
      refresh_token: refData.refresh_token || session.refresh_token,
      expires_at: Date.now() + (refData.expires_in || 3600) * 1000,
      user: refData.user || session.user
    };
    await chrome.storage.local.set({ [SESSION_KEY]: session });
  }

  const userId = session.user?.id;
  if (!userId) return null;

  return { url, anonKey, session, userId };
};

const pushNotificationToSupabase = async (notif) => {
  try {
    const ctx = await getValidSupabaseContext();
    if (!ctx || ctx.refreshFailed) return;

    const row = {
      id: notif.id,
      user_id: ctx.userId,
      type: notif.type || 'info',
      title: notif.title || '',
      message: notif.message || '',
      url: notif.url || '',
      reading_id: notif.readingId || '',
      chapter: notif.chapter || '',
      is_read: Boolean(notif.isRead),
      created_at: notif.createdAt || Date.now(),
      updated_at: notif.updatedAt || Date.now()
    };

    const res = await fetchWithTimeout(`${ctx.url}/rest/v1/notifications?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: ctx.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(row)
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      await globalThis.AppLogger?.logError('background:pushNotification', `HTTP ${res.status}: ${body}`);
    }
  } catch (err) {
    await globalThis.AppLogger?.logError('background:pushNotification', err);
  }
};

const pushSearchEngineToSupabase = async (eng) => {
  try {
    if (!eng?.id || !eng?.template) return;
    const ctx = await getValidSupabaseContext();
    if (!ctx || ctx.refreshFailed) return;

    const row = {
      id: eng.id,
      user_id: ctx.userId,
      name: eng.name || eng.host || 'Site',
      host: eng.host || '',
      template: eng.template,
      enabled: eng.enabled !== false,
      updated_at: eng.updatedAt || Date.now()
    };

    const res = await fetchWithTimeout(`${ctx.url}/rest/v1/search_engines`, {
      method: 'POST',
      headers: {
        apikey: ctx.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(row)
    });

    if (!res.ok && res.status !== 404) {
      const body = await res.text().catch(() => '');
      await globalThis.AppLogger?.logError('background:pushSearchEngine', `HTTP ${res.status}: ${body}`);
    }
  } catch (err) {
    await globalThis.AppLogger?.logError('background:pushSearchEngine', err);
  }
};

const maybeRegisterDiscoveredTemplate = async ({ url, name, template }) => {
  if (!template || !globalThis.SearchEngines?.registerDiscoveredTemplate) return null;
  try {
    const { engine, created } = await globalThis.SearchEngines.registerDiscoveredTemplate({
      url,
      name,
      template
    });
    if (created && engine) {
      await pushSearchEngineToSupabase(engine);
    }
    return engine;
  } catch {
    return null;
  }
};

const addAppNotification = async ({ id, type, title, message, url, readingId, chapter }) => {
  const stored = await chrome.storage.local.get(APP_NOTIFICATIONS_KEY);
  let notifications = Array.isArray(stored[APP_NOTIFICATIONS_KEY]) ? stored[APP_NOTIFICATIONS_KEY] : [];
  const nextType = type || 'info';
  const nextUrl = url || '';
  const nextReadingId = readingId || '';
  const nextChapter = chapter || '';

  const existingIdx = notifications.findIndex(
    (n) =>
      n.id === id ||
      (nextType === 'chapter' &&
        n.type === 'chapter' &&
        n.readingId === nextReadingId &&
        n.chapter === nextChapter)
  );

  if (existingIdx !== -1) {
    const existing = notifications[existingIdx];
    if ((existing.url || '') === nextUrl) {
      return existing;
    }
    const updatedNotif = {
      ...existing,
      title: title || existing.title || '',
      message: message || existing.message || '',
      url: nextUrl,
      updatedAt: Date.now()
    };
    notifications[existingIdx] = updatedNotif;
    await chrome.storage.local.set({ [APP_NOTIFICATIONS_KEY]: notifications });
    await pushNotificationToSupabase(updatedNotif);
    return updatedNotif;
  }

  const now = Date.now();
  const newNotif = {
    id,
    type: nextType,
    title,
    message: message || '',
    url: nextUrl,
    readingId: nextReadingId,
    chapter: nextChapter,
    isRead: false,
    createdAt: now,
    updatedAt: now
  };

  notifications = [newNotif, ...notifications];
  if (notifications.length > 100) {
    const unread = notifications.filter((n) => !n.isRead);
    const read = notifications.filter((n) => n.isRead);
    notifications = [...unread, ...read].slice(0, 100);
  }

  await chrome.storage.local.set({ [APP_NOTIFICATIONS_KEY]: notifications });
  await pushNotificationToSupabase(newNotif);
  return newNotif;
};

const markChapterNotificationsRead = async (readingId, chapter) => {
  const chapNum = parseFloat(String(chapter || '').replace(',', '.'));
  if (!readingId || Number.isNaN(chapNum)) return;

  const stored = await chrome.storage.local.get(APP_NOTIFICATIONS_KEY);
  const notifications = Array.isArray(stored[APP_NOTIFICATIONS_KEY]) ? stored[APP_NOTIFICATIONS_KEY] : [];
  const now = Date.now();
  const updatedNotifs = [];

  const nextNotifications = notifications.map((n) => {
    if (n.type === 'chapter' && n.readingId === readingId && !n.isRead) {
      const notifChapNum = parseFloat(String(n.chapter || '').replace(',', '.'));
      if (!Number.isNaN(notifChapNum) && chapNum >= notifChapNum) {
        const updated = { ...n, isRead: true, read: true, readAt: n.readAt || now, updatedAt: now };
        updatedNotifs.push(updated);
        return updated;
      }
    }
    return n;
  });

  if (updatedNotifs.length > 0) {
    await chrome.storage.local.set({ [APP_NOTIFICATIONS_KEY]: nextNotifications });
    await Promise.all(updatedNotifs.map((n) => pushNotificationToSupabase(n)));
  }
};

// Sync a single item to Supabase from background if logged in
const pushItemToSupabase = async (item) => {
  try {
    const ctx = await getValidSupabaseContext();
    if (!ctx) return;
    if (ctx.refreshFailed) {
      if (ctx.status >= 500) {
        await globalThis.SecuritySync?.enqueueSyncOp({ type: 'upsert', id: item.id, item });
      }
      return;
    }

    const { url, anonKey, session, userId } = ctx;

    const row = {
      id: item.id,
      user_id: userId,
      title: item.title,
      chapter: item.chapter || '',
      type: item.type || 'Mangá',
      url: item.url,
      publisher: item.publisher || '',
      status: item.status || 'Lendo',
      site_status: item.siteStatus || '',
      author: item.author || '',
      genres: item.genres || '',
      cover_url: item.coverUrl || '',
      notes: item.notes || '',
      tags: item.tags || '',
      rating: Number(item.rating) || 0,
      site_rating: Number(item.siteRating) || 0,
      release_day: item.releaseDay !== undefined && item.releaseDay !== null ? String(item.releaseDay) : '',
      alt_urls: Array.isArray(item.altUrls) ? item.altUrls : [],
      alt_titles: normAltTitles(item.altTitles),
      relations: normRelations(item.relations),
      is_favorite: Boolean(item.isFavorite),
      latest_chapter: item.latestChapter || '',
      latest_chapter_url: item.latestChapterUrl || '',
      history: Array.isArray(item.history) ? item.history.slice(0, 500) : [],
      related_ids: Array.isArray(item.relatedIds) ? item.relatedIds : [],
      created_at: item.createdAt || Date.now(),
      updated_at: item.updatedAt || Date.now()
    };

    const res = await fetch(`${url}/rest/v1/readings`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(row)
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      await globalThis.AppLogger.logError('background:autoSync', `HTTP ${res.status}: ${body}`);
      if (res.status === 0 || res.status >= 500) {
        await globalThis.SecuritySync?.enqueueSyncOp({ type: 'upsert', id: item.id, item });
      }
    }
  } catch (err) {
    await globalThis.AppLogger.logError('background:autoSync', err);
    if (globalThis.SecuritySync?.isNetworkError(err)) {
      await globalThis.SecuritySync.enqueueSyncOp({ type: 'upsert', id: item.id, item });
    }
  }
};

