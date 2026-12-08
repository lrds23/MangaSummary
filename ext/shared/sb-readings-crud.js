(() => {
  const B = (globalThis.__CT_Supabase = globalThis.__CT_Supabase || {});
  const { getPendingDeletes, savePendingDeletes, addPendingDelete, ensureValidSession } = B;
  const ALLOWED_ALT_SOURCES = new Set([
    'site',
    'anilist',
    'mangadex',
    'jikan',
    'mangaupdates',
    'kitsu',
    'metron',
    'manual'
  ]);

  const normalizeAltTitlesSafe = (raw) => {
    if (globalThis.ReadingExtras?.normalizeAltTitles) {
      return globalThis.ReadingExtras.normalizeAltTitles(raw);
    }
    if (!Array.isArray(raw)) return [];
    const map = new Map();
    for (const entry of raw) {
      if (!entry) continue;
      const rawTitle = typeof entry === 'string' ? entry : entry.title;
      const title = String(rawTitle || '').trim();
      if (!title) continue;
      const key = title.toLowerCase();
      const rawSource =
        typeof entry === 'object' ? String(entry.source || '').trim().toLowerCase() : 'manual';
      const source = ALLOWED_ALT_SOURCES.has(rawSource) ? rawSource : 'manual';
      const lang = typeof entry === 'object' && entry.lang ? String(entry.lang).trim() : '';
      const existing = map.get(key);
      if (!existing) {
        const obj = { title, source };
        if (lang) obj.lang = lang;
        map.set(key, obj);
      } else if (!existing.lang && lang) {
        existing.lang = lang;
      }
    }
    return Array.from(map.values());
  };

  const mergeAltTitlesSafe = (...lists) => {
    if (globalThis.ReadingExtras?.mergeAltTitles) {
      return globalThis.ReadingExtras.mergeAltTitles(...lists);
    }
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeAltTitlesSafe(combined);
  };

  const normalizeRelationsSafe = (raw) => {
    if (globalThis.ReadingExtras?.normalizeRelations) {
      return globalThis.ReadingExtras.normalizeRelations(raw);
    }
    if (!Array.isArray(raw)) return [];
    const map = new Map();
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const relationType = String(entry.relation_type || entry.relationType || '')
        .trim()
        .toLowerCase();
      if (relationType !== 'sequel' && relationType !== 'prequel') continue;
      const title = String(entry.title || '').replace(/\s+/g, ' ').trim();
      if (!title) continue;
      const normTitle =
        title
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim() || title.toLowerCase();
      const key = `${relationType}|${normTitle}`;
      const source = entry.source ? String(entry.source).trim().toLowerCase() : '';
      const externalId =
        entry.external_id !== undefined && entry.external_id !== null
          ? String(entry.external_id).trim()
          : '';
      const url = entry.url ? String(entry.url).trim() : '';
      const existing = map.get(key);
      if (!existing) {
        const normalized = { relation_type: relationType, title };
        if (source) normalized.source = source;
        if (externalId) normalized.external_id = externalId;
        if (url) normalized.url = url;
        map.set(key, normalized);
      } else {
        if (!existing.url && url) existing.url = url;
        if (!existing.external_id && externalId) existing.external_id = externalId;
        if (!existing.source && source) existing.source = source;
      }
    }
    return Array.from(map.values());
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
    alt_titles: normalizeAltTitlesSafe(item.altTitles),
    relations: normalizeRelationsSafe(item.relations),
    is_favorite: Boolean(item.isFavorite),
    history: Array.isArray(item.history) ? item.history.slice(0, 500) : [],
    related_ids: Array.isArray(item.relatedIds) ? item.relatedIds : [],
    latest_chapter: item.latestChapter || '',
    latest_chapter_url: item.latestChapterUrl || '',
    created_at: item.createdAt || Date.now(),
    updated_at: item.updatedAt || Date.now(),
    deleted_at: Number(item.deletedAt) || 0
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
    altTitles: normalizeAltTitlesSafe(row.alt_titles),
    relations: normalizeRelationsSafe(row.relations),
    isFavorite: Boolean(row.is_favorite),
    history: Array.isArray(row.history) ? row.history : [],
    relatedIds: Array.isArray(row.related_ids) ? row.related_ids : [],
    latestChapter: row.latest_chapter || '',
    latestChapterUrl: row.latest_chapter_url || '',
    createdAt: Number(row.created_at) || Date.now(),
    updatedAt: Number(row.updated_at) || Date.now(),
    deletedAt: Number(row.deleted_at) || 0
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

  const softDeleteRemote = async (ctx, id) => {
    const now = Date.now();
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
    if (!pendingDeletes.length) return [];
    const remaining = [];
    for (const id of pendingDeletes) {
      const ok = await softDeleteRemote(ctx, id);
      if (!ok) remaining.push(id);
    }
    await savePendingDeletes(remaining);
    return remaining;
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

  Object.assign(B, {
    mergeAltTitlesSafe, mergeRelationsSafe, fromDbRow, readApiError,
    upsertReading, upsertBatch, flushPendingDeletes, deleteReading
  });
})();
