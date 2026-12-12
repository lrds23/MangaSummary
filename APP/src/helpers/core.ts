import type { AltTitle, RelationEntry, WorkStatusCategory } from '../types';
import { MAX_HISTORY, DAY_MS, type HistoryEntry, type ReadingItem } from './types';

export function normalizeCoverUrl(rawUrl?: string | null): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) return `https:${trimmed.replace(/ /g, '%20')}`;
  return trimmed.replace(/ /g, '%20');
}

const ALLOWED_ALT_TITLE_SOURCES = new Set([
  'site',
  'anilist',
  'mangadex',
  'jikan',
  'mangaupdates',
  'kitsu',
  'metron',
  'manual',
]);

export function normalizeAltTitles(raw: unknown): AltTitle[] {
  if (!Array.isArray(raw)) return [];
  const map = new Map<string, AltTitle>();
  for (const entry of raw) {
    let title = '';
    let source = 'manual';
    let lang = '';
    if (typeof entry === 'string') {
      title = entry.trim();
    } else if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      title = String(obj.title ?? '').trim();
      const rawSource = String(obj.source ?? '').trim().toLowerCase();
      source = ALLOWED_ALT_TITLE_SOURCES.has(rawSource) ? rawSource : 'manual';
      lang = String(obj.lang ?? '').trim();
    }
    if (!title) continue;
    const key = title.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      if (!existing.lang && lang) {
        existing.lang = lang;
      }
      continue;
    }
    map.set(key, lang ? { title, source, lang } : { title, source });
  }
  return Array.from(map.values());
}

export function mergeAltTitles(...lists: Array<AltTitle[] | undefined>): AltTitle[] {
  const combined: unknown[] = [];
  for (const list of lists) {
    if (Array.isArray(list)) {
      combined.push(...list);
    }
  }
  return normalizeAltTitles(combined);
}

function normRelationTitle(str?: string | null): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeRelations(raw: unknown): RelationEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Map<string, RelationEntry>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const rawType = String(obj.relation_type ?? obj.relationType ?? obj.type ?? '')
      .trim()
      .toLowerCase();
    if (rawType !== 'sequel' && rawType !== 'prequel') continue;
    const title = String(obj.title ?? '').trim();
    if (!title) continue;

    const key = `${rawType}|${normRelationTitle(title) || title.toLowerCase()}`;
    const source = obj.source ? String(obj.source).trim().toLowerCase() : '';
    const externalId =
      obj.external_id !== undefined && obj.external_id !== null && String(obj.external_id).trim()
        ? String(obj.external_id).trim()
        : '';
    const url = obj.url ? String(obj.url).trim() : '';

    const existing = seen.get(key);
    if (!existing) {
      const clean: RelationEntry = { relation_type: rawType, title };
      if (source) clean.source = source;
      if (externalId) clean.external_id = externalId;
      if (url) clean.url = url;
      seen.set(key, clean);
    } else {
      if (!existing.url && url) existing.url = url;
      if (!existing.external_id && externalId) existing.external_id = externalId;
      if (!existing.source && source) existing.source = source;
    }
  }
  return Array.from(seen.values());
}

export function mergeRelations(...lists: Array<RelationEntry[] | undefined>): RelationEntry[] {
  const combined: unknown[] = [];
  for (const list of lists) {
    if (Array.isArray(list)) {
      combined.push(...list);
    }
  }
  return normalizeRelations(combined);
}

export function normalizeSearchText(str?: string | null): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeText(str?: string | null): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const SITE_STATUS_MAP: Record<string, string> = {
  ongoing: 'On Going', 'on going': 'On Going', releasing: 'On Going', publishing: 'On Going',
  'em lancamento': 'On Going', 'em andamento': 'On Going', publicando: 'On Going',
  ativo: 'On Going', current: 'On Going', serializing: 'On Going',
  hiatus: 'Hiatus', 'on hiatus': 'Hiatus', 'em hiato': 'Hiatus',
  'indefinite hiatus': 'Hiatus', 'short hiatus': 'Hiatus',
  completed: 'Completa', complete: 'Completa', completa: 'Completa', completo: 'Completa',
  finished: 'Completa', finalizado: 'Completa', finalizada: 'Completa',
  concluido: 'Completa', concluida: 'Completa', ended: 'Completa',
  dropped: 'Dropped', abandonado: 'Dropped', abandonada: 'Dropped',
  parada: 'Parada', stalled: 'Parada', pausado: 'Parada', pausada: 'Parada',
  cancelled: 'Cancelada', canceled: 'Cancelada', cancelada: 'Cancelada', cancelado: 'Cancelada',
  discontinued: 'Cancelada', descontinuado: 'Cancelada', descontinuada: 'Cancelada',
  axed: 'Axed', axe: 'Axed', machadado: 'Axed',
};

export function normalizeSiteStatus(raw?: string | null): string {
  const norm = normalizeText(raw);
  if (!norm) return '';
  return SITE_STATUS_MAP[norm] || '';
}

export function getWorkStatusCategory(siteStatus?: string | null): WorkStatusCategory {
  const canonical = normalizeSiteStatus(siteStatus);
  const norm = normalizeText(canonical || siteStatus);
  if (!norm) return '';
  if (
    canonical === 'Hiatus' ||
    canonical === 'Parada' ||
    norm === 'hiatus' ||
    norm === 'on hiatus' ||
    norm === 'em hiato' ||
    norm === 'parada' ||
    norm === 'stalled' ||
    norm === 'pausado' ||
    norm === 'pausada'
  ) {
    return 'hiatus';
  }
  if (
    canonical === 'On Going' ||
    norm === 'ongoing' ||
    norm === 'on going' ||
    norm === 'releasing' ||
    norm === 'publishing' ||
    norm === 'em lancamento' ||
    norm === 'em andamento' ||
    norm === 'publicando' ||
    norm === 'ativo'
  ) {
    return 'ongoing';
  }
  if (
    canonical === 'Completa' ||
    norm === 'completed' ||
    norm === 'complete' ||
    norm === 'completa' ||
    norm === 'completo' ||
    norm === 'finished' ||
    norm === 'finalizado' ||
    norm === 'finalizada' ||
    norm === 'concluido' ||
    norm === 'concluida'
  ) {
    return 'completed';
  }
  if (
    canonical === 'Dropped' ||
    norm === 'dropped' ||
    norm === 'abandonado' ||
    norm === 'abandonada'
  ) {
    return 'dropped';
  }
  if (
    canonical === 'Axed' ||
    canonical === 'Cancelada' ||
    norm === 'axed' ||
    norm === 'axe' ||
    norm === 'machadado' ||
    norm === 'cancelled' ||
    norm === 'canceled' ||
    norm === 'cancelada' ||
    norm === 'cancelado'
  ) {
    return 'axed';
  }
  return '';
}

export function getWorkStatusBorderColor(siteStatus?: string | null): string {
  const cat = getWorkStatusCategory(siteStatus);
  switch (cat) {
    case 'hiatus':
      return '#f59e0b';
    case 'ongoing':
      return '#38bdf8';
    case 'completed':
      return '#22c55e';
    case 'dropped':
      return '#f87171';
    case 'axed':
      return '#a855f7';
    default:
      return '';
  }
}

export function parseTags(raw?: string | string[] | null): string[] {
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map((t) => String(t || '').trim()).filter(Boolean)));
  }
  return Array.from(
    new Set(
      String(raw || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    )
  );
}

export function parseChapterNum(val?: string | number | null): number {
  const match = String(val ?? '').match(/\d+(?:[.,]\d+)?/);
  return match ? parseFloat(match[0].replace(',', '.')) : NaN;
}

export function incrementChapterString(chap?: string | number | null): string {
  const raw = String(chap ?? '').trim().replace(',', '.');
  if (!raw) return '1';
  let num = parseFloat(raw);
  if (!Number.isFinite(num)) {
    const match = raw.match(/\d+(?:\.\d+)?/);
    if (!match) return '1';
    num = parseFloat(match[0]);
  }
  if (!Number.isFinite(num) || num < 0) return '1';
  return String(Math.floor(num) + 1);
}

export function recordHistory(
  existingHistory: HistoryEntry[] | null | undefined,
  chapter: string | number | null | undefined,
  url?: string | null
): HistoryEntry[] {
  const list = Array.isArray(existingHistory) ? [...existingHistory] : [];
  const cleanChap = String(chapter ?? '').trim();
  if (!cleanChap) return list.slice(0, MAX_HISTORY);

  const latest = list[0];
  if (latest && String(latest.chapter) === cleanChap) {
    return list.slice(0, MAX_HISTORY);
  }

  list.unshift({
    chapter: cleanChap,
    url: url || '',
    readAt: Date.now()
  });
  return list.slice(0, MAX_HISTORY);
}

export function getDaysSinceUpdate(
  item: ReadingItem | null | undefined,
  now: number = Date.now()
): number {
  if (!item) return 0;
  const rawTs = item.updatedAt || item.createdAt;
  if (!rawTs) return 0;
  const ts = Number(rawTs);
  const refNow = Number(now);
  if (!Number.isFinite(ts) || !Number.isFinite(refNow)) return 0;
  return Math.floor(Math.max(0, refNow - ts) / DAY_MS);
}

export function isStalledReading(
  item: ReadingItem | null | undefined,
  thresholdDays: number = 30,
  now: number = Date.now()
): boolean {
  if (!item) return false;
  return (item.status || 'Lendo') === 'Lendo' && getDaysSinceUpdate(item, now) >= thresholdDays;
}

export function getRelatedReadings<T extends ReadingItem>(
  allReadings: T[] | null | undefined,
  item: ReadingItem | null | undefined
): T[] {
  const list = Array.isArray(allReadings) ? allReadings : [];
  const ids = Array.isArray(item?.relatedIds) ? item.relatedIds : [];
  if (!ids.length) return [];
  const idSet = new Set(ids.filter((id) => Boolean(id) && id !== item?.id));
  if (!idSet.size) return [];
  return list.filter((r) => Boolean(r && r.id && idSet.has(r.id)));
}

export function isCompletedAndFullyRead(item: ReadingItem | null | undefined): boolean {
  if (!item) return false;
  if (getWorkStatusCategory(item.siteStatus) !== 'completed') return false;
  const totalChapters = parseChapterNum(item.latestChapter);
  if (!Number.isFinite(totalChapters) || totalChapters <= 0) return false;
  const currentChapter = parseChapterNum(item.chapter);
  return Number.isFinite(currentChapter) && currentChapter >= totalChapters;
}

export function applyAutoCompleteReadingStatus<T extends ReadingItem>(item: T): T {
  if (!item) return item;
  const total = parseChapterNum(item.latestChapter);
  const current = parseChapterNum(item.chapter);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(current)) {
    return item;
  }
  if (getWorkStatusCategory(item.siteStatus) === 'completed' && current >= total) {
    if (item.status !== 'Completo') {
      return { ...item, previousStatus: item.status || 'Lendo', status: 'Completo' };
    }
    return item;
  }
  if (current < total && item.status === 'Completo') {
    const next = { ...item, status: item.previousStatus || 'Lendo' };
    delete next.previousStatus;
    return next;
  }
  return item;
}

export function computeChaptersToRead(item: ReadingItem | null | undefined): number {
  if (!item) return 0;
  const total = parseChapterNum(item.latestChapter);
  if (!Number.isFinite(total) || total <= 0) return 0;
  const read = parseChapterNum(item.chapter);
  return Math.max(0, total - (Number.isFinite(read) ? read : 0));
}

export function shouldNotifyReadingChapter(
  item: ReadingItem | null | undefined,
  candidateLatest: string | number | null | undefined,
  now: number = Date.now()
): boolean {
  if (!item) return false;
  if (item.notificationsEnabled === false) return false;
  const until = Number(item.marinateUntil) || 0;
  if (until > 0 && now < until) return false;
  const latestNum = parseChapterNum(candidateLatest);
  if (!Number.isFinite(latestNum)) return false;
  const curNum = parseChapterNum(item.chapter);
  const curSafe = Number.isFinite(curNum) ? curNum : 0;
  if (latestNum <= curSafe) return false;
  const minChapters = Math.max(0, Math.floor(Number(item.marinateMinChapters) || 0));
  if (minChapters > 0 && latestNum - curSafe < minChapters) return false;
  return true;
}

