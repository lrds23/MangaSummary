import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Animated, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { DEFAULT_SEARCH_ENGINES, DEFAULT_SUPABASE_CONFIG, getDefaultSearchEngines, PALETTES } from '../config';
import { initImageCache } from '../imageCache';
import { DEFAULT_GLOBAL_MARINATE_RULE, getAutoBackups, maybeDailyBackup, normalizeGlobalMarinateRule } from '../helpers';
import { getConfig, getSession, saveConfig, type SiteRuleSnapshotEntry, type SupabaseConfig } from '../supabase';
import type { AppNotification, GlobalMarinateRule, PaletteKey, Reading, SearchEngine } from '../types';
import { normalizeEngine, normalizeNotification, normalizeReading, STORAGE_KEYS } from './constants';
import * as LinkingExpo from 'expo-linking';
import { handleDeepLinkOAuthCallback, handleWebOAuthCallback } from '../supabase';
import { getCloudConfig, getCloudPin, isCloudConnected } from '../cloudSync';
export function useAppEffects(s: any) {
  const { setPaletteKey, setThemeMode, setLayoutPreset, readings, setReadings, notifications, setNotifications, searchEngines, setSearchEngines, searchHistory, setSearchHistory, autoDomains, setAutoDomains, siteRules, setSiteRules, setGlobalMarinateRule, setAutoBackups, setSupabaseConfig, setSession, cloudConfig, setCloudConfig, cloudConnected, setCloudConnected, cloudPin, setCloudPin, appearanceUpdatedAtRef, cloudRulesRef, readingTombstonesRef, notifTombstonesRef, engineTombstonesRef, showToast, latestStateRef, parseRulesSnapshot, runSyncRef } = s;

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
          rawEngineTombs,
          rawGlobalMarinate,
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
          AsyncStorage.getItem(STORAGE_KEYS.CLOUD_ENGINE_TOMBSTONES),
          AsyncStorage.getItem(STORAGE_KEYS.GLOBAL_MARINATE_RULE),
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
        let loadedEngineTombs: Array<{ id: string; deletedAt: number; updatedAt: number }> = [];
        if (rawEngineTombs) {
          try {
            const parsedTombs = JSON.parse(rawEngineTombs) as Array<{ id: string; deletedAt?: number; updatedAt?: number }>;
            if (Array.isArray(parsedTombs)) {
              loadedEngineTombs = parsedTombs
                .filter((t) => t?.id && Number(t.deletedAt) > 0)
                .map((t) => ({ id: String(t.id), deletedAt: Number(t.deletedAt), updatedAt: Number(t.updatedAt) || Number(t.deletedAt) }));
            }
          } catch {
            loadedEngineTombs = [];
          }
        }
        engineTombstonesRef.current = loadedEngineTombs;
        const engineTombMap = new Map(loadedEngineTombs.map((t) => [t.id, t]));

        const parsedEngines: SearchEngine[] = rawEngines
          ? (JSON.parse(rawEngines) as Array<Partial<SearchEngine> & { id: string; template: string }>)
              .map(normalizeEngine)
              .filter((e) => {
                const t = engineTombMap.get(e.id);
                return !(t && t.deletedAt > (Number(e.updatedAt) || 0));
              })
          : getDefaultSearchEngines(loadedEngineTombs);
        const parsedHistory: string[] = rawHistory ? (JSON.parse(rawHistory) as string[]) : [];

        setReadings(parsedReadings);
        setNotifications(parsedNotifs);
        setSearchEngines(parsedEngines);
        setSearchHistory(Array.isArray(parsedHistory) ? parsedHistory : []);

        if (parsedReadings.length > 0) {
          void maybeDailyBackup(parsedReadings).then(() =>
            getAutoBackups().then((bkps: any) => {
              if (mounted) setAutoBackups(bkps);
            })
          );
        } else {
          void getAutoBackups().then((bkps: any) => {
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
        let loadedGlobalMarinate: GlobalMarinateRule = DEFAULT_GLOBAL_MARINATE_RULE;
        if (rawGlobalMarinate) {
          try {
            loadedGlobalMarinate = normalizeGlobalMarinateRule(JSON.parse(rawGlobalMarinate));
          } catch {
            loadedGlobalMarinate = DEFAULT_GLOBAL_MARINATE_RULE;
          }
        }
        if (rawCloudRules) {
          try {
            const rawParsed = JSON.parse(rawCloudRules) as Record<string, unknown>;
            const snap = parseRulesSnapshot(rawParsed, Array.isArray(parsedHistory) ? parsedHistory : []);
            cloudRulesRef.current = snap as unknown as Record<string, unknown>;
            loadedAutoDomains = snap.autoDomains;
            loadedSiteRules = snap.siteRules;
            if (snap.globalMarinate && (!rawGlobalMarinate || (snap.globalMarinate.updatedAt || 0) > (loadedGlobalMarinate.updatedAt || 0))) {
              loadedGlobalMarinate = snap.globalMarinate;
            }
            setAutoDomains(loadedAutoDomains);
            setSiteRules(loadedSiteRules);
          } catch {
            cloudRulesRef.current = null;
          }
        }
        setGlobalMarinateRule(loadedGlobalMarinate);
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
          activeCfg = DEFAULT_SUPABASE_CONFIG as SupabaseConfig;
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
          searchEngines: parsedEngines,
          searchHistory: Array.isArray(parsedHistory) ? parsedHistory : [],
          autoDomains: loadedAutoDomains,
          siteRules: loadedSiteRules,
          globalMarinateRule: loadedGlobalMarinate,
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

  return {  };
}
