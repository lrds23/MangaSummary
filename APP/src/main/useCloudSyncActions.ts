import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Animated, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleCloudAutoSync, type CloudDestination, type CloudEnvelope, type CloudLocalData } from '../cloudSync';
import { pushRulesMetadata, upsertNotification, type RulesSnapshot, type SiteRuleSnapshotEntry } from '../supabase';
import { mergeAltTitles, mergeRelations, normalizeAltTitles, normalizeRelations } from '../helpers';
import type { AppNotification, Reading, SearchEngine } from '../types';
import { generateId, normalizeEngine, normalizeNotification, normalizeReading, STORAGE_KEYS, type SupabaseNotificationItem } from './constants';
export function useCloudSyncActions(s: any) {
  const { readings, setReadings, notifications, setNotifications, searchEngines, setSearchEngines, searchHistory, setSearchHistory, autoDomains, setAutoDomains, siteRules, setSiteRules, session, cloudConfig, cloudConnected, cloudPin, setLastSyncedAt, setLastCloudSyncError, cloudRulesRef, readingTombstonesRef, notifTombstonesRef, engineTombstonesRef, showToast } = s;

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
            if (err) {
              setLastCloudSyncError?.(err.message || 'Erro ao sincronizar.');
              return;
            }
            if (res?.synced) {
              setLastCloudSyncError?.(null);
              setLastSyncedAt(Date.now());
            }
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
      const liveEngineIds = new Set(liveEngines.map((e: any) => e.id));
      const engineList = [
        ...liveEngines,
        ...engineTombstonesRef.current
          .filter((t: any) => t?.id && !liveEngineIds.has(t.id) && Number(t.deletedAt) > 0)
          .map((t: any) => ({
            id: String(t.id),
            deletedAt: Number(t.deletedAt),
            updatedAt: Number(t.updatedAt) || Number(t.deletedAt),
          })),
      ];
      return {
        readings: readingList,
        searchEngines: engineList,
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

      if (Array.isArray(merged.searchEngines)) {
        const liveEngines: SearchEngine[] = [];
        const engineTombs: Array<{ id: string; deletedAt: number; updatedAt: number }> = [];
        for (const item of merged.searchEngines) {
          if (!item || !item.id) continue;
          const del = Number((item as { deletedAt?: unknown }).deletedAt) || 0;
          if (del > 0) {
            engineTombs.push({
              id: String(item.id),
              deletedAt: del,
              updatedAt: Number(item.updatedAt) || del,
            });
          } else if ((item as Partial<SearchEngine>).template) {
            liveEngines.push(
              normalizeEngine(item as Partial<SearchEngine> & { id: string; template: string })
            );
          }
        }
        const liveIdSet = new Set(liveEngines.map((e) => e.id));
        const mergedTombs = new Map<string, { id: string; deletedAt: number; updatedAt: number }>();
        for (const t of [...engineTombs, ...engineTombstonesRef.current]) {
          if (!t?.id || liveIdSet.has(t.id) || !(Number(t.deletedAt) > 0)) continue;
          const prev = mergedTombs.get(t.id);
          if (!prev || Number(t.deletedAt) > prev.deletedAt) {
            mergedTombs.set(t.id, { id: t.id, deletedAt: Number(t.deletedAt), updatedAt: Number(t.updatedAt) || Number(t.deletedAt) });
          }
        }
        engineTombstonesRef.current = Array.from(mergedTombs.values()).slice(0, 300);
        await AsyncStorage.setItem(STORAGE_KEYS.CLOUD_ENGINE_TOMBSTONES, JSON.stringify(engineTombstonesRef.current));
        if (merged.searchEngines.length > 0 || engineTombs.length > 0) {
          await persistEngines(liveEngines);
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
        if (err) {
          setLastCloudSyncError?.(err.message || 'Erro ao sincronizar.');
          return;
        }
        if (res?.synced) {
          setLastCloudSyncError?.(null);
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


  return { openUrl, persistReadings, persistNotifications, persistEngines, persistSearchHistory, latestStateRef, parseRulesSnapshot, persistRulesSnapshot, activeCloudDestination, isSupabaseDestination, buildLocalCloudData, applyMergedCloudData, triggerFileCloudAutoSync, addSystemNotification };
}
