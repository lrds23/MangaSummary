import { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { PROVIDER_LABELS } from '../cloudSync';
import type { AppNotification, Reading, SearchEngine } from '../types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  pullReadingsOnly, pushReadingsOnly,
  syncNotifications, syncReadings, syncRulesMetadata, syncSearchEngines,
} from '../supabase';
import { runCloudFileSync } from '../cloudSync';
import { mergeAltTitles, mergeRelations } from '../helpers';
import { normalizeEngine, normalizeNotification, normalizeReading, STORAGE_KEYS, type SupabaseNotificationItem, type SupabaseReadingItem, type SupabaseSearchEngineItem } from './constants';
export function useSyncEngine(s: any) {
  const { readings, setAutoDomains, setSiteRules, setGlobalMarinateRule, setSyncing, setLastSyncedAt, setLastCloudSyncError, filterDrawerOpen, cloudRulesRef, filterAnim, showToast, persistReadings, persistNotifications, persistEngines, persistSearchHistory, latestStateRef, parseRulesSnapshot, buildLocalCloudData, applyMergedCloudData, addSystemNotification } = s;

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
            setLastCloudSyncError?.(null);
            setLastSyncedAt(Date.now());
            if (!silent) {
              showToast(
                `Sincronizado com ${res.label || (PROVIDER_LABELS as Record<string, string>)[dest]}!`,
                'success'
              );
            }
          } else if (!silent) {
            showToast(
              `Conecte-se ao ${(PROVIDER_LABELS as Record<string, string>)[dest]} nas Configurações.`,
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
            globalMarinate: latestStateRef.current.globalMarinateRule,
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
          const normalized = rRes.readings.map((item: any) =>
            normalizeReading(item as unknown as Partial<Reading> & { id: string; title: string; url: string })
          );
          await persistReadings(normalized);
        }
        if (nRes.synced) {
          const normalizedNotifs = nRes.notifications.map((item: any) =>
            normalizeNotification(item as unknown as Partial<AppNotification> & { id: string })
          );
          await persistNotifications(normalizedNotifs);
        }
        if (eRes.synced && eRes.engines.length > 0) {
          const normalizedEngines = eRes.engines.map((item: any) =>
            normalizeEngine(item as unknown as Partial<SearchEngine> & { id: string; template: string })
          );
          await persistEngines(normalizedEngines);
        }
        if (rulesRes.synced && rulesRes.rules) {
          const parsedRules = parseRulesSnapshot(rulesRes.rules, latestStateRef.current.searchHistory);
          cloudRulesRef.current = parsedRules as unknown as Record<string, unknown>;
          setAutoDomains(parsedRules.autoDomains);
          setSiteRules(parsedRules.siteRules);
          if (parsedRules.globalMarinate) {
            setGlobalMarinateRule(parsedRules.globalMarinate);
            latestStateRef.current = { ...latestStateRef.current, globalMarinateRule: parsedRules.globalMarinate };
            await AsyncStorage.setItem(STORAGE_KEYS.GLOBAL_MARINATE_RULE, JSON.stringify(parsedRules.globalMarinate));
          }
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
          setLastCloudSyncError?.(null);
          setLastSyncedAt(Date.now());
          if (!silent) showToast('Sincronizado com a nuvem!', 'success');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao sincronizar.';
        setLastCloudSyncError?.(msg);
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
          setLastCloudSyncError?.(null);
          setLastSyncedAt(Date.now());
          const liveCount = res.merged.readings.filter((r: any) => !(Number(r.deletedAt) > 0)).length;
          showToast(
            `Enviado para ${res.label || (PROVIDER_LABELS as Record<string, string>)[dest]} (${liveCount} obra(s))!`,
            'success'
          );
        } else {
          showToast(`Conecte-se ao ${(PROVIDER_LABELS as Record<string, string>)[dest]} para enviar.`, 'error');
        }
        return;
      }

      const res = await pushReadingsOnly(readings as unknown as SupabaseReadingItem[]);
      if (res.synced) {
        setLastCloudSyncError?.(null);
        setLastSyncedAt(Date.now());
        showToast(`Enviado para a nuvem (${res.count} obra(s))!`, 'success');
      } else {
        showToast('Conecte-se ao Supabase para enviar.', 'error');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar para a nuvem.';
      setLastCloudSyncError?.(msg);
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
          setLastCloudSyncError?.(null);
          setLastSyncedAt(Date.now());
          const liveCount = res.merged.readings.filter((r: any) => !(Number(r.deletedAt) > 0)).length;
          showToast(
            `Recebido de ${res.label || (PROVIDER_LABELS as Record<string, string>)[dest]} (${liveCount} obra(s))!`,
            'success'
          );
        } else {
          showToast(`Conecte-se ao ${(PROVIDER_LABELS as Record<string, string>)[dest]} para receber.`, 'error');
        }
        return;
      }

      const res = await pullReadingsOnly();
      if (res.synced) {
        const normalized = res.readings.map((item: any) =>
          normalizeReading(item as unknown as Partial<Reading> & { id: string; title: string; url: string })
        );
        await persistReadings(normalized);
        setLastCloudSyncError?.(null);
        setLastSyncedAt(Date.now());
        showToast(`Recebido da nuvem (${normalized.length} obra(s))!`, 'success');
      } else {
        showToast('Conecte-se ao Supabase para receber.', 'error');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao receber da nuvem.';
      setLastCloudSyncError?.(msg);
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

  return { syncInProgressRef, runSync, runSyncRef, handlePushOnlySync, handlePullOnlySync };
}
