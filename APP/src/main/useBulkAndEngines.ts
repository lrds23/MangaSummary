import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Animated, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildSearchUrl } from '../helpers';
import { deleteReading, deleteSearchEngine, upsertBatch, upsertSearchEngine } from '../supabase';
import type { Reading, SearchEngine } from '../types';
import { extractHost, generateId, normalizeEngine, STORAGE_KEYS, type SupabaseReadingItem, type SupabaseSearchEngineItem } from './constants';
export function useBulkAndEngines(s: any) {
  const { readings, notifications, searchEngines, searchHistory, session, cloudConnected, setSelectMode, selectedIds, setSelectedIds, multiSearchQuery, newEngineName, setNewEngineName, newEngineTemplate, setNewEngineTemplate, readingTombstonesRef, engineTombstonesRef, showToast, openUrl, persistReadings, persistEngines, persistSearchHistory, isSupabaseDestination, triggerFileCloudAutoSync, addSystemNotification } = s;

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev: any) => (prev.includes(id) ? prev.filter((x: any) => x !== id) : [...prev, id]));
  }, []);

  const handleBulkStatus = useCallback(
    async (newStatus: string) => {
      if (selectedIds.length === 0) return;
      const now = Date.now();
      const idSet = new Set(selectedIds);
      const changed: Reading[] = [];
      const next = readings.map((r: any) => {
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
      const removedItems = readings.filter((r: any) => idSet.has(r.id));
      await persistReadings(readings.filter((r: any) => !idSet.has(r.id)));
      setSelectedIds([]);
      setSelectMode(false);
      showToast(`${count} leitura(s) excluída(s).`, 'info');
      addSystemNotification('Exclusão em massa', `${count} leitura(s) excluída(s) da biblioteca.`, 'info');
      if (isSupabaseDestination) {
        for (const id of idSet) {
          deleteReading(String(id)).catch(() => {});
        }
      } else {
        const newTombs = removedItems.map((it: any) => ({ ...it, deletedAt: now, updatedAt: now }));
        readingTombstonesRef.current = [
          ...newTombs,
          ...readingTombstonesRef.current.filter((t: any) => !idSet.has(t.id)),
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
      const next = [clean, ...searchHistory.filter((h: any) => h.toLowerCase() !== clean.toLowerCase())].slice(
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
    const enabled = searchEngines.filter((e: any) => e.enabled);
    if (enabled.length === 0) {
      showToast('Nenhum site habilitado na aba Sites.', 'info');
      return;
    }
    recordSearchTerm(q);
    enabled.forEach((eng: any) => {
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
      await persistEngines(searchEngines.map((e: any) => (e.id === engine.id ? updated : e)));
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
      const now = Date.now();
      await persistEngines(searchEngines.filter((e: any) => e.id !== engine.id));
      engineTombstonesRef.current = [
        { id: engine.id, deletedAt: now, updatedAt: now },
        ...engineTombstonesRef.current.filter((t: any) => t.id !== engine.id),
      ].slice(0, 300);
      await AsyncStorage.setItem(
        STORAGE_KEYS.CLOUD_ENGINE_TOMBSTONES,
        JSON.stringify(engineTombstonesRef.current)
      );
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
    () => notifications.filter((n: any) => !n.isRead).length,
    [notifications]
  );

  const enabledEngines = useMemo(() => searchEngines.filter((e: any) => e.enabled), [searchEngines]);

  const isAnyCloudConnected = isSupabaseDestination ? Boolean(session) : cloudConnected;


  return { handleToggleSelect, handleBulkStatus, handleBulkDelete, recordSearchTerm, handleOpenEngineSearch, handleOpenAllEngines, handleToggleEngine, handleAddEngine, handleDeleteEngine, unreadNotifsCount, enabledEngines, isAnyCloudConnected };
}
