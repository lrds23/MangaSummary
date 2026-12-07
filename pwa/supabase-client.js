(() => {
  const isExtension =
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined';

  const CONFIG_KEY = 'supabase_config';
  const SESSION_KEY = 'supabase_session';
  const PENDING_DELETES_KEY = 'pending_deletes';
  const KNOWN_REMOTE_IDS_KEY = 'known_remote_reading_ids';

  const storageGet = async (key) => {
    if (isExtension) {
      const res = await chrome.storage.local.get(key);
      return res[key] ?? null;
    }
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const storageSet = async (key, val) => {
    if (isExtension) {
      await chrome.storage.local.set({ [key]: val });
      return;
    }
    if (val === null || val === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(val));
    }
  };

  let cachedJsonConfig = null;
  const loadJsonConfig = async () => {
    if (cachedJsonConfig) return cachedJsonConfig;
    try {
      const res = await fetch('../cloud/supabase-config.json', { cache: 'no-store' });
      if (res.ok) {
        cachedJsonConfig = (await res.json()) || {};
        return cachedJsonConfig;
      }
    } catch {
      // Fallback to storage/window config
    }
    return {};
  };

  const getConfig = async () => {
    const [jsonCfg, saved] = await Promise.all([loadJsonConfig(), storageGet(CONFIG_KEY)]);
    const fallback = window.APP_CONFIG || {};
    const url = (jsonCfg.SUPABASE_URL || (saved && saved.url) || fallback.SUPABASE_URL || '')
      .trim()
      .replace(/\/+$/, '');
    const anonKey = (
      jsonCfg.SUPABASE_ANON_KEY ||
      (saved && saved.anonKey) ||
      fallback.SUPABASE_ANON_KEY ||
      ''
    ).trim();
    return { url, anonKey, isConfigured: Boolean(url && anonKey) };
  };

  const saveConfig = async (url, anonKey) => {
    await storageSet(CONFIG_KEY, {
      url: (url || '').trim().replace(/\/+$/, ''),
      anonKey: (anonKey || '').trim()
    });
  };

  const getSession = async () => storageGet(SESSION_KEY);
  const saveSession = async (session) => storageSet(SESSION_KEY, session);

  const getPendingDeletes = async () => (await storageGet(PENDING_DELETES_KEY)) || [];
  const savePendingDeletes = async (ids) => storageSet(PENDING_DELETES_KEY, ids);
  const getKnownRemoteIds = async () => new Set((await storageGet(KNOWN_REMOTE_IDS_KEY)) || []);
  const saveKnownRemoteIds = async (idSet) => storageSet(KNOWN_REMOTE_IDS_KEY, Array.from(idSet));

  const addPendingDelete = async (id) => {
    const ids = await getPendingDeletes();
    if (!ids.includes(id)) {
      ids.push(id);
      await savePendingDeletes(ids);
    }
  };

  const parseHashParams = (hashOrUrl) => {
    const idx = hashOrUrl.indexOf('#');
    const hash = idx >= 0 ? hashOrUrl.slice(idx + 1) : hashOrUrl;
    const params = new URLSearchParams(hash);
    const access_token = params.get('access_token');
    if (!access_token) return null;
    const refresh_token = params.get('refresh_token') || '';
    const expires_in = parseInt(params.get('expires_in') || '3600', 10);
    return {
      access_token,
      refresh_token,
      expires_at: Date.now() + expires_in * 1000
    };
  };

  const fetchUser = async (url, anonKey, accessToken) => {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`
      }
    });
    if (!res.ok) throw new Error('Falha ao obter usuário');
    return res.json();
  };

  const ensureValidSession = async () => {
    const cfg = await getConfig();
    if (!cfg.isConfigured) return null;
    let session = await getSession();
    if (!session || !session.access_token) return null;

    if (session.expires_at && Date.now() > session.expires_at - 60000) {
      if (!session.refresh_token) {
        await saveSession(null);
        return null;
      }
      const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          apikey: cfg.anonKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      if (!res.ok) {
        await saveSession(null);
        return null;
      }
      const data = await res.json();
      session = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || session.refresh_token,
        expires_at: Date.now() + (data.expires_in || 3600) * 1000,
        user: data.user || session.user
      };
      await saveSession(session);
    }
    return { cfg, session };
  };

  const getRedirectUrl = () => {
    if (isExtension && chrome.identity && chrome.identity.getRedirectURL) {
      return chrome.identity.getRedirectURL();
    }
    return window.location.origin + window.location.pathname;
  };

  const signInWithGoogle = async () => {
    const cfg = await getConfig();
    if (!cfg.isConfigured) {
      throw new Error('Configure a URL e Anon Key do Supabase primeiro.');
    }

    const redirectTo = getRedirectUrl();
    const authUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;

    if (isExtension && chrome.identity && chrome.identity.launchWebAuthFlow) {
      const responseUrl = await new Promise((resolve, reject) => {
        chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (cbUrl) => {
          if (chrome.runtime.lastError || !cbUrl) {
            reject(new Error(chrome.runtime.lastError?.message || 'Login cancelado'));
            return;
          }
          resolve(cbUrl);
        });
      });

      const parsed = parseHashParams(responseUrl);
      if (!parsed) throw new Error('Token não retornado pelo Google/Supabase.');
      const user = await fetchUser(cfg.url, cfg.anonKey, parsed.access_token);
      const session = { ...parsed, user };
      await saveSession(session);
      return session;
    }

    // Web / PWA: redirect in same window
    window.location.href = authUrl;
    return null;
  };

  const handleWebOAuthCallback = async () => {
    if (isExtension || !window.location.hash) return null;
    const parsed = parseHashParams(window.location.hash);
    if (!parsed) return null;

    const cfg = await getConfig();
    if (!cfg.isConfigured) return null;

    const user = await fetchUser(cfg.url, cfg.anonKey, parsed.access_token);
    const session = { ...parsed, user };
    await saveSession(session);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return session;
  };

  const signOut = async () => {
    const ctx = await ensureValidSession();
    if (ctx) {
      try {
        await fetch(`${ctx.cfg.url}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: ctx.cfg.anonKey,
            Authorization: `Bearer ${ctx.session.access_token}`
          }
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    await saveSession(null);
  };

  const ALLOWED_ALT_TITLE_SOURCES = new Set([
    'site',
    'anilist',
    'mangadex',
    'jikan',
    'mangaupdates',
    'kitsu',
    'metron',
    'manual'
  ]);

  const normalizeAltTitlesLocal = (list) => {
    if (globalThis.ReadingExtras?.normalizeAltTitles) {
      return globalThis.ReadingExtras.normalizeAltTitles(list);
    }
    if (!Array.isArray(list)) return [];
    const seen = new Map();
    const result = [];
    for (const item of list) {
      if (!item) continue;
      const title = String(typeof item === 'string' ? item : item.title || '').trim();
      if (!title) continue;
      const rawSource = typeof item === 'object' ? String(item.source || '').trim().toLowerCase() : '';
      const source = ALLOWED_ALT_TITLE_SOURCES.has(rawSource) ? rawSource : 'manual';
      const lang = typeof item === 'object' && item.lang != null ? String(item.lang).trim() : '';
      const key = title.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, result.length);
        result.push(lang ? { title, source, lang } : { title, source });
      } else if (lang) {
        const existing = result[seen.get(key)];
        if (existing && !existing.lang) existing.lang = lang;
      }
    }
    return result;
  };

  const mergeAltTitlesLocal = (...lists) => {
    if (globalThis.ReadingExtras?.mergeAltTitles) {
      return globalThis.ReadingExtras.mergeAltTitles(...lists);
    }
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeAltTitlesLocal(combined);
  };

  const normRelationTitleSafe = (str) =>
    String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const normalizeRelationsSafe = (raw) => {
    if (globalThis.ReadingExtras?.normalizeRelations) {
      return globalThis.ReadingExtras.normalizeRelations(raw);
    }
    if (!Array.isArray(raw)) return [];
    const seen = new Map();
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const rawType = String(entry.relation_type || entry.relationType || entry.type || '')
        .trim()
        .toLowerCase();
      if (rawType !== 'sequel' && rawType !== 'prequel') continue;
      const title = String(entry.title || '').trim();
      if (!title) continue;
      const key = `${rawType}|${normRelationTitleSafe(title) || title.toLowerCase()}`;
      const source = entry.source ? String(entry.source).trim().toLowerCase() : '';
      const externalId =
        entry.external_id !== undefined && entry.external_id !== null && String(entry.external_id).trim()
          ? String(entry.external_id).trim()
          : '';
      const url = entry.url ? String(entry.url).trim() : '';
      const existing = seen.get(key);
      if (!existing) {
        const clean = { relation_type: rawType, title };
        if (source) clean.source = source;
        if (externalId) clean.external_id = externalId;
        if (url) clean.url = url;
        seen.set(key, clean);
      } else {
        if (!existing.url && url) existing.url = url;
        if (!existing.external_id && externalId) existing.external_id = externalId;
        if (!existing.source && source) existing.source = source;
      }
    }
    return Array.from(seen.values());
  };

  const mergeRelationsSafe = (...lists) => {
    if (globalThis.ReadingExtras?.mergeRelations) {
      return globalThis.ReadingExtras.mergeRelations(...lists);
    }
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeRelationsSafe(combined);
  };

  // Row mappers
  const toDbRow = (item, userId) => ({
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
    alt_titles: Array.isArray(item.altTitles) ? item.altTitles : [],
    relations: normalizeRelationsSafe(item.relations),
    is_favorite: Boolean(item.isFavorite),
    history: Array.isArray(item.history) ? item.history.slice(0, 500) : [],
    related_ids: Array.isArray(item.relatedIds) ? item.relatedIds : [],
    latest_chapter: item.latestChapter || '',
    latest_chapter_url: item.latestChapterUrl || '',
    deleted_at: Number(item.deletedAt) || 0,
    created_at: item.createdAt || Date.now(),
    updated_at: item.updatedAt || Date.now()
  });

  const fromDbRow = (row) => ({
    id: row.id,
    title: row.title,
    chapter: row.chapter || '',
    type: row.type || 'Mangá',
    url: row.url,
    publisher: row.publisher || '',
    status: row.status || 'Lendo',
    siteStatus: row.site_status || '',
    author: row.author || '',
    genres: row.genres || '',
    coverUrl: row.cover_url || '',
    notes: row.notes || '',
    tags: row.tags || '',
    rating: Number(row.rating) || 0,
    siteRating: Number(row.site_rating) || 0,
    releaseDay: row.release_day !== undefined && row.release_day !== null ? String(row.release_day) : '',
    altUrls: Array.isArray(row.alt_urls) ? row.alt_urls : [],
    altTitles: Array.isArray(row.alt_titles) ? row.alt_titles : [],
    relations: normalizeRelationsSafe(row.relations),
    isFavorite: Boolean(row.is_favorite),
    history: Array.isArray(row.history) ? row.history : [],
    relatedIds: Array.isArray(row.related_ids) ? row.related_ids : [],
    latestChapter: row.latest_chapter || '',
    latestChapterUrl: row.latest_chapter_url || '',
    deletedAt: Number(row.deleted_at) || 0,
    createdAt: Number(row.created_at) || Date.now(),
    updatedAt: Number(row.updated_at) || Date.now()
  });

  const readApiError = async (res, source) => {
    const body = await res.text().catch(() => '');
    const msg = `HTTP ${res.status}${body ? ': ' + body : ''}`;
    if (globalThis.AppLogger) {
      await globalThis.AppLogger.logError(source, msg);
    }
    if (res.status === 404 || body.includes('PGRST205')) {
      return new Error("Tabela 'readings' não encontrada no Supabase. Rode o supabase/schema.sql.");
    }
    if (res.status === 401 || res.status === 403) {
      return new Error('Sessão expirada ou sem permissão (RLS). Entre novamente com Google.');
    }
    return new Error(`Erro na nuvem (${res.status})`);
  };

  const upsertReading = async (item) => {
    const ctx = await ensureValidSession();
    if (!ctx) return false;
    const userId = ctx.session.user?.id;
    if (!userId) return false;

    const res = await fetch(`${ctx.cfg.url}/rest/v1/readings`, {
      method: 'POST',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(toDbRow(item, userId))
    });
    if (!res.ok) throw await readApiError(res, 'supabase:upsertReading');
    return true;
  };

  const upsertBatch = async (items) => {
    if (!items.length) return true;
    const ctx = await ensureValidSession();
    if (!ctx) return false;
    const userId = ctx.session.user?.id;
    if (!userId) return false;

    const rows = items.map((it) => toDbRow(it, userId));
    const res = await fetch(`${ctx.cfg.url}/rest/v1/readings`, {
      method: 'POST',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(rows)
    });
    if (!res.ok) throw await readApiError(res, 'supabase:upsertBatch');
    return true;
  };

  const softDeleteRemote = async (ctx, id, now = Date.now()) => {
    const res = await fetch(`${ctx.cfg.url}/rest/v1/readings?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ deleted_at: now, updated_at: now })
    });
    return res.ok;
  };

  const flushPendingDeletes = async (ctx) => {
    const pendingDeletes = await getPendingDeletes();
    if (pendingDeletes.length === 0) return;
    const remaining = [];
    const now = Date.now();
    for (const id of pendingDeletes) {
      const ok = await softDeleteRemote(ctx, id, now);
      if (!ok) remaining.push(id);
    }
    await savePendingDeletes(remaining);
  };

  const deleteReading = async (id) => {
    const ctx = await ensureValidSession();
    if (!ctx) {
      await addPendingDelete(id);
      return false;
    }
    const ok = await softDeleteRemote(ctx, id);
    if (!ok) {
      await addPendingDelete(id);
      return false;
    }
    return true;
  };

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
      return { synced: false, engines: localEngines };
    }
    if (!res.ok) throw await readApiError(res, 'supabase:fetchSearchEngines');

    const remoteRows = res.status === 204 ? [] : await res.json();
    const safeRemote = Array.isArray(remoteRows) ? remoteRows : [];
    const pendingSet = new Set(await getPendingEngineDeletes());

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

  window.SupabaseSync = {
    getConfig,
    saveConfig,
    getSession,
    ensureValidSession,
    getRedirectUrl,
    signInWithGoogle,
    handleWebOAuthCallback,
    signOut,
    upsertReading,
    upsertBatch,
    deleteReading,
    syncReadings,
    pushReadingsOnly,
    pullReadingsOnly,
    upsertSearchEngine,
    deleteSearchEngine,
    syncSearchEngines,
    upsertNotification,
    deleteNotification,
    syncNotifications,
    pushAppearance,
    syncAppearance,
    pushRulesMetadata,
    syncRulesMetadata
  };
})();
