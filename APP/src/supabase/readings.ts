import { addAppLog } from '../logger';
import { mergeAltTitles, mergeRelations, normalizeAltTitles, normalizeRelations } from '../helpers';
import {
  STORAGE_KEYS,
  type ReadingDbRow,
  type ReadingItem,
  type SessionContext,
  type SyncReadingsResult,
} from './types';
import { ensureValidSession, getPendingIds, savePendingIds, addPendingId, storageGet, storageSet } from './auth';

async function readApiError(res: Response, tableName = 'readings'): Promise<Error> {
  const body = await res.text().catch(() => '');
  if (res.status === 404 || body.includes('PGRST205')) {
    return new Error(`Tabela '${tableName}' não encontrada no Supabase. Rode o supabase/schema.sql.`);
  }
  if (res.status === 401 || res.status === 403) {
    return new Error('Sessão expirada ou sem permissão (RLS). Entre novamente com Google.');
  }
  return new Error(`Erro na nuvem (${res.status})`);
}

async function flushPendingDeletes(
  ctx: SessionContext,
  table: string,
  pendingKey: string,
  ignoreNotFound = false
): Promise<void> {
  const pending = await getPendingIds(pendingKey);
  if (pending.length === 0) return;

  const remaining: string[] = [];
  for (const id of pending) {
    const now = Date.now();
    const res =
      table === 'readings'
        ? await fetch(`${ctx.cfg.url}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: {
              apikey: ctx.cfg.anonKey,
              Authorization: `Bearer ${ctx.session.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ deleted_at: now, updated_at: now }),
          })
        : await fetch(`${ctx.cfg.url}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: {
              apikey: ctx.cfg.anonKey,
              Authorization: `Bearer ${ctx.session.access_token}`,
            },
          });
    if (!res.ok && !(ignoreNotFound && res.status === 404)) {
      remaining.push(id);
    }
  }
  await savePendingIds(pendingKey, remaining);
}

// ---------------------------------------------------------------------------
// Readings CRUD & Sync
// ---------------------------------------------------------------------------

export function toDbRow(item: ReadingItem, userId: string): ReadingDbRow {
  return {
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
    release_day:
      item.releaseDay !== undefined && item.releaseDay !== null ? String(item.releaseDay) : '',
    alt_urls: Array.isArray(item.altUrls) ? item.altUrls : [],
    alt_titles: normalizeAltTitles(item.altTitles),
    relations: normalizeRelations(item.relations),
    is_favorite: Boolean(item.isFavorite),
    history: Array.isArray(item.history) ? item.history.slice(0, 500) : [],
    related_ids: Array.isArray(item.relatedIds) ? item.relatedIds : [],
    latest_chapter: item.latestChapter || '',
    latest_chapter_url: item.latestChapterUrl || '',
    created_at: item.createdAt || Date.now(),
    updated_at: item.updatedAt || Date.now(),
    deleted_at: Number(item.deletedAt) || 0,
  };
}

export function fromDbRow(row: ReadingDbRow): ReadingItem {
  return {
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
    releaseDay:
      row.release_day !== undefined && row.release_day !== null ? String(row.release_day) : '',
    altUrls: Array.isArray(row.alt_urls) ? row.alt_urls : [],
    altTitles: normalizeAltTitles(row.alt_titles),
    relations: normalizeRelations(row.relations),
    isFavorite: Boolean(row.is_favorite),
    history: Array.isArray(row.history) ? row.history : [],
    relatedIds: Array.isArray(row.related_ids) ? row.related_ids : [],
    latestChapter: row.latest_chapter || '',
    latestChapterUrl: row.latest_chapter_url || '',
    createdAt: Number(row.created_at) || Date.now(),
    updatedAt: Number(row.updated_at) || Date.now(),
    deletedAt: Number(row.deleted_at) || 0,
  };
}

export async function upsertReading(item: ReadingItem): Promise<boolean> {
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
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(toDbRow(item, userId)),
  });
  if (!res.ok) throw await readApiError(res, 'readings');
  return true;
}

export async function upsertBatch(items: ReadingItem[]): Promise<boolean> {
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
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) throw await readApiError(res, 'readings');
  return true;
}

export async function deleteReading(id: string): Promise<boolean> {
  const ctx = await ensureValidSession();
  if (!ctx) {
    await addPendingId(STORAGE_KEYS.PENDING_DELETES, id);
    return false;
  }

  const now = Date.now();
  const res = await fetch(`${ctx.cfg.url}/rest/v1/readings?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      apikey: ctx.cfg.anonKey,
      Authorization: `Bearer ${ctx.session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ deleted_at: now, updated_at: now }),
  });
  if (!res.ok) {
    await addPendingId(STORAGE_KEYS.PENDING_DELETES, id);
    return false;
  }
  return true;
}

function parseChapterNum(val?: string): number {
  const match = String(val || '').match(/\d+(?:[.,]\d+)?/);
  return match ? parseFloat(match[0].replace(',', '.')) : NaN;
}

function mergeLatestChapter(
  winnerItem: ReadingItem,
  localItem: ReadingItem,
  remoteItem: ReadingItem
): ReadingItem {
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

  const mergedAltTitles = mergeAltTitles(winnerItem.altTitles, otherItem.altTitles);
  const mergedRelations = mergeRelations(winnerItem.relations, otherItem.relations);

  return {
    ...winnerItem,
    altTitles: mergedAltTitles,
    relations: mergedRelations,
    latestChapter,
    latestChapterUrl,
  };
}

export async function syncReadings(localReadings: ReadingItem[]): Promise<SyncReadingsResult> {
  const safeLocal = Array.isArray(localReadings) ? localReadings : [];
  const ctx = await ensureValidSession();
  if (!ctx) return { synced: false, readings: safeLocal };

  // 1. Flush pending deletes
  await flushPendingDeletes(ctx, 'readings', STORAGE_KEYS.PENDING_DELETES);

  // 2. Fetch remote
  const res = await fetch(`${ctx.cfg.url}/rest/v1/readings?select=*&order=updated_at.desc`, {
    headers: {
      apikey: ctx.cfg.anonKey,
      Authorization: `Bearer ${ctx.session.access_token}`,
    },
  });
  if (!res.ok) throw await readApiError(res, 'readings');

  const remoteRows: ReadingDbRow[] = res.status === 204 ? [] : ((await res.json()) as ReadingDbRow[]);
  const safeRemoteRows = Array.isArray(remoteRows) ? remoteRows : [];

  if (safeRemoteRows.length === 0 && safeLocal.length === 0) {
    await storageSet(STORAGE_KEYS.KNOWN_REMOTE_READING_IDS, []);
    return { synced: true, readings: [] };
  }

  const remoteMap = new Map<string, ReadingItem>(
    safeRemoteRows.map((r) => [r.id, fromDbRow(r)])
  );

  // 3. Merge local & remote by ID (newest updatedAt wins + tombstone & known-remote handling)
  const pendingDeleteSet = new Set(await getPendingIds(STORAGE_KEYS.PENDING_DELETES));
  const knownRemoteIds = new Set(
    (await storageGet<string[]>(STORAGE_KEYS.KNOWN_REMOTE_READING_IDS)) || []
  );
  const mergedMap = new Map<string, ReadingItem>();
  const toPush: ReadingItem[] = [];

  for (const [id, remoteItem] of remoteMap.entries()) {
    if (pendingDeleteSet.has(id)) continue;
    if ((remoteItem.deletedAt || 0) > 0) continue;
    mergedMap.set(id, remoteItem);
  }

  for (const localItem of safeLocal) {
    if (pendingDeleteSet.has(localItem.id)) continue;
    const remoteItem = remoteMap.get(localItem.id);
    if (!remoteItem) {
      if (knownRemoteIds.has(localItem.id)) {
        // Deleted on another device; do not push or keep locally
        continue;
      }
      mergedMap.set(localItem.id, localItem);
      toPush.push(localItem);
    } else if ((remoteItem.deletedAt || 0) > 0) {
      if ((remoteItem.deletedAt || 0) >= (localItem.updatedAt || 0)) {
        // Tombstone is newer or equal; exclude from mergedMap and do NOT push
        continue;
      }
      const revived: ReadingItem = { ...localItem, deletedAt: 0 };
      mergedMap.set(localItem.id, revived);
      toPush.push(revived);
    } else if ((localItem.updatedAt || 0) > (remoteItem.updatedAt || 0)) {
      const mergedItem = mergeLatestChapter(localItem, localItem, remoteItem);
      mergedMap.set(localItem.id, mergedItem);
      toPush.push(mergedItem);
    } else {
      const mergedItem = mergeLatestChapter(remoteItem, localItem, remoteItem);
      mergedMap.set(localItem.id, mergedItem);
      if (
        (mergedItem.altTitles?.length || 0) > normalizeAltTitles(remoteItem.altTitles).length ||
        (mergedItem.relations?.length || 0) > normalizeRelations(remoteItem.relations).length
      ) {
        toPush.push(mergedItem);
      }
    }
  }

  if (toPush.length > 0) {
    await upsertBatch(toPush);
  }

  await storageSet(STORAGE_KEYS.KNOWN_REMOTE_READING_IDS, Array.from(mergedMap.keys()));

  const merged = Array.from(mergedMap.values()).sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
  );

  return { synced: true, readings: merged };
}

export async function pushReadingsOnly(
  localReadings: ReadingItem[]
): Promise<{ synced: boolean; count: number }> {
  const safeLocal = Array.isArray(localReadings) ? localReadings : [];
  const ctx = await ensureValidSession();
  if (!ctx) return { synced: false, count: 0 };

  await flushPendingDeletes(ctx, 'readings', STORAGE_KEYS.PENDING_DELETES);
  const pendingDeleteSet = new Set(await getPendingIds(STORAGE_KEYS.PENDING_DELETES));

  const toPush = safeLocal.filter(
    (item) => !pendingDeleteSet.has(item.id) && !(item.deletedAt && item.deletedAt > 0)
  );

  if (toPush.length > 0) {
    await upsertBatch(toPush);
  }

  const knownRemoteIds = new Set(
    (await storageGet<string[]>(STORAGE_KEYS.KNOWN_REMOTE_READING_IDS)) || []
  );
  for (const id of pendingDeleteSet) knownRemoteIds.delete(id);
  for (const item of toPush) knownRemoteIds.add(item.id);
  await storageSet(STORAGE_KEYS.KNOWN_REMOTE_READING_IDS, Array.from(knownRemoteIds));

  return { synced: true, count: toPush.length };
}

export async function pullReadingsOnly(): Promise<SyncReadingsResult> {
  const ctx = await ensureValidSession();
  if (!ctx) return { synced: false, readings: [] };

  const res = await fetch(`${ctx.cfg.url}/rest/v1/readings?select=*&order=updated_at.desc`, {
    headers: {
      apikey: ctx.cfg.anonKey,
      Authorization: `Bearer ${ctx.session.access_token}`,
    },
  });
  if (!res.ok) throw await readApiError(res, 'readings');

  const remoteRows: ReadingDbRow[] = res.status === 204 ? [] : ((await res.json()) as ReadingDbRow[]);
  const safeRemoteRows = Array.isArray(remoteRows) ? remoteRows : [];
  const pendingDeleteSet = new Set(await getPendingIds(STORAGE_KEYS.PENDING_DELETES));

  const readings = safeRemoteRows
    .map((r) => fromDbRow(r))
    .filter((item) => !pendingDeleteSet.has(item.id) && !(item.deletedAt && item.deletedAt > 0))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  await storageSet(
    STORAGE_KEYS.KNOWN_REMOTE_READING_IDS,
    readings.map((r) => r.id)
  );

  return { synced: true, readings };
}

// ---------------------------------------------------------------------------
// Notifications CRUD & Sync
// ---------------------------------------------------------------------------


export { readApiError, flushPendingDeletes };
