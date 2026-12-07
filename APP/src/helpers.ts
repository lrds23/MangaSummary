import AsyncStorage from '@react-native-async-storage/async-storage';
import { RELEASE_DAYS, RELEASE_SPECIAL_SCHEDULES } from './config';
import type { AltTitle, RelationEntry, WorkStatusCategory } from './types';

export type { AltTitle, RelationEntry, WorkStatusCategory };

export interface HistoryEntry {
  chapter: string;
  url: string;
  readAt: number;
}

export interface AltUrlEntry {
  url?: string;
  label?: string;
}

export interface ReadingItem {
  id?: string;
  title?: string;
  url?: string;
  altUrls?: AltUrlEntry[];
  altTitles?: AltTitle[];
  relations?: RelationEntry[];
  chapter?: string | number;
  type?: string;
  status?: string;
  siteStatus?: string;
  publisher?: string;
  author?: string;
  genres?: string;
  coverUrl?: string;
  notes?: string;
  tags?: string;
  rating?: number;
  siteRating?: number;
  releaseDay?: string;
  isFavorite?: boolean;
  history?: HistoryEntry[];
  relatedIds?: string[];
  latestChapter?: string;
  latestChapterUrl?: string;
  updatedAt?: number | string;
  createdAt?: number | string;
}

export interface SiteRulePattern {
  template?: string;
  regex?: string;
  updatedAt?: number;
}

export type SiteRuleInput =
  | SiteRulePattern
  | SiteRulePattern[]
  | { patterns?: SiteRulePattern[]; template?: string; regex?: string }
  | null
  | undefined;

export interface DailyActivityPoint {
  date: string;
  label: string;
  count: number;
}

export interface LibraryStats {
  total: number;
  totalChapters: number;
  favorites: number;
  streakDays: number;
  chaptersThisWeek: number;
  chaptersThisMonth: number;
  dailyActivity: DailyActivityPoint[];
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  byGenre: Record<string, { count: number; chapters: number }>;
}

export interface MetadataResult {
  title: string;
  type: string;
  author: string;
  genres: string;
  coverUrl: string;
  publisher: string;
  sourceUrl: string;
  siteStatus?: string;
  siteRating?: number;
  latestChapter?: string;
  altTitles?: AltTitle[];
  relations?: RelationEntry[];
}

export interface CoverSearchResult {
  source: string;
  title: string;
  coverUrl: string;
}

export interface LearnedSiteRule {
  host: string;
  regex: string;
  template: string;
  updatedAt: number;
}

export interface AutoBackupEntry {
  id: string;
  createdAt: number;
  reason: string;
  count: number;
  readings: ReadingItem[];
}

export interface MangaDexChapterResult {
  latestChapter: string;
  latestChapterUrl: string;
}

const MAX_HISTORY = 500;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEARCH_PLACEHOLDER = '%termo-da-busca%';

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

export function normalizeSiteStatus(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const norm = normalizeText(trimmed);
  if (
    norm === 'ongoing' ||
    norm === 'on going' ||
    norm === 'releasing' ||
    norm === 'publishing' ||
    norm === 'em lancamento' ||
    norm === 'ativo'
  ) {
    return 'On Going';
  }
  if (norm === 'hiatus' || norm === 'on hiatus' || norm === 'em hiato') {
    return 'Hiatus';
  }
  if (
    norm === 'completed' ||
    norm === 'complete' ||
    norm === 'completa' ||
    norm === 'finished' ||
    norm === 'finalizado' ||
    norm === 'concluido'
  ) {
    return 'Completa';
  }
  if (norm === 'dropped' || norm === 'abandonado') {
    return 'Dropped';
  }
  if (norm === 'parada' || norm === 'stalled' || norm === 'pausado') {
    return 'Parada';
  }
  if (
    norm === 'cancelled' ||
    norm === 'canceled' ||
    norm === 'cancelada' ||
    norm === 'cancelado'
  ) {
    return 'Cancelada';
  }
  if (norm === 'axed' || norm === 'axe' || norm === 'machadado') {
    return 'Axed';
  }
  return trimmed;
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

export function getSeriesUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    let path = u.pathname.replace(/\/+$/, '');
    path = path
      .replace(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep|vol|volume)[-_/]?\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
      .replace(/\/c\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
      .replace(/[-_](?:chapter|capitulo|cap|chap|ch|ep)[-_/]?\d+(?:[.,]\d+)?$/i, '');

    const params = new URLSearchParams(u.search);
    for (const k of ['chapter', 'cap', 'ch', 'ep', 'episode']) {
      params.delete(k);
    }
    const qs = params.toString();
    return `${u.origin}${path || '/'}${qs ? '?' + qs : ''}`;
  } catch {
    return rawUrl;
  }
}

function normalizeHostPatterns(entry: SiteRuleInput): SiteRulePattern[] {
  if (!entry || typeof entry !== 'object') return [];
  if (Array.isArray(entry)) {
    return entry.filter((p) => Boolean(p && typeof p === 'object' && (p.template || p.regex))).slice(0, 5);
  }
  if ('patterns' in entry && Array.isArray(entry.patterns) && entry.patterns.length > 0) {
    return entry.patterns
      .filter((p) => Boolean(p && typeof p === 'object' && (p.template || p.regex)))
      .slice(0, 5);
  }
  if (('template' in entry && entry.template) || ('regex' in entry && entry.regex)) {
    return [
      {
        template: entry.template || '',
        regex: entry.regex || ''
      }
    ];
  }
  return [];
}

function applyRegexPattern(rawUrl: string, cleanNew: string, pattern: SiteRulePattern): string | null {
  if (!pattern || !pattern.regex) return null;
  try {
    const re = new RegExp(pattern.regex, 'i');
    const m = rawUrl.match(re);
    if (m && m[1]) {
      const fullMatch = m[0];
      const replaced = fullMatch.replace(m[1], cleanNew);
      return rawUrl.replace(fullMatch, replaced);
    }
  } catch {
    // Ignore invalid regex
  }
  return null;
}

function applyTemplatePattern(rawUrl: string, cleanChap: string, template: string): string | null {
  if (!template) return null;
  const cleanTpl = template.replace('{chapter}', cleanChap);
  try {
    const u = new URL(rawUrl);
    if (cleanTpl.startsWith('?') || cleanTpl.startsWith('&')) {
      const sep = u.search ? '&' : '?';
      return `${u.origin}${u.pathname}${u.search}${sep}${cleanTpl.replace(/^[?&]/, '')}`;
    }
    const basePath = u.pathname.replace(/\/+$/, '');
    const suffix = cleanTpl.replace(/^\/+/, '');
    return `${u.origin}${basePath}/${suffix}`;
  } catch {
    return null;
  }
}

function buildChapterUrl(rawUrl: string, newChapter: string, rule: SiteRuleInput = null): string {
  const cleanNew = String(newChapter || '').trim();
  if (!rawUrl || !cleanNew) return rawUrl;

  const patterns = normalizeHostPatterns(rule);
  for (const pattern of patterns) {
    const updated = applyRegexPattern(rawUrl, cleanNew, pattern);
    if (updated) return updated;
  }

  const genericPatterns = [
    /((?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[\/=\-_]+)(\d+(?:[.,]\d+)?)(?=$|[\/?&#_\-])/i,
    /([?&](?:chapter|cap|ch|ep|episode)=)(\d+(?:[.,]\d+)?)(?=$|&|#)/i
  ];
  for (const re of genericPatterns) {
    if (re.test(rawUrl)) {
      return rawUrl.replace(re, `$1${cleanNew}`);
    }
  }
  return rawUrl;
}

function hasChapterInUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  return (
    /(?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[\/=\-_]+\d+(?:[.,]\d+)?/i.test(rawUrl) ||
    /[?&](?:chapter|cap|ch|ep|episode)=\d+/i.test(rawUrl) ||
    /\/c\d+(?:[.,]\d+)?(?:\/|$|\?|#)/i.test(rawUrl)
  );
}

function escapeRegexStr(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function learnSiteRuleFromUrl(
  rawUrl: string,
  chapter: string | number | null | undefined
): LearnedSiteRule | null {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./i, '').toLowerCase();
  if (!host) return null;

  const cleanChap = String(chapter ?? '').trim().replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(cleanChap)) return null;

  const target = `${u.pathname}${u.search}${u.hash}`;
  const escapedChap = escapeRegexStr(cleanChap);
  const match = target.match(
    new RegExp(`([a-zA-Z0-9_-]*[\\/=\\-_#])${escapedChap}(?=$|[\\/?&#_\\-])`)
  );
  if (!match) return null;

  const prefix = match[1];
  const template = `${prefix}{chapter}`;
  const regex = `${escapeRegexStr(prefix)}(\\d+(?:[.,]\\d+)?)(?=$|[\\/?&#_\\-])`;
  return {
    host,
    regex,
    template,
    updatedAt: Date.now(),
  };
}

export function ensureChapterUrl(
  rawUrl: string,
  chapter: string | number | null | undefined,
  rule: SiteRuleInput = null,
  fallbackChapterUrl: string = '',
  siteRulesMap: Record<string, SiteRuleInput> | null = null
): string {
  const cleanChap = String(chapter ?? '').trim();
  if (!rawUrl || !cleanChap) return rawUrl;

  let resolvedRule = rule;
  if (!resolvedRule && siteRulesMap) {
    try {
      const host = new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
      if (host && siteRulesMap[host]) {
        resolvedRule = siteRulesMap[host];
      }
    } catch {
      // Ignore invalid URL
    }
  }

  const patterns = normalizeHostPatterns(resolvedRule);

  if (hasChapterInUrl(rawUrl)) {
    for (const pattern of patterns) {
      const updated = applyRegexPattern(rawUrl, cleanChap, pattern);
      if (updated) return updated;
    }
    return buildChapterUrl(rawUrl, cleanChap, null);
  }

  if (fallbackChapterUrl && hasChapterInUrl(fallbackChapterUrl)) {
    for (const pattern of patterns) {
      const updated = applyRegexPattern(fallbackChapterUrl, cleanChap, pattern);
      if (updated) return updated;
    }
    return buildChapterUrl(fallbackChapterUrl, cleanChap, null);
  }

  for (const pattern of patterns) {
    if (pattern && pattern.template) {
      const built = applyTemplatePattern(rawUrl, cleanChap, pattern.template);
      if (built) return built;
    }
  }

  if (/\/(?:comics|series|manga|manhwa|manhua)\//i.test(rawUrl)) {
    const built = applyTemplatePattern(rawUrl, cleanChap, 'chapter/{chapter}');
    if (built) return built;
  }

  return rawUrl;
}

/**
 * Finds the best previous chapter URL from history or latestChapterUrl to use as a URL template fallback.
 */
export function getFallbackChapterUrl(item: {
  url?: string;
  latestChapterUrl?: string;
  history?: HistoryEntry[] | null;
}): string {
  const candidates: string[] = [];
  if (item.latestChapterUrl) candidates.push(String(item.latestChapterUrl).trim());
  if (Array.isArray(item.history)) {
    for (const h of item.history) {
      if (h?.url) candidates.push(String(h.url).trim());
    }
  }
  const withChapter = candidates.filter((u) => u && hasChapterInUrl(u));
  if (withChapter.length === 0) return '';

  let itemHost = '';
  try {
    if (item.url) itemHost = new URL(item.url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    itemHost = '';
  }

  if (itemHost) {
    const sameHost = withChapter.find((u) => {
      try {
        return new URL(u).hostname.replace(/^www\./i, '').toLowerCase() === itemHost;
      } catch {
        return false;
      }
    });
    if (sameHost) return sameHost;
  }

  return withChapter[0];
}

export function buildSearchUrl(template: string, query: string): string {
  const cleanTerm = (query || '').trim();
  const encoded = encodeURIComponent(cleanTerm);
  let norm = (template || '').trim();
  if (!norm) return '';
  if (norm.includes('%s') && !norm.includes(SEARCH_PLACEHOLDER)) {
    norm = norm.replace(/%s/g, SEARCH_PLACEHOLDER);
  }
  if (norm.includes(SEARCH_PLACEHOLDER)) {
    return norm.split(SEARCH_PLACEHOLDER).join(encoded);
  }
  return norm + (norm.includes('?') ? '&q=' : '?q=') + encoded;
}

function toLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseReleaseSchedule(raw?: string | null): { days: string[]; special: string } {
  const clean = String(raw ?? '').trim();
  if (!clean) return { days: [], special: '' };

  const lower = clean.toLowerCase();
  if (lower === 'bimonthly' || lower === 'bimestral') {
    return { days: [], special: 'bimonthly' };
  }

  const matchedSpecial = RELEASE_SPECIAL_SCHEDULES.find((s) => s.value === lower);
  if (matchedSpecial) {
    return { days: [], special: matchedSpecial.value };
  }

  const days = Array.from(
    new Set(
      clean
        .split(',')
        .map((d) => d.trim())
        .filter((d) => /^[0-6]$/.test(d))
    )
  );
  return { days, special: '' };
}

export function formatReleaseSchedule(raw?: string | null): string {
  const { days, special } = parseReleaseSchedule(raw);
  if (special) {
    const found = RELEASE_SPECIAL_SCHEDULES.find((s) => s.value === special);
    return found ? found.label : '';
  }
  if (!days.length) return '';
  return days
    .map((d) => RELEASE_DAYS.find((rd) => rd.value === d)?.short || '')
    .filter(Boolean)
    .join(', ');
}

export function isReleaseToday(raw?: string | null): boolean {
  const { days } = parseReleaseSchedule(raw);
  if (!days.length) return false;
  return days.includes(String(new Date().getDay()));
}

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

interface AniListMedia {
  siteUrl?: string;
  format?: string;
  status?: string;
  chapters?: number | null;
  countryOfOrigin?: string;
  averageScore?: number;
  genres?: string[];
  synonyms?: string[];
  title?: { english?: string; romaji?: string; native?: string };
  coverImage?: { large?: string; medium?: string };
  staff?: {
    edges?: Array<{
      role?: string;
      node?: { name?: { full?: string } };
    }>;
  };
  relations?: {
    edges?: Array<{
      relationType?: string;
      node?: {
        id?: number;
        type?: string;
        siteUrl?: string;
        title?: { english?: string; romaji?: string; native?: string };
      };
    }>;
  };
}

function mapAniListType(media: AniListMedia): string {
  if (media?.format === 'NOVEL') return 'Novel';
  const country = media?.countryOfOrigin;
  if (country === 'KR') return 'Manhwa';
  if (country === 'CN' || country === 'TW') return 'Manhua';
  return 'Mangá';
}

function extractAniListAuthor(media: AniListMedia): string {
  const edges = media?.staff?.edges;
  if (!Array.isArray(edges) || !edges.length) return '';
  const preferred = edges.find((e) => {
    const r = String(e?.role || '').toLowerCase();
    return (r.includes('story') || r.includes('art')) && Boolean(e?.node?.name?.full);
  });
  const fallback = edges.find((e) => Boolean(e?.node?.name?.full));
  return (preferred?.node?.name?.full || fallback?.node?.name?.full || '').trim();
}

async function fetchAniListMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const query = `
      query ($search: String) {
        Media(search: $search, type: MANGA) {
          siteUrl
          format
          status
          chapters
          countryOfOrigin
          averageScore
          genres
          synonyms
          title { english romaji native }
          coverImage { large medium }
          staff(perPage: 3, sort: RELEVANCE) {
            edges {
              role
              node {
                name { full }
              }
            }
          }
          relations {
            edges {
              relationType
              node {
                id
                type
                siteUrl
                title { english romaji native }
              }
            }
          }
        }
      }
    `;
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { search: cleanTitle } })
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { Media?: AniListMedia } };
    const m = json?.data?.Media;
    if (!m) return null;

    const nativeLang =
      m.countryOfOrigin === 'KR'
        ? 'ko'
        : m.countryOfOrigin === 'CN' || m.countryOfOrigin === 'TW'
        ? 'zh'
        : 'ja';
    const rawAlts: AltTitle[] = [];
    if (m.title?.english) rawAlts.push({ title: m.title.english, source: 'anilist', lang: 'en' });
    if (m.title?.romaji) rawAlts.push({ title: m.title.romaji, source: 'anilist', lang: 'romaji' });
    if (m.title?.native) rawAlts.push({ title: m.title.native, source: 'anilist', lang: nativeLang });
    if (Array.isArray(m.synonyms)) {
      for (const syn of m.synonyms) {
        if (syn) rawAlts.push({ title: syn, source: 'anilist' });
      }
    }

    const rawRelations: RelationEntry[] = [];
    if (Array.isArray(m.relations?.edges)) {
      for (const edge of m.relations!.edges!) {
        const relType = String(edge?.relationType || '').toUpperCase();
        if (relType !== 'SEQUEL' && relType !== 'PREQUEL') continue;
        const node = edge?.node;
        if (!node || (node.type && node.type !== 'MANGA')) continue;
        const relTitle = node.title?.english || node.title?.romaji || node.title?.native || '';
        if (!relTitle) continue;
        rawRelations.push({
          relation_type: relType === 'SEQUEL' ? 'sequel' : 'prequel',
          title: relTitle,
          source: 'anilist',
          external_id: node.id ? String(node.id) : undefined,
          url: node.siteUrl || undefined
        });
      }
    }

    return {
      title: m.title?.english || m.title?.romaji || m.title?.native || cleanTitle,
      type: mapAniListType(m),
      author: extractAniListAuthor(m),
      genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
      coverUrl: m.coverImage?.large || m.coverImage?.medium || '',
      publisher: 'AniList',
      sourceUrl: m.siteUrl || '',
      siteStatus: normalizeSiteStatus(m.status),
      siteRating: m.averageScore && m.averageScore > 0 ? Number((m.averageScore / 10).toFixed(1)) : 0,
      latestChapter: m.chapters && m.chapters > 0 ? String(m.chapters) : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: normalizeRelations(rawRelations)
    };
  } catch {
    return null;
  }
}

function mapMangaDexType(origLang?: string): string {
  if (origLang === 'ko') return 'Manhwa';
  if (origLang === 'zh' || origLang === 'zh-hk') return 'Manhua';
  return 'Mangá';
}

export function normForDup(str?: string | null): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(?:manhwa|manga|manhua|webtoon|comic|official|colored)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface MangaDexRelationship {
  id?: string;
  type?: string;
  related?: string;
  attributes?: {
    name?: string;
    fileName?: string;
    title?: Record<string, string>;
  };
}

interface MangaDexMangaItem {
  id: string;
  attributes?: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    originalLanguage?: string;
    status?: string;
    lastChapter?: string | null;
    tags?: Array<{
      attributes?: {
        group?: string;
        name?: Record<string, string>;
      };
    }>;
  };
  relationships?: MangaDexRelationship[];
}

async function fetchMangaDexMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const url = `https://api.mangadex.org/manga?title=${encodeURIComponent(cleanTitle)}&limit=3&includes[]=author&includes[]=artist&includes[]=cover_art&includes[]=manga`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: MangaDexMangaItem[] };
    const list = Array.isArray(json?.data) ? json.data : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const best =
      list.find((item) => {
        const titles = [
          ...Object.values(item?.attributes?.title || {}),
          ...(Array.isArray(item?.attributes?.altTitles)
            ? item.attributes!.altTitles!.flatMap((obj) => Object.values(obj || {}))
            : [])
        ];
        return titles.some((t) => normForDup(t) === targetNorm);
      }) || list[0];

    const attrs = best.attributes || {};
    const titleObj = attrs.title || {};
    const resolvedTitle = titleObj.en || titleObj['pt-br'] || Object.values(titleObj)[0] || cleanTitle;
    const rels = Array.isArray(best.relationships) ? best.relationships : [];
    const authorRel = rels.find((r) => (r.type === 'author' || r.type === 'artist') && r.attributes?.name);
    const coverRel = rels.find((r) => r.type === 'cover_art' && r.attributes?.fileName);
    const tags = Array.isArray(attrs.tags) ? attrs.tags : [];
    const genres = tags
      .filter((t) => t?.attributes?.group === 'genre' || t?.attributes?.group === 'theme')
      .map((t) => t?.attributes?.name?.en)
      .filter((g): g is string => Boolean(g))
      .slice(0, 6)
      .join(', ');

    const rawAlts: AltTitle[] = [];
    for (const [lang, t] of Object.entries(titleObj)) {
      if (t) rawAlts.push({ title: t, source: 'mangadex', lang });
    }
    if (Array.isArray(attrs.altTitles)) {
      for (const altObj of attrs.altTitles) {
        if (!altObj || typeof altObj !== 'object') continue;
        for (const [lang, t] of Object.entries(altObj)) {
          if (t) rawAlts.push({ title: t, source: 'mangadex', lang });
        }
      }
    }

    const mdRelationsRaw = rels.filter(
      (r) =>
        r.type === 'manga' &&
        Boolean(r.id) &&
        (r.related === 'sequel' || r.related === 'prequel')
    );
    const rawRelations: RelationEntry[] = [];
    for (const r of mdRelationsRaw.slice(0, 6)) {
      let relTitleObj = r.attributes?.title;
      if (!relTitleObj && r.id) {
        try {
          const rRes = await fetch(`https://api.mangadex.org/manga/${r.id}`, {
            headers: { Accept: 'application/json' }
          });
          if (rRes.ok) {
            const rJson = (await rRes.json()) as { data?: MangaDexMangaItem };
            relTitleObj = rJson?.data?.attributes?.title;
          }
        } catch {
          // Ignore single relation lookup errors
        }
      }
      const relTitle = relTitleObj
        ? relTitleObj.en || relTitleObj['pt-br'] || Object.values(relTitleObj)[0] || ''
        : '';
      if (relTitle && (r.related === 'sequel' || r.related === 'prequel')) {
        rawRelations.push({
          relation_type: r.related,
          title: relTitle,
          source: 'mangadex',
          external_id: r.id,
          url: r.id ? `https://mangadex.org/title/${r.id}` : undefined
        });
      }
    }

    return {
      title: resolvedTitle,
      type: mapMangaDexType(attrs.originalLanguage),
      author: authorRel?.attributes?.name || '',
      genres,
      coverUrl: coverRel?.attributes?.fileName
        ? `https://uploads.mangadex.org/covers/${best.id}/${coverRel.attributes.fileName}.256.jpg`
        : '',
      publisher: 'MangaDex',
      sourceUrl: `https://mangadex.org/title/${best.id}`,
      siteStatus: normalizeSiteStatus(attrs.status),
      siteRating: 0,
      latestChapter: attrs.lastChapter ? String(attrs.lastChapter).trim() || undefined : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: normalizeRelations(rawRelations)
    };
  } catch {
    return null;
  }
}

interface JikanMangaItem {
  mal_id?: number;
  url?: string;
  type?: string;
  status?: string;
  chapters?: number | null;
  score?: number | null;
  title?: string;
  title_english?: string;
  title_japanese?: string;
  title_synonyms?: string[];
  titles?: Array<{ type?: string; title?: string }>;
  authors?: Array<{ name?: string }>;
  genres?: Array<{ name?: string }>;
  themes?: Array<{ name?: string }>;
  images?: { jpg?: { large_image_url?: string; image_url?: string } };
}

async function fetchJikanMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const url = `https://api.jikan.moe/v4/manga?q=${encodeURIComponent(cleanTitle)}&limit=3`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: JikanMangaItem[] };
    const list = Array.isArray(json?.data) ? json.data : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const best =
      list.find((item) => {
        const candidates = [
          item.title,
          item.title_english,
          item.title_japanese,
          ...(item.title_synonyms || []),
          ...(item.titles || []).map((t) => t?.title)
        ].filter((t): t is string => Boolean(t));
        return candidates.some((t) => normForDup(t) === targetNorm);
      }) || list[0];

    const authors = (best.authors || []).map((a) => a?.name).filter((n): n is string => Boolean(n));
    const genres = [...(best.genres || []), ...(best.themes || [])]
      .map((g) => g?.name)
      .filter((n): n is string => Boolean(n))
      .slice(0, 6)
      .join(', ');
    const rawType = String(best.type || '').toLowerCase();
    const mappedType =
      rawType === 'manhwa'
        ? 'Manhwa'
        : rawType === 'manhua'
        ? 'Manhua'
        : rawType === 'novel' || rawType === 'light novel'
        ? 'Novel'
        : 'Mangá';

    const rawAlts: AltTitle[] = [];
    if (best.title_english) rawAlts.push({ title: best.title_english, source: 'jikan', lang: 'en' });
    if (best.title) rawAlts.push({ title: best.title, source: 'jikan', lang: 'romaji' });
    if (best.title_japanese) rawAlts.push({ title: best.title_japanese, source: 'jikan', lang: 'ja' });
    if (Array.isArray(best.titles)) {
      for (const t of best.titles) {
        if (!t?.title) continue;
        const typeLower = String(t.type || '').toLowerCase();
        const lang =
          typeLower === 'english'
            ? 'en'
            : typeLower === 'japanese'
            ? 'ja'
            : typeLower === 'default'
            ? 'romaji'
            : undefined;
        rawAlts.push(lang ? { title: t.title, source: 'jikan', lang } : { title: t.title, source: 'jikan' });
      }
    }
    if (Array.isArray(best.title_synonyms)) {
      for (const syn of best.title_synonyms) {
        if (syn) rawAlts.push({ title: syn, source: 'jikan' });
      }
    }

    const rawRelations: RelationEntry[] = [];
    if (best.mal_id) {
      try {
        const relRes = await fetch(`https://api.jikan.moe/v4/manga/${best.mal_id}/relations`, {
          headers: { Accept: 'application/json' }
        });
        if (relRes.ok) {
          const relJson = (await relRes.json()) as {
            data?: Array<{
              relation?: string;
              entry?: Array<{ mal_id?: number; type?: string; name?: string; url?: string }>;
            }>;
          };
          for (const group of Array.isArray(relJson?.data) ? relJson.data : []) {
            const relKind = String(group?.relation || '').trim().toLowerCase();
            if (relKind !== 'sequel' && relKind !== 'prequel') continue;
            for (const ent of Array.isArray(group?.entry) ? group.entry : []) {
              if (ent?.type && String(ent.type).toLowerCase() !== 'manga') continue;
              const relTitle = String(ent?.name || '').trim();
              if (!relTitle) continue;
              rawRelations.push({
                relation_type: relKind,
                title: relTitle,
                source: 'jikan',
                external_id: ent?.mal_id ? String(ent.mal_id) : undefined,
                url: ent?.url || undefined
              });
            }
          }
        }
      } catch {
        // Ignore relation fetch errors
      }
    }

    return {
      title: best.title_english || best.title || cleanTitle,
      type: mappedType,
      author: Array.from(new Set(authors)).slice(0, 3).join(', '),
      genres,
      coverUrl: best.images?.jpg?.large_image_url || best.images?.jpg?.image_url || '',
      publisher: 'MyAnimeList',
      sourceUrl: best.url || '',
      siteStatus: normalizeSiteStatus(best.status),
      siteRating: best.score && Number(best.score) > 0 ? Number(Number(best.score).toFixed(1)) : 0,
      latestChapter: best.chapters && Number(best.chapters) > 0 ? String(best.chapters) : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: normalizeRelations(rawRelations)
    };
  } catch {
    return null;
  }
}

interface MangaUpdatesSeries {
  series_id?: number;
  title?: string;
  url?: string;
  type?: string;
  status?: string;
  bayesian_rating?: number | null;
  latest_chapter?: number | null;
  authors?: Array<{ name?: string }>;
  genres?: Array<{ genre?: string }>;
  associated?: Array<{ title?: string }>;
  related_series?: Array<{
    relation_type?: string;
    related_series_id?: number;
    related_series_name?: string;
  }>;
  image?: { url?: { original?: string; thumb?: string } };
}

async function fetchMangaUpdatesMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const res = await fetch('https://api.mangaupdates.com/v1/series/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ search: cleanTitle, perpage: 3 })
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      results?: Array<{ hit_title?: string; record?: MangaUpdatesSeries }>;
    };
    const list = Array.isArray(json?.results) ? json.results : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const hit =
      list.find((r) => normForDup(r?.record?.title || r?.hit_title || '') === targetNorm) || list[0];
    const rec = hit?.record || {};
    const seriesId = rec.series_id;

    let detail: MangaUpdatesSeries | null = null;
    if (seriesId) {
      try {
        const dRes = await fetch(`https://api.mangaupdates.com/v1/series/${seriesId}`, {
          headers: { Accept: 'application/json' }
        });
        if (dRes.ok) detail = (await dRes.json()) as MangaUpdatesSeries;
      } catch {
        // Ignore detail fetch errors
      }
    }

    const src = detail || rec;
    const authors = Array.isArray(src.authors)
      ? src.authors.map((a) => a?.name).filter((n): n is string => Boolean(n))
      : [];
    const genres = Array.isArray(src.genres)
      ? src.genres
          .map((g) => g?.genre)
          .filter((g): g is string => Boolean(g))
          .slice(0, 8)
          .join(', ')
      : '';
    const rawType = String(src.type || '').toLowerCase();
    const mappedType = rawType.includes('manhwa')
      ? 'Manhwa'
      : rawType.includes('manhua')
      ? 'Manhua'
      : rawType.includes('novel')
      ? 'Novel'
      : 'Mangá';

    const rawAlts: AltTitle[] = [];
    if (src.title) rawAlts.push({ title: src.title, source: 'mangaupdates' });
    if (hit?.hit_title) rawAlts.push({ title: hit.hit_title, source: 'mangaupdates' });
    if (Array.isArray(src.associated)) {
      for (const assoc of src.associated) {
        if (assoc?.title) rawAlts.push({ title: assoc.title, source: 'mangaupdates' });
      }
    }

    const rawRelations: RelationEntry[] = [];
    if (Array.isArray(src.related_series)) {
      for (const rel of src.related_series) {
        const rt = String(rel?.relation_type || '').trim().toLowerCase();
        const mappedTypeRel: 'sequel' | 'prequel' | null = rt.includes('sequel')
          ? 'sequel'
          : rt.includes('prequel')
          ? 'prequel'
          : null;
        if (!mappedTypeRel) continue;
        const relTitle = String(rel?.related_series_name || '').trim();
        if (!relTitle) continue;
        rawRelations.push({
          relation_type: mappedTypeRel,
          title: relTitle,
          source: 'mangaupdates',
          external_id: rel?.related_series_id ? String(rel.related_series_id) : undefined,
          url: rel?.related_series_id
            ? `https://www.mangaupdates.com/series.html?id=${rel.related_series_id}`
            : undefined
        });
      }
    }

    return {
      title: src.title || cleanTitle,
      type: mappedType,
      author: Array.from(new Set(authors)).slice(0, 3).join(', '),
      genres,
      coverUrl: src.image?.url?.original || src.image?.url?.thumb || '',
      publisher: 'MangaUpdates',
      sourceUrl: src.url || '',
      siteStatus: normalizeSiteStatus(src.status),
      siteRating:
        src.bayesian_rating && Number(src.bayesian_rating) > 0
          ? Number(Number(src.bayesian_rating).toFixed(1))
          : 0,
      latestChapter:
        src.latest_chapter && Number(src.latest_chapter) > 0
          ? String(src.latest_chapter)
          : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: normalizeRelations(rawRelations)
    };
  } catch {
    return null;
  }
}

interface KitsuMangaItem {
  id?: string;
  attributes?: {
    canonicalTitle?: string;
    titles?: Record<string, string>;
    abbreviatedTitles?: string[];
    subtype?: string;
    status?: string;
    averageRating?: string | number | null;
    chapterCount?: number | null;
    posterImage?: {
      large?: string;
      medium?: string;
      original?: string;
      small?: string;
    };
  };
  relationships?: {
    mediaRelationships?: {
      data?: Array<{ id?: string; type?: string }>;
    };
  };
}

interface KitsuIncludedItem {
  id?: string;
  type?: string;
  attributes?: {
    role?: string;
    canonicalTitle?: string;
    titles?: Record<string, string>;
  };
  relationships?: {
    destination?: {
      data?: { id?: string; type?: string };
    };
  };
}

async function fetchKitsuMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const url = `https://kitsu.io/api/edge/manga?filter[text]=${encodeURIComponent(cleanTitle)}&page[limit]=3&include=mediaRelationships.destination`;
    const res = await fetch(url, { headers: { Accept: 'application/vnd.api+json' } });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: KitsuMangaItem[];
      included?: KitsuIncludedItem[];
    };
    const list = Array.isArray(json?.data) ? json.data : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const best =
      list.find((item) => {
        const attrs = item?.attributes || {};
        const candidates = [
          attrs.canonicalTitle,
          ...Object.values(attrs.titles || {}),
          ...(attrs.abbreviatedTitles || [])
        ].filter((t): t is string => Boolean(t));
        return candidates.some((t) => normForDup(t) === targetNorm);
      }) || list[0];

    const attrs = best.attributes || {};
    const subtype = String(attrs.subtype || '').toLowerCase();
    const mappedType =
      subtype === 'manhwa'
        ? 'Manhwa'
        : subtype === 'manhua'
        ? 'Manhua'
        : subtype === 'novel'
        ? 'Novel'
        : 'Mangá';

    const rawAlts: AltTitle[] = [];
    if (attrs.canonicalTitle) rawAlts.push({ title: attrs.canonicalTitle, source: 'kitsu' });
    if (attrs.titles && typeof attrs.titles === 'object') {
      for (const [k, v] of Object.entries(attrs.titles)) {
        if (!v) continue;
        const lang =
          k === 'en' || k === 'en_us'
            ? 'en'
            : k === 'en_jp'
            ? 'romaji'
            : k === 'ja_jp'
            ? 'ja'
            : k;
        rawAlts.push({ title: v, source: 'kitsu', lang });
      }
    }
    if (Array.isArray(attrs.abbreviatedTitles)) {
      for (const abbr of attrs.abbreviatedTitles) {
        if (abbr) rawAlts.push({ title: abbr, source: 'kitsu' });
      }
    }

    const rawRelations: RelationEntry[] = [];
    const included = Array.isArray(json?.included) ? json.included : [];
    const relRefs = best.relationships?.mediaRelationships?.data;
    if (Array.isArray(relRefs) && included.length > 0) {
      for (const ref of relRefs) {
        if (!ref?.id) continue;
        const mr = included.find(
          (inc) => inc.type === 'mediaRelationships' && inc.id === ref.id
        );
        if (!mr) continue;
        const role = String(mr.attributes?.role || '').trim().toLowerCase();
        if (role !== 'sequel' && role !== 'prequel') continue;
        const destRef = mr.relationships?.destination?.data;
        if (!destRef?.id || (destRef.type && destRef.type !== 'manga')) continue;
        const dest = included.find(
          (inc) => inc.id === destRef.id && inc.type === (destRef.type || 'manga')
        );
        const destTitle =
          dest?.attributes?.canonicalTitle ||
          dest?.attributes?.titles?.en ||
          dest?.attributes?.titles?.en_jp ||
          '';
        if (!destTitle) continue;
        rawRelations.push({
          relation_type: role,
          title: destTitle,
          source: 'kitsu',
          external_id: destRef.id,
          url: `https://kitsu.io/manga/${destRef.id}`
        });
      }
    }

    const avg = Number(attrs.averageRating);
    return {
      title: attrs.canonicalTitle || attrs.titles?.en || cleanTitle,
      type: mappedType,
      author: '',
      genres: '',
      coverUrl:
        attrs.posterImage?.large ||
        attrs.posterImage?.medium ||
        attrs.posterImage?.original ||
        attrs.posterImage?.small ||
        '',
      publisher: 'Kitsu',
      sourceUrl: best.id ? `https://kitsu.io/manga/${best.id}` : '',
      siteStatus: normalizeSiteStatus(attrs.status),
      siteRating: Number.isFinite(avg) && avg > 0 ? Number((avg / 10).toFixed(1)) : 0,
      latestChapter:
        attrs.chapterCount && Number(attrs.chapterCount) > 0
          ? String(attrs.chapterCount)
          : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: normalizeRelations(rawRelations)
    };
  } catch {
    return null;
  }
}

function encodeBasicAuthBase64(input: string): string {
  if (typeof btoa === 'function') {
    return btoa(input);
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  let output = '';
  for (let i = 0; i < input.length; i += 3) {
    const c1 = input.charCodeAt(i);
    const c2 = i + 1 < input.length ? input.charCodeAt(i + 1) : NaN;
    const c3 = i + 2 < input.length ? input.charCodeAt(i + 2) : NaN;
    const e1 = c1 >> 2;
    const e2 = ((c1 & 3) << 4) | (Number.isNaN(c2) ? 0 : c2 >> 4);
    const e3 = Number.isNaN(c2) ? 64 : ((c2 & 15) << 2) | (Number.isNaN(c3) ? 0 : c3 >> 6);
    const e4 = Number.isNaN(c3) ? 64 : c3 & 63;
    output += chars.charAt(e1) + chars.charAt(e2) + chars.charAt(e3) + chars.charAt(e4);
  }
  return output;
}

interface MetronSeriesResult {
  id?: number;
  name?: string;
  sort_name?: string;
  issue_count?: number | null;
  image?: string;
  genres?: Array<{ name?: string }>;
  publisher?: { name?: string };
  series_type?: { name?: string };
}

async function fetchMetronMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const rawCreds = await AsyncStorage.getItem('metron_creds');
    if (!rawCreds) return null;

    let username = '';
    let password = '';
    try {
      const parsed = JSON.parse(rawCreds) as {
        username?: string;
        user?: string;
        password?: string;
        pass?: string;
      };
      username = String(parsed?.username || parsed?.user || '').trim();
      password = String(parsed?.password || parsed?.pass || '').trim();
    } catch {
      const parts = rawCreds.split(':');
      if (parts.length >= 2) {
        username = parts[0].trim();
        password = parts.slice(1).join(':').trim();
      }
    }
    if (!username || !password) return null;

    const authHeader = `Basic ${encodeBasicAuthBase64(`${username}:${password}`)}`;
    const url = `https://metron.cloud/api/series/?name=${encodeURIComponent(cleanTitle)}`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        Authorization: authHeader
      }
    });
    if (!res.ok) return null;

    const json = (await res.json()) as { results?: MetronSeriesResult[] };
    const list = Array.isArray(json?.results) ? json.results : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const best =
      list.find((item) => normForDup(item?.name || item?.sort_name || '') === targetNorm) || list[0];

    let detail: MetronSeriesResult | null = null;
    if (best.id) {
      try {
        const dRes = await fetch(`https://metron.cloud/api/series/${best.id}/`, {
          headers: {
            Accept: 'application/json',
            Authorization: authHeader
          }
        });
        if (dRes.ok) detail = (await dRes.json()) as MetronSeriesResult;
      } catch {
        // Ignore detail fetch errors
      }
    }

    const src = detail || best;
    const rawType = String(src.series_type?.name || '').toLowerCase();
    const mappedType = rawType.includes('manga') ? 'Mangá' : 'HQ / Comic';
    const genres = Array.isArray(src.genres)
      ? src.genres
          .map((g) => g?.name)
          .filter((n): n is string => Boolean(n))
          .slice(0, 6)
          .join(', ')
      : '';
    const issueCount = Number(src.issue_count);
    const rawAlts: AltTitle[] = [];
    if (src.name) rawAlts.push({ title: src.name, source: 'metron', lang: 'en' });
    if (src.sort_name) rawAlts.push({ title: src.sort_name, source: 'metron', lang: 'en' });

    return {
      title: src.name || cleanTitle,
      type: mappedType,
      author: '',
      genres,
      coverUrl: src.image || '',
      publisher: src.publisher?.name || 'Metron',
      sourceUrl: best.id ? `https://metron.cloud/series/${best.id}/` : '',
      siteStatus: '',
      siteRating: 0,
      latestChapter: Number.isFinite(issueCount) && issueCount > 0 ? String(issueCount) : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: []
    };
  } catch {
    return null;
  }
}

export async function fetchMetadataByTitle(
  title: string,
  currentUrl: string = ''
): Promise<MetadataResult | null> {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return null;

  const preferMangaDex = /mangadex\.org/i.test(String(currentUrl || ''));
  const providers = preferMangaDex
    ? [
        fetchMangaDexMetadata,
        fetchAniListMetadata,
        fetchJikanMetadata,
        fetchMangaUpdatesMetadata,
        fetchKitsuMetadata,
        fetchMetronMetadata
      ]
    : [
        fetchAniListMetadata,
        fetchMangaDexMetadata,
        fetchJikanMetadata,
        fetchMangaUpdatesMetadata,
        fetchKitsuMetadata,
        fetchMetronMetadata
      ];

  const settled = await Promise.allSettled(providers.map((fn) => fn(cleanTitle)));
  const results = settled
    .filter((r): r is PromiseFulfilledResult<MetadataResult | null> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((v): v is MetadataResult => Boolean(v));

  if (!results.length) return null;

  const firstNonEmpty = (pick: (item: MetadataResult) => string | undefined): string => {
    for (const item of results) {
      const val = String(pick(item) || '').trim();
      if (val) return val;
    }
    return '';
  };

  const firstRating =
    results.find((r) => typeof r.siteRating === 'number' && r.siteRating > 0)?.siteRating ?? 0;
  const firstLatestChapter = firstNonEmpty((r) => r.latestChapter);

  return {
    title: firstNonEmpty((r) => r.title) || cleanTitle,
    type: firstNonEmpty((r) => r.type) || 'Mangá',
    author: firstNonEmpty((r) => r.author),
    genres: firstNonEmpty((r) => r.genres),
    coverUrl: firstNonEmpty((r) => r.coverUrl),
    publisher: firstNonEmpty((r) => r.publisher),
    sourceUrl: firstNonEmpty((r) => r.sourceUrl),
    siteStatus: firstNonEmpty((r) => r.siteStatus),
    siteRating: firstRating,
    latestChapter: firstLatestChapter || undefined,
    altTitles: mergeAltTitles(...results.map((r) => r.altTitles)),
    relations: mergeRelations(...results.map((r) => r.relations))
  };
}

export async function fetchCoversByTitle(title: string): Promise<CoverSearchResult[]> {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return [];

  const providers: Array<{ source: string; fn: (t: string) => Promise<MetadataResult | null> }> = [
    { source: 'AniList', fn: fetchAniListMetadata },
    { source: 'MangaDex', fn: fetchMangaDexMetadata },
    { source: 'MyAnimeList', fn: fetchJikanMetadata },
    { source: 'Kitsu', fn: fetchKitsuMetadata },
    { source: 'MangaUpdates', fn: fetchMangaUpdatesMetadata },
    { source: 'Metron', fn: fetchMetronMetadata },
  ];

  const settled = await Promise.allSettled(providers.map((p) => p.fn(cleanTitle)));
  const seen = new Set<string>();
  const covers: CoverSearchResult[] = [];
  settled.forEach((res, idx) => {
    if (res.status !== 'fulfilled' || !res.value?.coverUrl) return;
    const url = normalizeCoverUrl(res.value.coverUrl);
    if (!url || seen.has(url)) return;
    seen.add(url);
    covers.push({
      source: providers[idx].source,
      title: res.value.title || cleanTitle,
      coverUrl: url,
    });
  });
  return covers;
}

function isCatalogUrl(url?: string): boolean {
  const s = String(url || '').trim().toLowerCase();
  if (!s) return true;
  return /(?:^|\/\/|\.)(?:myanimelist\.net|anilist\.co)(?:\/|$)/i.test(s);
}

export function mergeImportedReading<T extends ReadingItem>(
  existing: T | null | undefined,
  incoming: T | null | undefined
): T | null | undefined {
  if (!existing) {
    return incoming
      ? {
          ...incoming,
          altTitles: normalizeAltTitles(incoming.altTitles),
          relations: normalizeRelations(incoming.relations),
        }
      : incoming;
  }
  if (!incoming) {
    return {
      ...existing,
      altTitles: normalizeAltTitles(existing.altTitles),
      relations: normalizeRelations(existing.relations),
    };
  }

  const existingUrl = String(existing.url || '').trim();
  const incomingUrl = String(incoming.url || '').trim();
  const url = (!existingUrl || isCatalogUrl(existingUrl)) && incomingUrl ? incomingUrl : existingUrl;

  const existingChap = String(existing.chapter ?? '').trim();
  const incomingChap = String(incoming.chapter ?? '').trim();
  let chapter = existingChap;
  if (!existingChap && incomingChap) {
    chapter = incomingChap;
  } else if (incomingChap) {
    const exNum = parseChapterNum(existingChap);
    const inNum = parseChapterNum(incomingChap);
    if (Number.isFinite(inNum) && (!Number.isFinite(exNum) || inNum > exNum)) {
      chapter = incomingChap;
    }
  }

  const existingType = existing.type || 'Mangá';
  const type =
    (!existing.type || existingType === 'Mangá') && incoming.type && incoming.type !== 'Mangá'
      ? incoming.type
      : existingType;

  const histMap = new Map<string, HistoryEntry>();
  for (const h of Array.isArray(existing.history) ? existing.history : []) {
    if (h?.chapter) histMap.set(String(h.chapter), h);
  }
  for (const h of Array.isArray(incoming.history) ? incoming.history : []) {
    if (h?.chapter && !histMap.has(String(h.chapter))) histMap.set(String(h.chapter), h);
  }
  const history = Array.from(histMap.values())
    .sort((a, b) => (b.readAt || 0) - (a.readAt || 0))
    .slice(0, MAX_HISTORY);

  const existingRating = Number(existing.rating) || 0;
  const incomingRating = Number(incoming.rating) || 0;
  const existingSiteRating = Number(existing.siteRating) || 0;
  const incomingSiteRating = Number(incoming.siteRating) || 0;

  const incomingTitle = String(incoming.title || '').trim();
  const existingTitle = String(existing.title || '').trim();
  const extraIncomingTitle =
    incomingTitle && incomingTitle.toLowerCase() !== existingTitle.toLowerCase()
      ? [{ title: incomingTitle, source: 'site' }]
      : undefined;

  return {
    ...existing,
    url,
    chapter,
    type,
    status: existing.status || incoming.status || 'Lendo',
    siteStatus: existing.siteStatus || incoming.siteStatus || '',
    publisher: existing.publisher || incoming.publisher || '',
    author: existing.author || incoming.author || '',
    genres: existing.genres || incoming.genres || '',
    coverUrl: existing.coverUrl || incoming.coverUrl || '',
    notes: existing.notes || incoming.notes || '',
    rating: existingRating > 0 ? existingRating : incomingRating,
    siteRating: existingSiteRating > 0 ? existingSiteRating : incomingSiteRating,
    altTitles: mergeAltTitles(existing.altTitles, incoming.altTitles, extraIncomingTitle),
    relations: mergeRelations(existing.relations, incoming.relations),
    history,
    updatedAt: Date.now()
  };
}

export function mergeDuplicateGroup<T extends ReadingItem>(
  group: T[]
): { mergedItem: T; removedIds: string[] } {
  const sorted = [...group].sort((a, b) => {
    const ca = parseChapterNum(a.chapter);
    const cb = parseChapterNum(b.chapter);
    const va = Number.isFinite(ca) ? ca : 0;
    const vb = Number.isFinite(cb) ? cb : 0;
    if (vb !== va) return vb - va;
    return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
  });

  const primary = sorted[0];
  const others = sorted.slice(1);
  const altMap = new Map<string, { label: string; url: string }>();

  const addAlt = (label?: string, url?: string) => {
    if (!url || url === primary.url) return;
    if (!altMap.has(url)) {
      let hostLabel = label || '';
      if (!hostLabel) {
        try {
          hostLabel = new URL(url).hostname.replace(/^www\./i, '');
        } catch {
          hostLabel = 'Alternativo';
        }
      }
      altMap.set(url, { label: hostLabel, url });
    }
  };

  for (const a of Array.isArray(primary.altUrls) ? primary.altUrls : []) {
    addAlt(a.label, a.url);
  }

  const tagSet = new Set(parseTags(primary.tags));
  const histMap = new Map<string, HistoryEntry>();
  for (const h of Array.isArray(primary.history) ? primary.history : []) {
    if (h?.chapter) histMap.set(String(h.chapter), h);
  }

  let maxRating = Number(primary.rating) || 0;
  let maxSiteRating = Number(primary.siteRating) || 0;
  let isFav = Boolean(primary.isFavorite);
  let releaseDay = primary.releaseDay || '';
  let author = primary.author || '';
  let genres = primary.genres || '';
  let coverUrl = primary.coverUrl || '';
  const notesParts = primary.notes ? [primary.notes] : [];
  const otherTitles: AltTitle[] = [];
  const primaryTitleLower = String(primary.title || '').trim().toLowerCase();

  for (const o of others) {
    addAlt(o.publisher, o.url);
    for (const a of Array.isArray(o.altUrls) ? o.altUrls : []) {
      addAlt(a.label, a.url);
    }
    for (const t of parseTags(o.tags)) {
      tagSet.add(t);
    }
    for (const h of Array.isArray(o.history) ? o.history : []) {
      if (h?.chapter && !histMap.has(String(h.chapter))) histMap.set(String(h.chapter), h);
    }
    maxRating = Math.max(maxRating, Number(o.rating) || 0);
    maxSiteRating = Math.max(maxSiteRating, Number(o.siteRating) || 0);
    if (o.isFavorite) isFav = true;
    if (!releaseDay && o.releaseDay) releaseDay = o.releaseDay;
    if (!author && o.author) author = o.author;
    if (!genres && o.genres) genres = o.genres;
    if (!coverUrl && o.coverUrl) coverUrl = o.coverUrl;
    if (o.notes && !notesParts.includes(o.notes)) notesParts.push(o.notes);
    const oTitle = String(o.title || '').trim();
    if (oTitle && oTitle.toLowerCase() !== primaryTitleLower) {
      otherTitles.push({ title: oTitle, source: 'site' });
    }
  }

  const mergedHistory = Array.from(histMap.values())
    .sort((a, b) => (b.readAt || 0) - (a.readAt || 0))
    .slice(0, MAX_HISTORY);

  return {
    mergedItem: {
      ...primary,
      author,
      genres,
      coverUrl,
      tags: Array.from(tagSet).join(', '),
      notes: notesParts.join('\n'),
      rating: maxRating,
      siteRating: maxSiteRating,
      isFavorite: isFav,
      releaseDay,
      altUrls: Array.from(altMap.values()),
      altTitles: mergeAltTitles(primary.altTitles, ...others.map((o) => o.altTitles), otherTitles),
      relations: mergeRelations(primary.relations, ...others.map((o) => o.relations)),
      history: mergedHistory,
      updatedAt: Date.now()
    },
    removedIds: others.map((o) => o.id).filter((id): id is string => Boolean(id))
  };
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

function mapMalStatus(raw: string): string {
  const s = String(raw || '').toLowerCase();
  if (s.includes('completed')) return 'Completo';
  if (s.includes('plan')) return 'Planejando';
  if (s.includes('hold')) return 'Em Pausa';
  if (s.includes('drop')) return 'Dropado';
  return 'Lendo';
}

export function parseMalXml(xmlText: string): Partial<ReadingItem>[] {
  const text = String(xmlText || '');
  if (!text.trim()) return [];
  const items: Partial<ReadingItem>[] = [];
  const mangaBlocks = text.match(/<manga\b[^>]*>[\s\S]*?<\/manga>/gi) || [];

  const getTagVal = (block: string, tag: string): string => {
    const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
    const m = block.match(re);
    return m ? decodeXmlEntities(m[1]) : '';
  };

  for (const block of mangaBlocks) {
    const title = getTagVal(block, 'manga_title');
    if (!title) continue;
    const id = getTagVal(block, 'manga_mangadb_id');
    const chap = getTagVal(block, 'my_read_chapters');
    const rawScore = Number(getTagVal(block, 'my_score'));
    const rating =
      Number.isFinite(rawScore) && rawScore >= 1 && rawScore <= 10
        ? Math.max(0, Math.min(10, Math.round(rawScore)))
        : 0;
    const chapterStr = chap && chap !== '0' ? chap : '';
    items.push({
      title,
      chapter: chapterStr,
      type: 'Mangá',
      status: mapMalStatus(getTagVal(block, 'my_status')),
      publisher: 'MyAnimeList',
      url: id ? `https://myanimelist.net/manga/${id}` : 'https://myanimelist.net',
      notes: getTagVal(block, 'my_comments'),
      rating,
      isFavorite: false,
      history: chapterStr ? [{ chapter: chapterStr, url: '', readAt: Date.now() }] : [],
    });
  }

  return items;
}

function mapAniListStatus(status?: string): string {
  switch (status) {
    case 'COMPLETED':
      return 'Completo';
    case 'PLANNING':
      return 'Planejando';
    case 'PAUSED':
      return 'Em Pausa';
    case 'DROPPED':
      return 'Dropado';
    default:
      return 'Lendo';
  }
}

export async function fetchAniListMangaList(username: string): Promise<Partial<ReadingItem>[]> {
  const cleanUser = String(username || '').trim();
  if (!cleanUser) {
    throw new Error('Informe o nome de usuário do AniList.');
  }

  const query = `
    query ($userName: String) {
      MediaListCollection(userName: $userName, type: MANGA) {
        lists {
          status
          entries {
            progress
            score(format: POINT_10_DECIMAL)
            notes
            media {
              siteUrl
              format
              status
              countryOfOrigin
              genres
              title { english romaji native }
              coverImage { large medium }
              staff(perPage: 3, sort: RELEVANCE) {
                edges {
                  role
                  node {
                    name { full }
                  }
                }
              }
            }
          }
        }
      }
    }
  `;

  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables: { userName: cleanUser } }),
  });

  if (!res.ok) {
    throw new Error(`AniList retornou HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    errors?: Array<{ message?: string }>;
    data?: {
      MediaListCollection?: {
        lists?: Array<{
          status?: string;
          entries?: Array<{
            progress?: number;
            score?: number;
            notes?: string;
            media?: AniListMedia;
          }>;
        }>;
      };
    };
  };

  if (json.errors && json.errors.length > 0) {
    throw new Error(json.errors[0]?.message || 'Usuário não encontrado no AniList.');
  }

  const lists = json?.data?.MediaListCollection?.lists || [];
  const items: Partial<ReadingItem>[] = [];

  for (const list of lists) {
    for (const entry of list.entries || []) {
      const m = entry.media;
      if (!m) continue;
      const title = m.title?.english || m.title?.romaji || m.title?.native || '';
      if (!title) continue;
      const chap = entry.progress ? String(entry.progress) : '';
      const rawScore = Number(entry.score);
      const rating =
        Number.isFinite(rawScore) && rawScore > 0
          ? Math.max(0, Math.min(10, Math.round(rawScore)))
          : 0;
      const altTitles = normalizeAltTitles([
        m.title?.english ? { title: m.title.english, source: 'anilist', lang: 'en' } : null,
        m.title?.romaji ? { title: m.title.romaji, source: 'anilist', lang: 'ja-ro' } : null,
        m.title?.native ? { title: m.title.native, source: 'anilist', lang: 'orig' } : null,
      ]);
      items.push({
        title,
        altTitles,
        chapter: chap,
        type: mapAniListType(m),
        status: mapAniListStatus(list.status),
        siteStatus: normalizeSiteStatus(m.status),
        publisher: 'AniList',
        url: m.siteUrl || 'https://anilist.co',
        author: extractAniListAuthor(m),
        genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
        coverUrl: m.coverImage?.large || m.coverImage?.medium || '',
        notes: entry.notes || '',
        rating,
        isFavorite: false,
        history: chap ? [{ chapter: chap, url: m.siteUrl || '', readAt: Date.now() }] : [],
      });
    }
  }

  return items;
}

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
