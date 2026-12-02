import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
} from './src/config';
import {
  buildSearchUrl,
  checkMangaDexChapter,
  ensureChapterUrl,
  incrementChapterString,
  isStalledReading,
  normalizeText,
  parseChapterNum,
  parseTags,
  recordHistory,
} from './src/helpers';
import {
  deleteNotification,
  deleteReading,
  deleteSearchEngine,
  getConfig,
  getSession,
  handleDeepLinkOAuthCallback,
  handleWebOAuthCallback,
  saveConfig,
  signInWithGoogle,
  signOut,
  syncNotifications,
  syncReadings,
  syncSearchEngines,
  upsertBatch,
  upsertNotification,
  upsertReading,
  upsertSearchEngine,
} from './src/supabase';
import type {
  NotificationItem as SupabaseNotificationItem,
  ReadingItem as SupabaseReadingItem,
  SearchEngineItem as SupabaseSearchEngineItem,
} from './src/supabase';
import { ReadingCard } from './src/components/ReadingCard';
import type { FilterKind } from './src/components/ReadingCard';
import {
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
} as const;

type ActiveTab = 'list' | 'search' | 'sites';
type SortField = 'updatedAt' | 'title' | 'chapter' | 'rating' | 'createdAt';
type SortDirection = 'asc' | 'desc';
type ToastTone = 'info' | 'success' | 'error';

interface ToastState {
  message: string;
  tone: ToastTone;
}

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
  return {
    id: raw.id,
    title: raw.title || 'Sem título',
    chapter: String(raw.chapter ?? '0'),
    type: raw.type || 'Mangá',
    url: raw.url || '',
    publisher: raw.publisher || '',
    status: raw.status || 'Lendo',
    author: raw.author || '',
    genres: raw.genres || '',
    coverUrl: raw.coverUrl || '',
    notes: raw.notes || '',
    tags: raw.tags || '',
    rating: Number(raw.rating) || 0,
    releaseDay: raw.releaseDay !== undefined && raw.releaseDay !== null ? String(raw.releaseDay) : '',
    altUrls: Array.isArray(raw.altUrls)
      ? raw.altUrls.map((a) =>
          typeof a === 'string' ? { label: extractHost(a) || 'Link', url: a } : a
        )
      : [],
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
  const colors = PALETTES[paletteKey]?.[themeMode] ?? PALETTES.default.dark;

  // Core Data
  const [readings, setReadings] = useState<Reading[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [searchEngines, setSearchEngines] = useState<SearchEngine[]>(DEFAULT_SEARCH_ENGINES);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);

  // Auth & Sync
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(DEFAULT_SUPABASE_CONFIG);
  const [session, setSession] = useState<SupabaseSession | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  // Navigation & Filters (Tab 1)
  const [activeTab, setActiveTab] = useState<ActiveTab>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [filterType, setFilterType] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterTag, setFilterTag] = useState<string>('');
  const [filterGenre, setFilterGenre] = useState<string>('');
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
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [scheduleVisible, setScheduleVisible] = useState(false);
  const [statsVisible, setStatsVisible] = useState(false);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [historyQuery, setHistoryQuery] = useState('');
  const [settingsVisible, setSettingsVisible] = useState(false);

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

  // Cloud sync
  const runSync = useCallback(
    async (
      localReadings: Reading[],
      localNotifs: AppNotification[],
      localEngines: SearchEngine[],
      silent = false
    ) => {
      setSyncing(true);
      try {
        const [rRes, nRes, eRes] = await Promise.all([
          syncReadings(localReadings as unknown as SupabaseReadingItem[]),
          syncNotifications(localNotifs as unknown as SupabaseNotificationItem[]),
          syncSearchEngines(localEngines as unknown as SupabaseSearchEngineItem[]),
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

        if (rRes.synced || nRes.synced || eRes.synced) {
          setLastSyncedAt(Date.now());
          if (!silent) showToast('Sincronizado com a nuvem!', 'success');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao sincronizar.';
        if (!silent) showToast(msg, 'error');
      } finally {
        setSyncing(false);
      }
    },
    [persistEngines, persistNotifications, persistReadings, showToast]
  );

  // Refs to access latest state in deep-link listener
  const latestStateRef = useRef({ readings, notifications, searchEngines });
  useEffect(() => {
    latestStateRef.current = { readings, notifications, searchEngines };
  }, [readings, notifications, searchEngines]);

  // Initial mount: load local storage, handle OAuth callback, auto-sync
  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const [
          rawReadings,
          rawNotifs,
          rawEngines,
          rawHistory,
          rawPalette,
          rawMode,
          storedCfg,
          storedSession,
        ] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.READINGS),
          AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATIONS),
          AsyncStorage.getItem(STORAGE_KEYS.SEARCH_ENGINES),
          AsyncStorage.getItem(STORAGE_KEYS.SEARCH_HISTORY),
          AsyncStorage.getItem(STORAGE_KEYS.PALETTE),
          AsyncStorage.getItem(STORAGE_KEYS.MODE),
          getConfig(),
          getSession(),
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

        if (rawPalette && rawPalette in PALETTES) {
          setPaletteKey(rawPalette as PaletteKey);
        }
        if (rawMode === 'light' || rawMode === 'dark') {
          setThemeMode(rawMode);
        }

        let activeCfg: SupabaseConfig = storedCfg;
        if (!storedCfg.isConfigured && DEFAULT_SUPABASE_CONFIG.isConfigured) {
          await saveConfig(DEFAULT_SUPABASE_CONFIG.url, DEFAULT_SUPABASE_CONFIG.anonKey);
          activeCfg = DEFAULT_SUPABASE_CONFIG;
        }
        setSupabaseConfig(activeCfg);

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

        if (activeSession) {
          await runSync(parsedReadings, parsedNotifs, parsedEngines, true);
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
                await runSync(cur.readings, cur.notifications, cur.searchEngines, false);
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
  }, [runSync]);

  // Theme handlers
  const handleToggleThemeMode = useCallback(async () => {
    const next: ThemeMode = themeMode === 'dark' ? 'light' : 'dark';
    setThemeMode(next);
    await AsyncStorage.setItem(STORAGE_KEYS.MODE, next);
  }, [themeMode]);

  const handleSelectPalette = useCallback(async (key: PaletteKey) => {
    setPaletteKey(key);
    await AsyncStorage.setItem(STORAGE_KEYS.PALETTE, key);
  }, []);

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
      showToast(err instanceof Error ? err.message : 'Falha ao entrar com Google.', 'error');
    } finally {
      setAuthLoading(false);
    }
  }, [authLoading, notifications, readings, runSync, searchEngines, showToast]);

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

  // Reading CRUD
  const handleSaveReading = useCallback(
    async (data: ReadingFormData) => {
      const now = Date.now();
      let savedItem: Reading;
      let nextReadings: Reading[];

      if (editingReading) {
        const chapterChanged = String(data.chapter) !== String(editingReading.chapter);
        const nextUrl = ensureChapterUrl(data.url, data.chapter);
        const nextHistory = chapterChanged
          ? recordHistory(editingReading.history, data.chapter, nextUrl)
          : editingReading.history;

        const latestNum = parseChapterNum(editingReading.latestChapter);
        const curNum = parseChapterNum(data.chapter);
        const keepLatest =
          editingReading.latestChapter &&
          Number.isFinite(latestNum) &&
          (!Number.isFinite(curNum) || latestNum > curNum);

        savedItem = {
          ...editingReading,
          ...data,
          history: nextHistory,
          latestChapter: keepLatest ? editingReading.latestChapter : '',
          latestChapterUrl: keepLatest ? editingReading.latestChapterUrl : '',
          updatedAt: now,
        };
        nextReadings = readings.map((r) => (r.id === editingReading.id ? savedItem : r));
      } else {
        const nextUrl = ensureChapterUrl(data.url, data.chapter);
        savedItem = normalizeReading({
          id: generateId('rd'),
          ...data,
          isFavorite: false,
          history: data.chapter && data.chapter !== '0' ? recordHistory([], data.chapter, nextUrl) : [],
          altUrls: [],
          createdAt: now,
          updatedAt: now,
        });
        nextReadings = [savedItem, ...readings];
      }

      await persistReadings(nextReadings);
      setFormModalVisible(false);
      setEditingReading(null);
      showToast(editingReading ? 'Leitura atualizada!' : 'Leitura adicionada!', 'success');

      if (session) {
        upsertReading(savedItem as unknown as SupabaseReadingItem).catch(() => {});
      }
    },
    [editingReading, persistReadings, readings, session, showToast]
  );

  const handlePlusOne = useCallback(
    async (item: Reading) => {
      const nextChap = incrementChapterString(item.chapter);
      const nextUrl = item.url ? ensureChapterUrl(item.url, nextChap) : '';
      const nextHistory = recordHistory(item.history, nextChap, nextUrl);

      const latestNum = parseChapterNum(item.latestChapter);
      const nextNum = parseChapterNum(nextChap);
      const clearLatest =
        !item.latestChapter ||
        (Number.isFinite(latestNum) && Number.isFinite(nextNum) && nextNum >= latestNum);

      const updated: Reading = {
        ...item,
        chapter: nextChap,
        history: nextHistory,
        latestChapter: clearLatest ? '' : item.latestChapter,
        latestChapterUrl: clearLatest ? '' : item.latestChapterUrl,
        updatedAt: Date.now(),
      };

      const nextReadings = readings.map((r) => (r.id === item.id ? updated : r));
      await persistReadings(nextReadings);
      showToast(`${item.title}: Cap. ${nextChap}`, 'success');

      if (session) {
        upsertReading(updated as unknown as SupabaseReadingItem).catch(() => {});
      }
    },
    [persistReadings, readings, session, showToast]
  );

  const handleToggleFavorite = useCallback(
    async (item: Reading) => {
      const updated: Reading = {
        ...item,
        isFavorite: !item.isFavorite,
        updatedAt: Date.now(),
      };
      await persistReadings(readings.map((r) => (r.id === item.id ? updated : r)));
      if (session) {
        upsertReading(updated as unknown as SupabaseReadingItem).catch(() => {});
      }
    },
    [persistReadings, readings, session]
  );

  const performDeleteReading = useCallback(
    async (item: Reading) => {
      await persistReadings(readings.filter((r) => r.id !== item.id));
      showToast(`"${item.title}" excluído.`, 'info');
      deleteReading(item.id).catch(() => {});
    },
    [persistReadings, readings, showToast]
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

        const prevLatestNum = parseChapterNum(item.latestChapter);
        const foundNum = parseChapterNum(res.latestChapter);
        const isNewerThanStored =
          !item.latestChapter ||
          (Number.isFinite(foundNum) && (!Number.isFinite(prevLatestNum) || foundNum > prevLatestNum));

        if (isNewerThanStored) {
          updatedCount++;
          const updatedItem: Reading = {
            ...item,
            latestChapter: res.latestChapter,
            latestChapterUrl: res.latestChapterUrl,
            updatedAt: now,
          };
          updatedMap.set(item.id, updatedItem);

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

      if (updatedCount > 0) {
        const nextReadings = readings.map((r) => updatedMap.get(r.id) || r);
        const nextNotifs = [...newNotifs, ...notifications];
        await Promise.all([persistReadings(nextReadings), persistNotifications(nextNotifs)]);

        if (session) {
          await upsertBatch(Array.from(updatedMap.values()) as unknown as SupabaseReadingItem[]).catch(
            () => {}
          );
          for (const n of newNotifs) {
            await upsertNotification(n as unknown as SupabaseNotificationItem).catch(() => {});
          }
        }
        showToast(`${updatedCount} novo(s) capítulo(s) encontrado(s)!`, 'success');
      } else {
        showToast('Tudo em dia! Nenhum capítulo novo encontrado.', 'info');
      }
    } catch {
      showToast('Erro ao verificar capítulos no MangaDex.', 'error');
    } finally {
      setCheckingUpdates(false);
    }
  }, [notifications, persistNotifications, persistReadings, readings, session, showToast]);

  // Notifications handlers
  const handleMarkAllRead = useCallback(async () => {
    const now = Date.now();
    const next = notifications.map((n) => (n.isRead ? n : { ...n, isRead: true, updatedAt: now }));
    await persistNotifications(next);
    if (session) {
      for (const n of next) {
        upsertNotification(n as unknown as SupabaseNotificationItem).catch(() => {});
      }
    }
  }, [notifications, persistNotifications, session]);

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
      if (session && target) {
        upsertNotification(target as unknown as SupabaseNotificationItem).catch(() => {});
      }
    },
    [notifications, persistNotifications, session]
  );

  const handleDeleteNotif = useCallback(
    async (id: string) => {
      await persistNotifications(notifications.filter((n) => n.id !== id));
      deleteNotification(id).catch(() => {});
    },
    [notifications, persistNotifications]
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

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterType) count++;
    if (filterStatus) count++;
    if (filterTag) count++;
    if (filterGenre) count++;
    if (filterFavorites) count++;
    if (filterToday) count++;
    if (filterStalled) count++;
    return count;
  }, [filterFavorites, filterGenre, filterStalled, filterStatus, filterTag, filterToday, filterType]);

  const clearAllFilters = useCallback(() => {
    setFilterType('');
    setFilterStatus('');
    setFilterTag('');
    setFilterGenre('');
    setFilterFavorites(false);
    setFilterToday(false);
    setFilterStalled(false);
  }, []);

  const filteredReadings = useMemo(() => {
    const q = normalizeText(searchQuery);
    const todayStr = String(new Date().getDay());

    const list = readings.filter((item) => {
      if (q) {
        const hay = normalizeText(
          `${item.title} ${item.author} ${item.publisher} ${item.genres} ${item.tags}`
        );
        if (!hay.includes(q)) return false;
      }
      if (filterType && item.type !== filterType) return false;
      if (filterStatus && item.status !== filterStatus) return false;
      if (filterTag && !parseTags(item.tags).includes(filterTag)) return false;
      if (filterGenre && !parseTags(item.genres).includes(filterGenre)) return false;
      if (filterFavorites && !item.isFavorite) return false;
      if (filterToday && String(item.releaseDay ?? '') !== todayStr) return false;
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
    filterFavorites,
    filterGenre,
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
      case 'tag':
        setFilterTag((prev) => (prev === value ? '' : value));
        break;
      case 'genre':
        setFilterGenre((prev) => (prev === value ? '' : value));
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
      if (session && changed.length > 0) {
        upsertBatch(changed as unknown as SupabaseReadingItem[]).catch(() => {});
      }
    },
    [persistReadings, readings, selectedIds, session, showToast]
  );

  const handleBulkDelete = useCallback(async () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    const doDelete = async () => {
      const idSet = new Set(selectedIds);
      await persistReadings(readings.filter((r) => !idSet.has(r.id)));
      setSelectedIds([]);
      setSelectMode(false);
      showToast(`${count} leitura(s) excluída(s).`, 'info');
      for (const id of idSet) {
        deleteReading(id).catch(() => {});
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
  }, [persistReadings, readings, selectedIds, showToast]);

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
      if (session) {
        upsertSearchEngine(updated as unknown as SupabaseSearchEngineItem).catch(() => {});
      }
    },
    [persistEngines, searchEngines, session]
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
    if (session) {
      upsertSearchEngine(engine as unknown as SupabaseSearchEngineItem).catch(() => {});
    }
  }, [newEngineName, newEngineTemplate, persistEngines, searchEngines, session, showToast]);

  const handleDeleteEngine = useCallback(
    async (engine: SearchEngine) => {
      await persistEngines(searchEngines.filter((e) => e.id !== engine.id));
      showToast(`Site "${engine.name}" removido.`, 'info');
      deleteSearchEngine(engine.id).catch(() => {});
    },
    [persistEngines, searchEngines, showToast]
  );

  const unreadNotifsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const enabledEngines = useMemo(() => searchEngines.filter((e) => e.enabled), [searchEngines]);

  const syncDotColor = syncing
    ? colors.warning
    : session
      ? colors.success
      : colors.textMuted;

  const renderTabBar = () => {
    const tabs: Array<{ key: ActiveTab; label: string; icon: string }> = [
      { key: 'list', label: 'Minha Lista', icon: '📚' },
      { key: 'search', label: 'Buscar', icon: '🔍' },
      { key: 'sites', label: 'Sites', icon: '🌐' },
    ];
    return (
      <View
        style={[
          styles.tabBar,
          isWide ? styles.tabBarTop : styles.tabBarBottom,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[
                styles.tabItem,
                active && { borderColor: colors.accent, backgroundColor: colors.surfaceAlt },
              ]}
            >
              <Text style={styles.tabIcon}>{tab.icon}</Text>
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

      <View style={[styles.shell, isWide && styles.shellWide]}>
        {/* Header */}
        <View
          style={[
            styles.header,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}
        >
          <View style={styles.brandRow}>
            <Text style={[styles.brandTitle, { color: colors.text }]}>Leituras HQ</Text>
            <View
              style={[styles.syncDot, { backgroundColor: syncDotColor }]}
              accessibilityLabel={
                syncing
                  ? 'Sincronizando'
                  : session
                    ? lastSyncedAt
                      ? 'Sincronizado'
                      : 'Conectado'
                    : 'Offline'
              }
            />
          </View>

          <View style={styles.headerActions}>
            {session ? (
              <>
                <TouchableOpacity
                  onPress={() => runSync(readings, notifications, searchEngines, false)}
                  disabled={syncing}
                  style={[
                    styles.headerBtn,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                  ]}
                >
                  {syncing ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <Text style={[styles.headerBtnText, { color: colors.text }]}>↻ Sync</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleSignOut}
                  style={[
                    styles.headerBtn,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.headerBtnText, { color: colors.textMuted }]}>Sair</Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                disabled={authLoading}
                onPress={handleSignInGoogle}
                style={[
                  styles.headerBtn,
                  { backgroundColor: colors.accent, borderColor: colors.accent, opacity: authLoading ? 0.6 : 1 },
                ]}
              >
                <Text style={[styles.headerBtnText, { color: colors.accentText }]}>
                  {authLoading ? 'Entrando...' : 'Google Login'}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => setNotificationsVisible(true)}
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <Text style={styles.iconBtnText}>🔔</Text>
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
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <Text style={styles.iconBtnText}>{themeMode === 'dark' ? '☀️' : '🌙'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setSettingsVisible(true)}
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <Text style={styles.iconBtnText}>⚙️</Text>
            </TouchableOpacity>
          </View>
        </View>

        {isWide && renderTabBar()}

        {/* Main Content */}
        <View style={styles.content}>
          {activeTab === 'list' && (
            <View style={styles.tabPane}>
              {/* Top Controls: + Nova & Search + Filter Drawer Toggle */}
              <View style={styles.listToolbar}>
                <View style={styles.searchRow}>
                  <TouchableOpacity
                    onPress={() => {
                      setEditingReading(null);
                      setFormModalVisible(true);
                    }}
                    style={[styles.newBtn, { backgroundColor: colors.accent }]}
                  >
                    <Text style={[styles.newBtnText, { color: colors.accentText }]}>+ Nova</Text>
                  </TouchableOpacity>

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
                        style={styles.clearSearchBtn}
                      >
                        <Text style={{ color: colors.textMuted, fontSize: 14 }}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Attached bottom filter toggle */}
                <TouchableOpacity
                  onPress={() => setFilterDrawerOpen((v) => !v)}
                  style={[
                    styles.filterToggleBar,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.filterToggleText, { color: colors.textMuted }]}>
                    Filtros e Ações {filterDrawerOpen ? '▴' : '▾'}
                  </Text>
                  {activeFilterCount > 0 && (
                    <View style={[styles.filterBadge, { backgroundColor: colors.accent }]}>
                      <Text style={[styles.filterBadgeText, { color: colors.accentText }]}>
                        {activeFilterCount}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>

                {/* Collapsible Filter Drawer */}
                {filterDrawerOpen && (
                  <View
                    style={[
                      styles.filterDrawer,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    {/* Quick Action Pills */}
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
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
                        <Text
                          style={[
                            styles.chipText,
                            { color: filterFavorites ? colors.accentText : colors.text },
                          ]}
                        >
                          ⭐ Favoritos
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
                        <Text
                          style={[
                            styles.chipText,
                            { color: filterToday ? colors.accentText : colors.text },
                          ]}
                        >
                          📅 Hoje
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
                        <Text
                          style={[
                            styles.chipText,
                            { color: filterStalled ? colors.accentText : colors.text },
                          ]}
                        >
                          ⏳ Paradas
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => setScheduleVisible(true)}
                        style={[
                          styles.chip,
                          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: colors.text }]}>📅 Agenda</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={handleCheckUpdates}
                        disabled={checkingUpdates}
                        style={[
                          styles.chip,
                          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: colors.text }]}>
                          {checkingUpdates ? '⏳ Verificando...' : '🔄 Verificar novos'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => {
                          setSelectMode((v) => !v);
                          setSelectedIds([]);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selectMode ? colors.accent : colors.surfaceAlt,
                            borderColor: selectMode ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: selectMode ? colors.accentText : colors.text },
                          ]}
                        >
                          ☑️ Selecionar
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => setStatsVisible(true)}
                        style={[
                          styles.chip,
                          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: colors.text }]}>📊 Resumo</Text>
                      </TouchableOpacity>
                    </ScrollView>

                    {/* Type Filter */}
                    <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Tipo</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                      {READING_TYPES.map((t) => {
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
                      })}
                    </ScrollView>

                    {/* Status Filter */}
                    <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Status</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                      {READING_STATUSES.map((st) => {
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
                      })}
                    </ScrollView>

                    {/* Tag Filter */}
                    {availableTags.length > 0 && (
                      <>
                        <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Tags</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                          {availableTags.map((tag) => {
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
                          })}
                        </ScrollView>
                      </>
                    )}

                    {/* Genre Filter */}
                    {availableGenres.length > 0 && (
                      <>
                        <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Gêneros</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                          {availableGenres.map((genre) => {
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
                          })}
                        </ScrollView>
                      </>
                    )}

                    {/* Sort + Direction */}
                    <View style={styles.sortRow}>
                      <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Ordenar</Text>
                      <TouchableOpacity
                        onPress={() => setSortDirection((d) => (d === 'desc' ? 'asc' : 'desc'))}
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
                          style={[
                            styles.chip,
                            { backgroundColor: colors.surfaceAlt, borderColor: colors.danger },
                          ]}
                        >
                          <Text style={[styles.chipText, { color: colors.danger }]}>Limpar filtros</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                      {(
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
                      })}
                    </ScrollView>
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
                ref={flatListRef}
                data={filteredReadings}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                renderItem={({ item }) => (
                  <ReadingCard
                    item={item}
                    colors={colors}
                    allReadings={readings}
                    selectMode={selectMode}
                    selected={selectedIds.includes(item.id)}
                    onToggleSelect={handleToggleSelect}
                    onOpenUrl={openUrl}
                    onPlusOne={handlePlusOne}
                    onToggleFavorite={handleToggleFavorite}
                    onOpenHistory={(rd) => {
                      setHistoryQuery(rd.title);
                      setHistoryVisible(true);
                    }}
                    onEdit={(rd) => {
                      setEditingReading(rd);
                      setFormModalVisible(true);
                    }}
                    onDelete={handleDeleteReading}
                    onFilterBy={handleFilterBy}
                    onJumpToRelated={handleJumpToRelated}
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

        {!isWide && renderTabBar()}
      </View>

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
      />

      <NotificationsModal
        visible={notificationsVisible}
        onClose={() => setNotificationsVisible(false)}
        notifications={notifications}
        onMarkAllRead={handleMarkAllRead}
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
        supabaseConfig={supabaseConfig}
        onSaveSupabase={handleSaveSupabase}
        session={session}
        syncing={syncing}
        onSignInGoogle={handleSignInGoogle}
        onSyncNow={() => runSync(readings, notifications, searchEngines, false)}
        onSignOut={handleSignOut}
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
    maxWidth: 960,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  syncDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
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
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconBtnText: {
    fontSize: 15,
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
    gap: 6,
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
    fontSize: 13,
    fontWeight: '700',
  },
  searchBoxWrap: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    paddingRight: 32,
    fontSize: 14,
  },
  multiSearchInput: {
    flex: 1,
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
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    gap: 6,
  },
  filterToggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  filterBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  filterDrawer: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  drawerLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  chipRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  chip: {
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
});
