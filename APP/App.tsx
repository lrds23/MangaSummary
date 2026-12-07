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
} from './src/config';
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
} from './src/helpers';
import { initImageCache, invalidateCoverCache } from './src/imageCache';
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
} from './src/supabase';
import type {
  NotificationItem as SupabaseNotificationItem,
  ReadingItem as SupabaseReadingItem,
  RulesSnapshot,
  SearchEngineItem as SupabaseSearchEngineItem,
  SiteRuleSnapshotEntry,
} from './src/supabase';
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
} from './src/cloudSync';
import type {
  CloudConfig,
  CloudConnectOptions,
  CloudDestination,
  CloudEnvelope,
  CloudLocalData,
} from './src/cloudSync';
import { ReadingCard } from './src/components/ReadingCard';
import type { FilterKind } from './src/components/ReadingCard';
import { AppIcon } from './src/components/AppIcon';
import type { AppIconName } from './src/components/AppIcon';
import {
  CloudLoginModal,
  CoverRecoveryModal,
  HistoryModal,
  NotificationsModal,
  ReadingFormModal,
  ScheduleModal,
  SettingsModal,
  StatsModal,
} from './src/components/Modals';
import type { ReadingFormData } from './src/components/Modals';
import type {
  AppNotification,
  LayoutPreset,
  PaletteKey,
  Reading,
  SearchEngine,
  SupabaseConfig,
  SupabaseSession,
  ThemeMode,
} from './src/types';

const STORAGE_KEYS = {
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
} as const;

type ActiveTab = 'list' | 'search' | 'sites';
type SortField = 'updatedAt' | 'title' | 'chapter' | 'rating' | 'createdAt';
type SortDirection = 'asc' | 'desc';
type ToastTone = 'info' | 'success' | 'error';

interface ToastState {
  message: string;
  tone: ToastTone;
}

const LETTER_FILTERS = ['', '#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function extractHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function normalizeReading(raw: Partial<Reading> & { id: string; title: string; url: string }): Reading {
  const now = Date.now();
  const normalizedSiteStatus = normalizeSiteStatus(raw.siteStatus);
  const rawReleaseDay =
    raw.releaseDay !== undefined && raw.releaseDay !== null ? String(raw.releaseDay) : '';
  const releaseDay =
    normalizedSiteStatus.toLowerCase() === 'hiatus' ? 'hiatus' : rawReleaseDay;
  return {
    id: raw.id,
    title: raw.title || 'Sem título',
    chapter: String(raw.chapter ?? '0'),
    type: raw.type || 'Mangá',
    url: raw.url || '',
    publisher: raw.publisher || '',
    status: raw.status || 'Lendo',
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
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
  };
}

function normalizeNotification(raw: Partial<AppNotification> & { id: string }): AppNotification {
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
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || Number(raw.createdAt) || now,
  };
}

function normalizeEngine(raw: Partial<SearchEngine> & { id: string; template: string }): SearchEngine {
  return {
    id: raw.id,
    name: raw.name || raw.host || 'Site',
    host: raw.host || extractHost(raw.template),
    template: raw.template,
    enabled: raw.enabled !== false,
    updatedAt: Number(raw.updatedAt) || 0,
  };
}

export default function App() {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  // Theme & Layout
  const [paletteKey, setPaletteKey] = useState<PaletteKey>('default');
  const [themeMode, setThemeMode] = useState<ThemeMode>('dark');
  const [layoutPreset, setLayoutPreset] = useState<LayoutPreset>('modern');
  const colors = PALETTES[paletteKey]?.[themeMode] ?? PALETTES.default.dark;
  const isDesktopSidebar = isWide && (layoutPreset === 'modern' || layoutPreset === 'showcase');
  const showcaseCols =
    width >= 2200
      ? 8
      : width >= 1800
        ? 6
        : width >= 1400
          ? 5
          : width >= 1000
            ? 4
            : isWide
              ? 3
              : 2;
  const numCols =
    layoutPreset === 'showcase'
      ? showcaseCols
      : layoutPreset === 'modern'
        ? width >= 1600
          ? 3
          : isWide
            ? 2
            : 1
        : width >= 1700
          ? 3
          : width >= 1100
            ? 2
            : 1;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let styleEl = document.getElementById('app-thin-scrollbar') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'app-thin-scrollbar';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      * { scrollbar-width: thin; scrollbar-color: ${colors.border} transparent; }
      ::-webkit-scrollbar { width: 5px; height: 5px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: ${colors.border}; border-radius: 999px; }
      ::-webkit-scrollbar-thumb:hover { background: ${colors.accent}; }
      div[tabindex="0"], [role="button"], button, a {
        cursor: pointer !important;
        transition: transform 0.14s ease, filter 0.14s ease, opacity 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease !important;
      }
      div[tabindex="0"]:hover, [role="button"]:hover, button:hover, a:hover {
        transform: translateY(-1px) !important;
      }
      div[tabindex="0"][data-hover-kind="box"]:hover,
      [role="button"][data-hover-kind="box"]:hover,
      button[data-hover-kind="box"]:hover {
        box-shadow: 0 2px 10px ${colors.accent}40 !important;
        border-color: ${colors.accent} !important;
      }
      div[tabindex="0"][data-hover-kind="text"]:hover,
      [role="button"][data-hover-kind="text"]:hover,
      button[data-hover-kind="text"]:hover,
      a:hover {
        box-shadow: none !important;
        border-color: transparent !important;
        transform: none !important;
        opacity: 0.78 !important;
      }
      div[tabindex="0"]:active, [role="button"]:active, button:active, a:active {
        transform: translateY(0px) scale(0.97) !important;
      }
      @media (hover: hover) {
        [data-testid="reading-card-root"] [data-testid="reading-card-cover-img"] {
          filter: blur(1px);
          transition: filter 0.2s ease;
        }
        [data-testid="reading-card-root"]:hover [data-testid="reading-card-cover-img"] {
          filter: blur(0px);
        }
      }
      #app-hover-tooltip {
        position: fixed;
        z-index: 999999;
        pointer-events: none;
        padding: 5px 9px;
        border-radius: 7px;
        font-size: 11px;
        font-weight: 600;
        line-height: 1.3;
        white-space: nowrap;
        max-width: 260px;
        overflow: hidden;
        text-overflow: ellipsis;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.38);
        opacity: 0;
        transform: translateY(2px);
        transition: opacity 0.12s ease, transform 0.12s ease;
      }
      #app-hover-tooltip.visible {
        opacity: 1;
        transform: translateY(0px);
      }
    `;

    let tooltipEl = document.getElementById('app-hover-tooltip') as HTMLDivElement | null;
    if (!tooltipEl) {
      tooltipEl = document.createElement('div');
      tooltipEl.id = 'app-hover-tooltip';
      document.body.appendChild(tooltipEl);
    }
    tooltipEl.style.backgroundColor = colors.surface;
    tooltipEl.style.color = colors.text;
    tooltipEl.style.border = `1px solid ${colors.border}`;

    let showTimer: ReturnType<typeof setTimeout> | null = null;
    let activeTarget: HTMLElement | null = null;

    const hideTooltip = () => {
      if (showTimer) {
        clearTimeout(showTimer);
        showTimer = null;
      }
      activeTarget = null;
      tooltipEl?.classList.remove('visible');
    };

    const positionTooltip = (target: HTMLElement) => {
      if (!tooltipEl) return;
      const rect = target.getBoundingClientRect();
      const tipRect = tooltipEl.getBoundingClientRect();
      const pad = 8;
      let left = rect.left + rect.width / 2 - tipRect.width / 2;
      left = Math.max(pad, Math.min(left, window.innerWidth - tipRect.width - pad));
      let top = rect.top - tipRect.height - 6;
      if (top < pad) {
        top = rect.bottom + 6;
      }
      tooltipEl.style.left = `${Math.round(left)}px`;
      tooltipEl.style.top = `${Math.round(top)}px`;
    };

    const BTN_SELECTOR = 'div[tabindex="0"], [role="button"], button, a';

    const classifyHoverTarget = (el: HTMLElement) => {
      if (el.tagName === 'A') {
        el.dataset.hoverKind = 'text';
        return;
      }
      const cs = window.getComputedStyle(el);
      const bg = cs.backgroundColor;
      const hasBg = Boolean(bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)');
      const hasBorder =
        parseFloat(cs.borderTopWidth || '0') > 0 ||
        parseFloat(cs.borderRightWidth || '0') > 0 ||
        parseFloat(cs.borderBottomWidth || '0') > 0 ||
        parseFloat(cs.borderLeftWidth || '0') > 0;
      el.dataset.hoverKind = hasBg || hasBorder ? 'box' : 'text';
    };

    const handleMouseOver = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest?.(BTN_SELECTOR) as HTMLElement | null;
      if (!target) {
        hideTooltip();
        return;
      }
      classifyHoverTarget(target);
      const label = target.getAttribute('aria-label') || target.getAttribute('data-tooltip');
      if (!label) {
        hideTooltip();
        return;
      }
      if (activeTarget === target) return;
      hideTooltip();
      activeTarget = target;
      showTimer = setTimeout(() => {
        if (!tooltipEl || activeTarget !== target) return;
        tooltipEl.textContent = label;
        tooltipEl.classList.add('visible');
        positionTooltip(target);
      }, 140);
    };

    const handleMouseOut = (e: MouseEvent) => {
      if (!activeTarget) return;
      const next = (e.relatedTarget as HTMLElement | null)?.closest?.(BTN_SELECTOR);
      if (next !== activeTarget) {
        hideTooltip();
      }
    };

    document.addEventListener('mouseover', handleMouseOver);
    document.addEventListener('mouseout', handleMouseOut);
    document.addEventListener('mousedown', hideTooltip);
    window.addEventListener('scroll', hideTooltip, true);
    return () => {
      hideTooltip();
      document.removeEventListener('mouseover', handleMouseOver);
      document.removeEventListener('mouseout', handleMouseOut);
      document.removeEventListener('mousedown', hideTooltip);
      window.removeEventListener('scroll', hideTooltip, true);
    };
  }, [colors.accent, colors.border, colors.surface, colors.text]);

  // Core Data
  const [readings, setReadings] = useState<Reading[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [searchEngines, setSearchEngines] = useState<SearchEngine[]>(DEFAULT_SEARCH_ENGINES);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [autoDomains, setAutoDomains] = useState<string[]>([]);
  const [siteRules, setSiteRules] = useState<Record<string, SiteRuleSnapshotEntry>>({});
  const [autoBackups, setAutoBackups] = useState<AutoBackupEntry[]>([]);

  // Auth & Sync
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(DEFAULT_SUPABASE_CONFIG);
  const [session, setSession] = useState<SupabaseSession | null>(null);
  const [cloudConfig, setCloudConfig] = useState<CloudConfig | null>(null);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [cloudConnecting, setCloudConnecting] = useState(false);
  const [cloudPin, setCloudPin] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const appearanceUpdatedAtRef = useRef<number>(0);
  const cloudRulesRef = useRef<Record<string, unknown> | null>(null);
  const readingTombstonesRef = useRef<Array<Reading & { deletedAt: number }>>([]);
  const notifTombstonesRef = useRef<Array<AppNotification & { deletedAt: number }>>([]);

  // Navigation & Filters (Tab 1)
  const [activeTab, setActiveTab] = useState<ActiveTab>('list');
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [filterContentHeight, setFilterContentHeight] = useState(320);
  const filterAnim = useRef(new Animated.Value(0)).current;
  const letterScrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const letterScrollXRef = useRef(0);
  const [filterLetter, setFilterLetter] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterSiteStatus, setFilterSiteStatus] = useState<string>('');
  const [filterTag, setFilterTag] = useState<string>('');
  const [filterGenre, setFilterGenre] = useState<string>('');
  const [filterAuthor, setFilterAuthor] = useState<string>('');
  const [genreFilterSearch, setGenreFilterSearch] = useState<string>('');
  const [authorFilterSearch, setAuthorFilterSearch] = useState<string>('');
  const [filterFavorites, setFilterFavorites] = useState(false);
  const [filterToday, setFilterToday] = useState(false);
  const [filterStalled, setFilterStalled] = useState(false);
  const [sortField, setSortField] = useState<SortField>('updatedAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // Bulk selection
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Tab 2: Multi-site Search
  const [multiSearchQuery, setMultiSearchQuery] = useState('');

  // Tab 3: Custom Search Engine Form
  const [newEngineName, setNewEngineName] = useState('');
  const [newEngineTemplate, setNewEngineTemplate] = useState('');

  // Modals
  const [formModalVisible, setFormModalVisible] = useState(false);
  const [editingReading, setEditingReading] = useState<Reading | null>(null);
  const [recoveringReading, setRecoveringReading] = useState<Reading | null>(null);
  const [coverRetryNonces, setCoverRetryNonces] = useState<Record<string, number>>({});
  const [refreshingCovers, setRefreshingCovers] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [scheduleVisible, setScheduleVisible] = useState(false);
  const [statsVisible, setStatsVisible] = useState(false);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [historyQuery, setHistoryQuery] = useState('');
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [cloudLoginVisible, setCloudLoginVisible] = useState(false);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flatListRef = useRef<FlatList<Reading>>(null);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  const openUrl = useCallback(
    (rawUrl: string) => {
      const url = String(rawUrl || '').trim();
      if (!url) return;
      const safeUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const win = window as unknown as {
          electronAPI?: { openExternal?: (u: string) => Promise<void> | void };
        };
        if (win.electronAPI?.openExternal) {
          win.electronAPI.openExternal(safeUrl);
          return;
        }
        window.open(safeUrl, '_blank', 'noopener,noreferrer');
        return;
      }

      Linking.openURL(safeUrl).catch(() => {
        showToast('Não foi possível abrir o link.', 'error');
      });
    },
    [showToast]
  );

  // Persistence helpers
  const persistReadings = useCallback(async (next: Reading[]) => {
    setReadings(next);
    await AsyncStorage.setItem(STORAGE_KEYS.READINGS, JSON.stringify(next));
  }, []);

  const persistNotifications = useCallback(async (next: AppNotification[]) => {
    setNotifications(next);
    await AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(next));
  }, []);

  const persistEngines = useCallback(async (next: SearchEngine[]) => {
    setSearchEngines(next);
    await AsyncStorage.setItem(STORAGE_KEYS.SEARCH_ENGINES, JSON.stringify(next));
  }, []);

  const persistSearchHistory = useCallback(async (next: string[]) => {
    setSearchHistory(next);
    await AsyncStorage.setItem(STORAGE_KEYS.SEARCH_HISTORY, JSON.stringify(next));
  }, []);

  // Refs to access latest state in deep-link listener, init mount, and notification helper
  const latestStateRef = useRef({
    readings,
    notifications,
    searchEngines,
    searchHistory,
    autoDomains,
    siteRules,
    session,
    paletteKey,
    themeMode,
    layoutPreset,
    cloudConfig,
    cloudConnected,
    cloudPin,
  });
  useEffect(() => {
    latestStateRef.current = {
      readings,
      notifications,
      searchEngines,
      searchHistory,
      autoDomains,
      siteRules,
      session,
      paletteKey,
      themeMode,
      layoutPreset,
      cloudConfig,
      cloudConnected,
      cloudPin,
    };
  }, [
    readings,
    notifications,
    searchEngines,
    searchHistory,
    autoDomains,
    siteRules,
    session,
    paletteKey,
    themeMode,
    layoutPreset,
    cloudConfig,
    cloudConnected,
    cloudPin,
  ]);

  const parseRulesSnapshot = useCallback(
    (raw: unknown, fallbackHistory: string[] = []): RulesSnapshot => {
      const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const parsedDomains = Array.isArray(obj.autoDomains)
        ? Array.from(
            new Set(
              obj.autoDomains
                .map((d) => String(d || '').trim().replace(/^www\./i, '').toLowerCase())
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
          const regex = v.regex ? String(v.regex) : undefined;
          if (!host || !template) continue;
          parsedSiteRules[host] = {
            host,
            template,
            ...(regex ? { regex } : {}),
            updatedAt: Number(v.updatedAt) || 0,
          };
        }
      }
      const parsedHistory = Array.isArray(obj.searchHistory)
        ? obj.searchHistory.map((h) => String(h || '').trim()).filter(Boolean).slice(0, 15)
        : fallbackHistory;
      return {
        autoDomains: parsedDomains,
        siteRules: parsedSiteRules,
        searchHistory: parsedHistory,
        updatedAt: Number(obj.updatedAt) || 0,
      };
    },
    []
  );

  const persistRulesSnapshot = useCallback(
    async (
      nextAutoDomains: string[],
      nextSiteRules: Record<string, SiteRuleSnapshotEntry>,
      nextSearchHistory?: string[]
    ) => {
      const cur = latestStateRef.current;
      const snapshot: RulesSnapshot = {
        autoDomains: nextAutoDomains,
        siteRules: nextSiteRules,
        searchHistory: nextSearchHistory ?? cur.searchHistory,
        updatedAt: Date.now(),
      };
      setAutoDomains(nextAutoDomains);
      setSiteRules(nextSiteRules);
      cloudRulesRef.current = snapshot as unknown as Record<string, unknown>;
      latestStateRef.current = {
        ...latestStateRef.current,
        autoDomains: nextAutoDomains,
        siteRules: nextSiteRules,
      };
      await AsyncStorage.setItem(STORAGE_KEYS.CLOUD_RULES, JSON.stringify(snapshot));

      const dest = latestStateRef.current.cloudConfig?.destination || 'supabase';
      if (dest === 'supabase' && latestStateRef.current.session) {
        pushRulesMetadata(snapshot).catch(() => {});
      } else if (dest !== 'supabase' && latestStateRef.current.cloudConnected) {
        scheduleCloudAutoSync(
          () => buildLocalCloudData(),
          (err, res) => {
            if (!err && res?.synced) setLastSyncedAt(Date.now());
          },
          2000
        );
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const activeCloudDestination: CloudDestination = cloudConfig?.destination || 'supabase';
  const isSupabaseDestination = activeCloudDestination === 'supabase';

  const buildLocalCloudData = useCallback(
    (overrides?: {
      readings?: Reading[];
      notifications?: AppNotification[];
      searchEngines?: SearchEngine[];
      paletteKey?: PaletteKey;
      themeMode?: ThemeMode;
      layoutPreset?: LayoutPreset;
    }): CloudLocalData => {
      const cur = latestStateRef.current;
      const liveReadings = overrides?.readings ?? cur.readings;
      const liveNotifs = overrides?.notifications ?? cur.notifications;
      const liveEngines = overrides?.searchEngines ?? cur.searchEngines;
      const liveIds = new Set(liveReadings.map((r) => r.id));
      const readingList: Array<Reading & { deletedAt?: number }> = [
        ...liveReadings,
        ...readingTombstonesRef.current.filter((t) => !liveIds.has(t.id)),
      ];
      const liveNotifIds = new Set(liveNotifs.map((n) => n.id));
      const notifList: Array<AppNotification & { deletedAt?: number }> = [
        ...liveNotifs,
        ...notifTombstonesRef.current.filter((t) => !liveNotifIds.has(t.id)),
      ];
      return {
        readings: readingList,
        searchEngines: liveEngines,
        appearance: {
          paletteKey: overrides?.paletteKey ?? cur.paletteKey,
          themeMode: overrides?.themeMode ?? cur.themeMode,
          layoutPreset: overrides?.layoutPreset ?? cur.layoutPreset,
          updatedAt: appearanceUpdatedAtRef.current,
        },
        rules: cloudRulesRef.current,
        notifications: notifList,
      };
    },
    []
  );

  const applyMergedCloudData = useCallback(
    async (merged: CloudEnvelope) => {
      if (Array.isArray(merged.readings)) {
        const liveReadings: Reading[] = [];
        const tombstones: Array<Reading & { deletedAt: number }> = [];
        for (const item of merged.readings) {
          if (!item || !item.id) continue;
          const del = Number(item.deletedAt) || 0;
          if (del > 0) {
            tombstones.push({
              ...normalizeReading(item as Partial<Reading> & { id: string; title: string; url: string }),
              deletedAt: del,
            });
          } else {
            liveReadings.push(
              normalizeReading(item as Partial<Reading> & { id: string; title: string; url: string })
            );
          }
        }
        readingTombstonesRef.current = tombstones.slice(0, 500);
        await AsyncStorage.setItem(
          STORAGE_KEYS.CLOUD_READING_TOMBSTONES,
          JSON.stringify(readingTombstonesRef.current)
        );
        await persistReadings(liveReadings);
      }

      if (Array.isArray(merged.notifications)) {
        const liveNotifs: AppNotification[] = [];
        const notifTombs: Array<AppNotification & { deletedAt: number }> = [];
        for (const item of merged.notifications) {
          if (!item || !item.id) continue;
          const del = Number(item.deletedAt) || 0;
          if (del > 0) {
            notifTombs.push({
              ...normalizeNotification(item as Partial<AppNotification> & { id: string }),
              deletedAt: del,
            });
          } else {
            liveNotifs.push(
              normalizeNotification(item as Partial<AppNotification> & { id: string })
            );
          }
        }
        notifTombstonesRef.current = notifTombs.slice(0, 300);
        await AsyncStorage.setItem(
          STORAGE_KEYS.CLOUD_NOTIF_TOMBSTONES,
          JSON.stringify(notifTombstonesRef.current)
        );
        await persistNotifications(liveNotifs);
      }

      if (Array.isArray(merged.searchEngines) && merged.searchEngines.length > 0) {
        const normalizedEngines = merged.searchEngines.map((item) =>
          normalizeEngine(item as Partial<SearchEngine> & { id: string; template: string })
        );
        await persistEngines(normalizedEngines);
      }

      if (merged.appearance && typeof merged.appearance === 'object') {
        const appObj = merged.appearance;
        const pKey = appObj.paletteKey;
        if (typeof pKey === 'string' && pKey in PALETTES) {
          setPaletteKey(pKey as PaletteKey);
          await AsyncStorage.setItem(STORAGE_KEYS.PALETTE, pKey);
        }
        if (appObj.themeMode === 'light' || appObj.themeMode === 'dark') {
          setThemeMode(appObj.themeMode);
          await AsyncStorage.setItem(STORAGE_KEYS.MODE, appObj.themeMode);
        }
        if (
          appObj.layoutPreset === 'modern' ||
          appObj.layoutPreset === 'compact' ||
          appObj.layoutPreset === 'showcase'
        ) {
          setLayoutPreset(appObj.layoutPreset);
          await AsyncStorage.setItem(STORAGE_KEYS.LAYOUT_PRESET, appObj.layoutPreset);
        }
        if (Number(appObj.updatedAt) > 0) {
          appearanceUpdatedAtRef.current = Number(appObj.updatedAt);
          await AsyncStorage.setItem(
            STORAGE_KEYS.APPEARANCE_UPDATED_AT,
            String(appearanceUpdatedAtRef.current)
          );
        }
      }

      if (merged.rules !== undefined) {
        cloudRulesRef.current = merged.rules;
        if (merged.rules) {
          const parsedRules = parseRulesSnapshot(merged.rules, latestStateRef.current.searchHistory);
          setAutoDomains(parsedRules.autoDomains);
          setSiteRules(parsedRules.siteRules);
          if (Array.isArray(parsedRules.searchHistory) && parsedRules.searchHistory.length > 0) {
            await persistSearchHistory(parsedRules.searchHistory);
          }
          await AsyncStorage.setItem(STORAGE_KEYS.CLOUD_RULES, JSON.stringify(parsedRules));
        } else {
          setAutoDomains([]);
          setSiteRules({});
          await AsyncStorage.removeItem(STORAGE_KEYS.CLOUD_RULES);
        }
      }
    },
    [parseRulesSnapshot, persistEngines, persistNotifications, persistReadings, persistSearchHistory]
  );

  const triggerFileCloudAutoSync = useCallback(() => {
    const cur = latestStateRef.current;
    if (!cur.cloudConfig || cur.cloudConfig.destination === 'supabase' || !cur.cloudConnected) {
      return;
    }
    scheduleCloudAutoSync(
      () => buildLocalCloudData(),
      (err, res) => {
        if (!err && res?.synced) {
          setLastSyncedAt(Date.now());
        }
      },
      2000
    );
  }, [buildLocalCloudData]);

  const addSystemNotification = useCallback(
    async (title: string, message: string, type = 'info', url = '') => {
      const now = Date.now();
      const newNotif: AppNotification = {
        id: generateId('ntf'),
        type,
        title,
        message,
        url,
        readingId: '',
        chapter: '',
        isRead: false,
        createdAt: now,
        updatedAt: now,
      };
      const next = [newNotif, ...latestStateRef.current.notifications];
      await persistNotifications(next);
      const dest = latestStateRef.current.cloudConfig?.destination || 'supabase';
      if (dest === 'supabase' && latestStateRef.current.session) {
        upsertNotification(newNotif as unknown as SupabaseNotificationItem).catch(() => {});
      }
    },
    [persistNotifications]
  );

  const syncInProgressRef = useRef(false);

  // Cloud sync (routes through Supabase or file-cloud facade)
  const runSync = useCallback(
    async (
      localReadings: Reading[],
      localNotifs: AppNotification[],
      localEngines: SearchEngine[],
      silent = false
    ) => {
      if (syncInProgressRef.current) return;
      syncInProgressRef.current = true;
      setSyncing(true);
      try {
        const dest = latestStateRef.current.cloudConfig?.destination || 'supabase';
        if (dest !== 'supabase') {
          const res = await runCloudFileSync({
            localData: buildLocalCloudData({
              readings: localReadings,
              notifications: localNotifs,
              searchEngines: localEngines,
            }),
            mode: 'sync',
            pin: latestStateRef.current.cloudPin || null,
          });
          if (res.synced && res.merged) {
            await applyMergedCloudData(res.merged);
            setLastSyncedAt(Date.now());
            if (!silent) {
              showToast(
                `Sincronizado com ${res.label || PROVIDER_LABELS[dest]}!`,
                'success'
              );
            }
          } else if (!silent) {
            showToast(
              `Conecte-se ao ${PROVIDER_LABELS[dest]} nas Configurações.`,
              'error'
            );
          }
          return;
        }

        const curRulesSnap = parseRulesSnapshot(
          cloudRulesRef.current || {
            autoDomains: latestStateRef.current.autoDomains,
            siteRules: latestStateRef.current.siteRules,
            searchHistory: latestStateRef.current.searchHistory,
            updatedAt: 0,
          },
          latestStateRef.current.searchHistory
        );

        const [rRes, nRes, eRes, rulesRes] = await Promise.all([
          syncReadings(localReadings as unknown as SupabaseReadingItem[]),
          syncNotifications(localNotifs as unknown as SupabaseNotificationItem[]),
          syncSearchEngines(localEngines as unknown as SupabaseSearchEngineItem[]),
          syncRulesMetadata(curRulesSnap).catch(() => ({
            synced: false,
            rules: curRulesSnap,
            source: undefined as 'remote' | 'local' | 'equal' | undefined,
          })),
        ]);

        if (rRes.synced) {
          const normalized = rRes.readings.map((item) =>
            normalizeReading(item as unknown as Partial<Reading> & { id: string; title: string; url: string })
          );
          await persistReadings(normalized);
        }
        if (nRes.synced) {
          const normalizedNotifs = nRes.notifications.map((item) =>
            normalizeNotification(item as unknown as Partial<AppNotification> & { id: string })
          );
          await persistNotifications(normalizedNotifs);
        }
        if (eRes.synced && eRes.engines.length > 0) {
          const normalizedEngines = eRes.engines.map((item) =>
            normalizeEngine(item as unknown as Partial<SearchEngine> & { id: string; template: string })
          );
          await persistEngines(normalizedEngines);
        }
        if (rulesRes.synced && rulesRes.rules) {
          const parsedRules = parseRulesSnapshot(rulesRes.rules, latestStateRef.current.searchHistory);
          cloudRulesRef.current = parsedRules as unknown as Record<string, unknown>;
          setAutoDomains(parsedRules.autoDomains);
          setSiteRules(parsedRules.siteRules);
          if (
            rulesRes.source === 'remote' &&
            Array.isArray(parsedRules.searchHistory) &&
            parsedRules.searchHistory.length > 0
          ) {
            await persistSearchHistory(parsedRules.searchHistory);
          }
          await AsyncStorage.setItem(STORAGE_KEYS.CLOUD_RULES, JSON.stringify(parsedRules));
        }

        if (rRes.synced || nRes.synced || eRes.synced || rulesRes.synced) {
          setLastSyncedAt(Date.now());
          if (!silent) showToast('Sincronizado com a nuvem!', 'success');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao sincronizar.';
        if (!silent) {
          showToast(msg, 'error');
          addSystemNotification('Erro de sincronização', msg, 'error');
        }
      } finally {
        syncInProgressRef.current = false;
        setSyncing(false);
      }
    },
    [
      addSystemNotification,
      applyMergedCloudData,
      buildLocalCloudData,
      persistEngines,
      persistNotifications,
      persistReadings,
      persistSearchHistory,
      parseRulesSnapshot,
      showToast,
    ]
  );

  const runSyncRef = useRef(runSync);
  useEffect(() => {
    runSyncRef.current = runSync;
  }, [runSync]);

  const handlePushOnlySync = useCallback(async () => {
    if (syncInProgressRef.current) return;
    syncInProgressRef.current = true;
    setSyncing(true);
    try {
      const dest = latestStateRef.current.cloudConfig?.destination || 'supabase';
      if (dest !== 'supabase') {
        const res = await runCloudFileSync({
          localData: buildLocalCloudData(),
          mode: 'push',
          pin: latestStateRef.current.cloudPin || null,
        });
        if (res.synced && res.merged) {
          await applyMergedCloudData(res.merged);
          setLastSyncedAt(Date.now());
          const liveCount = res.merged.readings.filter((r) => !(Number(r.deletedAt) > 0)).length;
          showToast(
            `Enviado para ${res.label || PROVIDER_LABELS[dest]} (${liveCount} obra(s))!`,
            'success'
          );
        } else {
          showToast(`Conecte-se ao ${PROVIDER_LABELS[dest]} para enviar.`, 'error');
        }
        return;
      }

      const res = await pushReadingsOnly(readings as unknown as SupabaseReadingItem[]);
      if (res.synced) {
        setLastSyncedAt(Date.now());
        showToast(`Enviado para a nuvem (${res.count} obra(s))!`, 'success');
      } else {
        showToast('Conecte-se ao Supabase para enviar.', 'error');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar para a nuvem.';
      showToast(msg, 'error');
      addSystemNotification('Erro ao enviar', msg, 'error');
    } finally {
      syncInProgressRef.current = false;
      setSyncing(false);
    }
  }, [addSystemNotification, applyMergedCloudData, buildLocalCloudData, readings, showToast]);

  const handlePullOnlySync = useCallback(async () => {
    if (syncInProgressRef.current) return;
    syncInProgressRef.current = true;
    setSyncing(true);
    try {
      const dest = latestStateRef.current.cloudConfig?.destination || 'supabase';
      if (dest !== 'supabase') {
        const res = await runCloudFileSync({
          localData: buildLocalCloudData(),
          mode: 'pull',
          pin: latestStateRef.current.cloudPin || null,
        });
        if (res.synced && res.merged) {
          await applyMergedCloudData(res.merged);
          setLastSyncedAt(Date.now());
          const liveCount = res.merged.readings.filter((r) => !(Number(r.deletedAt) > 0)).length;
          showToast(
            `Recebido de ${res.label || PROVIDER_LABELS[dest]} (${liveCount} obra(s))!`,
            'success'
          );
        } else {
          showToast(`Conecte-se ao ${PROVIDER_LABELS[dest]} para receber.`, 'error');
        }
        return;
      }

      const res = await pullReadingsOnly();
      if (res.synced) {
        const normalized = res.readings.map((item) =>
          normalizeReading(item as unknown as Partial<Reading> & { id: string; title: string; url: string })
        );
        await persistReadings(normalized);
        setLastSyncedAt(Date.now());
        showToast(`Recebido da nuvem (${normalized.length} obra(s))!`, 'success');
      } else {
        showToast('Conecte-se ao Supabase para receber.', 'error');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao receber da nuvem.';
      showToast(msg, 'error');
      addSystemNotification('Erro ao receber', msg, 'error');
    } finally {
      syncInProgressRef.current = false;
      setSyncing(false);
    }
  }, [addSystemNotification, applyMergedCloudData, buildLocalCloudData, persistReadings, showToast]);

  useEffect(() => {
    Animated.timing(filterAnim, {
      toValue: filterDrawerOpen ? 1 : 0,
      duration: 380,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [filterAnim, filterDrawerOpen]);

  // Initial mount: load local storage, handle OAuth callback, auto-sync
  useEffect(() => {
    let mounted = true;
    void initImageCache();

    (async () => {
      try {
        const [
          rawReadings,
          rawNotifs,
          rawEngines,
          rawHistory,
          rawPalette,
          rawMode,
          rawLayoutPreset,
          rawAppUpdatedAt,
          rawCloudRules,
          rawReadingTombs,
          rawNotifTombs,
          storedCfg,
          storedSession,
          storedCloudCfg,
          storedCloudPin,
        ] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.READINGS),
          AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATIONS),
          AsyncStorage.getItem(STORAGE_KEYS.SEARCH_ENGINES),
          AsyncStorage.getItem(STORAGE_KEYS.SEARCH_HISTORY),
          AsyncStorage.getItem(STORAGE_KEYS.PALETTE),
          AsyncStorage.getItem(STORAGE_KEYS.MODE),
          AsyncStorage.getItem(STORAGE_KEYS.LAYOUT_PRESET),
          AsyncStorage.getItem(STORAGE_KEYS.APPEARANCE_UPDATED_AT),
          AsyncStorage.getItem(STORAGE_KEYS.CLOUD_RULES),
          AsyncStorage.getItem(STORAGE_KEYS.CLOUD_READING_TOMBSTONES),
          AsyncStorage.getItem(STORAGE_KEYS.CLOUD_NOTIF_TOMBSTONES),
          getConfig(),
          getSession(),
          getCloudConfig(),
          getCloudPin(),
        ]);

        if (!mounted) return;

        const parsedReadings: Reading[] = rawReadings
          ? (JSON.parse(rawReadings) as Array<Partial<Reading> & { id: string; title: string; url: string }>).map(
              normalizeReading
            )
          : [];
        const parsedNotifs: AppNotification[] = rawNotifs
          ? (JSON.parse(rawNotifs) as Array<Partial<AppNotification> & { id: string }>).map(
              normalizeNotification
            )
          : [];
        const parsedEngines: SearchEngine[] = rawEngines
          ? (JSON.parse(rawEngines) as Array<Partial<SearchEngine> & { id: string; template: string }>).map(
              normalizeEngine
            )
          : DEFAULT_SEARCH_ENGINES;
        const parsedHistory: string[] = rawHistory ? (JSON.parse(rawHistory) as string[]) : [];

        setReadings(parsedReadings);
        setNotifications(parsedNotifs);
        setSearchEngines(parsedEngines.length > 0 ? parsedEngines : DEFAULT_SEARCH_ENGINES);
        setSearchHistory(Array.isArray(parsedHistory) ? parsedHistory : []);

        if (parsedReadings.length > 0) {
          void maybeDailyBackup(parsedReadings).then(() =>
            getAutoBackups().then((bkps) => {
              if (mounted) setAutoBackups(bkps);
            })
          );
        } else {
          void getAutoBackups().then((bkps) => {
            if (mounted) setAutoBackups(bkps);
          });
        }

        if (rawPalette && rawPalette in PALETTES) {
          setPaletteKey(rawPalette as PaletteKey);
        }
        if (rawMode === 'light' || rawMode === 'dark') {
          setThemeMode(rawMode);
        }
        if (rawLayoutPreset === 'modern' || rawLayoutPreset === 'compact' || rawLayoutPreset === 'showcase') {
          setLayoutPreset(rawLayoutPreset);
        }
        if (rawAppUpdatedAt && Number(rawAppUpdatedAt) > 0) {
          appearanceUpdatedAtRef.current = Number(rawAppUpdatedAt);
        }
        let loadedAutoDomains: string[] = [];
        let loadedSiteRules: Record<string, SiteRuleSnapshotEntry> = {};
        if (rawCloudRules) {
          try {
            const rawParsed = JSON.parse(rawCloudRules) as Record<string, unknown>;
            const snap = parseRulesSnapshot(rawParsed, Array.isArray(parsedHistory) ? parsedHistory : []);
            cloudRulesRef.current = snap as unknown as Record<string, unknown>;
            loadedAutoDomains = snap.autoDomains;
            loadedSiteRules = snap.siteRules;
            setAutoDomains(loadedAutoDomains);
            setSiteRules(loadedSiteRules);
          } catch {
            cloudRulesRef.current = null;
          }
        }
        if (rawReadingTombs) {
          try {
            readingTombstonesRef.current = JSON.parse(rawReadingTombs) as Array<
              Reading & { deletedAt: number }
            >;
          } catch {
            readingTombstonesRef.current = [];
          }
        }
        if (rawNotifTombs) {
          try {
            notifTombstonesRef.current = JSON.parse(rawNotifTombs) as Array<
              AppNotification & { deletedAt: number }
            >;
          } catch {
            notifTombstonesRef.current = [];
          }
        }

        let activeCfg: SupabaseConfig = storedCfg;
        if (!storedCfg.isConfigured && DEFAULT_SUPABASE_CONFIG.isConfigured) {
          await saveConfig(DEFAULT_SUPABASE_CONFIG.url, DEFAULT_SUPABASE_CONFIG.anonKey);
          activeCfg = DEFAULT_SUPABASE_CONFIG;
        }
        setSupabaseConfig(activeCfg);

        const initialCloudConnected = await isCloudConnected(storedCloudCfg.destination);
        if (!mounted) return;
        setCloudConfig(storedCloudCfg);
        setCloudConnected(initialCloudConnected);
        setCloudPin(storedCloudPin);
        latestStateRef.current = {
          ...latestStateRef.current,
          readings: parsedReadings,
          notifications: parsedNotifs,
          searchEngines: parsedEngines.length > 0 ? parsedEngines : DEFAULT_SEARCH_ENGINES,
          searchHistory: Array.isArray(parsedHistory) ? parsedHistory : [],
          autoDomains: loadedAutoDomains,
          siteRules: loadedSiteRules,
          cloudConfig: storedCloudCfg,
          cloudConnected: initialCloudConnected,
          cloudPin: storedCloudPin,
        };

        let activeSession = storedSession;
        if (Platform.OS === 'web') {
          const webSession = await handleWebOAuthCallback();
          if (webSession) activeSession = webSession;
        } else {
          const deepSession = await handleDeepLinkOAuthCallback();
          if (deepSession) activeSession = deepSession;
        }

        if (!mounted) return;
        setSession(activeSession);

        if (storedCloudCfg.destination === 'supabase') {
          if (activeSession) {
            await runSyncRef.current(parsedReadings, parsedNotifs, parsedEngines, true);
          }
        } else if (initialCloudConnected) {
          await runSyncRef.current(parsedReadings, parsedNotifs, parsedEngines, true);
        }
      } catch {
        // Ignore initialization errors gracefully
      }
    })();

    const sub =
      Platform.OS !== 'web'
        ? Linking.addEventListener('url', async ({ url }) => {
            try {
              const deepSession = await handleDeepLinkOAuthCallback(url);
              if (deepSession) {
                setSession(deepSession);
                showToast('Login realizado com sucesso!', 'success');
                const cur = latestStateRef.current;
                await runSyncRef.current(cur.readings, cur.notifications, cur.searchEngines, false);
              }
            } catch {
              // Ignore invalid deep links
            }
          })
        : null;

    return () => {
      mounted = false;
      sub?.remove();
    };
  }, []);

  // Theme handlers
  const handleToggleThemeMode = useCallback(async () => {
    const next: ThemeMode = themeMode === 'dark' ? 'light' : 'dark';
    const now = Date.now();
    appearanceUpdatedAtRef.current = now;
    setThemeMode(next);
    latestStateRef.current = { ...latestStateRef.current, themeMode: next };
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.MODE, next),
      AsyncStorage.setItem(STORAGE_KEYS.APPEARANCE_UPDATED_AT, String(now)),
    ]);
    triggerFileCloudAutoSync();
  }, [themeMode, triggerFileCloudAutoSync]);

  const handleSelectPalette = useCallback(async (key: PaletteKey) => {
    const now = Date.now();
    appearanceUpdatedAtRef.current = now;
    setPaletteKey(key);
    latestStateRef.current = { ...latestStateRef.current, paletteKey: key };
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.PALETTE, key),
      AsyncStorage.setItem(STORAGE_KEYS.APPEARANCE_UPDATED_AT, String(now)),
    ]);
    triggerFileCloudAutoSync();
  }, [triggerFileCloudAutoSync]);

  const handleSelectLayoutPreset = useCallback(async (preset: LayoutPreset) => {
    const now = Date.now();
    appearanceUpdatedAtRef.current = now;
    setLayoutPreset(preset);
    latestStateRef.current = { ...latestStateRef.current, layoutPreset: preset };
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.LAYOUT_PRESET, preset),
      AsyncStorage.setItem(STORAGE_KEYS.APPEARANCE_UPDATED_AT, String(now)),
    ]);
    triggerFileCloudAutoSync();
  }, [triggerFileCloudAutoSync]);

  // File-cloud destination handlers
  const handleSelectCloudDestination = useCallback(
    async (dest: CloudDestination) => {
      try {
        const updated = await setCloudDestination(dest);
        const connected = await isCloudConnected(dest);
        setCloudConfig(updated);
        setCloudConnected(connected);
        latestStateRef.current = {
          ...latestStateRef.current,
          cloudConfig: updated,
          cloudConnected: connected,
        };
        showToast(`Destino alterado para ${PROVIDER_LABELS[dest]}.`, 'info');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao alterar destino.';
        showToast(msg, 'error');
      }
    },
    [showToast]
  );

  const handleConnectCloud = useCallback(
    async (dest: Exclude<CloudDestination, 'supabase'>, params: CloudConnectOptions) => {
      if (cloudConnecting) return;
      setCloudConnecting(true);
      try {
        await connectCloudProvider(dest, params);
        const updated = await getCloudConfig();
        const connected = await isCloudConnected(dest);
        setCloudConfig(updated);
        setCloudConnected(connected);
        latestStateRef.current = {
          ...latestStateRef.current,
          cloudConfig: updated,
          cloudConnected: connected,
        };
        showToast(`${PROVIDER_LABELS[dest]} conectado com sucesso!`, 'success');
        if (connected) {
          await runSyncRef.current(
            latestStateRef.current.readings,
            latestStateRef.current.notifications,
            latestStateRef.current.searchEngines,
            false
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : `Falha ao conectar ${PROVIDER_LABELS[dest]}.`;
        showToast(msg, 'error');
        addSystemNotification('Erro ao conectar nuvem', msg, 'error');
      } finally {
        setCloudConnecting(false);
      }
    },
    [addSystemNotification, cloudConnecting, showToast]
  );

  const handleDisconnectCloud = useCallback(
    async (dest: Exclude<CloudDestination, 'supabase'>) => {
      try {
        const updated = await disconnectCloudProvider(dest);
        const connected = await isCloudConnected(dest);
        setCloudConfig(updated);
        setCloudConnected(connected);
        latestStateRef.current = {
          ...latestStateRef.current,
          cloudConfig: updated,
          cloudConnected: connected,
        };
        showToast(`${PROVIDER_LABELS[dest]} desconectado.`, 'info');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao desconectar.';
        showToast(msg, 'error');
      }
    },
    [showToast]
  );

  const handleSaveCloudPin = useCallback(
    async (pin: string) => {
      const clean = pin.trim();
      await saveCloudPin(clean);
      setCloudPin(clean);
      latestStateRef.current = { ...latestStateRef.current, cloudPin: clean };
      if (!clean && cloudConfig?.encryptWithPin) {
        const updated = await saveCloudConfig({ encryptWithPin: false });
        setCloudConfig(updated);
        latestStateRef.current = { ...latestStateRef.current, cloudConfig: updated };
      }
      showToast(clean ? 'PIN salvo.' : 'PIN removido.', 'info');
    },
    [cloudConfig?.encryptWithPin, showToast]
  );

  const handleToggleCloudEncrypt = useCallback(
    async (enabled: boolean, pin: string): Promise<boolean> => {
      const cleanPin = pin.trim();
      if (enabled && !cleanPin) {
        showToast('Defina um PIN antes de ativar a criptografia AES-GCM.', 'error');
        return false;
      }
      if (cleanPin && cleanPin !== cloudPin) {
        await saveCloudPin(cleanPin);
        setCloudPin(cleanPin);
        latestStateRef.current = { ...latestStateRef.current, cloudPin: cleanPin };
      }
      const updated = await saveCloudConfig({ encryptWithPin: enabled });
      setCloudConfig(updated);
      latestStateRef.current = { ...latestStateRef.current, cloudConfig: updated };
      return true;
    },
    [cloudPin, showToast]
  );

  // Auth handlers
  const handleSignInGoogle = useCallback(async () => {
    if (authLoading) return;
    setAuthLoading(true);
    try {
      const newSession = await signInWithGoogle();
      if (newSession) {
        setSession(newSession);
        showToast('Login realizado com sucesso!', 'success');
        await runSync(readings, notifications, searchEngines, true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao entrar com Google.';
      showToast(msg, 'error');
      addSystemNotification('Erro de autenticação', msg, 'error');
    } finally {
      setAuthLoading(false);
    }
  }, [addSystemNotification, authLoading, notifications, readings, runSync, searchEngines, showToast]);

  const handleSignOut = useCallback(async () => {
    await signOut();
    setSession(null);
    setLastSyncedAt(null);
    showToast('Você saiu da conta.', 'info');
  }, [showToast]);

  const handleSaveSupabase = useCallback(
    async (url: string, anonKey: string) => {
      await saveConfig(url, anonKey);
      const updated = await getConfig();
      setSupabaseConfig(updated);
      showToast('Configuração do Supabase salva.', 'success');
    },
    [showToast]
  );

  const handleCloudLoginSelectProvider = useCallback(
    async (provider: 'google' | 'onedrive' | 'dropbox') => {
      await handleSelectCloudDestination(provider);
      await handleConnectCloud(provider, {});
      if (
        latestStateRef.current.cloudConnected &&
        latestStateRef.current.cloudConfig?.destination === provider
      ) {
        setCloudLoginVisible(false);
      }
    },
    [handleConnectCloud, handleSelectCloudDestination]
  );

  const handleCloudLoginSelectSupabase = useCallback(async () => {
    setCloudLoginVisible(false);
    if (latestStateRef.current.cloudConfig?.destination !== 'supabase') {
      await handleSelectCloudDestination('supabase');
    }
    await handleSignInGoogle();
  }, [handleSelectCloudDestination, handleSignInGoogle]);

  // Reading CRUD
  const handleSaveReading = useCallback(
    async (data: ReadingFormData) => {
      const now = Date.now();
      let savedItem: Reading;
      let nextReadings: Reading[];

      if (editingReading) {
        const chapterChanged = String(data.chapter) !== String(editingReading.chapter);
        const nextUrl = ensureChapterUrl(
          data.url,
          data.chapter,
          null,
          getFallbackChapterUrl(editingReading),
          siteRules as Record<string, SiteRuleInput>
        );
        const nextHistory = chapterChanged
          ? recordHistory(editingReading.history, data.chapter, nextUrl)
          : editingReading.history;

        const curNum = parseChapterNum(data.chapter);
        const nextLatestNum = parseChapterNum(data.latestChapter);
        const nextLatestChapter = data.latestChapter;
        const shouldClearLatestUrl =
          data.latestChapter !== editingReading.latestChapter &&
          Number.isFinite(curNum) &&
          Number.isFinite(nextLatestNum) &&
          curNum > nextLatestNum;
        const nextLatestChapterUrl = shouldClearLatestUrl ? '' : editingReading.latestChapterUrl;

        const nextSiteStatus = normalizeSiteStatus(data.siteStatus ?? editingReading.siteStatus);
        const nextReleaseDay =
          nextSiteStatus.toLowerCase() === 'hiatus' ? 'hiatus' : data.releaseDay;

        savedItem = {
          ...editingReading,
          ...data,
          altTitles: normalizeAltTitles(data.altTitles),
          relations: normalizeRelations(data.relations),
          siteStatus: nextSiteStatus,
          releaseDay: nextReleaseDay,
          history: nextHistory,
          latestChapter: nextLatestChapter,
          latestChapterUrl: nextLatestChapterUrl,
          updatedAt: now,
        };
        nextReadings = readings.map((r) => (r.id === editingReading.id ? savedItem : r));
      } else {
        const nextUrl = ensureChapterUrl(
          data.url,
          data.chapter,
          null,
          '',
          siteRules as Record<string, SiteRuleInput>
        );
        savedItem = normalizeReading({
          id: generateId('rd'),
          ...data,
          altTitles: normalizeAltTitles(data.altTitles),
          relations: normalizeRelations(data.relations),
          isFavorite: false,
          history: data.chapter && data.chapter !== '0' ? recordHistory([], data.chapter, nextUrl) : [],
          altUrls: [],
          createdAt: now,
          updatedAt: now,
        });
        nextReadings = [savedItem, ...readings];
      }

      await persistReadings(nextReadings);

      if (data.url && data.chapter && data.chapter !== '0') {
        const learned = learnSiteRuleFromUrl(data.url, data.chapter);
        if (learned) {
          const existingRule = siteRules[learned.host];
          if (!existingRule || existingRule.template !== learned.template) {
            const nextSiteRules: Record<string, SiteRuleSnapshotEntry> = {
              ...siteRules,
              [learned.host]: learned,
            };
            void persistRulesSnapshot(autoDomains, nextSiteRules);
          }
        }
      }

      if (editingReading) {
        const oldCoverNorm = normalizeCoverUrl(editingReading.coverUrl);
        const newCoverNorm = normalizeCoverUrl(data.coverUrl);
        if (oldCoverNorm && oldCoverNorm !== newCoverNorm) {
          const isPcProxy =
            Platform.OS === 'web' &&
            typeof window !== 'undefined' &&
            (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
            window.location.port === '48723';
          void invalidateCoverCache(oldCoverNorm, editingReading.url, isPcProxy);
        }
        setCoverRetryNonces((prev) => ({
          ...prev,
          [savedItem.id]: (prev[savedItem.id] || 0) + 1,
        }));
      }
      setFormModalVisible(false);
      setEditingReading(null);
      showToast(editingReading ? 'Leitura atualizada!' : 'Leitura adicionada!', 'success');

      if (isSupabaseDestination && session) {
        upsertReading(savedItem as unknown as SupabaseReadingItem).catch(() => {});
      } else {
        triggerFileCloudAutoSync();
      }
    },
    [
      autoDomains,
      editingReading,
      isSupabaseDestination,
      persistReadings,
      persistRulesSnapshot,
      readings,
      session,
      showToast,
      siteRules,
      triggerFileCloudAutoSync,
    ]
  );

  const handleOpenHistory = useCallback((rd: Reading) => {
    setHistoryQuery(rd.title);
    setHistoryVisible(true);
  }, []);

  const handleOpenEdit = useCallback((rd: Reading) => {
    setEditingReading(rd);
    setFormModalVisible(true);
  }, []);

  const handleOpenCoverRecovery = useCallback((rd: Reading) => {
    setRecoveringReading(rd);
  }, []);

  const handleRetryCoverReload = useCallback(
    async (item: Reading) => {
      const isPcProxy =
        Platform.OS === 'web' &&
        typeof window !== 'undefined' &&
        (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
        window.location.port === '48723';
      await invalidateCoverCache(normalizeCoverUrl(item.coverUrl), item.url, isPcProxy);
      setCoverRetryNonces((prev) => ({
        ...prev,
        [item.id]: (prev[item.id] || 0) + 1,
      }));
      showToast('Recarregando capa...', 'info');
    },
    [showToast]
  );

  const handleSaveNewCoverUrl = useCallback(
    async (item: Reading, newUrl: string) => {
      const isPcProxy =
        Platform.OS === 'web' &&
        typeof window !== 'undefined' &&
        (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
        window.location.port === '48723';
      const oldNormalized = normalizeCoverUrl(item.coverUrl);
      const updated: Reading = {
        ...item,
        coverUrl: newUrl,
        updatedAt: Date.now(),
      };
      const nextReadings = readings.map((r) => (r.id === item.id ? updated : r));
      await persistReadings(nextReadings);
      if (isSupabaseDestination && session) {
        upsertReading(updated as unknown as SupabaseReadingItem).catch(() => {});
      } else {
        triggerFileCloudAutoSync();
      }
      if (oldNormalized) {
        await invalidateCoverCache(oldNormalized, item.url, isPcProxy);
      }
      setCoverRetryNonces((prev) => ({
        ...prev,
        [item.id]: (prev[item.id] || 0) + 1,
      }));
      setRecoveringReading(null);
      showToast('URL da capa atualizada!', 'success');
    },
    [isSupabaseDestination, persistReadings, readings, session, showToast, triggerFileCloudAutoSync]
  );

  const handleRefreshAllCovers = useCallback(async () => {
    if (refreshingCovers) return;
    const withCover = readings.filter((r) => Boolean(r.coverUrl?.trim()));
    if (withCover.length === 0) {
      showToast('Nenhuma obra possui capa configurada.', 'info');
      return;
    }
    setRefreshingCovers(true);
    try {
      const isPcProxy =
        Platform.OS === 'web' &&
        typeof window !== 'undefined' &&
        (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
        window.location.port === '48723';
      await Promise.all(
        withCover.map((item) =>
          invalidateCoverCache(normalizeCoverUrl(item.coverUrl), item.url, isPcProxy).catch(() => {})
        )
      );
      setCoverRetryNonces((prev) => {
        const next = { ...prev };
        readings.forEach((r) => {
          next[r.id] = (next[r.id] || 0) + 1;
        });
        return next;
      });
      const msg = `Cache de ${withCover.length} ${withCover.length === 1 ? 'capa' : 'capas'} limpo. Recarregando imagens...`;
      showToast(msg, 'success');
      await addSystemNotification('Capas atualizadas', msg, 'info');
    } finally {
      setRefreshingCovers(false);
    }
  }, [addSystemNotification, readings, refreshingCovers, showToast]);

  const handlePlusOne = useCallback(
    async (item: Reading) => {
      const nextChap = incrementChapterString(item.chapter);
      const nextUrl = item.url
        ? ensureChapterUrl(
            item.url,
            nextChap,
            null,
            getFallbackChapterUrl(item),
            siteRules as Record<string, SiteRuleInput>
          )
        : '';
      const nextHistory = recordHistory(item.history, nextChap, nextUrl);

      const latestNum = parseChapterNum(item.latestChapter);
      const nextNum = parseChapterNum(nextChap);
      let nextLatestChapter = '';
      let nextLatestChapterUrl = '';
      if (item.latestChapter) {
        if (Number.isFinite(latestNum) && Number.isFinite(nextNum) && nextNum > latestNum) {
          nextLatestChapter = nextChap;
          nextLatestChapterUrl = '';
        } else {
          nextLatestChapter = item.latestChapter;
          nextLatestChapterUrl = item.latestChapterUrl;
        }
      }

      const updated: Reading = {
        ...item,
        chapter: nextChap,
        history: nextHistory,
        latestChapter: nextLatestChapter,
        latestChapterUrl: nextLatestChapterUrl,
        updatedAt: Date.now(),
      };

      const nextReadings = readings.map((r) => (r.id === item.id ? updated : r));
      await persistReadings(nextReadings);
      showToast(`${item.title}: Cap. ${nextChap}`, 'success');

      if (isSupabaseDestination && session) {
        upsertReading(updated as unknown as SupabaseReadingItem).catch(() => {});
      } else {
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, persistReadings, readings, session, showToast, siteRules, triggerFileCloudAutoSync]
  );

  const handleToggleFavorite = useCallback(
    async (item: Reading) => {
      const updated: Reading = {
        ...item,
        isFavorite: !item.isFavorite,
        updatedAt: Date.now(),
      };
      await persistReadings(readings.map((r) => (r.id === item.id ? updated : r)));
      if (isSupabaseDestination && session) {
        upsertReading(updated as unknown as SupabaseReadingItem).catch(() => {});
      } else {
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, persistReadings, readings, session, triggerFileCloudAutoSync]
  );

  const performDeleteReading = useCallback(
    async (item: Reading) => {
      const now = Date.now();
      const nextReadings = readings.filter((r) => r.id !== item.id);
      await persistReadings(nextReadings);
      showToast(`"${item.title}" excluído.`, 'info');
      if (isSupabaseDestination) {
        deleteReading(item.id).catch(() => {});
      } else {
        readingTombstonesRef.current = [
          { ...item, deletedAt: now, updatedAt: now },
          ...readingTombstonesRef.current.filter((t) => t.id !== item.id),
        ].slice(0, 500);
        await AsyncStorage.setItem(
          STORAGE_KEYS.CLOUD_READING_TOMBSTONES,
          JSON.stringify(readingTombstonesRef.current)
        );
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, persistReadings, readings, showToast, triggerFileCloudAutoSync]
  );

  const handleDeleteReading = useCallback(
    (item: Reading) => {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined' && window.confirm(`Excluir "${item.title}"?`)) {
          performDeleteReading(item);
        }
        return;
      }
      Alert.alert('Excluir leitura', `Deseja excluir "${item.title}"?`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: () => performDeleteReading(item) },
      ]);
    },
    [performDeleteReading]
  );

  // Check MangaDex updates
  const handleCheckUpdates = useCallback(async () => {
    const candidates = readings.filter((r) => {
      if ((r.status || 'Lendo') !== 'Lendo') return false;
      const urls = [r.url, ...(r.altUrls || []).map((a) => a.url)];
      return urls.some((u) => /mangadex\.org/i.test(String(u || '')));
    });

    if (candidates.length === 0) {
      showToast('Nenhuma leitura "Lendo" do MangaDex encontrada.', 'info');
      return;
    }

    setCheckingUpdates(true);
    try {
      let updatedCount = 0;
      const now = Date.now();
      const updatedMap = new Map<string, Reading>();
      const newNotifs: AppNotification[] = [];

      for (const item of candidates) {
        const res = await checkMangaDexChapter(item);
        if (!res) continue;

        const curNum = parseChapterNum(item.chapter);
        const prevLatestNum = parseChapterNum(item.latestChapter);
        const foundNum = parseChapterNum(res.latestChapter);
        const shouldSaveLatest =
          !item.latestChapter ||
          (Number.isFinite(foundNum) && (!Number.isFinite(prevLatestNum) || foundNum > prevLatestNum));
        const isNewChapterForUser =
          shouldSaveLatest &&
          Number.isFinite(foundNum) &&
          (!Number.isFinite(curNum) || foundNum > curNum);

        if (shouldSaveLatest) {
          const updatedItem: Reading = {
            ...item,
            latestChapter: res.latestChapter,
            latestChapterUrl: res.latestChapterUrl,
            updatedAt: now,
          };
          updatedMap.set(item.id, updatedItem);

          if (isNewChapterForUser) {
            updatedCount++;
            newNotifs.push({
              id: generateId('ntf'),
              type: 'chapter',
              title: item.title,
              message: `Novo capítulo disponível: Cap. ${res.latestChapter}`,
              url: res.latestChapterUrl,
              readingId: item.id,
              chapter: res.latestChapter,
              isRead: false,
              createdAt: now,
              updatedAt: now,
            });
          }
        }
      }

      if (updatedMap.size > 0) {
        const nextReadings = readings.map((r) => updatedMap.get(r.id) || r);
        await persistReadings(nextReadings);
        if (isSupabaseDestination && session) {
          await upsertBatch(Array.from(updatedMap.values()) as unknown as SupabaseReadingItem[]).catch(
            () => {}
          );
        }
      }

      if (updatedCount > 0) {
        const nextNotifs = [...newNotifs, ...notifications];
        await persistNotifications(nextNotifs);

        if (isSupabaseDestination && session) {
          for (const n of newNotifs) {
            await upsertNotification(n as unknown as SupabaseNotificationItem).catch(() => {});
          }
        }
        showToast(`${updatedCount} novo(s) capítulo(s) encontrado(s)!`, 'success');
      } else {
        showToast('Tudo em dia! Nenhum capítulo novo encontrado.', 'info');
        addSystemNotification('Verificação MangaDex', 'Tudo em dia! Nenhum capítulo novo encontrado.', 'info');
      }
      if (!isSupabaseDestination && (updatedMap.size > 0 || updatedCount > 0)) {
        triggerFileCloudAutoSync();
      }
    } catch {
      showToast('Erro ao verificar capítulos no MangaDex.', 'error');
      addSystemNotification('Erro no MangaDex', 'Erro ao verificar capítulos no MangaDex.', 'error');
    } finally {
      setCheckingUpdates(false);
    }
  }, [addSystemNotification, isSupabaseDestination, notifications, persistNotifications, persistReadings, readings, session, showToast, triggerFileCloudAutoSync]);

  // Notifications handlers
  const handleMarkSelectedNotifsRead = useCallback(
    async (ids: string[]) => {
      const now = Date.now();
      const applyAll = !ids || ids.length === 0;
      const idSet = new Set(ids);
      const changed: AppNotification[] = [];
      const next = notifications.map((n) => {
        if (!applyAll && !idSet.has(n.id)) return n;
        if (n.isRead) return n;
        const up = { ...n, isRead: true, updatedAt: now };
        changed.push(up);
        return up;
      });
      await persistNotifications(next);
      if (isSupabaseDestination && session) {
        for (const n of changed) {
          upsertNotification(n as unknown as SupabaseNotificationItem).catch(() => {});
        }
      } else if (changed.length > 0) {
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, notifications, persistNotifications, session, triggerFileCloudAutoSync]
  );

  const handleToggleNotifRead = useCallback(
    async (id: string) => {
      const now = Date.now();
      let target: AppNotification | undefined;
      const next = notifications.map((n) => {
        if (n.id !== id) return n;
        target = { ...n, isRead: !n.isRead, updatedAt: now };
        return target;
      });
      await persistNotifications(next);
      if (isSupabaseDestination && session && target) {
        upsertNotification(target as unknown as SupabaseNotificationItem).catch(() => {});
      } else {
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, notifications, persistNotifications, session, triggerFileCloudAutoSync]
  );

  const handleDeleteNotif = useCallback(
    async (id: string) => {
      const now = Date.now();
      const target = notifications.find((n) => n.id === id);
      await persistNotifications(notifications.filter((n) => n.id !== id));
      if (isSupabaseDestination) {
        deleteNotification(id).catch(() => {});
      } else {
        if (target) {
          notifTombstonesRef.current = [
            { ...target, deletedAt: now, updatedAt: now },
            ...notifTombstonesRef.current.filter((t) => t.id !== id),
          ].slice(0, 300);
          await AsyncStorage.setItem(
            STORAGE_KEYS.CLOUD_NOTIF_TOMBSTONES,
            JSON.stringify(notifTombstonesRef.current)
          );
        }
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, notifications, persistNotifications, triggerFileCloudAutoSync]
  );

  const handleDeleteSelectedNotifs = useCallback(
    async (ids: string[]) => {
      const now = Date.now();
      const applyAll = !ids || ids.length === 0;
      const idSet = new Set(ids);
      const removed = notifications.filter((n) => (applyAll ? Boolean(n.id) : idSet.has(n.id)));
      const remaining = applyAll ? [] : notifications.filter((n) => !idSet.has(n.id));
      await persistNotifications(remaining);
      if (isSupabaseDestination) {
        if (session) {
          for (const n of removed) {
            deleteNotification(n.id).catch(() => {});
          }
        }
      } else if (removed.length > 0) {
        const remIds = new Set(removed.map((n) => n.id));
        notifTombstonesRef.current = [
          ...removed.map((n) => ({ ...n, deletedAt: now, updatedAt: now })),
          ...notifTombstonesRef.current.filter((t) => !remIds.has(t.id)),
        ].slice(0, 300);
        await AsyncStorage.setItem(
          STORAGE_KEYS.CLOUD_NOTIF_TOMBSTONES,
          JSON.stringify(notifTombstonesRef.current)
        );
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, notifications, persistNotifications, session, triggerFileCloudAutoSync]
  );

  // Settings Parity Handlers (Domains, Rules, MAL/AniList Import, Backups, Duplicate Merge)
  const handleAddAutoDomain = useCallback(
    async (rawDomain: string) => {
      let clean = String(rawDomain || '').trim();
      if (!clean) return;
      if (/^https?:\/\//i.test(clean)) {
        clean = extractHost(clean);
      } else {
        clean = clean.replace(/^www\./i, '').split('/')[0].toLowerCase();
      }
      if (!clean || autoDomains.includes(clean)) return;
      await persistRulesSnapshot([...autoDomains, clean], siteRules);
      showToast(`Domínio "${clean}" adicionado.`, 'success');
    },
    [autoDomains, persistRulesSnapshot, showToast, siteRules]
  );

  const handleRemoveAutoDomain = useCallback(
    async (domain: string) => {
      await persistRulesSnapshot(
        autoDomains.filter((d) => d !== domain),
        siteRules
      );
      showToast(`Domínio "${domain}" removido.`, 'info');
    },
    [autoDomains, persistRulesSnapshot, showToast, siteRules]
  );

  const handleRemoveSiteRule = useCallback(
    async (host: string) => {
      const next = { ...siteRules };
      delete next[host];
      await persistRulesSnapshot(autoDomains, next);
      showToast(`Regra de "${host}" removida.`, 'info');
    },
    [autoDomains, persistRulesSnapshot, showToast, siteRules]
  );

  const refreshBackupsList = useCallback(async () => {
    const list = await getAutoBackups();
    setAutoBackups(list);
  }, []);

  const importReadingsList = useCallback(
    async (incomingList: Array<Partial<Reading>>, label: string): Promise<string> => {
      if (readings.length > 0) {
        const updatedBkps = await saveAutoBackup(readings, `Pré-importação (${label})`);
        setAutoBackups(updatedBkps);
      }

      const working = [...readings];
      const changedItems: Reading[] = [];
      let added = 0;
      let merged = 0;

      for (const inc of incomingList) {
        const incTitle = String(inc.title || '').trim();
        if (!incTitle) continue;
        const incNorm = normForDup(incTitle);
        const existingIdx = working.findIndex((r) => {
          if (normForDup(r.title) === incNorm) return true;
          return (r.altTitles || []).some((a) => normForDup(a.title) === incNorm);
        });

        if (existingIdx >= 0) {
          const mergedRaw = mergeImportedReading(working[existingIdx], inc);
          if (mergedRaw) {
            const normalizedMerged = normalizeReading(
              mergedRaw as Partial<Reading> & { id: string; title: string; url: string }
            );
            working[existingIdx] = normalizedMerged;
            changedItems.push(normalizedMerged);
            merged++;
          }
        } else {
          const created = normalizeReading({
            id: generateId('rd'),
            title: incTitle,
            url: inc.url || '',
            ...inc,
          });
          working.unshift(created);
          changedItems.push(created);
          added++;
        }
      }

      await persistReadings(working);
      if (changedItems.length > 0) {
        if (isSupabaseDestination && session) {
          upsertBatch(changedItems as unknown as SupabaseReadingItem[]).catch(() => {});
        } else {
          triggerFileCloudAutoSync();
        }
      }

      const summary = `${added} adicionada(s), ${merged} mesclada(s) (${label}).`;
      showToast(summary, 'success');
      return summary;
    },
    [isSupabaseDestination, persistReadings, readings, session, showToast, triggerFileCloudAutoSync]
  );

  const handleImportMalXml = useCallback(
    async (xmlText: string): Promise<string> => {
      const parsed = parseMalXml(xmlText);
      if (parsed.length === 0) {
        throw new Error('Nenhuma obra encontrada no XML do MyAnimeList.');
      }
      return importReadingsList(parsed as Array<Partial<Reading>>, 'MAL');
    },
    [importReadingsList]
  );

  const handleImportAniList = useCallback(
    async (username: string): Promise<string> => {
      const list = await fetchAniListMangaList(username);
      if (list.length === 0) {
        throw new Error('Nenhuma obra encontrada na lista do AniList.');
      }
      return importReadingsList(list as Array<Partial<Reading>>, 'AniList');
    },
    [importReadingsList]
  );

  const handleCreateBackup = useCallback(async () => {
    if (readings.length === 0) {
      showToast('Nenhuma obra para fazer backup.', 'info');
      return;
    }
    const updated = await saveAutoBackup(readings, 'Manual');
    setAutoBackups(updated);
    showToast(`Backup criado (${readings.length} obra(s))!`, 'success');
  }, [readings, showToast]);

  const handleRestoreBackup = useCallback(
    async (backup: AutoBackupEntry) => {
      if (!Array.isArray(backup?.readings)) return;
      const now = Date.now();
      const restored = backup.readings.map((r) =>
        normalizeReading({
          ...(r as Partial<Reading>),
          id: r.id || generateId('rd'),
          title: r.title || 'Sem título',
          url: r.url || '',
          updatedAt: now,
        })
      );
      await persistReadings(restored);
      if (isSupabaseDestination && session) {
        upsertBatch(restored as unknown as SupabaseReadingItem[]).catch(() => {});
      } else {
        triggerFileCloudAutoSync();
      }
      showToast(`Backup restaurado (${restored.length} obra(s))!`, 'success');
    },
    [isSupabaseDestination, persistReadings, session, showToast, triggerFileCloudAutoSync]
  );

  const handleFindDuplicates = useCallback((): Reading[][] => {
    return findDuplicateGroups(readings);
  }, [readings]);

  const handleMergeDuplicateGroup = useCallback(
    async (group: Reading[]) => {
      if (!Array.isArray(group) || group.length < 2) return;
      const now = Date.now();
      const { mergedItem, removedIds } = mergeDuplicateGroup(group);
      const normalizedMerged = normalizeReading(
        mergedItem as Partial<Reading> & { id: string; title: string; url: string }
      );
      const removedSet = new Set(removedIds);
      const removedObjects = readings.filter((r) => removedSet.has(r.id));
      const nextReadings = readings
        .filter((r) => !removedSet.has(r.id))
        .map((r) => (r.id === normalizedMerged.id ? normalizedMerged : r));

      await persistReadings(nextReadings);
      showToast(`Mesclado em "${normalizedMerged.title}"!`, 'success');

      if (isSupabaseDestination) {
        if (session) {
          upsertReading(normalizedMerged as unknown as SupabaseReadingItem).catch(() => {});
        }
        for (const id of removedIds) {
          deleteReading(id).catch(() => {});
        }
      } else {
        const newTombs = removedObjects.map((it) => ({ ...it, deletedAt: now, updatedAt: now }));
        readingTombstonesRef.current = [
          ...newTombs,
          ...readingTombstonesRef.current.filter((t) => !removedSet.has(t.id)),
        ].slice(0, 500);
        await AsyncStorage.setItem(
          STORAGE_KEYS.CLOUD_READING_TOMBSTONES,
          JSON.stringify(readingTombstonesRef.current)
        );
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, persistReadings, readings, session, showToast, triggerFileCloudAutoSync]
  );

  // Filter & Sort logic
  const availableTags = useMemo(() => {
    const set = new Set<string>();
    readings.forEach((r) => parseTags(r.tags).forEach((t) => set.add(t)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [readings]);

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    readings.forEach((r) => parseTags(r.genres).forEach((g) => set.add(g)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [readings]);

  const availableAuthors = useMemo(() => {
    const map = new Map<string, string>();
    readings.forEach((r) => {
      const a = (r.author || '').trim();
      if (!a) return;
      const key = a.toLowerCase();
      if (!map.has(key)) map.set(key, a);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [readings]);

  const filteredGenres = useMemo(() => {
    const q = normalizeText(genreFilterSearch);
    if (!q) return availableGenres;
    return availableGenres.filter((g) => normalizeText(g).includes(q));
  }, [availableGenres, genreFilterSearch]);

  const filteredAuthors = useMemo(() => {
    const q = normalizeText(authorFilterSearch);
    if (!q) return availableAuthors;
    return availableAuthors.filter((a) => normalizeText(a).includes(q));
  }, [availableAuthors, authorFilterSearch]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterLetter) count++;
    if (filterType) count++;
    if (filterStatus) count++;
    if (filterSiteStatus) count++;
    if (filterTag) count++;
    if (filterGenre) count++;
    if (filterAuthor) count++;
    if (filterFavorites) count++;
    if (filterToday) count++;
    if (filterStalled) count++;
    return count;
  }, [
    filterAuthor,
    filterFavorites,
    filterGenre,
    filterLetter,
    filterSiteStatus,
    filterStalled,
    filterStatus,
    filterTag,
    filterToday,
    filterType,
  ]);

  const clearAllFilters = useCallback(() => {
    setFilterLetter('');
    setFilterType('');
    setFilterStatus('');
    setFilterSiteStatus('');
    setFilterTag('');
    setFilterGenre('');
    setFilterAuthor('');
    setGenreFilterSearch('');
    setAuthorFilterSearch('');
    setFilterFavorites(false);
    setFilterToday(false);
    setFilterStalled(false);
  }, []);

  const filteredReadings = useMemo(() => {
    const q = normalizeSearchText(searchQuery);

    const list = readings.filter((item) => {
      if (q) {
        const altTitlesText = (item.altTitles || []).map((a) => a.title).join(' ');
        const hay = normalizeSearchText(
          `${item.title} ${altTitlesText} ${item.author} ${item.publisher} ${item.genres} ${item.tags}`
        );
        if (!hay.includes(q)) return false;
      }
      if (filterLetter) {
        const normTitle = normalizeText(item.title);
        if (filterLetter === '#') {
          if (!/^[^a-z]/.test(normTitle)) return false;
        } else if (!normTitle.startsWith(filterLetter.toLowerCase())) {
          return false;
        }
      }
      if (filterType && item.type !== filterType) return false;
      if (filterStatus && item.status !== filterStatus) return false;
      if (filterSiteStatus && item.siteStatus !== filterSiteStatus) return false;
      if (filterTag && !parseTags(item.tags).includes(filterTag)) return false;
      if (filterGenre && !parseTags(item.genres).includes(filterGenre)) return false;
      if (
        filterAuthor &&
        (item.author || '').trim().toLowerCase() !== filterAuthor.trim().toLowerCase()
      ) {
        return false;
      }
      if (filterFavorites && !item.isFavorite) return false;
      if (filterToday && !isReleaseToday(item.releaseDay)) return false;
      if (filterStalled && !isStalledReading(item)) return false;
      return true;
    });

    const dir = sortDirection === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortField) {
        case 'title':
          return a.title.localeCompare(b.title) * dir;
        case 'chapter': {
          const ca = parseChapterNum(a.chapter);
          const cb = parseChapterNum(b.chapter);
          const va = Number.isFinite(ca) ? ca : -1;
          const vb = Number.isFinite(cb) ? cb : -1;
          return (va - vb) * dir;
        }
        case 'rating':
          return ((a.rating || 0) - (b.rating || 0)) * dir;
        case 'createdAt':
          return ((a.createdAt || 0) - (b.createdAt || 0)) * dir;
        case 'updatedAt':
        default:
          return ((a.updatedAt || 0) - (b.updatedAt || 0)) * dir;
      }
    });
  }, [
    filterAuthor,
    filterFavorites,
    filterGenre,
    filterLetter,
    filterSiteStatus,
    filterStalled,
    filterStatus,
    filterTag,
    filterToday,
    filterType,
    readings,
    searchQuery,
    sortDirection,
    sortField,
  ]);

  const handleFilterBy = useCallback((kind: FilterKind, value: string) => {
    switch (kind) {
      case 'type':
        setFilterType((prev) => (prev === value ? '' : value));
        break;
      case 'status':
        setFilterStatus((prev) => (prev === value ? '' : value));
        break;
      case 'siteStatus':
        setFilterSiteStatus((prev) => (prev === value ? '' : value));
        break;
      case 'tag':
        setFilterTag((prev) => (prev === value ? '' : value));
        break;
      case 'genre':
        setFilterGenre((prev) => (prev === value ? '' : value));
        break;
      case 'author':
        setFilterAuthor((prev) =>
          prev.trim().toLowerCase() === value.trim().toLowerCase() ? '' : value
        );
        break;
      case 'publisher':
        setSearchQuery(value);
        break;
      case 'today':
        setFilterToday((prev) => !prev);
        break;
      case 'stalled':
        setFilterStalled((prev) => !prev);
        break;
      case 'schedule':
        setScheduleVisible(true);
        break;
    }
  }, []);

  const handleJumpToRelated = useCallback(
    (id: string) => {
      const idx = filteredReadings.findIndex((r) => r.id === id);
      if (idx >= 0) {
        flatListRef.current?.scrollToIndex({ index: idx, animated: true });
        return;
      }
      const target = readings.find((r) => r.id === id);
      if (target) {
        clearAllFilters();
        setSearchQuery(target.title);
      } else {
        showToast('Obra relacionada não encontrada.', 'info');
      }
    },
    [clearAllFilters, filteredReadings, readings, showToast]
  );

  // Bulk selection handlers
  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const handleBulkStatus = useCallback(
    async (newStatus: string) => {
      if (selectedIds.length === 0) return;
      const now = Date.now();
      const idSet = new Set(selectedIds);
      const changed: Reading[] = [];
      const next = readings.map((r) => {
        if (!idSet.has(r.id)) return r;
        const up = { ...r, status: newStatus, updatedAt: now };
        changed.push(up);
        return up;
      });
      await persistReadings(next);
      setSelectedIds([]);
      setSelectMode(false);
      showToast(`${changed.length} item(ns) atualizado(s) para ${newStatus}.`, 'success');
      if (isSupabaseDestination && session && changed.length > 0) {
        upsertBatch(changed as unknown as SupabaseReadingItem[]).catch(() => {});
      } else if (!isSupabaseDestination && changed.length > 0) {
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, persistReadings, readings, selectedIds, session, showToast, triggerFileCloudAutoSync]
  );

  const handleBulkDelete = useCallback(async () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    const doDelete = async () => {
      const now = Date.now();
      const idSet = new Set(selectedIds);
      const removedItems = readings.filter((r) => idSet.has(r.id));
      await persistReadings(readings.filter((r) => !idSet.has(r.id)));
      setSelectedIds([]);
      setSelectMode(false);
      showToast(`${count} leitura(s) excluída(s).`, 'info');
      addSystemNotification('Exclusão em massa', `${count} leitura(s) excluída(s) da biblioteca.`, 'info');
      if (isSupabaseDestination) {
        for (const id of idSet) {
          deleteReading(id).catch(() => {});
        }
      } else {
        const newTombs = removedItems.map((it) => ({ ...it, deletedAt: now, updatedAt: now }));
        readingTombstonesRef.current = [
          ...newTombs,
          ...readingTombstonesRef.current.filter((t) => !idSet.has(t.id)),
        ].slice(0, 500);
        await AsyncStorage.setItem(
          STORAGE_KEYS.CLOUD_READING_TOMBSTONES,
          JSON.stringify(readingTombstonesRef.current)
        );
        triggerFileCloudAutoSync();
      }
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Excluir ${count} leitura(s) selecionada(s)?`)) {
        await doDelete();
      }
      return;
    }

    Alert.alert('Excluir selecionados', `Deseja excluir ${count} leitura(s)?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: doDelete },
    ]);
  }, [addSystemNotification, isSupabaseDestination, persistReadings, readings, selectedIds, showToast, triggerFileCloudAutoSync]);

  // Multi-site search handlers
  const recordSearchTerm = useCallback(
    async (term: string) => {
      const clean = term.trim();
      if (!clean) return;
      const next = [clean, ...searchHistory.filter((h) => h.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        15
      );
      await persistSearchHistory(next);
    },
    [persistSearchHistory, searchHistory]
  );

  const handleOpenEngineSearch = useCallback(
    (engine: SearchEngine, queryOverride?: string) => {
      const q = (queryOverride ?? multiSearchQuery).trim();
      if (!q) {
        showToast('Digite um termo para buscar.', 'info');
        return;
      }
      const url = buildSearchUrl(engine.template, q);
      if (url) {
        recordSearchTerm(q);
        openUrl(url);
      }
    },
    [multiSearchQuery, openUrl, recordSearchTerm, showToast]
  );

  const handleOpenAllEngines = useCallback(() => {
    const q = multiSearchQuery.trim();
    if (!q) {
      showToast('Digite um termo para buscar.', 'info');
      return;
    }
    const enabled = searchEngines.filter((e) => e.enabled);
    if (enabled.length === 0) {
      showToast('Nenhum site habilitado na aba Sites.', 'info');
      return;
    }
    recordSearchTerm(q);
    enabled.forEach((eng) => {
      const url = buildSearchUrl(eng.template, q);
      if (url) openUrl(url);
    });
  }, [multiSearchQuery, openUrl, recordSearchTerm, searchEngines, showToast]);

  // Search Engine CRUD (Tab 3)
  const handleToggleEngine = useCallback(
    async (engine: SearchEngine) => {
      const updated: SearchEngine = {
        ...engine,
        enabled: !engine.enabled,
        updatedAt: Date.now(),
      };
      await persistEngines(searchEngines.map((e) => (e.id === engine.id ? updated : e)));
      if (isSupabaseDestination && session) {
        upsertSearchEngine(updated as unknown as SupabaseSearchEngineItem).catch(() => {});
      } else {
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, persistEngines, searchEngines, session, triggerFileCloudAutoSync]
  );

  const handleAddEngine = useCallback(async () => {
    const name = newEngineName.trim();
    const template = newEngineTemplate.trim();
    if (!name || !template) {
      showToast('Preencha nome e URL de busca do site.', 'error');
      return;
    }
    const engine: SearchEngine = {
      id: generateId('eng'),
      name,
      host: extractHost(template),
      template,
      enabled: true,
      updatedAt: Date.now(),
    };
    await persistEngines([engine, ...searchEngines]);
    setNewEngineName('');
    setNewEngineTemplate('');
    showToast(`Site "${name}" adicionado!`, 'success');
    if (isSupabaseDestination && session) {
      upsertSearchEngine(engine as unknown as SupabaseSearchEngineItem).catch(() => {});
    } else {
      triggerFileCloudAutoSync();
    }
  }, [isSupabaseDestination, newEngineName, newEngineTemplate, persistEngines, searchEngines, session, showToast, triggerFileCloudAutoSync]);

  const handleDeleteEngine = useCallback(
    async (engine: SearchEngine) => {
      await persistEngines(searchEngines.filter((e) => e.id !== engine.id));
      showToast(`Site "${engine.name}" removido.`, 'info');
      if (isSupabaseDestination) {
        deleteSearchEngine(engine.id).catch(() => {});
      } else {
        triggerFileCloudAutoSync();
      }
    },
    [isSupabaseDestination, persistEngines, searchEngines, showToast, triggerFileCloudAutoSync]
  );

  const unreadNotifsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const enabledEngines = useMemo(() => searchEngines.filter((e) => e.enabled), [searchEngines]);

  const isAnyCloudConnected = isSupabaseDestination ? Boolean(session) : cloudConnected;

  const syncDotColor = syncing
    ? colors.warning
    : isAnyCloudConnected
      ? colors.success
      : colors.textMuted;

  const tabs: Array<{ key: ActiveTab; label: string; icon: AppIconName }> = [
    { key: 'list', label: 'Minha Lista', icon: 'book' },
    { key: 'search', label: 'Buscar', icon: 'search' },
    { key: 'sites', label: 'Sites', icon: 'link' },
  ];

  const renderTabBar = (inline = false) => {
    return (
      <View
        style={[
          inline ? styles.tabBarInline : styles.tabBar,
          !inline && (isWide ? styles.tabBarTop : styles.tabBarBottom),
          {
            backgroundColor: inline ? colors.surfaceAlt : colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              accessibilityLabel={tab.label}
              style={[
                inline ? styles.tabItemInline : styles.tabItem,
                active && {
                  borderColor: inline ? colors.border : colors.accent,
                  backgroundColor: inline ? colors.surface : colors.surfaceAlt,
                },
              ]}
            >
              <AppIcon
                name={tab.icon}
                size={15}
                color={active ? colors.accent : colors.textMuted}
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: active ? colors.accent : colors.textMuted },
                  active && styles.tabLabelActive,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderHeaderActionIcons = () => (
    <View style={styles.headerActions}>
      <TouchableOpacity
        onPress={() => setNotificationsVisible(true)}
        accessibilityLabel="Notificações"
        style={[
          styles.iconBtn,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <AppIcon name="bell" size={16} color={colors.text} />
        {unreadNotifsCount > 0 && (
          <View style={[styles.badge, { backgroundColor: colors.danger }]}>
            <Text style={styles.badgeText}>
              {unreadNotifsCount > 99 ? '99+' : unreadNotifsCount}
            </Text>
          </View>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        onPress={handleToggleThemeMode}
        accessibilityLabel="Alternar tema claro/escuro"
        style={[
          styles.iconBtn,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <AppIcon name={themeMode === 'dark' ? 'sun' : 'moon'} size={16} color={colors.text} />
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => setSettingsVisible(true)}
        accessibilityLabel="Configurações"
        style={[
          styles.iconBtn,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <AppIcon name="settings" size={16} color={colors.text} />
      </TouchableOpacity>
    </View>
  );

  const renderSyncButtons = () => (
    <View style={styles.syncActions}>
      {isSupabaseDestination ? (
        session ? (
          <>
            <TouchableOpacity
              onPress={() => runSync(readings, notifications, searchEngines, false)}
              disabled={syncing}
              accessibilityLabel="Sincronizar com a nuvem"
              style={[
                styles.syncActionBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {syncing ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Text style={[styles.syncActionText, { color: colors.text }]}>↻ Sync</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleSignOut}
              accessibilityLabel="Sair da conta"
              style={[
                styles.syncActionBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.syncActionText, { color: colors.textMuted }]}>Sair</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            disabled={authLoading || cloudConnecting}
            onPress={() => setCloudLoginVisible(true)}
            accessibilityLabel="Entrar e sincronizar"
            style={[
              styles.syncActionBtn,
              {
                backgroundColor: colors.accent,
                borderColor: colors.accent,
                opacity: authLoading || cloudConnecting ? 0.6 : 1,
              },
            ]}
          >
            <Text style={[styles.syncActionText, { color: colors.accentText }]}>
              {authLoading || cloudConnecting ? 'Entrando...' : 'Entrar'}
            </Text>
          </TouchableOpacity>
        )
      ) : cloudConnected ? (
        <>
          <TouchableOpacity
            onPress={() => runSync(readings, notifications, searchEngines, false)}
            disabled={syncing}
            accessibilityLabel={`Sincronizar com ${PROVIDER_LABELS[activeCloudDestination]}`}
            style={[
              styles.syncActionBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {syncing ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Text style={[styles.syncActionText, { color: colors.text }]}>↻ Sync</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSettingsVisible(true)}
            accessibilityLabel="Configurar nuvem"
            style={[
              styles.syncActionBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.syncActionText, { color: colors.textMuted }]}>Nuvem</Text>
          </TouchableOpacity>
        </>
      ) : (
        <TouchableOpacity
          disabled={authLoading || cloudConnecting}
          onPress={() => setCloudLoginVisible(true)}
          accessibilityLabel="Entrar e sincronizar"
          style={[
            styles.syncActionBtn,
            {
              backgroundColor: colors.accent,
              borderColor: colors.accent,
              opacity: authLoading || cloudConnecting ? 0.6 : 1,
            },
          ]}
        >
          <Text style={[styles.syncActionText, { color: colors.accentText }]}>
            {authLoading || cloudConnecting ? 'Entrando...' : 'Entrar'}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const activeCloudAccountEmail = useMemo(() => {
    if (!cloudConfig || activeCloudDestination === 'supabase') return '';
    if (activeCloudDestination === 'webdav') {
      const w = cloudConfig.providers.webdav;
      return w?.connected ? w.username || '' : '';
    }
    const t = cloudConfig.providers[activeCloudDestination]?.token;
    return t?.accessToken ? t.accountEmail || t.accountName || '' : '';
  }, [cloudConfig, activeCloudDestination]);

  const syncStatusLabel = syncing
    ? 'Sincronizando...'
    : isSupabaseDestination
      ? session
        ? session.user?.email || 'Conectado'
        : 'Modo local'
      : cloudConnected
        ? activeCloudAccountEmail
          ? `${PROVIDER_LABELS[activeCloudDestination]} • ${activeCloudAccountEmail}`
          : `${PROVIDER_LABELS[activeCloudDestination]} conectado`
        : `${PROVIDER_LABELS[activeCloudDestination]} (local)`;

  const activeTabInfo = tabs.find((t) => t.key === activeTab) || tabs[0];

  const renderSidebar = () => (
    <View
      style={[
        styles.sidebar,
        { backgroundColor: colors.surface, borderRightColor: colors.border },
      ]}
    >
      <View style={styles.sidebarTop}>
        <View style={styles.brandRow}>
          <Image source={require('./assets/icon.png')} style={styles.sidebarBrandIcon} />
          <View style={styles.brandCol}>
            <Text style={[styles.brandTitle, { color: colors.text }]}>ChapTrack</Text>
            <Text style={[styles.brandSub, { color: colors.textMuted }]}>
              {readings.length} {readings.length === 1 ? 'obra' : 'obras'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => {
            setEditingReading(null);
            setFormModalVisible(true);
          }}
          accessibilityLabel="+ Nova leitura"
          style={[styles.sidebarNewBtn, { backgroundColor: colors.accent }]}
        >
          <Text style={[styles.sidebarNewBtnText, { color: colors.accentText }]}>+ Nova Leitura</Text>
        </TouchableOpacity>

        <View style={styles.sidebarNav}>
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                accessibilityLabel={tab.label}
                style={[
                  styles.sidebarNavItem,
                  active && {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: colors.border,
                  },
                ]}
              >
                <AppIcon
                  name={tab.icon}
                  size={15}
                  color={active ? colors.accent : colors.textMuted}
                />
                <Text
                  style={[
                    styles.sidebarNavLabel,
                    { color: active ? colors.accent : colors.textMuted },
                    active && styles.tabLabelActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.sidebarDivider, { backgroundColor: colors.border }]} />

        <View style={styles.sidebarNav}>
          <Text style={[styles.sidebarSectionLabel, { color: colors.textMuted }]}>Acesso rápido</Text>
          <TouchableOpacity
            onPress={() => setScheduleVisible(true)}
            accessibilityLabel="Abrir agenda semanal"
            style={styles.sidebarNavItem}
          >
            <AppIcon name="calendar" size={15} color={colors.textMuted} />
            <Text style={[styles.sidebarNavLabel, { color: colors.text }]}>Agenda</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setStatsVisible(true)}
            accessibilityLabel="Ver estatísticas"
            style={styles.sidebarNavItem}
          >
            <AppIcon name="chart" size={15} color={colors.textMuted} />
            <Text style={[styles.sidebarNavLabel, { color: colors.text }]}>Estatísticas</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleCheckUpdates}
            disabled={checkingUpdates}
            accessibilityLabel="Verificar novos capítulos"
            style={[styles.sidebarNavItem, checkingUpdates && { opacity: 0.6 }]}
          >
            {checkingUpdates ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <AppIcon name="refresh" size={15} color={colors.textMuted} />
            )}
            <Text style={[styles.sidebarNavLabel, { color: colors.text }]}>
              {checkingUpdates ? 'Verificando...' : 'Verificar novos'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleRefreshAllCovers}
            disabled={refreshingCovers}
            accessibilityLabel="Atualizar todas as capas"
            style={[styles.sidebarNavItem, refreshingCovers && { opacity: 0.6 }]}
          >
            {refreshingCovers ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <AppIcon name="refresh" size={15} color={colors.textMuted} />
            )}
            <Text style={[styles.sidebarNavLabel, { color: colors.text }]}>
              {refreshingCovers ? 'Atualizando capas...' : 'Atualizar capas'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View
        style={[
          styles.sidebarAccountCard,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <View style={styles.syncInfo}>
          <View style={[styles.syncDot, { backgroundColor: syncDotColor }]} />
          <Text style={[styles.syncText, { color: colors.textMuted }]} numberOfLines={1}>
            {syncStatusLabel}
          </Text>
        </View>
        {renderSyncButtons()}
      </View>
    </View>
  );

  const renderChipGroup = (children: React.ReactNode) =>
    isWide ? (
      <View style={styles.chipWrapRow}>{children}</View>
    ) : (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
        {children}
      </ScrollView>
    );

  const mainContent = (
    <View style={styles.content}>
          {activeTab === 'list' && (
            <View style={styles.tabPane}>
              {/* Top Controls: Quick Actions + Search + Attached Persiana Filter Drawer + Letter Filter Bar */}
              <View style={styles.listToolbar}>
                {/* Separate Quick Action Bar ABOVE the search/filter accordion */}
                <View style={styles.quickActionsBar}>
                  {!isWide && (
                    <>
                      <TouchableOpacity
                        onPress={() => setScheduleVisible(true)}
                        accessibilityLabel="Abrir agenda semanal"
                        style={[
                          styles.quickActionBtn,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        <AppIcon name="calendar" size={13} color={colors.text} />
                        <Text style={[styles.chipText, { color: colors.text }]}>Agenda</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={handleCheckUpdates}
                        disabled={checkingUpdates}
                        accessibilityLabel="Verificar novos capítulos"
                        style={[
                          styles.quickActionBtn,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        {checkingUpdates ? (
                          <ActivityIndicator size="small" color={colors.accent} />
                        ) : (
                          <AppIcon name="refresh" size={13} color={colors.text} />
                        )}
                        <Text style={[styles.chipText, { color: colors.text }]}>
                          {checkingUpdates ? 'Verificando...' : 'Verificar novos'}
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}

                  <TouchableOpacity
                    onPress={() => {
                      setSelectMode((v) => !v);
                      setSelectedIds([]);
                    }}
                    accessibilityLabel="Selecionar várias obras"
                    style={[
                      styles.quickActionBtn,
                      {
                        backgroundColor: selectMode ? colors.accent : colors.surface,
                        borderColor: selectMode ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <AppIcon
                      name="check"
                      size={13}
                      color={selectMode ? colors.accentText : colors.text}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        { color: selectMode ? colors.accentText : colors.text },
                      ]}
                    >
                      Selecionar
                    </Text>
                  </TouchableOpacity>

                  {!isWide && (
                    <TouchableOpacity
                      onPress={() => setStatsVisible(true)}
                      accessibilityLabel="Ver estatísticas"
                      style={[
                        styles.quickActionBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <AppIcon name="chart" size={13} color={colors.text} />
                      <Text style={[styles.chipText, { color: colors.text }]}>Resumo</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.searchDrawerWrap}>
                  <View style={styles.searchBoxWrap}>
                    <TextInput
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      placeholder="Buscar título, autor, gênero..."
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.searchInput,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                    {searchQuery.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setSearchQuery('')}
                        accessibilityLabel="Limpar busca"
                        style={styles.clearSearchBtn}
                      >
                        <AppIcon name="close" size={14} color={colors.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Collapsible Filter Drawer inside the persiana (smooth animated transition) */}
                  <Animated.View
                    pointerEvents={filterDrawerOpen ? 'auto' : 'none'}
                    style={{
                      overflow: 'hidden',
                      opacity: filterAnim,
                      maxHeight: filterAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, Math.max(240, filterContentHeight + 16)],
                      }),
                    }}
                  >
                    <View
                      onLayout={(e) => {
                        const h = Math.ceil(e.nativeEvent.layout.height);
                        if (h > 40 && Math.abs(h - filterContentHeight) > 1) {
                          setFilterContentHeight(h);
                        }
                      }}
                      style={[
                        styles.filterDrawer,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      {/* Quick Filter Pills */}
                      {renderChipGroup(
                        <>
                          <TouchableOpacity
                            onPress={() => setFilterFavorites((v) => !v)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: filterFavorites ? colors.accent : colors.surfaceAlt,
                                borderColor: filterFavorites ? colors.accent : colors.border,
                              },
                            ]}
                          >
                            <AppIcon
                              name="star"
                              size={13}
                              color={filterFavorites ? colors.accentText : colors.text}
                            />
                            <Text
                              style={[
                                styles.chipText,
                                { color: filterFavorites ? colors.accentText : colors.text },
                              ]}
                            >
                              Favoritos
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            onPress={() => setFilterToday((v) => !v)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: filterToday ? colors.accent : colors.surfaceAlt,
                                borderColor: filterToday ? colors.accent : colors.border,
                              },
                            ]}
                          >
                            <AppIcon
                              name="calendar"
                              size={13}
                              color={filterToday ? colors.accentText : colors.text}
                            />
                            <Text
                              style={[
                                styles.chipText,
                                { color: filterToday ? colors.accentText : colors.text },
                              ]}
                            >
                              Hoje
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            onPress={() => setFilterStalled((v) => !v)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: filterStalled ? colors.accent : colors.surfaceAlt,
                                borderColor: filterStalled ? colors.accent : colors.border,
                              },
                            ]}
                          >
                            <AppIcon
                              name="clock"
                              size={13}
                              color={filterStalled ? colors.accentText : colors.text}
                            />
                            <Text
                              style={[
                                styles.chipText,
                                { color: filterStalled ? colors.accentText : colors.text },
                              ]}
                            >
                              Paradas
                            </Text>
                          </TouchableOpacity>
                        </>
                      )}

                      {/* Type Filter */}
                      <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Tipo</Text>
                      {renderChipGroup(
                        READING_TYPES.map((t) => {
                          const active = filterType === t;
                          return (
                            <TouchableOpacity
                              key={t}
                              onPress={() => setFilterType(active ? '' : t)}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: active ? colors.accent : colors.surfaceAlt,
                                  borderColor: active ? colors.accent : colors.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.chipText,
                                  { color: active ? colors.accentText : colors.text },
                                ]}
                              >
                                {t}
                              </Text>
                            </TouchableOpacity>
                          );
                        })
                      )}

                      {/* Status Filter */}
                      <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Status</Text>
                      {renderChipGroup(
                        READING_STATUSES.map((st) => {
                          const active = filterStatus === st;
                          return (
                            <TouchableOpacity
                              key={st}
                              onPress={() => setFilterStatus(active ? '' : st)}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: active ? colors.accent : colors.surfaceAlt,
                                  borderColor: active ? colors.accent : colors.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.chipText,
                                  { color: active ? colors.accentText : colors.text },
                                ]}
                              >
                                {st}
                              </Text>
                            </TouchableOpacity>
                          );
                        })
                      )}

                      {/* Site Status Filter */}
                      <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Status no site</Text>
                      {renderChipGroup(
                        SITE_STATUSES.map((sst) => {
                          const active = filterSiteStatus === sst;
                          return (
                            <TouchableOpacity
                              key={sst}
                              onPress={() => setFilterSiteStatus(active ? '' : sst)}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: active ? colors.accent : colors.surfaceAlt,
                                  borderColor: active ? colors.accent : colors.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.chipText,
                                  { color: active ? colors.accentText : colors.text },
                                ]}
                              >
                                {sst}
                              </Text>
                            </TouchableOpacity>
                          );
                        })
                      )}

                      {/* Tag Filter */}
                      {availableTags.length > 0 && (
                        <>
                          <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Tags</Text>
                          {renderChipGroup(
                            availableTags.map((tag) => {
                              const active = filterTag === tag;
                              return (
                                <TouchableOpacity
                                  key={tag}
                                  onPress={() => setFilterTag(active ? '' : tag)}
                                  style={[
                                    styles.chip,
                                    {
                                      backgroundColor: active ? colors.accent : colors.surfaceAlt,
                                      borderColor: active ? colors.accent : colors.border,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.chipText,
                                      { color: active ? colors.accentText : colors.text },
                                    ]}
                                  >
                                    #{tag}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })
                          )}
                        </>
                      )}

                      {/* Genre Filter */}
                      {availableGenres.length > 0 && (
                        <>
                          <View style={styles.drawerHeaderRow}>
                            <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Gêneros</Text>
                            <TextInput
                              value={genreFilterSearch}
                              onChangeText={setGenreFilterSearch}
                              placeholder="Filtrar gênero..."
                              placeholderTextColor={colors.textMuted}
                              style={[
                                styles.drawerSearchInput,
                                {
                                  backgroundColor: colors.surfaceAlt,
                                  borderColor: colors.border,
                                  color: colors.text,
                                },
                              ]}
                            />
                          </View>
                          {renderChipGroup(
                            filteredGenres.map((genre) => {
                              const active = filterGenre === genre;
                              return (
                                <TouchableOpacity
                                  key={genre}
                                  onPress={() => setFilterGenre(active ? '' : genre)}
                                  style={[
                                    styles.chip,
                                    {
                                      backgroundColor: active ? colors.accent : colors.surfaceAlt,
                                      borderColor: active ? colors.accent : colors.border,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.chipText,
                                      { color: active ? colors.accentText : colors.text },
                                    ]}
                                  >
                                    {genre}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })
                          )}
                        </>
                      )}

                      {/* Author Filter */}
                      {availableAuthors.length > 0 && (
                        <>
                          <View style={styles.drawerHeaderRow}>
                            <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Autor</Text>
                            <TextInput
                              value={authorFilterSearch}
                              onChangeText={setAuthorFilterSearch}
                              placeholder="Filtrar autor..."
                              placeholderTextColor={colors.textMuted}
                              style={[
                                styles.drawerSearchInput,
                                {
                                  backgroundColor: colors.surfaceAlt,
                                  borderColor: colors.border,
                                  color: colors.text,
                                },
                              ]}
                            />
                          </View>
                          {renderChipGroup(
                            filteredAuthors.map((author) => {
                              const active =
                                filterAuthor.trim().toLowerCase() === author.trim().toLowerCase();
                              return (
                                <TouchableOpacity
                                  key={author}
                                  onPress={() => setFilterAuthor(active ? '' : author)}
                                  style={[
                                    styles.chip,
                                    {
                                      backgroundColor: active ? colors.accent : colors.surfaceAlt,
                                      borderColor: active ? colors.accent : colors.border,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.chipText,
                                      { color: active ? colors.accentText : colors.text },
                                    ]}
                                  >
                                    {author}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })
                          )}
                        </>
                      )}

                      {/* Sort + Direction */}
                      <View style={styles.sortRow}>
                        <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Ordenar</Text>
                        <TouchableOpacity
                          onPress={() => setSortDirection((d) => (d === 'desc' ? 'asc' : 'desc'))}
                          accessibilityLabel={sortDirection === 'desc' ? 'Ordem decrescente' : 'Ordem crescente'}
                          style={[
                            styles.chip,
                            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                          ]}
                        >
                          <Text style={[styles.chipText, { color: colors.text }]}>
                            {sortDirection === 'desc' ? '↓ Desc' : '↑ Asc'}
                          </Text>
                        </TouchableOpacity>
                        {activeFilterCount > 0 && (
                          <TouchableOpacity
                            onPress={clearAllFilters}
                            accessibilityLabel="Limpar todos os filtros"
                            style={[
                              styles.chip,
                              { backgroundColor: colors.surfaceAlt, borderColor: colors.danger },
                            ]}
                          >
                            <Text style={[styles.chipText, { color: colors.danger }]}>Limpar filtros</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      {renderChipGroup(
                        (
                          [
                            ['updatedAt', 'Recentes'],
                            ['title', 'Título'],
                            ['chapter', 'Capítulo'],
                            ['rating', 'Nota'],
                            ['createdAt', 'Criação'],
                          ] as Array<[SortField, string]>
                        ).map(([field, label]) => {
                          const active = sortField === field;
                          return (
                            <TouchableOpacity
                              key={field}
                              onPress={() => setSortField(field)}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: active ? colors.accent : colors.surfaceAlt,
                                  borderColor: active ? colors.accent : colors.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.chipText,
                                  { color: active ? colors.accentText : colors.text },
                                ]}
                              >
                                {label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </View>
                  </Animated.View>

                {/* Attached bottom filter handle (persiana) */}
                <TouchableOpacity
                  onPress={() => setFilterDrawerOpen((v) => !v)}
                  accessibilityLabel="Abrir ou fechar filtros"
                  style={[
                    styles.filterToggleBar,
                    {
                      backgroundColor: filterDrawerOpen ? colors.surface : colors.surfaceAlt,
                      borderColor: filterDrawerOpen ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <AppIcon
                    name="funnel"
                    size={12}
                    color={filterDrawerOpen || activeFilterCount > 0 ? colors.accent : colors.textMuted}
                  />
                  <AppIcon
                    name={filterDrawerOpen ? 'chevronUp' : 'chevronDown'}
                    size={13}
                    color={filterDrawerOpen ? colors.text : colors.textMuted}
                  />
                  {activeFilterCount > 0 && (
                    <View style={[styles.filterBadge, { backgroundColor: colors.accent }]}>
                      <Text style={[styles.filterBadgeText, { color: colors.accentText }]}>
                        {activeFilterCount}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>

              {/* Always-visible Letter Filter Bar right below the filter accordion */}
              {isWide ? (
                <View style={styles.letterBarWrap}>
                  {LETTER_FILTERS.map((letter) => {
                    const active = filterLetter === letter;
                    return (
                      <TouchableOpacity
                        key={letter || 'ALL'}
                        onPress={() => setFilterLetter(active && letter !== '' ? '' : letter)}
                        style={[
                          styles.letterChip,
                          {
                            backgroundColor: active ? colors.accent : colors.surface,
                            borderColor: active ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.letterChipText,
                            { color: active ? colors.accentText : colors.text },
                          ]}
                        >
                          {letter === '' ? 'Todos' : letter}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.letterBarMobileWrap}>
                  <ScrollView
                    ref={letterScrollRef}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    onScroll={(e) => {
                      letterScrollXRef.current = e.nativeEvent.contentOffset.x;
                    }}
                    scrollEventThrottle={16}
                    contentContainerStyle={styles.letterScrollContent}
                    style={styles.letterScrollView}
                  >
                    {LETTER_FILTERS.map((letter) => {
                      const active = filterLetter === letter;
                      return (
                        <TouchableOpacity
                          key={letter || 'ALL'}
                          onPress={() => setFilterLetter(active && letter !== '' ? '' : letter)}
                          style={[
                            styles.letterChip,
                            {
                              backgroundColor: active ? colors.accent : colors.surface,
                              borderColor: active ? colors.accent : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.letterChipText,
                              { color: active ? colors.accentText : colors.text },
                            ]}
                          >
                            {letter === '' ? 'Todos' : letter}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                  <TouchableOpacity
                    onPress={() => {
                      letterScrollRef.current?.scrollTo({
                        x: letterScrollXRef.current + 140,
                        animated: true,
                      });
                    }}
                    accessibilityLabel="Rolar letras para a direita"
                    style={[
                      styles.letterScrollNextBtn,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <AppIcon name="chevronRight" size={14} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              )}

                {/* Bulk Selection Bar */}
                {selectMode && (
                  <View
                    style={[
                      styles.bulkBar,
                      { backgroundColor: colors.surface, borderColor: colors.accent },
                    ]}
                  >
                    <Text style={[styles.bulkCount, { color: colors.text }]}>
                      {selectedIds.length} selecionado(s)
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bulkActions}>
                      {READING_STATUSES.map((st) => (
                        <TouchableOpacity
                          key={st}
                          onPress={() => handleBulkStatus(st)}
                          disabled={selectedIds.length === 0}
                          style={[
                            styles.chip,
                            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                          ]}
                        >
                          <Text style={[styles.chipText, { color: colors.text }]}>
                            Mudar status: {st}
                          </Text>
                        </TouchableOpacity>
                      ))}
                      <TouchableOpacity
                        onPress={handleBulkDelete}
                        disabled={selectedIds.length === 0}
                        style={[
                          styles.chip,
                          { backgroundColor: colors.danger, borderColor: colors.danger },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: '#fff' }]}>Excluir</Text>
                      </TouchableOpacity>
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* Readings List */}
              <FlatList
                key={`grid-${layoutPreset}-${numCols}`}
                ref={flatListRef}
                data={filteredReadings}
                numColumns={numCols}
                columnWrapperStyle={numCols > 1 ? { gap: 10 } : undefined}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                onScroll={(e) => setShowScrollTop(e.nativeEvent.contentOffset.y > 260)}
                scrollEventThrottle={16}
                initialNumToRender={12}
                maxToRenderPerBatch={12}
                windowSize={7}
                removeClippedSubviews={Platform.OS !== 'web'}
                renderItem={({ item }) => (
                  <ReadingCard
                    item={item}
                    colors={colors}
                    allReadings={readings}
                    layoutPreset={layoutPreset}
                    numCols={numCols}
                    isWide={isWide}
                    selectMode={selectMode}
                    selected={selectedIds.includes(item.id)}
                    coverRetryNonce={coverRetryNonces[item.id] || 0}
                    onToggleSelect={handleToggleSelect}
                    onOpenUrl={openUrl}
                    onPlusOne={handlePlusOne}
                    onToggleFavorite={handleToggleFavorite}
                    onOpenHistory={handleOpenHistory}
                    onEdit={handleOpenEdit}
                    onDelete={handleDeleteReading}
                    onFilterBy={handleFilterBy}
                    onJumpToRelated={handleJumpToRelated}
                    onRecoverCover={handleOpenCoverRecovery}
                    siteRules={siteRules as Record<string, SiteRuleInput>}
                  />
                )}
                ListEmptyComponent={
                  <View style={styles.emptyWrap}>
                    <Text style={[styles.emptyTitle, { color: colors.text }]}>
                      Nenhuma leitura encontrada
                    </Text>
                    <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                      Toque em &quot;+ Nova&quot; para adicionar um mangá, manhwa, comic ou novel.
                    </Text>
                  </View>
                }
              />
            </View>
          )}

          {activeTab === 'search' && (
            <ScrollView style={styles.tabPane} contentContainerStyle={styles.scrollTabContent}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Busca Multi-Site
              </Text>
              <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
                Pesquise em seus sites favoritos de uma só vez.
              </Text>

              <View style={styles.searchRow}>
                <TextInput
                  value={multiSearchQuery}
                  onChangeText={setMultiSearchQuery}
                  onSubmitEditing={handleOpenAllEngines}
                  placeholder="Nome da obra..."
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.searchInput,
                    styles.multiSearchInput,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <TouchableOpacity
                  onPress={handleOpenAllEngines}
                  style={[styles.newBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={[styles.newBtnText, { color: colors.accentText }]}>Abrir todos</Text>
                </TouchableOpacity>
              </View>

              {searchHistory.length > 0 && (
                <View style={styles.historyBlock}>
                  <View style={styles.historyHeader}>
                    <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>
                      Histórico de buscas
                    </Text>
                    <TouchableOpacity onPress={() => persistSearchHistory([])}>
                      <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>
                        Limpar
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.historyWrap}>
                    {searchHistory.map((term) => (
                      <TouchableOpacity
                        key={term}
                        onPress={() => setMultiSearchQuery(term)}
                        style={[
                          styles.chip,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: colors.text }]}>{term}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              <Text style={[styles.drawerLabel, { color: colors.textMuted, marginTop: 12 }]}>
                Sites habilitados ({enabledEngines.length})
              </Text>
              {enabledEngines.length === 0 ? (
                <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
                  Habilite pelo menos um site na aba Sites.
                </Text>
              ) : (
                enabledEngines.map((eng) => (
                  <TouchableOpacity
                    key={eng.id}
                    onPress={() => handleOpenEngineSearch(eng)}
                    style={[
                      styles.engineCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.engineInfo}>
                      <Text style={[styles.engineName, { color: colors.text }]}>{eng.name}</Text>
                      <Text style={[styles.engineHost, { color: colors.textMuted }]} numberOfLines={1}>
                        {eng.host || eng.template}
                      </Text>
                    </View>
                    <Text style={[styles.engineAction, { color: colors.accent }]}>Buscar ↗</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          )}

          {activeTab === 'sites' && (
            <ScrollView style={styles.tabPane} contentContainerStyle={styles.scrollTabContent}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Sites de Busca
              </Text>
              <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
                Ative, desative ou adicione sites personalizados usando %termo-da-busca% na URL.
              </Text>

              {/* Add Custom Engine */}
              <View
                style={[
                  styles.addEngineBox,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <TextInput
                  value={newEngineName}
                  onChangeText={setNewEngineName}
                  placeholder="Nome do site (ex: MangaLivre)"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.inputField,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <TextInput
                  value={newEngineTemplate}
                  onChangeText={setNewEngineTemplate}
                  placeholder="URL com %termo-da-busca%"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={[
                    styles.inputField,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <TouchableOpacity
                  onPress={handleAddEngine}
                  style={[styles.addEngineBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={[styles.newBtnText, { color: colors.accentText }]}>
                    + Adicionar site
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Engines List */}
              {searchEngines.map((eng) => (
                <View
                  key={eng.id}
                  style={[
                    styles.engineCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.engineInfo}>
                    <Text style={[styles.engineName, { color: colors.text }]}>{eng.name}</Text>
                    <Text style={[styles.engineHost, { color: colors.textMuted }]} numberOfLines={1}>
                      {eng.template}
                    </Text>
                  </View>

                  <View style={styles.engineControls}>
                    <Switch
                      value={eng.enabled}
                      onValueChange={() => handleToggleEngine(eng)}
                      trackColor={{ false: colors.border, true: colors.accent }}
                    />
                    <TouchableOpacity
                      onPress={() => handleDeleteEngine(eng)}
                      style={[styles.deleteEngineBtn, { borderColor: colors.border }]}
                    >
                      <Text style={{ color: colors.danger, fontSize: 13 }}>🗑</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>
          )}
    </View>
  );

  return (
    <SafeAreaProvider>
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[
          styles.safeArea,
          {
            backgroundColor: colors.bg,
          },
        ]}
      >
        <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />

      {isDesktopSidebar ? (
        <View style={styles.desktopShell}>
          {renderSidebar()}
          <View style={styles.desktopMain}>
            <View
              style={[
                styles.desktopTopBar,
                { backgroundColor: colors.surface, borderBottomColor: colors.border },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <AppIcon name={activeTabInfo.icon} size={17} color={colors.accent} />
                <Text style={[styles.desktopTopBarTitle, { color: colors.text }]}>
                  {activeTabInfo.label}
                </Text>
              </View>
              {renderHeaderActionIcons()}
            </View>
            {mainContent}
          </View>
        </View>
      ) : (
        <View style={[styles.shell, isWide && styles.shellWide]}>
          {/* Header */}
          <View
            style={[
              styles.header,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}
          >
            <View style={styles.brandRow}>
              <Image source={require('./assets/icon.png')} style={styles.brandIcon} />
              <View style={styles.brandCol}>
                <Text style={[styles.brandTitle, { color: colors.text }]}>ChapTrack</Text>
                <Text style={[styles.brandSub, { color: colors.textMuted }]}>
                  {readings.length} {readings.length === 1 ? 'obra' : 'obras'}
                </Text>
              </View>
            </View>

            {isWide && renderTabBar(true)}

            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={() => {
                  setEditingReading(null);
                  setFormModalVisible(true);
                }}
                accessibilityLabel="+ Nova leitura"
                style={[styles.newBtnHeader, { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.newBtnText, { color: colors.accentText }]}>+ Nova</Text>
              </TouchableOpacity>
              {renderHeaderActionIcons()}
              <TouchableOpacity
                onPress={() => setMobileMenuOpen((v) => !v)}
                accessibilityLabel="Abrir menu"
                style={[
                  styles.iconBtn,
                  {
                    backgroundColor: mobileMenuOpen ? colors.accent : colors.surfaceAlt,
                    borderColor: mobileMenuOpen ? colors.accent : colors.border,
                  },
                ]}
              >
                <AppIcon
                  name="bars3"
                  size={16}
                  color={mobileMenuOpen ? colors.accentText : colors.text}
                />
              </TouchableOpacity>
            </View>
          </View>

          {mobileMenuOpen && (
            <View
              style={[
                styles.mobileMenuDropdown,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <TouchableOpacity
                onPress={() => {
                  setMobileMenuOpen(false);
                  handleRefreshAllCovers();
                }}
                disabled={refreshingCovers}
                accessibilityLabel="Atualizar todas as capas"
                style={[styles.mobileMenuItem, refreshingCovers && { opacity: 0.6 }]}
              >
                {refreshingCovers ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <AppIcon name="refresh" size={15} color={colors.text} />
                )}
                <Text style={[styles.mobileMenuItemText, { color: colors.text }]}>
                  {refreshingCovers ? 'Atualizando capas...' : 'Atualizar capas'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMobileMenuOpen(false);
                  handleCheckUpdates();
                }}
                disabled={checkingUpdates}
                accessibilityLabel="Verificar novos capítulos"
                style={[styles.mobileMenuItem, checkingUpdates && { opacity: 0.6 }]}
              >
                <AppIcon name="sparkles" size={15} color={colors.text} />
                <Text style={[styles.mobileMenuItemText, { color: colors.text }]}>
                  {checkingUpdates ? 'Verificando...' : 'Verificar novos'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMobileMenuOpen(false);
                  setScheduleVisible(true);
                }}
                accessibilityLabel="Abrir agenda semanal"
                style={styles.mobileMenuItem}
              >
                <AppIcon name="calendar" size={15} color={colors.text} />
                <Text style={[styles.mobileMenuItemText, { color: colors.text }]}>Agenda</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMobileMenuOpen(false);
                  setStatsVisible(true);
                }}
                accessibilityLabel="Ver estatísticas"
                style={styles.mobileMenuItem}
              >
                <AppIcon name="chart" size={15} color={colors.text} />
                <Text style={[styles.mobileMenuItemText, { color: colors.text }]}>Estatísticas</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Compact Sync Strip */}
          <View
            style={[
              styles.syncBar,
              { backgroundColor: colors.bg, borderBottomColor: colors.border },
            ]}
          >
            <View style={styles.syncInfo}>
              <View style={[styles.syncDot, { backgroundColor: syncDotColor }]} />
              <Text style={[styles.syncText, { color: colors.textMuted }]} numberOfLines={1}>
                {syncStatusLabel}
              </Text>
            </View>
            {renderSyncButtons()}
          </View>

          {mainContent}

          {!isWide && renderTabBar()}
        </View>
      )}

      {activeTab === 'list' && showScrollTop && (
        <TouchableOpacity
          onPress={() => flatListRef.current?.scrollToOffset({ offset: 0, animated: true })}
          activeOpacity={0.85}
          accessibilityLabel="Voltar ao topo"
          style={[
            styles.scrollTopBtn,
            !isWide && styles.scrollTopBtnMobile,
            { backgroundColor: colors.accent },
          ]}
        >
          <AppIcon name="arrowUp" size={18} color={colors.accentText} />
        </TouchableOpacity>
      )}

      {/* Toast Feedback Banner */}
      {toast && (
        <View
          style={[
            styles.toast,
            !isWide && styles.toastMobile,
            {
              backgroundColor:
                toast.tone === 'error'
                  ? colors.danger
                  : toast.tone === 'success'
                    ? colors.success
                    : colors.surfaceAlt,
              borderColor: colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.toastText,
              { color: toast.tone === 'info' ? colors.text : '#ffffff' },
            ]}
          >
            {toast.message}
          </Text>
        </View>
      )}

      {/* Modals */}
      <ReadingFormModal
        visible={formModalVisible}
        onClose={() => {
          setFormModalVisible(false);
          setEditingReading(null);
        }}
        onSave={handleSaveReading}
        editing={editingReading}
        allReadings={readings}
        colors={colors}
        isWide={isWide}
      />

      <CoverRecoveryModal
        visible={Boolean(recoveringReading)}
        item={recoveringReading}
        colors={colors}
        onClose={() => setRecoveringReading(null)}
        onRetryReload={handleRetryCoverReload}
        onSaveNewCoverUrl={handleSaveNewCoverUrl}
      />

      <NotificationsModal
        visible={notificationsVisible}
        onClose={() => setNotificationsVisible(false)}
        notifications={notifications}
        onMarkSelectedRead={handleMarkSelectedNotifsRead}
        onDeleteSelected={handleDeleteSelectedNotifs}
        onToggleRead={handleToggleNotifRead}
        onDelete={handleDeleteNotif}
        onOpenUrl={openUrl}
        colors={colors}
      />

      <ScheduleModal
        visible={scheduleVisible}
        onClose={() => setScheduleVisible(false)}
        readings={readings}
        onSelectReading={(rd) => {
          setScheduleVisible(false);
          setEditingReading(rd);
          setFormModalVisible(true);
        }}
        colors={colors}
      />

      <StatsModal
        visible={statsVisible}
        onClose={() => setStatsVisible(false)}
        readings={readings}
        colors={colors}
      />

      <HistoryModal
        visible={historyVisible}
        onClose={() => setHistoryVisible(false)}
        readings={readings}
        initialQuery={historyQuery}
        onOpenUrl={openUrl}
        colors={colors}
      />

      <SettingsModal
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        colors={colors}
        themeMode={themeMode}
        onToggleThemeMode={handleToggleThemeMode}
        paletteKey={paletteKey}
        onSelectPalette={handleSelectPalette}
        layoutPreset={layoutPreset}
        onSelectLayoutPreset={handleSelectLayoutPreset}
        supabaseConfig={supabaseConfig}
        onSaveSupabase={handleSaveSupabase}
        session={session}
        syncing={syncing}
        onSignInGoogle={handleSignInGoogle}
        onSyncNow={() => runSync(readings, notifications, searchEngines, false)}
        onPushOnly={handlePushOnlySync}
        onPullOnly={handlePullOnlySync}
        onSignOut={handleSignOut}
        cloudConfig={cloudConfig}
        cloudConnected={cloudConnected}
        cloudConnecting={cloudConnecting}
        cloudPin={cloudPin}
        onSelectCloudDestination={handleSelectCloudDestination}
        onConnectCloud={handleConnectCloud}
        onDisconnectCloud={handleDisconnectCloud}
        onToggleCloudEncrypt={handleToggleCloudEncrypt}
        onSaveCloudPin={handleSaveCloudPin}
        autoDomains={autoDomains}
        onAddAutoDomain={handleAddAutoDomain}
        onRemoveAutoDomain={handleRemoveAutoDomain}
        siteRules={siteRules}
        onRemoveSiteRule={handleRemoveSiteRule}
        onImportMalXml={handleImportMalXml}
        onImportAniList={handleImportAniList}
        autoBackups={autoBackups}
        onCreateBackup={handleCreateBackup}
        onRestoreBackup={handleRestoreBackup}
        onRefreshBackups={refreshBackupsList}
        onFindDuplicates={handleFindDuplicates}
        onMergeDuplicateGroup={handleMergeDuplicateGroup}
      />

      <CloudLoginModal
        visible={cloudLoginVisible}
        onClose={() => setCloudLoginVisible(false)}
        colors={colors}
        activeDestination={activeCloudDestination}
        connecting={cloudConnecting || authLoading}
        onSelectCloudProvider={handleCloudLoginSelectProvider}
        onSelectSupabase={handleCloudLoginSelectSupabase}
        onOpenSettings={() => {
          setCloudLoginVisible(false);
          setSettingsVisible(true);
        }}
      />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  shell: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
  },
  shellWide: {
    width: '100%',
  },
  desktopShell: {
    flexDirection: 'row',
    flex: 1,
    width: '100%',
  },
  sidebar: {
    width: 232,
    borderRightWidth: 1,
    padding: 14,
    justifyContent: 'space-between',
    gap: 12,
  },
  sidebarTop: {
    gap: 12,
  },
  sidebarBrandIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  sidebarNewBtn: {
    width: '100%',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidebarNewBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sidebarNav: {
    gap: 4,
  },
  sidebarNavItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 9,
  },
  sidebarNavLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  sidebarDivider: {
    height: 1,
    width: '100%',
  },
  sidebarSectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: 10,
    marginBottom: 2,
  },
  sidebarAccountCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  desktopMain: {
    flex: 1,
    minWidth: 0,
  },
  desktopTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  desktopTopBarTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  brandIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
  },
  brandCol: {
    flexShrink: 1,
    gap: 1,
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  brandSub: {
    fontSize: 11,
    fontWeight: '500',
  },
  newBtnHeader: {
    paddingHorizontal: 11,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderBottomWidth: 1,
    gap: 8,
  },
  syncInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  syncDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  syncText: {
    fontSize: 11,
    fontWeight: '500',
  },
  syncActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  syncActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  syncActionText: {
    fontSize: 11,
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  headerBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconBtnText: {
    fontSize: 14,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
  tabBarInline: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  tabItemInline: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 5,
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
  },
  tabBarTop: {
    borderBottomWidth: 1,
  },
  tabBarBottom: {
    borderTopWidth: 1,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 6,
  },
  tabIcon: {
    fontSize: 15,
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  tabLabelActive: {
    fontWeight: '700',
  },
  content: {
    flex: 1,
  },
  tabPane: {
    flex: 1,
  },
  listToolbar: {
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 8,
  },
  quickActionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  searchDrawerWrap: {
    flexDirection: 'column',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  newBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  newBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  searchBoxWrap: {
    width: '100%',
    position: 'relative',
    justifyContent: 'center',
  },
  searchInput: {
    borderWidth: 1,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 9,
    paddingRight: 32,
    fontSize: 14,
  },
  multiSearchInput: {
    flex: 1,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
  clearSearchBtn: {
    position: 'absolute',
    right: 10,
    padding: 4,
  },
  filterToggleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 22,
    marginTop: -1,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  filterToggleText: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 14,
  },
  filterBadge: {
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  filterDrawer: {
    borderWidth: 1,
    borderTopWidth: 0,
    borderRadius: 0,
    padding: 10,
    gap: 6,
  },
  drawerLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  drawerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  drawerSearchInput: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '55%',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 12,
    height: 26,
  },
  chipRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 2,
  },
  letterBarWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  letterBarMobileWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  letterScrollView: {
    flex: 1,
  },
  letterScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingRight: 4,
  },
  letterChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  letterScrollNextBtn: {
    width: 28,
    height: 28,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    marginRight: 6,
    marginBottom: 4,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  bulkBar: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
    gap: 6,
  },
  bulkCount: {
    fontSize: 12,
    fontWeight: '700',
  },
  bulkActions: {
    flexDirection: 'row',
  },
  listContent: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 24,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 20,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
  },
  scrollTabContent: {
    padding: 14,
    paddingBottom: 32,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  sectionSubtitle: {
    fontSize: 13,
  },
  historyBlock: {
    gap: 6,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  engineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  engineInfo: {
    flex: 1,
    gap: 2,
  },
  engineName: {
    fontSize: 14,
    fontWeight: '700',
  },
  engineHost: {
    fontSize: 12,
  },
  engineAction: {
    fontSize: 13,
    fontWeight: '700',
  },
  engineControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteEngineBtn: {
    padding: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  addEngineBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  inputField: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  addEngineBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 8,
  },
  toast: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    maxWidth: '90%',
    zIndex: 100,
  },
  toastMobile: {
    bottom: 68,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  mobileMenuDropdown: {
    position: 'absolute',
    top: 56,
    right: 12,
    minWidth: 190,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 6,
    gap: 2,
    zIndex: 80,
    elevation: 6,
  },
  mobileMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 8,
  },
  mobileMenuItemText: {
    fontSize: 13,
    fontWeight: '600',
  },
  scrollTopBtn: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
  scrollTopBtnMobile: {
    bottom: 72,
    right: 16,
  },
});
