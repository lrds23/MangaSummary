import { useCallback } from 'react';
import { Alert, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { invalidateCoverCache } from '../imageCache';
import { deleteNotification, deleteReading, upsertReading, type SiteRuleSnapshotEntry } from '../supabase';
import {
  applyAutoCompleteReadingStatus, cleanupChapterNotifications, ensureChapterUrl, getFallbackChapterUrl, incrementChapterString, isSiteRuleLocked, learnSiteRuleFromUrl,
  normalizeAltTitles, normalizeCoverUrl, normalizeRelations, normalizeSiteStatus, parseChapterNum, recordHistory, type SiteRuleInput,
} from '../helpers';
import type { ReadingFormData } from '../components/Modals';
import type { Reading } from '../types';
import { generateId, normalizeReading, STORAGE_KEYS, type SupabaseReadingItem } from './constants';
export function useReadingActions(s: any) {
  const { readings, notifications, autoDomains, siteRules, session, setFormModalVisible, editingReading, setEditingReading, setRecoveringReading, setCoverRetryNonces, refreshingCovers, setRefreshingCovers, setRefreshCoversProgress, setHistoryVisible, setHistoryQuery, readingTombstonesRef, notifTombstonesRef, showToast, persistReadings, persistNotifications, persistRulesSnapshot, isSupabaseDestination, triggerFileCloudAutoSync, addSystemNotification } = s;

  const autoCleanNotifs = useCallback(async (nextList: Reading[], now = Date.now()) => {
    const cleaned = cleanupChapterNotifications(notifications, nextList, now);
    if (cleaned.removed.length === 0) return;
    await persistNotifications(cleaned.notifications);
    if (isSupabaseDestination && session) {
      for (const id of cleaned.removedIds) deleteNotification(id).catch(() => {});
    } else if (!isSupabaseDestination) {
      const remIds = new Set(cleaned.removedIds);
      notifTombstonesRef.current = [...cleaned.removed.map((n: any) => ({ ...n, deletedAt: now, updatedAt: now })), ...notifTombstonesRef.current.filter((t: any) => !remIds.has(t.id))].slice(0, 300);
      await AsyncStorage.setItem(STORAGE_KEYS.CLOUD_NOTIF_TOMBSTONES, JSON.stringify(notifTombstonesRef.current));
    }
  }, [isSupabaseDestination, notifications, persistNotifications, session]);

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
        const marinateDays = Math.max(0, Math.floor(Number(data.marinateDays) || 0));
        const marinateMinChapters = Math.max(0, Math.floor(Number(data.marinateMinChapters) || 0));
        const notificationsEnabled = data.notificationsEnabled !== false;
        const marinateUntil =
          marinateDays <= 0
            ? 0
            : data.marinateUntil && data.marinateUntil > 0
              ? data.marinateUntil
              : now + marinateDays * 86_400_000;
        const hasCustomMarinate =
          !notificationsEnabled || marinateDays > 0 || marinateUntil > 0 || marinateMinChapters > 0;

        savedItem = applyAutoCompleteReadingStatus({
          ...editingReading,
          ...data,
          altTitles: normalizeAltTitles(data.altTitles),
          relations: normalizeRelations(data.relations),
          siteStatus: nextSiteStatus,
          releaseDay: nextReleaseDay,
          history: nextHistory,
          latestChapter: nextLatestChapter,
          latestChapterUrl: nextLatestChapterUrl,
          notificationsEnabled,
          marinateDays,
          marinateUntil,
          marinateMinChapters,
          hasCustomMarinate,
          updatedAt: now,
        });
        nextReadings = readings.map((r: any) => (r.id === editingReading.id ? savedItem : r));
      } else {
        const nextUrl = ensureChapterUrl(
          data.url,
          data.chapter,
          null,
          '',
          siteRules as Record<string, SiteRuleInput>
        );
        const marinateDays = Math.max(0, Math.floor(Number(data.marinateDays) || 0));
        const marinateMinChapters = Math.max(0, Math.floor(Number(data.marinateMinChapters) || 0));
        const notificationsEnabled = data.notificationsEnabled !== false;
        const marinateUntil =
          marinateDays <= 0
            ? 0
            : data.marinateUntil && data.marinateUntil > 0
              ? data.marinateUntil
              : now + marinateDays * 86_400_000;
        const hasCustomMarinate =
          !notificationsEnabled || marinateDays > 0 || marinateUntil > 0 || marinateMinChapters > 0;
        savedItem = applyAutoCompleteReadingStatus(normalizeReading({
          id: generateId('rd'),
          ...data,
          altTitles: normalizeAltTitles(data.altTitles),
          relations: normalizeRelations(data.relations),
          isFavorite: false,
          history: data.chapter && data.chapter !== '0' ? recordHistory([], data.chapter, nextUrl) : [],
          altUrls: [],
          notificationsEnabled,
          marinateDays,
          marinateUntil,
          marinateMinChapters,
          hasCustomMarinate,
          createdAt: now,
          updatedAt: now,
        }));
        nextReadings = [savedItem, ...readings];
      }

      await persistReadings(nextReadings);
      await autoCleanNotifs(nextReadings, now);

      if (data.url && data.chapter && data.chapter !== '0') {
        const learned = learnSiteRuleFromUrl(data.url, data.chapter, siteRules as Record<string, SiteRuleInput>);
        if (learned) {
          const existingRule = siteRules[learned.host];
          if (!isSiteRuleLocked(existingRule) && (!existingRule || existingRule.template !== learned.template)) {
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
        setCoverRetryNonces((prev: any) => ({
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
    [autoDomains, autoCleanNotifs, editingReading, isSupabaseDestination, persistReadings, persistRulesSnapshot, readings, session, showToast, siteRules, triggerFileCloudAutoSync]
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
      setCoverRetryNonces((prev: any) => ({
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
      const nextReadings = readings.map((r: any) => (r.id === item.id ? updated : r));
      await persistReadings(nextReadings);
      if (isSupabaseDestination && session) {
        upsertReading(updated as unknown as SupabaseReadingItem).catch(() => {});
      } else {
        triggerFileCloudAutoSync();
      }
      if (oldNormalized) {
        await invalidateCoverCache(oldNormalized, item.url, isPcProxy);
      }
      setCoverRetryNonces((prev: any) => ({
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
    const withCover = readings.filter((r: any) => Boolean(r.coverUrl?.trim()));
    if (withCover.length === 0) {
      showToast('Nenhuma obra possui capa configurada.', 'info');
      return;
    }
    setRefreshingCovers(true);
    setRefreshCoversProgress({ current: 0, total: withCover.length });
    try {
      const isPcProxy =
        Platform.OS === 'web' &&
        typeof window !== 'undefined' &&
        (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
        window.location.port === '48723';
      let completed = 0;
      await Promise.all(
        withCover.map((item: any) =>
          invalidateCoverCache(normalizeCoverUrl(item.coverUrl), item.url, isPcProxy)
            .catch(() => {})
            .finally(() => {
              completed += 1;
              setRefreshCoversProgress({ current: completed, total: withCover.length });
            })
        )
      );
      setCoverRetryNonces((prev: any) => {
        const next = { ...prev };
        readings.forEach((r: any) => {
          next[r.id] = (next[r.id] || 0) + 1;
        });
        return next;
      });
      const msg = `Cache de ${withCover.length} ${withCover.length === 1 ? 'capa' : 'capas'} limpo. Recarregando imagens...`;
      showToast(msg, 'success');
      await addSystemNotification('Capas atualizadas', msg, 'info');
    } finally {
      setRefreshingCovers(false);
      setRefreshCoversProgress(null);
    }
  }, [addSystemNotification, readings, refreshingCovers, setCoverRetryNonces, setRefreshCoversProgress, setRefreshingCovers, showToast]);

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

      const updated: Reading = applyAutoCompleteReadingStatus({
        ...item,
        chapter: nextChap,
        history: nextHistory,
        latestChapter: nextLatestChapter,
        latestChapterUrl: nextLatestChapterUrl,
        updatedAt: Date.now(),
      });

      const nextReadings = readings.map((r: any) => (r.id === item.id ? updated : r));
      await persistReadings(nextReadings);
      await autoCleanNotifs(nextReadings);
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
      await persistReadings(readings.map((r: any) => (r.id === item.id ? updated : r)));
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
      const nextReadings = readings.filter((r: any) => r.id !== item.id);
      await persistReadings(nextReadings);
      showToast(`"${item.title}" excluído.`, 'info');
      if (isSupabaseDestination) {
        deleteReading(item.id).catch(() => {});
      } else {
        readingTombstonesRef.current = [
          { ...item, deletedAt: now, updatedAt: now },
          ...readingTombstonesRef.current.filter((t: any) => t.id !== item.id),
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

  return { handleSaveReading, handleOpenHistory, handleOpenEdit, handleOpenCoverRecovery, handleRetryCoverReload, handleSaveNewCoverUrl, handleRefreshAllCovers, handlePlusOne, handleToggleFavorite, performDeleteReading, handleDeleteReading };
}
