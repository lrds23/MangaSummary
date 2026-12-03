import { RELEASE_DAYS, RELEASE_SPECIAL_SCHEDULES } from './config';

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
  chapter?: string | number;
  type?: string;
  status?: string;
  siteStatus?: string;
  publisher?: string;
  genres?: string;
  siteRating?: number;
  isFavorite?: boolean;
  history?: HistoryEntry[];
  relatedIds?: string[];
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
  return trimmed;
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

export function ensureChapterUrl(
  rawUrl: string,
  chapter: string | number | null | undefined,
  rule: SiteRuleInput = null,
  fallbackChapterUrl: string = ''
): string {
  const cleanChap = String(chapter ?? '').trim();
  if (!rawUrl || !cleanChap) return rawUrl;

  const patterns = normalizeHostPatterns(rule);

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
  title?: { english?: string; romaji?: string; native?: string };
  coverImage?: { large?: string; medium?: string };
  staff?: {
    edges?: Array<{
      role?: string;
      node?: { name?: { full?: string } };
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
    return {
      title: m.title?.english || m.title?.romaji || m.title?.native || cleanTitle,
      type: mapAniListType(m),
      author: extractAniListAuthor(m),
      genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
      coverUrl: m.coverImage?.large || m.coverImage?.medium || '',
      publisher: 'AniList',
      sourceUrl: m.siteUrl || '',
      siteStatus: normalizeSiteStatus(m.status),
      siteRating: m.averageScore && m.averageScore > 0 ? Number((m.averageScore / 20).toFixed(1)) : 0,
      latestChapter: m.chapters && m.chapters > 0 ? String(m.chapters) : undefined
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

function normForDup(str?: string | null): string {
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
  attributes?: {
    name?: string;
    fileName?: string;
  };
}

interface MangaDexMangaItem {
  id: string;
  attributes?: {
    title?: Record<string, string>;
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
    const url = `https://api.mangadex.org/manga?title=${encodeURIComponent(cleanTitle)}&limit=3&includes[]=author&includes[]=artist&includes[]=cover_art`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: MangaDexMangaItem[] };
    const list = Array.isArray(json?.data) ? json.data : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const best =
      list.find((item) => {
        const titles = Object.values(item?.attributes?.title || {});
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
      latestChapter: attrs.lastChapter ? String(attrs.lastChapter).trim() || undefined : undefined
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
  if (preferMangaDex) {
    return (await fetchMangaDexMetadata(cleanTitle)) || (await fetchAniListMetadata(cleanTitle));
  }
  return (await fetchAniListMetadata(cleanTitle)) || (await fetchMangaDexMetadata(cleanTitle));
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
