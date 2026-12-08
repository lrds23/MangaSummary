import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Animated, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PALETTES } from '../config';
import { scheduleCloudAutoSync, type CloudDestination, type CloudEnvelope, type CloudLocalData } from '../cloudSync';
import { pushRulesMetadata, upsertNotification, type RulesSnapshot, type SiteRuleSnapshotEntry } from '../supabase';
import { mergeAltTitles, mergeRelations, normalizeAltTitles, normalizeRelations } from '../helpers';
import type { AppNotification, LayoutPreset, PaletteKey, Reading, SearchEngine, ThemeMode } from '../types';
import { generateId, normalizeEngine, normalizeNotification, normalizeReading, STORAGE_KEYS, type SupabaseNotificationItem } from './constants';
export function useCloudSyncActions(s: any) {
  const { paletteKey, setPaletteKey, themeMode, setThemeMode, layoutPreset, setLayoutPreset, readings, setReadings, notifications, setNotifications, searchEngines, setSearchEngines, searchHistory, setSearchHistory, autoDomains, setAutoDomains, siteRules, setSiteRules, session, cloudConfig, cloudConnected, cloudPin, setLastSyncedAt, appearanceUpdatedAtRef, cloudRulesRef, readingTombstonesRef, notifTombstonesRef, showToast } = s;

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
        ? obj.searchHistory.map((h: any) => String(h || '').trim()).filter(Boolean).slice(0, 15)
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
      const liveIds = new Set(liveReadings.map((r: any) => r.id));
      const readingList: Array<Reading & { deletedAt?: number }> = [
        ...liveReadings,
        ...readingTombstonesRef.current.filter((t: any) => !liveIds.has(t.id)),
      ];
      const liveNotifIds = new Set(liveNotifs.map((n: any) => n.id));
      const notifList: Array<AppNotification & { deletedAt?: number }> = [
        ...liveNotifs,
        ...notifTombstonesRef.current.filter((t: any) => !liveNotifIds.has(t.id)),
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
        const normalizedEngines = merged.searchEngines.map((item: any) =>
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


  return { openUrl, persistReadings, persistNotifications, persistEngines, persistSearchHistory, latestStateRef, parseRulesSnapshot, persistRulesSnapshot, isSupabaseDestination, buildLocalCloudData, applyMergedCloudData, triggerFileCloudAutoSync, addSystemNotification };
}
