import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import Constants from 'expo-constants';
import * as ExpoLinking from 'expo-linking';
import { addAppLog } from './logger';
import {
  mergeAltTitles,
  mergeRelations,
  normalizeAltTitles,
  normalizeRelations,
} from './helpers';
import { DEFAULT_SUPABASE_CONFIG } from './config';
import type { AltTitle, RelationEntry } from './types';

WebBrowser.maybeCompleteAuthSession();

// Storage keys matching Extension / PWA
export const STORAGE_KEYS = {
  CONFIG: 'supabase_config',
  SESSION: 'supabase_session',
  PENDING_DELETES: 'pending_deletes',
  PENDING_NOTIF_DELETES: 'pending_notification_deletes',
  PENDING_ENGINE_DELETES: 'pending_engine_deletes',
  KNOWN_REMOTE_READING_IDS: 'app_known_remote_reading_ids',
} as const;

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  isConfigured: boolean;
}

export interface SupabaseUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface SupabaseSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user?: SupabaseUser;
}

export interface SessionContext {
  cfg: SupabaseConfig;
  session: SupabaseSession;
}

export interface ReadingHistoryEntry {
  chapter?: string;
  url?: string;
  timestamp?: number;
  [key: string]: unknown;
}

export interface ReadingItem {
  id: string;
  title: string;
  chapter?: string;
  type?: string;
  url: string;
  publisher?: string;
  status?: string;
  siteStatus?: string;
  author?: string;
  genres?: string;
  coverUrl?: string;
  notes?: string;
  tags?: string;
  rating?: number;
  siteRating?: number;
  releaseDay?: string | number;
  altUrls?: string[];
  altTitles?: AltTitle[];
  relations?: RelationEntry[];
  isFavorite?: boolean;
  history?: ReadingHistoryEntry[];
  relatedIds?: string[];
  latestChapter?: string;
  latestChapterUrl?: string;
  createdAt?: number;
  updatedAt?: number;
  deletedAt?: number;
}

export interface ReadingDbRow {
  id: string;
  user_id: string;
  title: string;
  chapter: string;
  type: string;
  url: string;
  publisher: string;
  status: string;
  site_status: string;
  author: string;
  genres: string;
  cover_url: string;
  notes: string;
  tags: string;
  rating: number;
  site_rating: number;
  release_day: string;
  alt_urls: string[];
  alt_titles: AltTitle[];
  relations: RelationEntry[];
  is_favorite: boolean;
  history: ReadingHistoryEntry[];
  related_ids: string[];
  latest_chapter: string;
  latest_chapter_url: string;
  created_at: number;
  updated_at: number;
  deleted_at: number;
}

export interface NotificationItem {
  id: string;
  type?: string;
  title: string;
  message?: string;
  url?: string;
  readingId?: string;
  chapter?: string;
  isRead?: boolean;
  read?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface NotificationDbRow {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  url: string;
  reading_id: string;
  chapter: string;
  is_read: boolean;
  created_at: number;
  updated_at: number;
}

export interface SearchEngineItem {
  id: string;
  name: string;
  host?: string;
  template: string;
  enabled?: boolean;
  updatedAt?: number;
}

export interface SearchEngineDbRow {
  id: string;
  user_id: string;
  name: string;
  host: string;
  template: string;
  enabled: boolean;
  updated_at: number;
}

export interface SyncReadingsResult {
  synced: boolean;
  readings: ReadingItem[];
}

export interface SyncNotificationsResult {
  synced: boolean;
  notifications: NotificationItem[];
}

export interface SyncSearchEnginesResult {
  synced: boolean;
  engines: SearchEngineItem[];
}

interface ParsedTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

// ---------------------------------------------------------------------------
// AsyncStorage helpers
// ---------------------------------------------------------------------------

async function storageGet<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function storageSet<T>(key: string, val: T | null | undefined): Promise<void> {
  if (val === null || val === undefined) {
    await AsyncStorage.removeItem(key);
  } else {
    await AsyncStorage.setItem(key, JSON.stringify(val));
  }
}

async function getPendingIds(key: string): Promise<string[]> {
  return (await storageGet<string[]>(key)) || [];
}

async function savePendingIds(key: string, ids: string[]): Promise<void> {
  await storageSet(key, ids);
}

async function addPendingId(key: string, id: string): Promise<void> {
  const ids = await getPendingIds(key);
  if (!ids.includes(id)) {
    ids.push(id);
    await savePendingIds(key, ids);
  }
}

// ---------------------------------------------------------------------------
// Config & Session
// ---------------------------------------------------------------------------

export async function getConfig(): Promise<SupabaseConfig> {
  const saved = await storageGet<{ url?: string; anonKey?: string }>(STORAGE_KEYS.CONFIG);
  const fallback =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? ((window as unknown as { APP_CONFIG?: { SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string } })
          .APP_CONFIG ?? {})
      : {};
  const url = (DEFAULT_SUPABASE_CONFIG.url || saved?.url || fallback.SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const anonKey = (
    DEFAULT_SUPABASE_CONFIG.anonKey ||
    saved?.anonKey ||
    fallback.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  return { url, anonKey, isConfigured: Boolean(url && anonKey) };
}

export async function saveConfig(url: string, anonKey: string): Promise<void> {
  await storageSet(STORAGE_KEYS.CONFIG, {
    url: (url || '').trim().replace(/\/+$/, ''),
    anonKey: (anonKey || '').trim(),
  });
}

export async function getSession(): Promise<SupabaseSession | null> {
  return storageGet<SupabaseSession>(STORAGE_KEYS.SESSION);
}

export async function saveSession(session: SupabaseSession | null): Promise<void> {
  await storageSet(STORAGE_KEYS.SESSION, session);
}

function parseHashParams(hashOrUrl: string): ParsedTokens | null {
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
    expires_at: Date.now() + (Number.isFinite(expires_in) ? expires_in : 3600) * 1000,
  };
}

async function fetchUser(url: string, anonKey: string, accessToken: string): Promise<SupabaseUser> {
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!res.ok) throw new Error('Falha ao obter usuário');
  return (await res.json()) as SupabaseUser;
}

export async function ensureValidSession(): Promise<SessionContext | null> {
  const cfg = await getConfig();
  if (!cfg.isConfigured) return null;

  let session = await getSession();
  if (!session || !session.access_token) return null;

  // Auto-refresh token if within 60s of expiry
  if (session.expires_at && Date.now() > session.expires_at - 60000) {
    if (!session.refresh_token) {
      await saveSession(null);
      return null;
    }

    const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: cfg.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });

    if (!res.ok) {
      await saveSession(null);
      return null;
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
      user?: SupabaseUser;
    };

    session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || session.refresh_token,
      expires_at: Date.now() + (data.expires_in || 3600) * 1000,
      user: data.user || session.user,
    };
    await saveSession(session);
  }

  return { cfg, session };
}

// ---------------------------------------------------------------------------
// Auth (Google OAuth + Sign Out)
// ---------------------------------------------------------------------------

async function completeSessionFromUrl(
  cfg: SupabaseConfig,
  callbackUrl: string
): Promise<SupabaseSession> {
  const parsed = parseHashParams(callbackUrl);
  if (!parsed) {
    throw new Error('Token não retornado pelo Google/Supabase.');
  }
  const user = await fetchUser(cfg.url, cfg.anonKey, parsed.access_token);
  const session: SupabaseSession = { ...parsed, user };
  await saveSession(session);
  return session;
}

export function getOAuthRedirectUri(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const isLocalDesktop =
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
      window.location.port === '48723';
    if (isLocalDesktop) {
      return `${window.location.origin}/auth/callback`;
    }
    return window.location.origin + window.location.pathname;
  }

  // Inside Expo Go, custom schemes (chaptrack://) are not registered by Android/iOS;
  // we must use the exp://<hostUri>/--/auth URL so Expo Go intercepts the OAuth callback.
  const c = Constants as unknown as {
    executionEnvironment?: string;
    appOwnership?: string | null;
    linkingUri?: string;
    expoConfig?: { hostUri?: string };
    expoGoConfig?: { developer?: unknown; debuggerHost?: string };
  };
  const linkingUri = c.linkingUri || '';
  const hostUri = c.expoConfig?.hostUri || c.expoGoConfig?.debuggerHost || '';
  const isExpoGo =
    c.executionEnvironment === 'storeClient' ||
    c.appOwnership === 'expo' ||
    Boolean(c.expoGoConfig?.developer) ||
    /^exp:\/\//i.test(linkingUri);

  if (isExpoGo) {
    if (hostUri) {
      const cleanHost = hostUri.split('?')[0].replace(/\/+$/, '');
      return `exp://${cleanHost}/--/auth`;
    }
    if (linkingUri && /^exp:\/\//i.test(linkingUri)) {
      const base = linkingUri.replace(/\/--(?:\/.*)?$/, '').replace(/\/+$/, '');
      return `${base}/--/auth`;
    }
  }

  const expoUrl = ExpoLinking.createURL('auth');
  if (expoUrl && /^exp:\/\//i.test(expoUrl)) {
    return expoUrl;
  }
  return AuthSession.makeRedirectUri({ scheme: 'chaptrack', path: 'auth' });
}

let authInProgress = false;

export async function signInWithGoogle(): Promise<SupabaseSession | null> {
  if (authInProgress) {
    await addAppLog('AUTH', 'Login já em andamento; ignorando chamada duplicada.');
    return null;
  }
  authInProgress = true;
  try {
    return await signInWithGoogleInternal();
  } finally {
    authInProgress = false;
  }
}

async function signInWithGoogleInternal(): Promise<SupabaseSession | null> {
  const cfg = await getConfig();
  if (!cfg.isConfigured) {
    throw new Error('Configure a URL e Anon Key do Supabase primeiro.');
  }

  await addAppLog('AUTH', `Iniciando login Google (Platform=${Platform.OS})`);

  if (Platform.OS === 'web') {
    const win = window as unknown as {
      electronAPI?: {
        signInWithGoogle?: (authUrl: string) => Promise<string | { url?: string; access_token?: string; refresh_token?: string; expires_in?: number }>;
      };
    };

    // Electron loopback OAuth flow
    if (win.electronAPI?.signInWithGoogle) {
      const redirectTo = window.location.origin + window.location.pathname;
      const authUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
      await addAppLog('AUTH', `Electron redirectTo=${redirectTo}`);
      const result = await win.electronAPI.signInWithGoogle(authUrl);

      if (typeof result === 'string') {
        return completeSessionFromUrl(cfg, result);
      }

      if (result && typeof result === 'object') {
        if (result.url) {
          return completeSessionFromUrl(cfg, result.url);
        }
        if (result.access_token) {
          const expiresIn = Number(result.expires_in) || 3600;
          const user = await fetchUser(cfg.url, cfg.anonKey, result.access_token);
          const session: SupabaseSession = {
            access_token: result.access_token,
            refresh_token: result.refresh_token || '',
            expires_at: Date.now() + expiresIn * 1000,
            user,
          };
          await saveSession(session);
          return session;
        }
      }

      throw new Error('Token não retornado pelo fluxo OAuth do Electron.');
    }

    // Desktop PC Launcher (127.0.0.1:48723): open in user's default browser + poll /auth/poll
    const isLocalDesktop =
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
      window.location.port === '48723';
    if (isLocalDesktop) {
      const redirectTo = `${window.location.origin}/auth/callback`;
      const authUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
      await addAppLog('AUTH', `PC Launcher redirectTo=${redirectTo}`);
      const openRes = await fetch('/auth/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authUrl }),
      });
      if (openRes.ok) {
        const deadline = Date.now() + 180000;
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 1000));
          const pollRes = await fetch('/auth/poll');
          if (pollRes.ok) {
            const data = (await pollRes.json()) as { ready?: boolean; tokenUrl?: string };
            if (data.ready && data.tokenUrl) {
              await addAppLog('AUTH', `PC poll recebeu token (len=${data.tokenUrl.length})`);
              return completeSessionFromUrl(cfg, data.tokenUrl);
            }
          }
        }
        await addAppLog('AUTH', 'PC poll expirou após 180s');
        throw new Error('Tempo limite do login Google expirado.');
      }
    }

    // Normal browser: redirect in same window
    const redirectTo = window.location.origin + window.location.pathname;
    const authUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
    await addAppLog('AUTH', `Web redirect redirectTo=${redirectTo}`);
    window.location.href = authUrl;
    return null;
  }

  // Android / iOS: open in system browser; callback returns via Linking -> handleDeepLinkOAuthCallback
  const redirectUri = getOAuthRedirectUri();
  const bridgeUrl = `https://lrds23.github.io/MangaSummary/auth-bridge.html?target=${encodeURIComponent(redirectUri)}`;
  const authUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(bridgeUrl)}`;
  await addAppLog('AUTH', `Mobile redirectUri=${redirectUri}`);
  await addAppLog('AUTH', `Mobile bridgeUrl=${bridgeUrl}`);
  await addAppLog('AUTH', `Abrindo navegador externo: ${authUrl}`);

  await Linking.openURL(authUrl);
  return null;
}

export async function handleWebOAuthCallback(): Promise<SupabaseSession | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.location.hash) {
    return null;
  }
  const parsed = parseHashParams(window.location.hash);
  if (!parsed) return null;

  const cfg = await getConfig();
  if (!cfg.isConfigured) return null;

  const user = await fetchUser(cfg.url, cfg.anonKey, parsed.access_token);
  const session: SupabaseSession = { ...parsed, user };
  await saveSession(session);
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return session;
}

export async function handleDeepLinkOAuthCallback(url?: string | null): Promise<SupabaseSession | null> {
  if (Platform.OS === 'web') return null;
  const targetUrl = url ?? (await Linking.getInitialURL());
  if (!targetUrl) return null;

  await addAppLog('AUTH', `DeepLink recebido: ${targetUrl.slice(0, 120)}`);
  const parsed = parseHashParams(targetUrl);
  if (!parsed) return null;

  const cfg = await getConfig();
  if (!cfg.isConfigured) return null;

  const user = await fetchUser(cfg.url, cfg.anonKey, parsed.access_token);
  const session: SupabaseSession = { ...parsed, user };
  await saveSession(session);
  await addAppLog('AUTH', `Sessão concluída via DeepLink para ${user.email || user.id}`);
  return session;
}

export async function signOut(): Promise<void> {
  const ctx = await ensureValidSession();
  if (ctx) {
    try {
      await fetch(`${ctx.cfg.url}/auth/v1/logout`, {
        method: 'POST',
        headers: {
          apikey: ctx.cfg.anonKey,
          Authorization: `Bearer ${ctx.session.access_token}`,
        },
      });
    } catch {
      // Ignore network errors on logout
    }
  }
  await saveSession(null);
}

// ---------------------------------------------------------------------------
// Error & REST helpers
// ---------------------------------------------------------------------------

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
  updatedAt?: number;
}

export interface RulesSnapshot {
  autoDomains: string[];
  siteRules: Record<string, SiteRuleSnapshotEntry>;
  searchHistory?: string[];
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
