import type { AppNotification, Reading } from '../types';
import { computeChaptersToRead, parseChapterNum } from './core';

export const CHAPTER_NOTIF_RETENTION_MS = 3 * 86_400_000;

function formatDeltaCount(rawDelta: number): number {
  if (!Number.isFinite(rawDelta) || rawDelta <= 0) return 1;
  return Number.isInteger(rawDelta) ? rawDelta : Number(rawDelta.toFixed(1));
}

export function formatGroupedChapterTitle(
  title: string,
  delta: number,
  latestChapter: string
): string {
  const unit = delta === 1 ? 'novo capítulo' : 'novos capítulos';
  return `${title} • +${delta} ${unit} (até Cap. ${latestChapter})`;
}

export function upsertGroupedChapterNotification(
  notifications: AppNotification[],
  item: Reading,
  latestChapter: string,
  now: number = Date.now(),
  chapterUrl?: string
): {
  notifications: AppNotification[];
  notification: AppNotification;
  removedIds: string[];
} {
  const notifId = `chap_${item.id}`;
  const rawDelta = computeChaptersToRead({ ...item, latestChapter });
  const delta = formatDeltaCount(rawDelta);
  const formattedTitle = formatGroupedChapterTitle(item.title, delta, latestChapter);

  const removedIds: string[] = [];
  const rest: AppNotification[] = [];
  for (const n of notifications) {
    if (!n) continue;
    const isSameGroup =
      n.id === notifId ||
      ((n.type === 'chapter' || n.type === 'new_chapter') && n.readingId === item.id);
    if (isSameGroup) {
      if (n.id !== notifId) removedIds.push(n.id);
      continue;
    }
    rest.push(n);
  }

  const groupedNotif: AppNotification = {
    id: notifId,
    type: 'chapter',
    title: formattedTitle,
    message: `Cap. ${item.chapter || '0'} → Cap. ${latestChapter}`,
    url: chapterUrl || item.latestChapterUrl || item.url || '',
    readingId: item.id,
    chapter: String(latestChapter),
    isRead: false,
    readAt: 0,
    createdAt: now,
    updatedAt: now,
  };

  return {
    notifications: [groupedNotif, ...rest],
    notification: groupedNotif,
    removedIds,
  };
}

export function cleanupChapterNotifications(
  notifications: AppNotification[],
  readings: Reading[],
  now: number = Date.now(),
  retentionMs: number = CHAPTER_NOTIF_RETENTION_MS
): {
  notifications: AppNotification[];
  removed: AppNotification[];
  removedIds: string[];
} {
  const readingMap = new Map<string, Reading>();
  for (const r of readings) {
    if (r?.id) readingMap.set(r.id, r);
  }

  const kept: AppNotification[] = [];
  const removed: AppNotification[] = [];

  for (const n of notifications) {
    if (!n) continue;
    const isChapter = n.type === 'chapter' || n.type === 'new_chapter';
    if (!isChapter) {
      kept.push(n);
      continue;
    }

    const r = n.readingId ? readingMap.get(n.readingId) : undefined;
    if (r) {
      const curNum = parseChapterNum(r.chapter);
      const targetNum = parseChapterNum(n.chapter || r.latestChapter);
      if (Number.isFinite(curNum) && Number.isFinite(targetNum) && curNum >= targetNum) {
        removed.push(n);
        continue;
      }
    }

    if (n.isRead) {
      const readTs = Number(n.readAt || n.updatedAt || n.createdAt) || 0;
      if (readTs > 0 && now - readTs >= retentionMs) {
        removed.push(n);
        continue;
      }
    }

    kept.push(n);
  }

  return {
    notifications: kept,
    removed,
    removedIds: removed.map((n) => n.id),
  };
}
