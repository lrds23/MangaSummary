import { RELEASE_DAYS, RELEASE_SPECIAL_SCHEDULES } from '../config';
import { SEARCH_PLACEHOLDER, type SiteRuleInput, type SiteRulePattern, type LearnedSiteRule, type HistoryEntry } from './types';
import { parseChapterNum } from './core';

export function isSafeHttpUrl(rawUrl?: string | null): boolean {
  const clean = String(rawUrl || '').trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeExternalUrl(rawUrl?: string | null): string {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (isSafeHttpUrl(clean)) return clean;
  // Reject explicit non-http(s) schemes such as javascript:, data:, file:, vbscript:
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(clean)) return '';
  const withHttps = `https://${clean}`;
  return isSafeHttpUrl(withHttps) ? withHttps : '';
}

const MAX_USER_REGEX_LENGTH = 300;
const NESTED_QUANTIFIER_GROUP_RE = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/;
const ADJACENT_QUANTIFIER_RE = /[+*]\s*[+*{]/;

export function isSafeRegexPattern(pattern?: string | null): boolean {
  const clean = String(pattern || '').trim();
  if (!clean) return true;
  if (clean.length > MAX_USER_REGEX_LENGTH) return false;
  if (NESTED_QUANTIFIER_GROUP_RE.test(clean) || ADJACENT_QUANTIFIER_RE.test(clean)) {
    return false;
  }
  try {
    new RegExp(clean, 'i');
    return true;
  } catch {
    return false;
  }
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
  if (!pattern || !pattern.regex || !isSafeRegexPattern(pattern.regex)) return null;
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

export function isSiteRuleLocked(rule: unknown): boolean {
  if (!rule || typeof rule !== 'object') return false;
  const r = rule as { manual?: unknown; locked?: unknown };
  return r.manual === true || r.locked === true;
}

export function learnSiteRuleFromUrl(
  rawUrl: string,
  chapter: string | number | null | undefined,
  existingRulesOrRule: Record<string, SiteRuleInput> | SiteRuleInput = null
): LearnedSiteRule | null {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./i, '').toLowerCase();
  if (!host) return null;

  let existingRule: SiteRuleInput = null;
  if (existingRulesOrRule && typeof existingRulesOrRule === 'object') {
    if (isSiteRuleLocked(existingRulesOrRule)) return null;
    const mapEntry = (existingRulesOrRule as Record<string, unknown>)[host];
    if (isSiteRuleLocked(mapEntry)) return null;
    existingRule = (mapEntry as SiteRuleInput) ?? (existingRulesOrRule as SiteRuleInput);
  }

  const cleanChap = String(chapter ?? '').trim().replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(cleanChap)) return null;

  const target = `${u.pathname}${u.search}${u.hash}`;
  const escapedChap = escapeRegexStr(cleanChap);
  const match = target.match(
    new RegExp(`([a-zA-Z0-9_-]*[\\/=\\-_#])${escapedChap}((?:[-_.][^\\s\\/?&#]*)?)(?=$|[\\/?&#])`)
  );
  if (!match) return null;

  const prefix = match[1];
  const suffix = match[2] || '';
  const template = `${prefix}{chapter}${suffix}`;
  const regex = `${escapeRegexStr(prefix)}(\\d+(?:[.,]\\d+)?)${escapeRegexStr(suffix)}(?=$|[\\/?&#_\\-])`;

  const existingTemplate = normalizeHostPatterns(existingRule)[0]?.template || '';
  if (existingTemplate && existingTemplate.startsWith(template) && existingTemplate.length > template.length) {
    return null;
  }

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

export function toLocalDateKey(ts: number): string {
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

