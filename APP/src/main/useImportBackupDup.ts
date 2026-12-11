import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Animated, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  fetchAniListMangaList, findDuplicateGroups, getAutoBackups, mergeDuplicateGroup,
  mergeImportedReading, normForDup, parseMalXml, saveAutoBackup, type AutoBackupEntry,
} from '../helpers';
import { deleteReading, pushRulesMetadata, upsertBatch, upsertReading, type SiteRuleSnapshotEntry } from '../supabase';
import type { Reading } from '../types';
import { extractHost, generateId, normalizeReading, STORAGE_KEYS, type SupabaseReadingItem } from './constants';
export function useImportBackupDup(s: any) {
  const { readings, autoDomains, siteRules, setAutoBackups, session, readingTombstonesRef, showToast, persistReadings, persistRulesSnapshot, isSupabaseDestination, triggerFileCloudAutoSync } = s;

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
        autoDomains.filter((d: any) => d !== domain),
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

  const handleSaveSiteRule = useCallback(
    async (rule: SiteRuleSnapshotEntry, previousHost?: string) => {
      const host = String(rule.host || '')
        .trim()
        .replace(/^https?:\/\//i, '')
        .replace(/^www\./i, '')
        .split('/')[0]
        .toLowerCase();
      if (!host) return;
      const next: Record<string, SiteRuleSnapshotEntry> = { ...siteRules };
      if (previousHost && previousHost !== host) {
        delete next[previousHost];
      }
      next[host] = {
        ...rule,
        host,
        manual: true,
        locked: true,
        updatedAt: Date.now(),
      };
      await persistRulesSnapshot(autoDomains, next);
      showToast(`Regra de "${host}" salva e protegida.`, 'success');
    },
    [autoDomains, persistRulesSnapshot, showToast, siteRules]
  );

  const handleUnlockSiteRule = useCallback(
    async (host: string) => {
      const existing = siteRules[host];
      if (!existing) return;
      const next: Record<string, SiteRuleSnapshotEntry> = {
        ...siteRules,
        [host]: {
          ...existing,
          manual: false,
          locked: false,
          updatedAt: Date.now(),
        },
      };
      await persistRulesSnapshot(autoDomains, next);
      showToast(`Regra de "${host}" desbloqueada para auto-aprendizado.`, 'info');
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
        const existingIdx = working.findIndex((r: any) => {
          if (normForDup(r.title) === incNorm) return true;
          return (r.altTitles || []).some((a: any) => normForDup(a.title) === incNorm);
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
      const restored = backup.readings.map((r: any) =>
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
      const removedObjects = readings.filter((r: any) => removedSet.has(r.id));
      const nextReadings = readings
        .filter((r: any) => !removedSet.has(r.id))
        .map((r: any) => (r.id === normalizedMerged.id ? normalizedMerged : r));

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
        const newTombs = removedObjects.map((it: any) => ({ ...it, deletedAt: now, updatedAt: now }));
        readingTombstonesRef.current = [
          ...newTombs,
          ...readingTombstonesRef.current.filter((t: any) => !removedSet.has(t.id)),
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

  return { handleAddAutoDomain, handleRemoveAutoDomain, handleRemoveSiteRule, handleSaveSiteRule, handleUnlockSiteRule, refreshBackupsList, importReadingsList, handleImportMalXml, handleImportAniList, handleCreateBackup, handleRestoreBackup, handleFindDuplicates, handleMergeDuplicateGroup };
}
