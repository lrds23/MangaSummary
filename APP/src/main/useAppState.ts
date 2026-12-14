import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, FlatList, Platform, ScrollView, useWindowDimensions } from 'react-native';
import { DEFAULT_SEARCH_ENGINES, DEFAULT_SUPABASE_CONFIG, PALETTES } from '../config';
import type { SiteRuleSnapshotEntry, SupabaseConfig, SupabaseSession } from '../supabase';
import type { CloudConfig } from '../cloudSync';
import { DEFAULT_GLOBAL_MARINATE_RULE, type AutoBackupEntry } from '../helpers';
import type { AppNotification, GlobalMarinateRule, LayoutPreset, PaletteKey, Reading, SearchEngine, ThemeMode } from '../types';
import type { ActiveTab, SortDirection, SortField, ToastState, ToastTone } from './constants';

export function useAppState() {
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

  const [readings, setReadings] = useState<Reading[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [searchEngines, setSearchEngines] = useState<SearchEngine[]>(DEFAULT_SEARCH_ENGINES);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [autoDomains, setAutoDomains] = useState<string[]>([]);
  const [siteRules, setSiteRules] = useState<Record<string, SiteRuleSnapshotEntry>>({});
  const [globalMarinateRule, setGlobalMarinateRule] = useState<GlobalMarinateRule>(DEFAULT_GLOBAL_MARINATE_RULE);
  const [autoBackups, setAutoBackups] = useState<AutoBackupEntry[]>([]);

  // Auth & Sync
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(DEFAULT_SUPABASE_CONFIG as SupabaseConfig);
  const [session, setSession] = useState<SupabaseSession | null>(null);
  const [cloudConfig, setCloudConfig] = useState<CloudConfig | null>(null);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [cloudConnecting, setCloudConnecting] = useState(false);
  const [cloudPin, setCloudPin] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [checkUpdatesProgress, setCheckUpdatesProgress] = useState<{ current: number; total: number } | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [lastCloudSyncError, setLastCloudSyncError] = useState<string | null>(null);

  const appearanceUpdatedAtRef = useRef<number>(0);
  const cloudRulesRef = useRef<Record<string, unknown> | null>(null);
  const readingTombstonesRef = useRef<Array<Reading & { deletedAt: number }>>([]);
  const notifTombstonesRef = useRef<Array<AppNotification & { deletedAt: number }>>([]);
  const engineTombstonesRef = useRef<Array<{ id: string; deletedAt: number; updatedAt: number }>>([]);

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
  const [onlyUnreadChapters, setOnlyUnreadChapters] = useState(false);
  const [showCompletedOnly, setShowCompletedOnly] = useState(false);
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
  const [refreshCoversProgress, setRefreshCoversProgress] = useState<{ current: number; total: number } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [notifAnchor, setNotifAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const notifBtnRef = useRef<any>(null);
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

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);


  return {
    paletteKey,
    setPaletteKey,
    themeMode,
    setThemeMode,
    layoutPreset,
    setLayoutPreset,
    isWide,
    colors,
    isDesktopSidebar,
    showcaseCols,
    numCols,
    width,
    readings,
    setReadings,
    notifications,
    setNotifications,
    searchEngines,
    setSearchEngines,
    searchHistory,
    setSearchHistory,
    autoDomains,
    setAutoDomains,
    siteRules,
    setSiteRules,
    globalMarinateRule,
    setGlobalMarinateRule,
    autoBackups,
    setAutoBackups,
    supabaseConfig,
    setSupabaseConfig,
    session,
    setSession,
    cloudConfig,
    setCloudConfig,
    cloudConnected,
    setCloudConnected,
    cloudConnecting,
    setCloudConnecting,
    cloudPin,
    setCloudPin,
    syncing,
    setSyncing,
    authLoading,
    setAuthLoading,
    checkingUpdates,
    setCheckingUpdates,
    checkUpdatesProgress,
    setCheckUpdatesProgress,
    lastSyncedAt,
    setLastSyncedAt,
    lastCloudSyncError,
    setLastCloudSyncError,
    activeTab,
    setActiveTab,
    showScrollTop,
    setShowScrollTop,
    searchQuery,
    setSearchQuery,
    filterDrawerOpen,
    setFilterDrawerOpen,
    filterContentHeight,
    setFilterContentHeight,
    filterLetter,
    setFilterLetter,
    filterType,
    setFilterType,
    filterStatus,
    setFilterStatus,
    filterSiteStatus,
    setFilterSiteStatus,
    filterTag,
    setFilterTag,
    filterGenre,
    setFilterGenre,
    filterAuthor,
    setFilterAuthor,
    genreFilterSearch,
    setGenreFilterSearch,
    authorFilterSearch,
    setAuthorFilterSearch,
    filterFavorites,
    setFilterFavorites,
    filterToday,
    setFilterToday,
    filterStalled,
    setFilterStalled,
    onlyUnreadChapters,
    setOnlyUnreadChapters,
    showCompletedOnly,
    setShowCompletedOnly,
    sortField,
    setSortField,
    sortDirection,
    setSortDirection,
    selectMode,
    setSelectMode,
    selectedIds,
    setSelectedIds,
    multiSearchQuery,
    setMultiSearchQuery,
    newEngineName,
    setNewEngineName,
    newEngineTemplate,
    setNewEngineTemplate,
    formModalVisible,
    setFormModalVisible,
    editingReading,
    setEditingReading,
    recoveringReading,
    setRecoveringReading,
    coverRetryNonces,
    setCoverRetryNonces,
    refreshingCovers,
    setRefreshingCovers,
    refreshCoversProgress,
    setRefreshCoversProgress,
    mobileMenuOpen,
    setMobileMenuOpen,
    notificationsVisible,
    setNotificationsVisible,
    notifAnchor,
    setNotifAnchor,
    notifBtnRef,
    scheduleVisible,
    setScheduleVisible,
    statsVisible,
    setStatsVisible,
    historyVisible,
    setHistoryVisible,
    historyQuery,
    setHistoryQuery,
    settingsVisible,
    setSettingsVisible,
    cloudLoginVisible,
    setCloudLoginVisible,
    toast,
    setToast,
    appearanceUpdatedAtRef,
    cloudRulesRef,
    readingTombstonesRef,
    notifTombstonesRef,
    engineTombstonesRef,
    filterAnim,
    letterScrollRef,
    letterScrollXRef,
    toastTimerRef,
    flatListRef,
    showToast
  };
}
