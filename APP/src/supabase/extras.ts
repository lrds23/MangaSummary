import {
  STORAGE_KEYS,
  type NotificationDbRow,
  type NotificationItem,
  type SearchEngineDbRow,
  type SearchEngineItem,
  type SyncNotificationsResult,
  type SyncSearchEnginesResult,
  type SupabaseUser,
} from './types';
import { ensureValidSession, getPendingIds, addPendingId, saveSession, fetchUser } from './auth';
import { readApiError, flushPendingDeletes } from './readings';
import type { GlobalMarinateRule } from '../types';

export function toNotifRow(notif: NotificationItem, userId: string): NotificationDbRow {
  return {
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
    updated_at: notif.updatedAt || notif.createdAt || Date.now(),
  };
}

export function fromNotifRow(row: NotificationDbRow): NotificationItem {
  return {
    id: row.id,
    type: row.type || 'chapter',
    title: row.title || '',
    message: row.message || '',
    url: row.url || '',
    readingId: row.reading_id || '',
    chapter: row.chapter || '',
    isRead: Boolean(row.is_read),
    createdAt: Number(row.created_at) || Date.now(),
    updatedAt: Number(row.updated_at) || Number(row.created_at) || Date.now(),
  };
}

export async function upsertNotification(notif: NotificationItem): Promise<boolean> {
  const ctx = await ensureValidSession();
  if (!ctx || !ctx.session.user?.id || !notif?.id) return false;

  const res = await fetch(`${ctx.cfg.url}/rest/v1/notifications`, {
    method: 'POST',
    headers: {
      apikey: ctx.cfg.anonKey,
      Authorization: `Bearer ${ctx.session.access_token}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(toNotifRow(notif, ctx.session.user.id)),
  });
  if (!res.ok) {
    if (res.status === 404) return false;
    throw await readApiError(res, 'notifications');
  }
  return true;
}

export async function deleteNotification(id: string): Promise<boolean> {
  const ctx = await ensureValidSession();
  if (!ctx) {
    await addPendingId(STORAGE_KEYS.PENDING_NOTIF_DELETES, id);
    return false;
  }

  const res = await fetch(`${ctx.cfg.url}/rest/v1/notifications?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      apikey: ctx.cfg.anonKey,
      Authorization: `Bearer ${ctx.session.access_token}`,
    },
  });
  if (!res.ok && res.status !== 404) {
    await addPendingId(STORAGE_KEYS.PENDING_NOTIF_DELETES, id);
    return false;
  }
  return true;
}

export async function syncNotifications(
  localNotifications: NotificationItem[]
): Promise<SyncNotificationsResult> {
  const safeLocal = Array.isArray(localNotifications) ? localNotifications : [];
  const ctx = await ensureValidSession();
  if (!ctx || !ctx.session.user?.id) {
    return { synced: false, notifications: safeLocal };
  }

  await flushPendingDeletes(ctx, 'notifications', STORAGE_KEYS.PENDING_NOTIF_DELETES, true);

  const res = await fetch(`${ctx.cfg.url}/rest/v1/notifications?select=*&order=updated_at.desc`, {
    headers: {
      apikey: ctx.cfg.anonKey,
      Authorization: `Bearer ${ctx.session.access_token}`,
    },
  });
  if (res.status === 404) {
    return { synced: false, notifications: safeLocal };
  }
  if (!res.ok) throw await readApiError(res, 'notifications');

  const remoteRows: NotificationDbRow[] =
    res.status === 204 ? [] : ((await res.json()) as NotificationDbRow[]);
  const safeRemote = Array.isArray(remoteRows) ? remoteRows : [];
  const pendingSet = new Set(await getPendingIds(STORAGE_KEYS.PENDING_NOTIF_DELETES));

  const mergedById = new Map<string, NotificationItem>();
  const toPush: NotificationItem[] = [];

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
    const rows = toPush.map((n) => toNotifRow(n, ctx.session.user!.id));
    await fetch(`${ctx.cfg.url}/rest/v1/notifications`, {
      method: 'POST',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(rows),
    });
  }

  const merged = Array.from(mergedById.values()).sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
  );
  return { synced: true, notifications: merged };
}

// ---------------------------------------------------------------------------
// Search Engines CRUD & Sync
// ---------------------------------------------------------------------------

export function toEngineRow(eng: SearchEngineItem, userId: string): SearchEngineDbRow {
  return {
    id: eng.id,
    user_id: userId,
    name: eng.name || eng.host || 'Site',
    host: eng.host || '',
    template: eng.template,
    enabled: eng.enabled !== false,
    updated_at: eng.updatedAt || Date.now(),
  };
}

export function fromEngineRow(row: SearchEngineDbRow): SearchEngineItem {
  return {
    id: row.id,
    name: row.name,
    host: row.host || '',
    template: row.template,
    enabled: row.enabled !== false,
    updatedAt: Number(row.updated_at) || Date.now(),
  };
}

export async function upsertSearchEngine(eng: SearchEngineItem): Promise<boolean> {
  const ctx = await ensureValidSession();
  if (!ctx || !ctx.session.user?.id || !eng?.template) return false;

  const res = await fetch(`${ctx.cfg.url}/rest/v1/search_engines`, {
    method: 'POST',
    headers: {
      apikey: ctx.cfg.anonKey,
      Authorization: `Bearer ${ctx.session.access_token}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(toEngineRow(eng, ctx.session.user.id)),
  });
  if (!res.ok) {
    if (res.status === 404) return false;
    throw await readApiError(res, 'search_engines');
  }
  return true;
}

export async function deleteSearchEngine(id: string): Promise<boolean> {
  const ctx = await ensureValidSession();
  if (!ctx) {
    await addPendingId(STORAGE_KEYS.PENDING_ENGINE_DELETES, id);
    return false;
  }

  const res = await fetch(`${ctx.cfg.url}/rest/v1/search_engines?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      apikey: ctx.cfg.anonKey,
      Authorization: `Bearer ${ctx.session.access_token}`,
    },
  });
  if (!res.ok && res.status !== 404) {
    await addPendingId(STORAGE_KEYS.PENDING_ENGINE_DELETES, id);
    return false;
  }
  return true;
}

export async function syncSearchEngines(
  localEngines: SearchEngineItem[]
): Promise<SyncSearchEnginesResult> {
  const safeLocal = Array.isArray(localEngines) ? localEngines : [];
  const ctx = await ensureValidSession();
  if (!ctx || !ctx.session.user?.id) {
    return { synced: false, engines: safeLocal };
  }

  await flushPendingDeletes(ctx, 'search_engines', STORAGE_KEYS.PENDING_ENGINE_DELETES, true);

  const res = await fetch(`${ctx.cfg.url}/rest/v1/search_engines?select=*&order=updated_at.desc`, {
    headers: {
      apikey: ctx.cfg.anonKey,
      Authorization: `Bearer ${ctx.session.access_token}`,
    },
  });
  if (res.status === 404) {
    return { synced: false, engines: safeLocal };
  }
  if (!res.ok) throw await readApiError(res, 'search_engines');

  const remoteRows: SearchEngineDbRow[] =
    res.status === 204 ? [] : ((await res.json()) as SearchEngineDbRow[]);
  const safeRemote = Array.isArray(remoteRows) ? remoteRows : [];
  const pendingSet = new Set(await getPendingIds(STORAGE_KEYS.PENDING_ENGINE_DELETES));

  const mergedByHost = new Map<string, SearchEngineItem>();
  const toPush: SearchEngineItem[] = [];

  for (const row of safeRemote) {
    if (pendingSet.has(row.id)) continue;
    const item = fromEngineRow(row);
    const key = item.host || item.id;
    mergedByHost.set(key, item);
  }

  for (const local of safeLocal) {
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
    const rows = toPush.map((e) => toEngineRow(e, ctx.session.user!.id));
    await fetch(`${ctx.cfg.url}/rest/v1/search_engines`, {
      method: 'POST',
      headers: {
        apikey: ctx.cfg.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(rows),
    });
  }

  const merged = Array.from(mergedByHost.values()).sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
  );
  return { synced: true, engines: merged };
}

// ---------------------------------------------------------------------------
// Rules & Search History Sync via Supabase Auth user_metadata
// ---------------------------------------------------------------------------

export interface SiteRuleSnapshotEntry {
  host: string;
  regex?: string;
  template: string;
  seriesPrefix?: string;
  seriesPattern?: string;
  sampleUrl?: string;
  workType?: string;
  manual?: boolean;
  locked?: boolean;
  updatedAt?: number;
}

export interface RulesSnapshot {
  autoDomains: string[];
  siteRules: Record<string, SiteRuleSnapshotEntry>;
  searchHistory?: string[];
  globalMarinate?: GlobalMarinateRule;
  updatedAt: number;
}

export interface SyncRulesMetadataResult {
  synced: boolean;
  rules: RulesSnapshot;
  source?: 'remote' | 'local' | 'equal';
}

export async function pushRulesMetadata(snapshot: RulesSnapshot): Promise<boolean> {
  const ctx = await ensureValidSession();
  if (!ctx || !snapshot) return false;
  const res = await fetch(`${ctx.cfg.url}/auth/v1/user`, {
    method: 'PUT',
    headers: {
      apikey: ctx.cfg.anonKey,
      Authorization: `Bearer ${ctx.session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      data: { manga_summary_rules: snapshot },
    }),
  });
  if (!res.ok) return false;
  const updatedUser = (await res.json()) as SupabaseUser;
  ctx.session.user = updatedUser;
  await saveSession(ctx.session);
  return true;
}

export async function syncRulesMetadata(
  localSnapshot: RulesSnapshot
): Promise<SyncRulesMetadataResult> {
  const ctx = await ensureValidSession();
  if (!ctx) return { synced: false, rules: localSnapshot };

  const user = await fetchUser(ctx.cfg.url, ctx.cfg.anonKey, ctx.session.access_token);
  ctx.session.user = user;
  await saveSession(ctx.session);

  const remote = (user?.user_metadata?.manga_summary_rules as RulesSnapshot | undefined) || null;
  const localTs = Number(localSnapshot?.updatedAt || 0);
  const remoteTs = Number(remote?.updatedAt || 0);

  if (remote && remoteTs > localTs) {
    return { synced: true, rules: remote, source: 'remote' };
  }
  if (!remote || localTs > remoteTs) {
    const toPush: RulesSnapshot = { ...localSnapshot, updatedAt: localTs || Date.now() };
    await pushRulesMetadata(toPush);
    return { synced: true, rules: toPush, source: 'local' };
  }
  return { synced: true, rules: localSnapshot, source: 'equal' };
}

