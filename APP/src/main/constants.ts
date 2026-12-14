import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const existingMeta = document.querySelector('meta[name="referrer"]');
  if (!existingMeta) {
    const meta = document.createElement('meta');
    meta.name = 'referrer';
    meta.content = 'no-referrer';
    document.head.appendChild(meta);
  }
}
import {
  DEFAULT_SEARCH_ENGINES,
  DEFAULT_SUPABASE_CONFIG,
  PALETTES,
  READING_STATUSES,
  READING_TYPES,
  SITE_STATUSES,
} from '../config';
import {
  buildSearchUrl,
  checkMangaDexChapter,
  ensureChapterUrl,
  fetchAniListMangaList,
  findDuplicateGroups,
  getAutoBackups,
  getFallbackChapterUrl,
  incrementChapterString,
  isReleaseToday,
  isStalledReading,
  learnSiteRuleFromUrl,
  maybeDailyBackup,
  mergeDuplicateGroup,
  mergeImportedReading,
  normalizeAltTitles,
  normalizeCoverUrl,
  normalizeGlobalMarinateRule,
  normalizeRelations,
  normalizeSearchText,
  normalizeSiteStatus,
  normalizeText,
  normForDup,
  parseChapterNum,
  parseMalXml,
  parseTags,
  recordHistory,
  saveAutoBackup,
  type AutoBackupEntry,
  type SiteRuleInput,
} from '../helpers';
import { initImageCache, invalidateCoverCache } from '../imageCache';
import {
  deleteNotification,
  deleteReading,
  deleteSearchEngine,
  getConfig,
  getSession,
  handleDeepLinkOAuthCallback,
  handleWebOAuthCallback,
  pullReadingsOnly,
  pushReadingsOnly,
  pushRulesMetadata,
  saveConfig,
  signInWithGoogle,
  signOut,
  syncNotifications,
  syncReadings,
  syncRulesMetadata,
  syncSearchEngines,
  upsertBatch,
  upsertNotification,
  upsertReading,
  upsertSearchEngine,
} from '../supabase';
import type {
  NotificationItem as SupabaseNotificationItem,
  ReadingItem as SupabaseReadingItem,
  RulesSnapshot,
  SearchEngineItem as SupabaseSearchEngineItem,
  SiteRuleSnapshotEntry,
} from '../supabase';
import {
  connectCloudProvider,
  disconnectCloudProvider,
  getCloudConfig,
  getCloudPin,
  isCloudConnected,
  PROVIDER_LABELS,
  runCloudFileSync,
  saveCloudConfig,
  saveCloudPin,
  scheduleCloudAutoSync,
  setCloudDestination,
} from '../cloudSync';
import type {
  CloudConfig,
  CloudConnectOptions,
  CloudDestination,
  CloudEnvelope,
  CloudLocalData,
} from '../cloudSync';
import { ReadingCard } from '../components/ReadingCard';
import type { FilterKind } from '../components/ReadingCard';
import { AppIcon } from '../components/AppIcon';
import type { AppIconName } from '../components/AppIcon';
import {
  CloudLoginModal,
  CoverRecoveryModal,
  HistoryModal,
  NotificationsModal,
  ReadingFormModal,
  ScheduleModal,
  SettingsModal,
  StatsModal,
} from '../components/Modals';
import type { ReadingFormData } from '../components/Modals';
import type {
  AppNotification,
  GlobalMarinateRule,
  LayoutPreset,
  PaletteKey,
  Reading,
  SearchEngine,
  SupabaseConfig,
  SupabaseSession,
  ThemeMode,
} from '../types';

export const STORAGE_KEYS = {
  READINGS: 'readings',
  NOTIFICATIONS: 'app_notifications',
  SEARCH_ENGINES: 'search_engines',
  SEARCH_HISTORY: 'search_history',
  PALETTE: 'app_palette',
  MODE: 'app_mode',
  LAYOUT_PRESET: 'app_layout_preset',
  APPEARANCE_UPDATED_AT: 'app_appearance_updated_at',
  CLOUD_RULES: 'app_cloud_rules',
  CLOUD_READING_TOMBSTONES: 'app_cloud_reading_tombstones',
  CLOUD_NOTIF_TOMBSTONES: 'app_cloud_notif_tombstones',
  CLOUD_ENGINE_TOMBSTONES: 'chaptrack_engine_tombstones_v1',
  GLOBAL_MARINATE_RULE: 'chaptrack_global_marinate_rule_v1',
} as const;

export type ActiveTab = 'list' | 'search' | 'sites';
export type SortField =
  | 'updatedAt'
  | 'title'
  | 'chapter'
  | 'rating'
  | 'createdAt'
  | 'totalChapters'
  | 'readChapters'
  | 'chaptersToRead';
export type SortDirection = 'asc' | 'desc';
export type ToastTone = 'info' | 'success' | 'error';

export interface ToastState {
  message: string;
  tone: ToastTone;
}

export const LETTER_FILTERS = ['', '#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function extractHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function normalizeReading(raw: Partial<Reading> & { id: string; title: string; url: string }): Reading {
  const now = Date.now();
  const normalizedSiteStatus = normalizeSiteStatus(raw.siteStatus);
  const rawReleaseDay =
    raw.releaseDay !== undefined && raw.releaseDay !== null ? String(raw.releaseDay) : '';
  const releaseDay =
    normalizedSiteStatus.toLowerCase() === 'hiatus' ? 'hiatus' : rawReleaseDay;
  const notificationsEnabled = raw.notificationsEnabled !== false;
  const marinateDays = Math.max(0, Math.floor(Number(raw.marinateDays) || 0));
  const marinateUntil = Math.max(0, Number(raw.marinateUntil) || 0);
  const marinateMinChapters = Math.max(0, Math.floor(Number(raw.marinateMinChapters) || 0));
  const hasCustomMarinate =
    typeof raw.hasCustomMarinate === 'boolean'
      ? raw.hasCustomMarinate
      : !notificationsEnabled || marinateDays > 0 || marinateUntil > 0 || marinateMinChapters > 0;
  return {
    id: raw.id,
    title: raw.title || 'Sem título',
    chapter: String(raw.chapter ?? '0'),
    type: raw.type || 'Mangá',
    url: raw.url || '',
    publisher: raw.publisher || '',
    status: raw.status || 'Lendo',
    ...(raw.previousStatus ? { previousStatus: raw.previousStatus } : {}),
    siteStatus: normalizedSiteStatus,
    author: raw.author || '',
    genres: raw.genres || '',
    coverUrl: raw.coverUrl || '',
    notes: raw.notes || '',
    tags: raw.tags || '',
    rating: Number(raw.rating) || 0,
    siteRating: Number(raw.siteRating) || 0,
    releaseDay,
    altUrls: Array.isArray(raw.altUrls)
      ? raw.altUrls.map((a) =>
          typeof a === 'string' ? { label: extractHost(a) || 'Link', url: a } : a
        )
      : [],
    altTitles: normalizeAltTitles(raw.altTitles),
    relations: normalizeRelations(raw.relations),
    isFavorite: Boolean(raw.isFavorite),
    history: Array.isArray(raw.history)
      ? raw.history.map((h) => ({
          chapter: String(h?.chapter ?? ''),
          url: String(h?.url ?? ''),
          readAt: Number(h?.readAt ?? (h as unknown as { timestamp?: number })?.timestamp) || now,
        }))
      : [],
    relatedIds: Array.isArray(raw.relatedIds) ? raw.relatedIds : [],
    latestChapter: raw.latestChapter || '',
    latestChapterUrl: raw.latestChapterUrl || '',
    notificationsEnabled,
    marinateDays,
    marinateUntil,
    marinateMinChapters,
    hasCustomMarinate,
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
  };
}

export function parseRulesSnapshotData(raw: unknown, fallbackHistory: string[] = []): RulesSnapshot {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const parsedDomains = Array.isArray(obj.autoDomains)
    ? Array.from(
        new Set(
          obj.autoDomains
            .map((d: any) => String(d || '').trim().replace(/^www\./i, '').toLowerCase())
            .filter(Boolean)
        )
      )
    : [];
  const parsedSiteRules: Record<string, SiteRuleSnapshotEntry> = {};
  if (obj.siteRules && typeof obj.siteRules === 'object' && !Array.isArray(obj.siteRules)) {
    for (const [hostKey, val] of Object.entries(obj.siteRules as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const v = val as Record<string, unknown>;
      const host = String(v.host || hostKey || '').trim().replace(/^www\./i, '').toLowerCase();
      const template = String(v.template || '').trim();
      const regex = v.regex ? String(v.regex).trim() : undefined;
      const seriesPrefix = v.seriesPrefix ? String(v.seriesPrefix).trim() : undefined;
      const seriesPattern = v.seriesPattern ? String(v.seriesPattern).trim() : undefined;
      const sampleUrl = v.sampleUrl ? String(v.sampleUrl).trim() : undefined;
      const workType = v.workType ? String(v.workType).trim() : undefined;
      const manual = v.manual === true;
      const locked = v.locked === true;
      if (!host || (!template && !regex)) continue;
      parsedSiteRules[host] = {
        host,
        template,
        ...(regex ? { regex } : {}),
        ...(seriesPrefix ? { seriesPrefix } : {}),
        ...(seriesPattern ? { seriesPattern } : {}),
        ...(sampleUrl ? { sampleUrl } : {}),
        ...(workType ? { workType } : {}),
        ...(manual ? { manual: true } : {}),
        ...(locked ? { locked: true } : {}),
        updatedAt: Number(v.updatedAt) || 0,
      };
    }
  }
  const parsedHistory = Array.isArray(obj.searchHistory)
    ? obj.searchHistory.map((h: any) => String(h || '').trim()).filter(Boolean).slice(0, 15)
    : fallbackHistory;
  const globalMarinate: GlobalMarinateRule | undefined =
    obj.globalMarinate && typeof obj.globalMarinate === 'object'
      ? normalizeGlobalMarinateRule(obj.globalMarinate)
      : undefined;
  return {
    autoDomains: parsedDomains,
    siteRules: parsedSiteRules,
    searchHistory: parsedHistory,
    ...(globalMarinate ? { globalMarinate } : {}),
    updatedAt: Number(obj.updatedAt) || 0,
  };
}

export function normalizeNotification(raw: Partial<AppNotification> & { id: string }): AppNotification {
  const now = Date.now();
  return {
    id: raw.id,
    type: raw.type || 'chapter',
    title: raw.title || 'Atualização',
    message: raw.message || '',
    url: raw.url || '',
    readingId: raw.readingId || '',
    chapter: raw.chapter || '',
    isRead: Boolean(raw.isRead ?? (raw as unknown as { read?: boolean }).read),
    readAt: Number(raw.readAt) || 0,
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || Number(raw.createdAt) || now,
  };
}

export function normalizeEngine(raw: Partial<SearchEngine> & { id: string; template: string }): SearchEngine {
  return {
    id: raw.id,
    name: raw.name || raw.host || 'Site',
    host: raw.host || extractHost(raw.template),
    template: raw.template,
    enabled: raw.enabled !== false,
    updatedAt: Number(raw.updatedAt) || 0,
  };
}


export type {
  ReadingItem as SupabaseReadingItem,
  NotificationItem as SupabaseNotificationItem,
  SearchEngineItem as SupabaseSearchEngineItem,
} from '../supabase';
