import { useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyAutoCompleteReadingStatus, checkMangaDexChapter, cleanupChapterNotifications, parseChapterNum, shouldNotifyReadingChapter, upsertGroupedChapterNotification } from '../helpers';
import { deleteNotification, upsertBatch, upsertNotification } from '../supabase';
import type { AppNotification, Reading } from '../types';
import { generateId, STORAGE_KEYS, type SupabaseNotificationItem, type SupabaseReadingItem } from './constants';
export function useNotificationsAndUpdates(s: any) {
  const { readings, notifications, globalMarinateRule, session, checkingUpdates, setCheckingUpdates, setCheckUpdatesProgress, notifTombstonesRef, showToast, persistReadings, persistNotifications, isSupabaseDestination, triggerFileCloudAutoSync, addSystemNotification } = s;

  const handleCheckUpdates = useCallback(async () => {
    if (checkingUpdates) return;
    const candidates = readings.filter((r: any) => {
      if ((r.status || 'Lendo') !== 'Lendo') return false;
      const urls = [r.url, ...(r.altUrls || []).map((a: any) => a.url)];
      return urls.some((u) => /mangadex\.org/i.test(String(u || '')));
    });

    if (candidates.length === 0) {
      showToast('Nenhuma leitura "Lendo" do MangaDex encontrada.', 'info');
      return;
    }

    setCheckingUpdates(true);
    setCheckUpdatesProgress({ current: 0, total: candidates.length });
    try {
      let processed = 0;
      let updatedCount = 0;
      const now = Date.now();
      const updatedMap = new Map<string, Reading>();
      let workingNotifs: AppNotification[] = [...notifications];
      const upsertedNotifs: AppNotification[] = [];
      const removedLegacyIds: string[] = [];

      for (const item of candidates) {
        const res = await checkMangaDexChapter(item);
        processed += 1;
        setCheckUpdatesProgress({ current: processed, total: candidates.length });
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
        const hadExpiredTimeHold =
          (Number(item.marinateUntil) || 0) > 0 && now >= Number(item.marinateUntil);
        const canNotify = shouldNotifyReadingChapter(item, res.latestChapter, now, globalMarinateRule);

        if (shouldSaveLatest || (canNotify && hadExpiredTimeHold)) {
          const resetHold =
            canNotify && hadExpiredTimeHold
              ? {
                  marinateUntil: 0,
                  marinateDays: 0,
                  hasCustomMarinate:
                    item.notificationsEnabled === false ||
                    Math.max(0, Math.floor(Number(item.marinateMinChapters) || 0)) > 0,
                }
              : {};
          const updatedItem: Reading = applyAutoCompleteReadingStatus({
            ...item,
            ...(shouldSaveLatest
              ? { latestChapter: res.latestChapter, latestChapterUrl: res.latestChapterUrl, updatedAt: now }
              : {}),
            ...resetHold,
          });
          updatedMap.set(item.id, updatedItem);

          if (canNotify && (isNewChapterForUser || hadExpiredTimeHold)) {
            updatedCount++;
            const resNotif = upsertGroupedChapterNotification(
              workingNotifs,
              updatedItem,
              res.latestChapter,
              now,
              res.latestChapterUrl
            );
            workingNotifs = resNotif.notifications;
            upsertedNotifs.push(resNotif.notification);
            removedLegacyIds.push(...resNotif.removedIds);
          }
        }
      }

      const nextReadingsList = updatedMap.size > 0
        ? readings.map((r: any) => updatedMap.get(r.id) || r)
        : readings;
      if (updatedMap.size > 0) {
        await persistReadings(nextReadingsList);
        if (isSupabaseDestination && session) {
          await upsertBatch(Array.from(updatedMap.values()) as unknown as SupabaseReadingItem[]).catch(
            () => {}
          );
        }
      }

      const cleaned = cleanupChapterNotifications(workingNotifs, nextReadingsList, now);
      const hasNotifChanges = updatedCount > 0 || cleaned.removed.length > 0 || removedLegacyIds.length > 0;
      if (hasNotifChanges) {
        await persistNotifications(cleaned.notifications);
        if (isSupabaseDestination && session) {
          for (const n of upsertedNotifs) {
            await upsertNotification(n as unknown as SupabaseNotificationItem).catch(() => {});
          }
          for (const rid of [...removedLegacyIds, ...cleaned.removedIds]) {
            await deleteNotification(rid).catch(() => {});
          }
        } else if (cleaned.removed.length > 0 || removedLegacyIds.length > 0) {
          const tombIds = new Set([...cleaned.removedIds, ...removedLegacyIds]);
          const tombItems = [
            ...cleaned.removed,
            ...notifications.filter((n: any) => removedLegacyIds.includes(n.id)),
          ];
          notifTombstonesRef.current = [
            ...tombItems.map((n: any) => ({ ...n, deletedAt: now, updatedAt: now })),
            ...notifTombstonesRef.current.filter((t: any) => !tombIds.has(t.id)),
          ].slice(0, 300);
          await AsyncStorage.setItem(
            STORAGE_KEYS.CLOUD_NOTIF_TOMBSTONES,
            JSON.stringify(notifTombstonesRef.current)
          );
        }
      }

      if (updatedCount > 0) {
        showToast(`${updatedCount} novo(s) capítulo(s) encontrado(s)!`, 'success');
      } else {
        showToast('Tudo em dia! Nenhum capítulo novo encontrado.', 'info');
        addSystemNotification('Verificação MangaDex', 'Tudo em dia! Nenhum capítulo novo encontrado.', 'info');
      }
      if (!isSupabaseDestination && (updatedMap.size > 0 || hasNotifChanges)) {
        triggerFileCloudAutoSync();
      }
    } catch {
      showToast('Erro ao verificar capítulos no MangaDex.', 'error');
      addSystemNotification('Erro no MangaDex', 'Erro ao verificar capítulos no MangaDex.', 'error');
    } finally {
      setCheckingUpdates(false);
      setCheckUpdatesProgress(null);
    }
  }, [addSystemNotification, checkingUpdates, globalMarinateRule, isSupabaseDestination, notifications, persistNotifications, persistReadings, readings, session, setCheckUpdatesProgress, setCheckingUpdates, showToast, triggerFileCloudAutoSync]);

  // Notifications handlers
  const handleMarkSelectedNotifsRead = useCallback(
    async (ids: string[]) => {
      const now = Date.now();
      const applyAll = !ids || ids.length === 0;
      const idSet = new Set(ids);
      const changed: AppNotification[] = [];
      const next = notifications.map((n: any) => {
        if (!applyAll && !idSet.has(n.id)) return n;
        if (n.isRead) return n;
        const up = { ...n, isRead: true, readAt: now, updatedAt: now };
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
      const next = notifications.map((n: any) => {
        if (n.id !== id) return n;
        const nextRead = !n.isRead;
        target = { ...n, isRead: nextRead, readAt: nextRead ? now : 0, updatedAt: now };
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
      const target = notifications.find((n: any) => n.id === id);
      await persistNotifications(notifications.filter((n: any) => n.id !== id));
      if (isSupabaseDestination) {
        deleteNotification(id).catch(() => {});
      } else {
        if (target) {
          notifTombstonesRef.current = [
            { ...target, deletedAt: now, updatedAt: now },
            ...notifTombstonesRef.current.filter((t: any) => t.id !== id),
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
      const removed = notifications.filter((n: any) => (applyAll ? Boolean(n.id) : idSet.has(n.id)));
      const remaining = applyAll ? [] : notifications.filter((n: any) => !idSet.has(n.id));
      await persistNotifications(remaining);
      if (isSupabaseDestination) {
        if (session) {
          for (const n of removed) {
            deleteNotification(n.id).catch(() => {});
          }
        }
      } else if (removed.length > 0) {
        const remIds = new Set(removed.map((n: any) => n.id));
        notifTombstonesRef.current = [
          ...removed.map((n: any) => ({ ...n, deletedAt: now, updatedAt: now })),
          ...notifTombstonesRef.current.filter((t: any) => !remIds.has(t.id)),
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

  return { handleCheckUpdates, handleMarkSelectedNotifsRead, handleToggleNotifRead, handleDeleteNotif, handleDeleteSelectedNotifs };
}
