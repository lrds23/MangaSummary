import { toLocalDateKey } from './urls';
import {
  DAY_MS,
  type DailyActivityPoint,
  type GlobalMarinateRule,
  type LibraryStats,
  type ReadingItem,
} from './types';
import { normalizeSearchText, normalizeSiteStatus, parseChapterNum, parseTags } from './core';

export function computeStats(
  readings: ReadingItem[] | null | undefined,
  filters?: { site?: string; type?: string; genre?: string }
): LibraryStats {
  let list = Array.isArray(readings) ? readings : [];

  const siteFilter = String(filters?.site || '').trim().toLowerCase();
  if (siteFilter) {
    list = list.filter((item) => {
      const pub = String(item.publisher || '').trim().toLowerCase();
      if (pub && pub === siteFilter) return true;
      if (item.url) {
        try {
          const host = new URL(item.url).hostname.replace(/^www\./i, '').toLowerCase();
          if (host === siteFilter) return true;
        } catch {
          // Ignore invalid URL
        }
      }
      return false;
    });
  }

  const typeFilter = String(filters?.type || '').trim();
  if (typeFilter) {
    list = list.filter((item) => (item.type || 'Mangá') === typeFilter);
  }

  const genreFilter = String(filters?.genre || '').trim().toLowerCase();
  if (genreFilter) {
    list = list.filter((item) =>
      parseTags(item.genres).some((g) => g.toLowerCase() === genreFilter)
    );
  }

  const byStatus: Record<string, number> = {};
  const byType: Record<string, number> = {};
  const byGenre: Record<string, { count: number; chapters: number }> = {};
  let totalChapters = 0;
  let favorites = 0;
  const now = Date.now();
  const weekCutoff = now - 7 * DAY_MS;
  const monthCutoff = now - 30 * DAY_MS;
  let chaptersThisWeek = 0;
  let chaptersThisMonth = 0;
  const dayCounts: Record<string, number> = {};

  for (const item of list) {
    const st = item.status || 'Lendo';
    const tp = item.type || 'Mangá';
    byStatus[st] = (byStatus[st] || 0) + 1;
    byType[tp] = (byType[tp] || 0) + 1;
    if (item.isFavorite) favorites++;

    const chapNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
    const wholeChapters = !Number.isNaN(chapNum) && chapNum > 0 ? Math.ceil(chapNum) : 0;
    totalChapters += wholeChapters;

    for (const genre of parseTags(item.genres)) {
      if (!byGenre[genre]) {
        byGenre[genre] = { count: 0, chapters: 0 };
      }
      byGenre[genre].count += 1;
      byGenre[genre].chapters += wholeChapters;
    }

    const history = Array.isArray(item.history) ? item.history : [];
    for (const h of history) {
      const readAt = Number(h?.readAt);
      if (!Number.isFinite(readAt) || readAt <= 0) continue;
      if (readAt >= weekCutoff) chaptersThisWeek++;
      if (readAt >= monthCutoff) chaptersThisMonth++;
      const key = toLocalDateKey(readAt);
      dayCounts[key] = (dayCounts[key] || 0) + 1;
    }
  }

  const today = new Date(now);
  const dailyActivity: DailyActivityPoint[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const date = toLocalDateKey(d.getTime());
    const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    dailyActivity.push({ date, label, count: dayCounts[date] || 0 });
  }

  const todayKey = toLocalDateKey(today.getTime());
  const yesterdayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterdayDate.getTime());
  let streakDays = 0;
  let offset = (dayCounts[todayKey] || 0) > 0 ? 0 : ((dayCounts[yesterdayKey] || 0) > 0 ? 1 : -1);
  if (offset >= 0) {
    while (true) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      const key = toLocalDateKey(d.getTime());
      if (!((dayCounts[key] || 0) > 0)) break;
      streakDays++;
      offset++;
    }
  }

  return {
    total: list.length,
    totalChapters,
    favorites,
    streakDays,
    chaptersThisWeek,
    chaptersThisMonth,
    dailyActivity,
    byStatus,
    byType,
    byGenre
  };
}

export const DEFAULT_GLOBAL_MARINATE_RULE: GlobalMarinateRule = {
  notificationsEnabled: true,
  marinateDays: 0,
  marinateUntil: 0,
  marinateMinChapters: 0,
  updatedAt: 0,
};

export function normalizeGlobalMarinateRule(raw?: unknown): GlobalMarinateRule {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const marinateDays = Math.max(0, Math.floor(Number(obj.marinateDays) || 0));
  const marinateUntil = marinateDays > 0 ? Math.max(0, Number(obj.marinateUntil) || 0) : 0;
  return {
    notificationsEnabled: obj.notificationsEnabled !== false,
    marinateDays,
    marinateUntil,
    marinateMinChapters: Math.max(0, Math.floor(Number(obj.marinateMinChapters) || 0)),
    updatedAt: Math.max(0, Number(obj.updatedAt) || 0),
  };
}

export function hasCustomMarinateOverride(item: ReadingItem | null | undefined): boolean {
  if (!item) return false;
  if (typeof item.hasCustomMarinate === 'boolean') return item.hasCustomMarinate;
  return (
    item.notificationsEnabled === false ||
    Math.max(0, Math.floor(Number(item.marinateDays) || 0)) > 0 ||
    Math.max(0, Number(item.marinateUntil) || 0) > 0 ||
    Math.max(0, Math.floor(Number(item.marinateMinChapters) || 0)) > 0
  );
}

export function shouldNotifyReadingChapter(
  item: ReadingItem | null | undefined,
  candidateLatest: string | number | null | undefined,
  now: number = Date.now(),
  globalRule?: GlobalMarinateRule | null
): boolean {
  if (!item) return false;
  const useCustom = hasCustomMarinateOverride(item);
  const effectiveNotifEnabled = useCustom
    ? item.notificationsEnabled !== false
    : globalRule?.notificationsEnabled !== false;
  if (!effectiveNotifEnabled) return false;

  const until = useCustom
    ? Math.max(0, Number(item.marinateUntil) || 0)
    : Math.max(0, Number(globalRule?.marinateUntil) || 0);
  if (until > 0 && now < until) return false;

  const latestNum = parseChapterNum(candidateLatest);
  if (!Number.isFinite(latestNum)) return false;
  const curNum = parseChapterNum(item.chapter);
  const curSafe = Number.isFinite(curNum) ? curNum : 0;
  if (latestNum <= curSafe) return false;

  const minChapters = useCustom
    ? Math.max(0, Math.floor(Number(item.marinateMinChapters) || 0))
    : Math.max(0, Math.floor(Number(globalRule?.marinateMinChapters) || 0));
  if (minChapters > 0 && latestNum - curSafe < minChapters) return false;

  return true;
}

