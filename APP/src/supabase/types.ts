import type { AltTitle, RelationEntry } from '../types';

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
  previousStatus?: string;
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

export interface ParsedTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

// ---------------------------------------------------------------------------
// AsyncStorage helpers
// ---------------------------------------------------------------------------

