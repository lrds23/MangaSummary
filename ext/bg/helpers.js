const CONFIG_KEY = 'supabase_config';
const SESSION_KEY = 'supabase_session';
const READINGS_KEY = 'readings';
const AUTO_DOMAINS_KEY = 'auto_track_domains';
const IGNORED_DOMAINS_KEY = 'ignored_domains';
const PROMPT_NEW_MANGA_KEY = 'prompt_new_manga';
const SITE_RULES_KEY = 'site_url_rules';
const NOTIFY_NEW_CHAPTERS_KEY = 'notify_new_chapters';
const GLOBAL_MARINATE_KEY = 'chaptrack_global_marinate_rule_v1';
const APP_NOTIFICATIONS_KEY = 'app_notifications';
const CHECK_CHAPTERS_ALARM = 'checkNewChapters';
const EXT_COVER_CACHE = 'chaptrack-ext-covers-v1';
const tabTimers = new Map();

const normAltTitles = (raw) =>
  globalThis.ReadingExtras?.normalizeAltTitles
    ? globalThis.ReadingExtras.normalizeAltTitles(raw)
    : Array.isArray(raw)
    ? raw
    : [];

const mergeAlts = (...lists) =>
  globalThis.ReadingExtras?.mergeAltTitles
    ? globalThis.ReadingExtras.mergeAltTitles(...lists)
    : [];

const normRelations = (raw) =>
  globalThis.ReadingExtras?.normalizeRelations
    ? globalThis.ReadingExtras.normalizeRelations(raw)
    : Array.isArray(raw)
    ? raw
    : [];

const mergeRels = (...lists) =>
  globalThis.ReadingExtras?.mergeRelations
    ? globalThis.ReadingExtras.mergeRelations(...lists)
    : normRelations(lists.flat().filter(Boolean));

const invalidateExtCoverCache = async (rawUrl) => {
  if (!rawUrl || typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(EXT_COVER_CACHE);
    await cache.delete(rawUrl);
  } catch {
    // Ignore CacheStorage delete errors
  }
};

const normalizeText = (str) =>
  (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const getHostname = (rawUrl) => {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
};

const isNonReadingPage = (rawUrl) => {
  try {
    const u = new URL(rawUrl);
    const path = u.pathname.replace(/\/+$/, '') || '/';
    const hasHashRoute = /^#\/.+/.test(u.hash || '');
    const hasQuery = Boolean(u.search && u.search.length > 1);
    if (path === '/' && !hasQuery && !hasHashRoute) return true;
    if (
      /^\/(?:home|index(?:\.html?)?|latest|popular|trending|updates|comics|series|manga|manhwa|manhua|webtoons?|genres?|tags?|search|login|register|signup|account|profile|bookmarks?|library|history|about|contact|dmca|privacy|terms)$/i.test(
        path
      ) &&
      !hasQuery
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
};

const generateId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

const parseHashParams = (hashOrUrl) => {
  const hashIdx = hashOrUrl.indexOf('#');
  const queryIdx = hashOrUrl.indexOf('?');
  const raw =
    hashIdx >= 0
      ? hashOrUrl.slice(hashIdx + 1)
      : queryIdx >= 0
      ? hashOrUrl.slice(queryIdx + 1)
      : '';
  const params = new URLSearchParams(raw);

  const errorDesc = params.get('error_description') || params.get('error');
  if (errorDesc) {
    throw new Error(errorDesc);
  }

  const access_token = params.get('access_token');
  if (!access_token) return null;

  const refresh_token = params.get('refresh_token') || '';
  const expires_in = parseInt(params.get('expires_in') || '3600', 10);
  return {
    access_token,
    refresh_token,
    expires_at: Date.now() + expires_in * 1000
  };
};

