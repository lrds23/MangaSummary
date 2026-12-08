import AsyncStorage from '@react-native-async-storage/async-storage';
import { DAY_MS, type AutoBackupEntry, type MangaDexChapterResult, type ReadingItem } from './types';
import { parseChapterNum } from './core';
import { normForDup } from './meta-a';

function areTitlesSimilar(a?: string | null, b?: string | null): boolean {
  const na = normForDup(a);
  const nb = normForDup(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const wa = na.split(' ').filter((w) => w.length >= 2);
  const wb = nb.split(' ').filter((w) => w.length >= 2);
  if (wa.length < 2 || wb.length < 2) return false;
  const setA = new Set(wa);
  const setB = new Set(wb);
  let inter = 0;
  for (const w of setA) {
    if (setB.has(w)) inter++;
  }
  const union = new Set([...setA, ...setB]).size;
  return union > 0 && inter / union >= 0.8;
}

export function findDuplicateGroups<T extends ReadingItem>(readings: T[] | null | undefined): T[][] {
  const list = Array.isArray(readings) ? readings : [];
  const visited = new Set<string>();
  const groups: T[][] = [];

  for (let i = 0; i < list.length; i++) {
    const idI = list[i]?.id || `idx_${i}`;
    if (visited.has(idI)) continue;
    const group: T[] = [list[i]];
    for (let j = i + 1; j < list.length; j++) {
      const idJ = list[j]?.id || `idx_${j}`;
      if (visited.has(idJ)) continue;
      if (areTitlesSimilar(list[i]?.title, list[j]?.title)) {
        group.push(list[j]);
        visited.add(idJ);
      }
    }
    if (group.length > 1) {
      visited.add(idI);
      groups.push(group);
    }
  }
  return groups;
}

const AUTO_BACKUPS_KEY = 'auto_backups';
const MAX_AUTO_BACKUPS = 5;

export async function getAutoBackups(): Promise<AutoBackupEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(AUTO_BACKUPS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as AutoBackupEntry[]) : [];
  } catch {
    return [];
  }
}

export async function saveAutoBackup(
  readings: ReadingItem[],
  reason: string = 'Automático'
): Promise<AutoBackupEntry[]> {
  if (!Array.isArray(readings) || readings.length === 0) return getAutoBackups();
  const list = await getAutoBackups();
  const entry: AutoBackupEntry = {
    id: `bkp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
    reason,
    count: readings.length,
    readings,
  };
  const trimmed = [entry, ...list].slice(0, MAX_AUTO_BACKUPS);
  try {
    await AsyncStorage.setItem(AUTO_BACKUPS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
  return trimmed;
}

export async function maybeDailyBackup(readings: ReadingItem[]): Promise<void> {
  if (!Array.isArray(readings) || readings.length === 0) return;
  const list = await getAutoBackups();
  const latest = list[0];
  if (!latest || Date.now() - Number(latest.createdAt || 0) >= DAY_MS) {
    await saveAutoBackup(readings, 'Diário');
  }
}

interface MangaDexFeedEntry {
  id: string;
  attributes?: {
    chapter?: string | null;
    translatedLanguage?: string;
  };
}

interface MangaDexFeedResponse {
  total?: number;
  data?: MangaDexFeedEntry[];
}

export async function checkMangaDexChapter(
  reading: ReadingItem | null | undefined
): Promise<MangaDexChapterResult | null> {
  try {
    const urls = [
      reading?.url,
      ...(Array.isArray(reading?.altUrls) ? reading.altUrls.map((a) => a?.url) : [])
    ].filter((u): u is string => Boolean(u));

    let mangaId = '';
    let chapterId = '';
    for (const u of urls) {
      const titleMatch = String(u).match(
        /mangadex\.org\/title\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
      );
      if (titleMatch) {
        mangaId = titleMatch[1];
        break;
      }
      const chapMatch = String(u).match(
        /mangadex\.org\/chapter\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
      );
      if (chapMatch && !chapterId) {
        chapterId = chapMatch[1];
      }
    }

    if (!mangaId && chapterId) {
      const chRes = await fetch(`https://api.mangadex.org/chapter/${chapterId}`, {
        headers: { Accept: 'application/json' }
      });
      if (chRes.ok) {
        const chJson = (await chRes.json()) as {
          data?: { relationships?: Array<{ type?: string; id?: string }> };
        };
        const rels = Array.isArray(chJson?.data?.relationships) ? chJson.data.relationships : [];
        const mangaRel = rels.find((r) => r.type === 'manga' && r.id);
        if (mangaRel?.id) mangaId = mangaRel.id;
      }
    }

    if (!mangaId) return null;

    const currentNum = parseChapterNum(reading?.chapter);
    const minNum = Number.isFinite(currentNum) ? currentNum : 0;

    const fetchFeedPage = async (offset: number = 0): Promise<MangaDexFeedResponse | null> => {
      const feedUrl = `https://api.mangadex.org/manga/${mangaId}/feed?translatedLanguage[]=pt-br&translatedLanguage[]=en&order[chapter]=asc&limit=100&offset=${offset}`;
      const res = await fetch(feedUrl, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      return (await res.json()) as MangaDexFeedResponse;
    };

    const pickNext = (entries: MangaDexFeedEntry[]): MangaDexFeedEntry | null => {
      let next: MangaDexFeedEntry | null = null;
      let nextNum = Infinity;
      for (const ch of entries) {
        const num = parseChapterNum(ch?.attributes?.chapter);
        if (!Number.isFinite(num) || num <= minNum) continue;
        if (
          num < nextNum ||
          (num === nextNum &&
            ch?.attributes?.translatedLanguage === 'pt-br' &&
            next?.attributes?.translatedLanguage !== 'pt-br')
        ) {
          nextNum = num;
          next = ch;
        }
      }
      return next;
    };

    const firstPage = await fetchFeedPage(0);
    if (!firstPage) return null;
    const total = Number(firstPage.total) || 0;
    let candidate = pickNext(Array.isArray(firstPage.data) ? firstPage.data : []);

    if (!candidate && total > 100) {
      let lo = 100;
      let hi = Math.max(100, total - 1);
      for (let step = 0; step < 6 && lo <= hi; step++) {
        const mid = Math.floor((lo + hi) / 200) * 100 || lo;
        const page = await fetchFeedPage(mid);
        if (!page) break;
        const entries = Array.isArray(page.data) ? page.data : [];
        const nums = entries
          .map((e) => parseChapterNum(e?.attributes?.chapter))
          .filter(Number.isFinite);
        const minOnPage = nums.length ? Math.min(...nums) : Infinity;
        const maxOnPage = nums.length ? Math.max(...nums) : -Infinity;

        const found = pickNext(entries);
        if (found) {
          candidate = found;
          if (minOnPage <= minNum || mid <= 100) break;
          hi = mid - 100;
        } else if (maxOnPage <= minNum) {
          lo = mid + 100;
        } else {
          break;
        }
      }
    }

    if (!candidate || !candidate.attributes?.chapter) return null;

    return {
      latestChapter: String(candidate.attributes.chapter),
      latestChapterUrl: `https://mangadex.org/chapter/${candidate.id}`
    };
  } catch {
    return null;
  }
}

