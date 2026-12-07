importScripts('logger.js', 'site-rules.js', 'search-engines.js', 'reading-extras.js', 'security-sync.js');

const CONFIG_KEY = 'supabase_config';
const SESSION_KEY = 'supabase_session';
const READINGS_KEY = 'readings';
const AUTO_DOMAINS_KEY = 'auto_track_domains';
const IGNORED_DOMAINS_KEY = 'ignored_domains';
const PROMPT_NEW_MANGA_KEY = 'prompt_new_manga';
const SITE_RULES_KEY = 'site_url_rules';
const NOTIFY_NEW_CHAPTERS_KEY = 'notify_new_chapters';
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

let cachedSupabaseJsonConfig = null;
const loadSupabaseJsonConfig = async () => {
  if (cachedSupabaseJsonConfig) return cachedSupabaseJsonConfig;
  try {
    const res = await fetch(chrome.runtime.getURL('cloud/supabase-config.json'));
    if (res.ok) {
      cachedSupabaseJsonConfig = (await res.json()) || {};
      return cachedSupabaseJsonConfig;
    }
  } catch {
    // Fallback to stored config
  }
  return {};
};

const getValidSupabaseContext = async () => {
  const [jsonCfg, stored] = await Promise.all([
    loadSupabaseJsonConfig(),
    chrome.storage.local.get([CONFIG_KEY, SESSION_KEY])
  ]);
  const cfg = stored[CONFIG_KEY] || {};
  let session = stored[SESSION_KEY];
  const rawUrl = jsonCfg.SUPABASE_URL || cfg.url || '';
  const rawAnonKey = jsonCfg.SUPABASE_ANON_KEY || cfg.anonKey || '';
  if (!rawUrl || !rawAnonKey || !session?.access_token) return null;

  const url = rawUrl.trim().replace(/\/+$/, '');
  const anonKey = rawAnonKey.trim();

  if (session.expires_at && Date.now() > session.expires_at - 60000 && session.refresh_token) {
    const refRes = await fetchWithTimeout(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    if (!refRes.ok) {
      return { refreshFailed: true, status: refRes.status };
    }
    const refData = await refRes.json();
    session = {
      access_token: refData.access_token,
      refresh_token: refData.refresh_token || session.refresh_token,
      expires_at: Date.now() + (refData.expires_in || 3600) * 1000,
      user: refData.user || session.user
    };
    await chrome.storage.local.set({ [SESSION_KEY]: session });
  }

  const userId = session.user?.id;
  if (!userId) return null;

  return { url, anonKey, session, userId };
};

const pushNotificationToSupabase = async (notif) => {
  try {
    const ctx = await getValidSupabaseContext();
    if (!ctx || ctx.refreshFailed) return;

    const row = {
      id: notif.id,
      user_id: ctx.userId,
      type: notif.type || 'info',
      title: notif.title || '',
      message: notif.message || '',
      url: notif.url || '',
      reading_id: notif.readingId || '',
      chapter: notif.chapter || '',
      is_read: Boolean(notif.isRead),
      created_at: notif.createdAt || Date.now(),
      updated_at: notif.updatedAt || Date.now()
    };

    const res = await fetchWithTimeout(`${ctx.url}/rest/v1/notifications?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: ctx.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(row)
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      await globalThis.AppLogger?.logError('background:pushNotification', `HTTP ${res.status}: ${body}`);
    }
  } catch (err) {
    await globalThis.AppLogger?.logError('background:pushNotification', err);
  }
};

const pushSearchEngineToSupabase = async (eng) => {
  try {
    if (!eng?.id || !eng?.template) return;
    const ctx = await getValidSupabaseContext();
    if (!ctx || ctx.refreshFailed) return;

    const row = {
      id: eng.id,
      user_id: ctx.userId,
      name: eng.name || eng.host || 'Site',
      host: eng.host || '',
      template: eng.template,
      enabled: eng.enabled !== false,
      updated_at: eng.updatedAt || Date.now()
    };

    const res = await fetchWithTimeout(`${ctx.url}/rest/v1/search_engines`, {
      method: 'POST',
      headers: {
        apikey: ctx.anonKey,
        Authorization: `Bearer ${ctx.session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(row)
    });

    if (!res.ok && res.status !== 404) {
      const body = await res.text().catch(() => '');
      await globalThis.AppLogger?.logError('background:pushSearchEngine', `HTTP ${res.status}: ${body}`);
    }
  } catch (err) {
    await globalThis.AppLogger?.logError('background:pushSearchEngine', err);
  }
};

const maybeRegisterDiscoveredTemplate = async ({ url, name, template }) => {
  if (!template || !globalThis.SearchEngines?.registerDiscoveredTemplate) return null;
  try {
    const { engine, created } = await globalThis.SearchEngines.registerDiscoveredTemplate({
      url,
      name,
      template
    });
    if (created && engine) {
      await pushSearchEngineToSupabase(engine);
    }
    return engine;
  } catch {
    return null;
  }
};

const addAppNotification = async ({ id, type, title, message, url, readingId, chapter }) => {
  const stored = await chrome.storage.local.get(APP_NOTIFICATIONS_KEY);
  let notifications = Array.isArray(stored[APP_NOTIFICATIONS_KEY]) ? stored[APP_NOTIFICATIONS_KEY] : [];
  const nextType = type || 'info';
  const nextUrl = url || '';
  const nextReadingId = readingId || '';
  const nextChapter = chapter || '';

  const existingIdx = notifications.findIndex(
    (n) =>
      n.id === id ||
      (nextType === 'chapter' &&
        n.type === 'chapter' &&
        n.readingId === nextReadingId &&
        n.chapter === nextChapter)
  );

  if (existingIdx !== -1) {
    const existing = notifications[existingIdx];
    if ((existing.url || '') === nextUrl) {
      return existing;
    }
    const updatedNotif = {
      ...existing,
      title: title || existing.title || '',
      message: message || existing.message || '',
      url: nextUrl,
      updatedAt: Date.now()
    };
    notifications[existingIdx] = updatedNotif;
    await chrome.storage.local.set({ [APP_NOTIFICATIONS_KEY]: notifications });
    await pushNotificationToSupabase(updatedNotif);
    return updatedNotif;
  }

  const now = Date.now();
  const newNotif = {
    id,
    type: nextType,
    title,
    message: message || '',
    url: nextUrl,
    readingId: nextReadingId,
    chapter: nextChapter,
    isRead: false,
    createdAt: now,
    updatedAt: now
  };

  notifications = [newNotif, ...notifications];
  if (notifications.length > 100) {
    const unread = notifications.filter((n) => !n.isRead);
    const read = notifications.filter((n) => n.isRead);
    notifications = [...unread, ...read].slice(0, 100);
  }

  await chrome.storage.local.set({ [APP_NOTIFICATIONS_KEY]: notifications });
  await pushNotificationToSupabase(newNotif);
  return newNotif;
};

const markChapterNotificationsRead = async (readingId, chapter) => {
  const chapNum = parseFloat(String(chapter || '').replace(',', '.'));
  if (!readingId || Number.isNaN(chapNum)) return;

  const stored = await chrome.storage.local.get(APP_NOTIFICATIONS_KEY);
  const notifications = Array.isArray(stored[APP_NOTIFICATIONS_KEY]) ? stored[APP_NOTIFICATIONS_KEY] : [];
  const now = Date.now();
  const updatedNotifs = [];

  const nextNotifications = notifications.map((n) => {
    if (n.type === 'chapter' && n.readingId === readingId && !n.isRead) {
      const notifChapNum = parseFloat(String(n.chapter || '').replace(',', '.'));
      if (!Number.isNaN(notifChapNum) && chapNum >= notifChapNum) {
        const updated = { ...n, isRead: true, updatedAt: now };
        updatedNotifs.push(updated);
        return updated;
      }
    }
    return n;
  });

  if (updatedNotifs.length > 0) {
    await chrome.storage.local.set({ [APP_NOTIFICATIONS_KEY]: nextNotifications });
    await Promise.all(updatedNotifs.map((n) => pushNotificationToSupabase(n)));
  }
};

// Sync a single item to Supabase from background if logged in
const pushItemToSupabase = async (item) => {
  try {
    const ctx = await getValidSupabaseContext();
    if (!ctx) return;
    if (ctx.refreshFailed) {
      if (ctx.status >= 500) {
        await globalThis.SecuritySync?.enqueueSyncOp({ type: 'upsert', id: item.id, item });
      }
      return;
    }

    const { url, anonKey, session, userId } = ctx;

    const row = {
      id: item.id,
      user_id: userId,
      title: item.title,
      chapter: item.chapter || '',
      type: item.type || 'Mangá',
      url: item.url,
      publisher: item.publisher || '',
      status: item.status || 'Lendo',
      site_status: item.siteStatus || '',
      author: item.author || '',
      genres: item.genres || '',
      cover_url: item.coverUrl || '',
      notes: item.notes || '',
      tags: item.tags || '',
      rating: Number(item.rating) || 0,
      site_rating: Number(item.siteRating) || 0,
      release_day: item.releaseDay !== undefined && item.releaseDay !== null ? String(item.releaseDay) : '',
      alt_urls: Array.isArray(item.altUrls) ? item.altUrls : [],
      alt_titles: normAltTitles(item.altTitles),
      relations: normRelations(item.relations),
      is_favorite: Boolean(item.isFavorite),
      latest_chapter: item.latestChapter || '',
      latest_chapter_url: item.latestChapterUrl || '',
      history: Array.isArray(item.history) ? item.history.slice(0, 500) : [],
      related_ids: Array.isArray(item.relatedIds) ? item.relatedIds : [],
      created_at: item.createdAt || Date.now(),
      updated_at: item.updatedAt || Date.now()
    };

    const res = await fetch(`${url}/rest/v1/readings`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(row)
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      await globalThis.AppLogger.logError('background:autoSync', `HTTP ${res.status}: ${body}`);
      if (res.status === 0 || res.status >= 500) {
        await globalThis.SecuritySync?.enqueueSyncOp({ type: 'upsert', id: item.id, item });
      }
    }
  } catch (err) {
    await globalThis.AppLogger.logError('background:autoSync', err);
    if (globalThis.SecuritySync?.isNetworkError(err)) {
      await globalThis.SecuritySync.enqueueSyncOp({ type: 'upsert', id: item.id, item });
    }
  }
};

// Derive series main page URL from a chapter URL
const getSeriesPageUrl = (rawUrl) => {
  try {
    const u = new URL(rawUrl);
    const origPath = u.pathname.replace(/\/+$/, '');
    const seriesPath = origPath
      .replace(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep|vol|volume)[-_/]?\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
      .replace(/\/c\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
      .replace(/[-_](?:chapter|capitulo|cap|chap|ch|ep)[-_/]?\d+(?:[.,]\d+)?$/i, '');

    if (!seriesPath || seriesPath === '/' || seriesPath === origPath) return '';
    return `${u.origin}${seriesPath}`;
  } catch {
    return '';
  }
};

const stripTags = (html) =>
  (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const decodeHtmlEntities = (str) =>
  (str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x27;/gi, "'");

const cleanSeriesTitle = (raw, rawUrl = '', siteName = '') => {
  if (!raw) return '';
  let t = decodeHtmlEntities(stripTags(raw)).replace(/\s+/g, ' ').trim();
  const normalizeCompact = (txt) =>
    String(txt || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  t = t.replace(
    /\s*[\|•·—–-]\s*(?:MangaDex|WEBTOON|Tapas|MANGA\s*Plus|Manhua\s*Plus|ToonGod|Bato\.to|ComicK|Asura(?:\s*Scans?)?|Flame(?:\s*Scans?)?|Reaper(?:\s*Scans?)?|Read .* Online|Ler .* Online|Mangá Online|Scan).*$/i,
    ''
  );
  const trailingSiteMatch = t.match(/^(.*?\S)\s+[\|•·—–-]\s+([^\|•·—–-]+)$/);
  if (trailingSiteMatch) {
    const suffixCompact = normalizeCompact(trailingSiteMatch[2]);
    const siteCompact = normalizeCompact(siteName);
    const hostCompact = getHostname(rawUrl).replace(/\.[a-z]{2,}$/i, '').replace(/[^a-z0-9]/g, '');
    if (
      suffixCompact &&
      ((siteCompact && (suffixCompact === siteCompact || suffixCompact.startsWith(siteCompact))) ||
        (hostCompact.length >= 4 && suffixCompact === hostCompact))
    ) {
      t = trailingSiteMatch[1];
    }
  }
  const hadTypeBracket = /^\[(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic|Novel)\]/i.test(t);
  t = t.replace(/^\[(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic|Novel)\]\s*[:\-–—]?\s*/i, '');
  const hadTrailingRead = /\s+(?:Read|Ler)(?:\s+(?:Online|Free|Gr[áa]tis))?$/i.test(t);
  t = t.replace(/\s+(?:Read|Ler)(?:\s+(?:Online|Free|Gr[áa]tis))?$/i, '');
  t = t.replace(/^(?:Read|Ler|Watch)\s+(?:(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic)\s+)?/i, '');
  if (hadTypeBracket || hadTrailingRead) {
    t = t.replace(/^(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic)\s+(?=\S)/i, '');
  }
  t = t.replace(
    /\s*[-–—|:]?\s*(?:Vol(?:ume)?\.?\s*\d+\s*)?(?:Chapter|Cap[ií]tulo|Cap\.?|Ch\.?|Epis[oó]dio|Episode|Ep\.?)\s*\d+(?:[.,]\d+)?(?:\s*[-–—:].*)?$/i,
    ''
  );
  t = t.replace(/^(?:Ep\.?|Episode|Cap\.?|Chapter)\s*\d+(?:[.,]\d+)?\s*[-–—:|]\s*/i, '');
  t = t.replace(/\s*[-–—|]\s*(?:Online|Free|Gr[áa]tis|PT-?BR|English|Eng|Raw)$/i, '');
  return t.replace(/\s+/g, ' ').trim();
};

const normalizeSiteStatus = (raw) => {
  const clean = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (/^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?|not_yet_released)$/i.test(clean)) return '';
  const norm = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/\b(?:ongoing|on[- ]?going|releasing|publishing|em andamento|em lancamento|publicando)\b/.test(norm)) {
    return 'On Going';
  }
  if (/\b(?:hiatus|em hiato|on hiatus)\b/.test(norm)) {
    return 'Hiatus';
  }
  if (/\b(?:completed?|finished|finalizado|finalizada|concluido|concluida|completo|completa)\b/.test(norm)) {
    return 'Completa';
  }
  if (/\b(?:dropped|abandonado|abandonada)\b/.test(norm)) {
    return 'Dropped';
  }
  if (/\b(?:stalled|parado|parada|pausado|pausada)\b/.test(norm)) {
    return 'Parada';
  }
  if (/\b(?:axed)\b/.test(norm)) {
    return 'Axed';
  }
  if (/\b(?:cancell?ed|cancelado|cancelada)\b/.test(norm)) {
    return 'Cancelada';
  }
  return clean.length <= 32 ? clean : '';
};

const isSiteOrGenericTitle = (txt, rawUrl = '', siteName = '') => {
  const clean = String(txt || '').replace(/\s+/g, ' ').trim();
  if (!clean) return true;
  if (
    /^(?:chapter|cap[ií]tulo|cap\.?|ch\.?|epis[oó]dio|episode|ep\.?)\s*\d+(?:[.,]\d+)?$/i.test(clean) ||
    /^(?:home|in[ií]cio|comments?|coment[aá]rios|popular|trending|latest|updates?|just a moment\.{0,3}|attention required!?|cloudflare|access denied|403 forbidden|404 not found)$/i.test(
      clean
    )
  ) {
    return true;
  }
  const norm = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  if (!norm) return true;
  if (siteName) {
    const siteNorm = String(siteName)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
    if (siteNorm && norm === siteNorm) return true;
  }
  const host = getHostname(rawUrl);
  const hostCompact = host.replace(/\.[a-z]{2,}$/i, '').replace(/[^a-z0-9]/g, '');
  if (hostCompact.length >= 4 && norm === hostCompact) return true;
  return false;
};

const isSiteOrInvalidAuthor = (val, siteName = '', rawUrl = '', publisher = '') => {
  const clean = String(val || '').replace(/\s+/g, ' ').trim();
  if (!clean || /^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?)$/i.test(clean)) return true;
  const compact = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  const norm = compact(clean);
  if (!norm || norm.length < 2) return true;
  if (/^(?:admin|staff|team|editor|redacao|scan|scans|uploader|unknown|anonimo|anonymous)$/i.test(norm)) {
    return true;
  }
  const siteCompact = compact(siteName);
  if (siteCompact && siteCompact.length >= 3 && (norm === siteCompact || norm.includes(siteCompact))) {
    return true;
  }
  const hostCompact = getHostname(rawUrl).replace(/\.[a-z]{2,}$/i, '').replace(/[^a-z0-9]/g, '');
  if (hostCompact && hostCompact.length >= 4 && (norm === hostCompact || norm.includes(hostCompact))) {
    return true;
  }
  const pubCompact = compact(publisher);
  if (pubCompact && pubCompact.length >= 4 && norm === pubCompact) {
    return true;
  }
  return false;
};

const deriveTitleFromSlug = (rawUrl) => {
  try {
    const pathname = new URL(rawUrl).pathname;
    const slugMatch = pathname.match(
      /\/(?:comics|series|manga|manhwa|manhua|webtoon|title)\/([^/?#]+)/i
    );
    const slug = slugMatch && slugMatch[1] ? slugMatch[1] : '';
    if (!slug) return '';
    const base = slug.replace(/-[a-f0-9]{6,}$/i, '').replace(/^\d+-/, '');
    const words = base.split(/[-_]+/).filter(Boolean);
    if (words.length < 2) return '';
    return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  } catch {
    return '';
  }
};

const parseSiteRating = (raw) => {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 && raw <= 10 ? Number(raw.toFixed(1)) : 0;
  }
  const str = String(raw).replace(/\s+/g, ' ').trim();
  if (!str) return 0;
  const match = str.match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return 0;
  const num = parseFloat(match[1].replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0 || num > 10) return 0;
  return Number(num.toFixed(1));
};

const getSeriesMatchSlug = (rawUrl) => {
  try {
    const pathname = new URL(rawUrl).pathname;
    const m = pathname.match(
      /\/(?:comics|series|manga|manhwa|manhua|webtoon|title)\/([^/?#]+)/i
    );
    if (!m || !m[1]) return '';
    return m[1].replace(/-[a-f0-9]{6,}$/i, '').toLowerCase();
  } catch {
    return '';
  }
};

const extractSeriesMetadataFromHtml = (html, baseUrl) => {
  const result = {
    title: '',
    type: '',
    author: '',
    genres: '',
    publisher: '',
    coverUrl: '',
    siteStatus: '',
    siteRating: 0,
    latestChapter: '',
    latestChapterUrl: ''
  };
  if (!html) return result;

  const siteNameMatch = html.match(
    /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:site_name["']/i
  );
  let siteName = decodeHtmlEntities((siteNameMatch && (siteNameMatch[1] || siteNameMatch[2])) || '');

  // 1. JSON-LD (read all ld+json blocks, flatten @graph & resolve @id refs as first data source)
  const ldMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  const ldRawNodes = [];
  const ldSeen = new Set();
  const pushLdNode = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(pushLdNode);
      return;
    }
    if (ldSeen.has(node)) return;
    ldSeen.add(node);
    if (Array.isArray(node['@graph'])) node['@graph'].forEach(pushLdNode);
    ldRawNodes.push(node);
    for (const k of ['mainEntity', 'mainEntityOfPage', 'about', 'isPartOf']) {
      if (node[k] && typeof node[k] === 'object') pushLdNode(node[k]);
    }
  };
  for (const m of ldMatches) {
    try {
      pushLdNode(JSON.parse(m[1]));
    } catch {
      // Ignore malformed JSON-LD
    }
  }
  const ldById = new Map();
  for (const n of ldRawNodes) {
    if (typeof n['@id'] === 'string' && n['@id']) ldById.set(n['@id'], n);
  }
  const resolveLdRef = (val) => {
    if (!val) return null;
    if (typeof val === 'string') return ldById.get(val) || val;
    if (typeof val === 'object' && typeof val['@id'] === 'string' && ldById.has(val['@id'])) {
      const target = ldById.get(val['@id']);
      return Object.keys(val).length <= 1 ? target : { ...target, ...val };
    }
    return val;
  };
  const getLdTypes = (item) => {
    const t = item?.['@type'];
    return Array.isArray(t) ? t : t ? [t] : [];
  };
  if (!siteName) {
    for (const n of ldRawNodes) {
      const types = getLdTypes(n);
      if ((types.includes('WebSite') || types.includes('Organization')) && (n.name || n.alternateName)) {
        siteName = String(n.name || n.alternateName).trim();
        break;
      }
    }
  }
  const LD_PRIORITY_TYPES = new Set([
    'ComicSeries',
    'Book',
    'CreativeWork',
    'VisualArtwork',
    'Article',
    'NewsArticle',
    'BlogPosting',
    'WebPage'
  ]);
  const ldOrdered = [
    ...ldRawNodes.filter((n) => getLdTypes(n).some((t) => LD_PRIORITY_TYPES.has(t))),
    ...ldRawNodes.filter((n) => !getLdTypes(n).some((t) => LD_PRIORITY_TYPES.has(t)))
  ];
  const LD_SKIP_TITLE_TYPES = new Set([
    'WebSite',
    'Organization',
    'Person',
    'ImageObject',
    'BreadcrumbList',
    'SearchAction',
    'ReadAction'
  ]);
  for (const item of ldOrdered) {
    const types = getLdTypes(item);
    if (!result.title && !(types.length > 0 && types.every((t) => LD_SKIP_TITLE_TYPES.has(t)))) {
      for (const rawCand of [item.name, item.headline]) {
        if (typeof rawCand !== 'string') continue;
        const cleaned = cleanSeriesTitle(rawCand, baseUrl, siteName);
        if (cleaned && !isSiteOrGenericTitle(cleaned, baseUrl, siteName)) {
          result.title = cleaned;
          break;
        }
      }
    }
    if (!result.author && (item.author || item.creator)) {
      const rawAuthor = item.author || item.creator;
      const list = Array.isArray(rawAuthor) ? rawAuthor : [rawAuthor];
      const names = list
        .map((a) => {
          const r = resolveLdRef(a);
          return typeof r === 'string' ? r.trim() : String(r?.name || '').trim();
        })
        .filter((n) => !isSiteOrInvalidAuthor(n, siteName, baseUrl, result.publisher));
      if (names.length > 0) result.author = Array.from(new Set(names)).join(', ');
    }
    if (!result.genres && (item.genre || item.keywords)) {
      const rawGenre = item.genre || item.keywords;
      result.genres = Array.isArray(rawGenre)
        ? rawGenre.map((g) => (typeof g === 'string' ? g : g?.name || '')).filter(Boolean).slice(0, 8).join(', ')
        : String(rawGenre).split(/[,;|]/).map((s) => s.trim()).filter(Boolean).slice(0, 8).join(', ');
    }
    if (!result.publisher && item.publisher) {
      const pub = resolveLdRef(item.publisher);
      const pubName = typeof pub === 'string' ? pub.trim() : String(pub?.name || '').trim();
      if (pubName) result.publisher = pubName;
    }
    if (!result.coverUrl) {
      for (const cand of [item.image, item.primaryImageOfPage, item.thumbnailUrl].filter(Boolean)) {
        const list = Array.isArray(cand) ? cand : [cand];
        for (const c of list) {
          const resolvedObj = resolveLdRef(c);
          const rawImg =
            typeof resolvedObj === 'string'
              ? resolvedObj
              : resolvedObj?.url || resolvedObj?.contentUrl || '';
          if (rawImg && !/^data:/i.test(rawImg) && !/(?:logo|favicon|avatar|banner|placeholder|\.svg)/i.test(rawImg)) {
            try {
              result.coverUrl = new URL(rawImg, baseUrl).href;
              break;
            } catch {
              // Ignore invalid URL
            }
          }
        }
        if (result.coverUrl) break;
      }
    }
    if (!result.siteStatus && item.creativeWorkStatus) {
      const rawStatus =
        typeof item.creativeWorkStatus === 'string'
          ? item.creativeWorkStatus
          : item.creativeWorkStatus?.name || '';
      const normStatus = normalizeSiteStatus(rawStatus);
      if (normStatus) result.siteStatus = normStatus;
    }
    if (!result.siteRating && item.aggregateRating?.ratingValue !== undefined) {
      const parsedRating = parseSiteRating(item.aggregateRating.ratingValue);
      if (parsedRating > 0) result.siteRating = parsedRating;
    }
    if (!result.latestChapter && (item.numberOfEpisodes || item.numberOfItems)) {
      const rawCount = String(item.numberOfEpisodes || item.numberOfItems).replace(',', '.').trim();
      const numCount = parseFloat(rawCount);
      if (Number.isFinite(numCount) && numCount > 0 && numCount < 50000) {
        result.latestChapter = rawCount;
      }
    }
  }

  // 1b. Title fallback (og:title -> h1 -> <title>)
  if (!result.title) {
    const ogTitleMatch = html.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i
    );
    const h1Matches = Array.from(html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)).map((m) => m[1]);
    const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const titleCandidates = [
      ogTitleMatch && (ogTitleMatch[1] || ogTitleMatch[2]),
      ...h1Matches,
      titleTagMatch && titleTagMatch[1]
    ];
    for (const rawTitle of titleCandidates) {
      if (!rawTitle) continue;
      const cleaned = cleanSeriesTitle(decodeHtmlEntities(stripTags(rawTitle)), baseUrl, siteName);
      if (cleaned && !isSiteOrGenericTitle(cleaned, baseUrl, siteName)) {
        result.title = cleaned;
        break;
      }
    }
  }

  // 2. Genres from links/chips
  if (!result.genres) {
    const genreSet = new Set();
    const linkMatches = html.matchAll(
      /<a[^>]*href=["'][^"']*(?:\/genres?\/|genres?=|\/tag\/)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi
    );
    for (const m of linkMatches) {
      const txt = decodeHtmlEntities(stripTags(m[1]));
      if (txt && txt.length >= 2 && txt.length < 32 && !/^(more|ver mais|\+|all|todos)$/i.test(txt)) {
        genreSet.add(txt);
      }
    }

    // Fallback: chips right after a "Genres" / "Gêneros" heading
    if (genreSet.size === 0) {
      const blockMatch = html.match(
        /<(?:h[1-6]|span|p|strong|b|div)[^>]*>\s*(?:Genres?|G[êe]neros?|Tags?)\s*:?\s*<\/(?:h[1-6]|span|p|strong|b|div)>([\s\S]{0,1500})/i
      );
      if (blockMatch) {
        const chipMatches = blockMatch[1].matchAll(/<(?:a|button|span)[^>]*>([^<]{2,30})<\/(?:a|button|span)>/gi);
        for (const cm of chipMatches) {
          const txt = decodeHtmlEntities(stripTags(cm[1]));
          if (txt && !/^(more|ver mais|\+|all|todos|status|type|author|artist)$/i.test(txt)) {
            genreSet.add(txt);
            if (genreSet.size >= 8) break;
          }
        }
      }
    }

    if (genreSet.size > 0) {
      result.genres = Array.from(genreSet).slice(0, 8).join(', ');
    }
  }

  // 3. Key-value pairs in HTML (Type, Author, Artist, Publisher)
  const findField = (labelRegex) => {
    const re = new RegExp(
      `<(?:h[1-6]|span|p|strong|b|th|dt|div)[^>]*>\\s*(?:${labelRegex})\\s*:?\\s*<\\/(?:h[1-6]|span|p|strong|b|th|dt|div)>\\s*(?:<[^>]+>\\s*)*([^<]{2,80})`,
      'i'
    );
    const m = html.match(re);
    const val = m ? decodeHtmlEntities(m[1].trim()) : '';
    return /^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?)$/i.test(val) ? '' : val;
  };

  if (!result.author) {
    const a1 = findField('Author|Autor|Writer|Roteirista|Creator|Criador|Story');
    const a2 = findField('Artist|Artista|Illustrator|Ilustrador|Art');
    const parts = [];
    if (a1 && !isSiteOrInvalidAuthor(a1, siteName, baseUrl, result.publisher)) parts.push(a1);
    if (a2 && a2.toLowerCase() !== a1.toLowerCase() && !isSiteOrInvalidAuthor(a2, siteName, baseUrl, result.publisher)) {
      parts.push(a2);
    }
    if (parts.length) result.author = parts.join(' / ');
  }

  if (!result.publisher) {
    const rawPub = findField('Publisher|Publicadora|Editora|Serialization|Revista|Magazine|Studio|Est[uú]dio');
    if (rawPub && !/^(updating|n\/a|-|—)$/i.test(rawPub)) {
      result.publisher = rawPub;
    }
  }

  if (!result.siteStatus) {
    const rawStatus = findField('Status|Situa[çc][aã]o|Estado|Publication\\s*Status|Release\\s*Status|Obra\\s*Status');
    const normStatus = normalizeSiteStatus(rawStatus);
    if (normStatus) result.siteStatus = normStatus;
  }

  const rawType = findField('Type|Tipo|Format|Formato|Origin|Pa[ií]s');
  if (rawType) {
    const s = rawType.toLowerCase();
    if (/\bmanhwa\b|korean|coreano/.test(s)) result.type = 'Manhwa';
    else if (/\bmanhua\b|chinese|chin[eê]s/.test(s)) result.type = 'Manhua';
    else if (/\bwebtoon\b/.test(s)) result.type = 'Webtoon';
    else if (/\bmang[aá]\b|japanese|japon[eê]s/.test(s)) result.type = 'Mangá';
    else if (/\bnovel\b/.test(s)) result.type = 'Novel';
    else if (/\b(?:comic|hq|graphic)\b/.test(s)) result.type = 'HQ / Comic';
  }

  // 4. Cover image (summary_image, poster/cover img with lazy-load attrs, or og:image)
  if (!result.coverUrl) {
    const ogMatch = html.match(
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i
    );
    const ogSrc = ogMatch ? ogMatch[1] || ogMatch[2] : '';
    const summaryImgMatch = html.match(/class=["'][^"']*summary_image[^"']*["'][\s\S]{0,400}?<img([^>]+)>/i);
    const attrImgMatch = html.match(
      /<img([^>]+(?:alt|class)=["'][^"']*(?:poster|cover|thumb)[^"']*["'][^>]*)>/i
    );
    const extractAttrUrl = (attrs) => {
      if (!attrs) return '';
      for (const attr of ['data-lazy-src', 'data-src', 'data-original', 'data-cfsrc', 'src']) {
        const m = attrs.match(new RegExp(`${attr}=["']([^"']+)["']`, 'i'));
        if (m && m[1] && !/^data:/i.test(m[1]) && !/(?:logo|favicon|avatar|banner|placeholder|\.svg)/i.test(m[1])) {
          return m[1];
        }
      }
      return '';
    };
    const rawCover =
      extractAttrUrl(summaryImgMatch?.[1]) ||
      extractAttrUrl(attrImgMatch?.[1]) ||
      ogSrc;
    if (rawCover && !/^data:/i.test(rawCover) && !/(?:logo|favicon|avatar|banner|placeholder|\.svg)/i.test(rawCover)) {
      try {
        result.coverUrl = new URL(rawCover, baseUrl).href;
      } catch {
        // Ignore invalid URL
      }
    }
  }

  // 5. Site Rating (meta tags or common rating elements)
  if (!result.siteRating) {
    const metaRatingMatch = html.match(
      /<meta[^>]+(?:itemprop=["']ratingValue["']|property=["']og:rating["']|name=["']rating["'])[^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+(?:itemprop=["']ratingValue["']|property=["']og:rating["']|name=["']rating["'])/i
    );
    if (metaRatingMatch) {
      const parsed = parseSiteRating(metaRatingMatch[1] || metaRatingMatch[2]);
      if (parsed > 0) result.siteRating = parsed;
    }
  }
  if (!result.siteRating) {
    const ratingRegexes = [
      /<[^>]+class=["'][^"']*post-total-rating[^"']*["'][^>]*>[\s\S]{0,300}?<[^>]+class=["'][^"']*score[^"']*["'][^>]*>([^<]{1,24})<\//i,
      /<[^>]+itemprop=["']ratingValue["'][^>]*>([^<]{1,24})<\//i,
      /<[^>]+class=["'][^"']*\b(?:rating|score|num)\b[^"']*["'][^>]*>([^<]{1,24})<\//i
    ];
    for (const re of ratingRegexes) {
      const rm = html.match(re);
      if (rm && rm[1]) {
        const parsed = parseSiteRating(decodeHtmlEntities(rm[1]));
        if (parsed > 0) {
          result.siteRating = parsed;
          break;
        }
      }
    }
  }

  // 6. Latest chapter from series-page chapter links (only links belonging to this series)
  const baseHost = getHostname(baseUrl);
  const seriesMatchSlug = getSeriesMatchSlug(baseUrl);
  const linkMatches = html.matchAll(/<a\b[^>]*href=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi);
  let maxChapNum = parseFloat(String(result.latestChapter || '').replace(',', '.')) || 0;
  let maxChapStr = result.latestChapter || '';
  let maxChapUrl = '';
  for (const m of linkMatches) {
    const rawHref = m[1].trim();
    if (!rawHref || /^(?:javascript|mailto|tel):/i.test(rawHref)) continue;
    let absUrl = '';
    try {
      absUrl = new URL(rawHref, baseUrl).href;
    } catch {
      continue;
    }
    if (!/^https?:\/\//i.test(absUrl) || absUrl === baseUrl) continue;
    const linkHost = getHostname(absUrl);
    if (baseHost && linkHost && linkHost !== baseHost) continue;
    if (seriesMatchSlug && seriesMatchSlug.length >= 4) {
      try {
        if (!new URL(absUrl).pathname.toLowerCase().includes(seriesMatchSlug)) continue;
      } catch {
        continue;
      }
    }

    let chapStr = '';
    const hrefMatch =
      rawHref.match(/\/chapter[-_/]?(\d+(?:\.\d+)?)/i) ||
      rawHref.match(/cap[íi]tulo[-_/\s]*(\d+(?:\.\d+)?)/i) ||
      rawHref.match(/ch(?:ap)?\.?[-_/\s]*(\d+(?:\.\d+)?)/i);
    if (hrefMatch) {
      chapStr = hrefMatch[1];
    } else {
      const linkText = decodeHtmlEntities(stripTags(m[2]));
      const textMatch = linkText.match(
        /(?:^|\b)(?:chapter|cap[íi]tulo|cap\.?|ch\.?)\s*#?(\d+(?:[.,]\d+)?)\b/i
      );
      if (textMatch) chapStr = textMatch[1];
    }
    if (!chapStr) continue;
    const norm = String(chapStr).replace(',', '.');
    const num = parseFloat(norm);
    if (Number.isFinite(num) && num > 0 && num < 50000 && num > maxChapNum) {
      maxChapNum = num;
      maxChapStr = norm;
      maxChapUrl = absUrl;
    }
  }
  if (maxChapStr) {
    result.latestChapter = maxChapStr;
    if (maxChapUrl) result.latestChapterUrl = maxChapUrl;
  }

  return result;
};

const parseMangaDexMangaData = (data, base = {}) => {
  const result = {
    title: base.title || '',
    chapter: base.chapter || '',
    type: base.type || '',
    author: base.author || '',
    genres: base.genres || '',
    publisher: base.publisher || 'MangaDex',
    coverUrl: base.coverUrl || '',
    siteStatus: base.siteStatus || '',
    latestChapter: base.latestChapter || '',
    latestChapterUrl: base.latestChapterUrl || '',
    altTitles: normAltTitles(base.altTitles),
    relations: normRelations(base.relations)
  };
  if (!data) return result;

  const mangaId = data.id;
  const attrs = data.attributes || {};
  if (!result.latestChapter && attrs.lastChapter) {
    const normLast = String(attrs.lastChapter).replace(',', '.').trim();
    const numLast = parseFloat(normLast);
    if (Number.isFinite(numLast) && numLast > 0 && numLast < 50000) {
      result.latestChapter = normLast;
    }
  }
  const titles = attrs.title || {};
  if (!result.title) {
    result.title =
      titles['pt-br'] || titles.en || titles['ja-ro'] || Object.values(titles)[0] || '';
  }

  const rawAltTitles = [];
  for (const [langKey, val] of Object.entries(titles)) {
    if (val) rawAltTitles.push({ title: val, source: 'mangadex', lang: langKey });
  }
  for (const altObj of Array.isArray(attrs.altTitles) ? attrs.altTitles : []) {
    if (!altObj || typeof altObj !== 'object') continue;
    for (const [langKey, val] of Object.entries(altObj)) {
      if (val) rawAltTitles.push({ title: val, source: 'mangadex', lang: langKey });
    }
  }
  result.altTitles = mergeAlts(result.altTitles, rawAltTitles);

  const lang = attrs.originalLanguage;
  if (lang === 'ko') result.type = 'Manhwa';
  else if (lang === 'zh' || lang === 'zh-hk') result.type = 'Manhua';
  else if (lang === 'ja') result.type = 'Mangá';

  if (attrs.status) {
    const normStatus = normalizeSiteStatus(attrs.status);
    if (normStatus) result.siteStatus = normStatus;
  }

  const tags = Array.isArray(attrs.tags) ? attrs.tags : [];
  result.genres = tags
    .filter((t) => t?.attributes?.group === 'genre' || t?.attributes?.group === 'theme')
    .map((t) => t?.attributes?.name?.en || Object.values(t?.attributes?.name || {})[0])
    .filter(Boolean)
    .slice(0, 8)
    .join(', ');

  const rels = Array.isArray(data.relationships) ? data.relationships : [];
  const authors = rels
    .filter((r) => r.type === 'author' || r.type === 'artist')
    .map((r) => r?.attributes?.name)
    .filter(Boolean);
  if (authors.length) {
    result.author = Array.from(new Set(authors)).join(', ');
  }

  const coverRel = rels.find((r) => r.type === 'cover_art' && r?.attributes?.fileName);
  if (coverRel && mangaId) {
    result.coverUrl = `https://uploads.mangadex.org/covers/${mangaId}/${coverRel.attributes.fileName}.256.jpg`;
  }

  const rawRelations = [];
  for (const r of rels) {
    if (r?.type === 'manga' && (r.related === 'sequel' || r.related === 'prequel')) {
      const relTitleObj = r.attributes?.title || {};
      const relTitle =
        relTitleObj.en ||
        relTitleObj['pt-br'] ||
        relTitleObj['ja-ro'] ||
        Object.values(relTitleObj)[0] ||
        '';
      if (!relTitle) continue;
      rawRelations.push({
        relation_type: r.related,
        title: relTitle,
        source: 'mangadex',
        external_id: r.id || '',
        url: r.id ? `https://mangadex.org/title/${r.id}` : ''
      });
    }
  }
  result.relations = mergeRels(result.relations, rawRelations);
  return result;
};

const fetchMangaDexMetadata = async (rawUrl) => {
  const result = {
    title: '',
    chapter: '',
    type: '',
    author: '',
    genres: '',
    publisher: 'MangaDex',
    coverUrl: '',
    siteStatus: '',
    latestChapter: '',
    latestChapterUrl: '',
    relations: []
  };
  try {
    let mangaId = '';
    const titleMatch = rawUrl.match(/mangadex\.org\/title\/([0-9a-f-]{36})/i);
    const chapMatch = rawUrl.match(/mangadex\.org\/chapter\/([0-9a-f-]{36})/i);

    if (chapMatch) {
      const chapRes = await fetch(`https://api.mangadex.org/chapter/${chapMatch[1]}`);
      if (chapRes.ok) {
        const chapJson = await chapRes.json();
        const attrs = chapJson?.data?.attributes || {};
        if (attrs.chapter) result.chapter = String(attrs.chapter);
        const rel = (chapJson?.data?.relationships || []).find((r) => r.type === 'manga');
        if (rel) mangaId = rel.id;
      }
    } else if (titleMatch) {
      mangaId = titleMatch[1];
    }

    if (!mangaId) return result;

    const mangaRes = await fetch(
      `https://api.mangadex.org/manga/${mangaId}?includes[]=author&includes[]=artist&includes[]=cover_art&includes[]=manga`
    );
    if (!mangaRes.ok) return result;
    const mangaJson = await mangaRes.json();
    const parsed = parseMangaDexMangaData(mangaJson?.data, result);

    if (!parsed.latestChapter) {
      try {
        const feedRes = await fetchWithTimeout(
          `https://api.mangadex.org/manga/${mangaId}/feed?translatedLanguage[]=pt-br&translatedLanguage[]=en&order[chapter]=desc&limit=10`,
          {},
          4500
        );
        if (feedRes.ok) {
          const feedJson = await feedRes.json();
          const entries = Array.isArray(feedJson?.data) ? feedJson.data : [];
          let best = null;
          let bestNum = -Infinity;
          for (const e of entries) {
            const num = parseFloat(String(e?.attributes?.chapter || '').replace(',', '.'));
            if (!Number.isFinite(num) || num <= 0) continue;
            if (
              num > bestNum ||
              (num === bestNum &&
                e?.attributes?.translatedLanguage === 'pt-br' &&
                best?.attributes?.translatedLanguage !== 'pt-br')
            ) {
              bestNum = num;
              best = e;
            }
          }
          if (best?.attributes?.chapter) {
            parsed.latestChapter = String(best.attributes.chapter).replace(',', '.');
            parsed.latestChapterUrl = best.id
              ? `https://mangadex.org/chapter/${best.id}`
              : `https://mangadex.org/title/${mangaId}`;
          }
        }
      } catch {
        // Ignore feed lookup errors
      }
    }

    return parsed;
  } catch {
    // Ignore MangaDex API errors
  }
  return result;
};

const fetchAniListMetadata = async (title) => {
  const result = {
    title: '',
    type: '',
    author: '',
    genres: '',
    coverUrl: '',
    siteStatus: '',
    siteRating: 0,
    latestChapter: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const query = `
      query ($search: String) {
        Media(search: $search, type: MANGA) {
          countryOfOrigin
          status
          chapters
          averageScore
          genres
          synonyms
          title { english romaji native }
          coverImage { large medium }
          staff(perPage: 4, sort: RELEVANCE) {
            nodes { name { full } }
          }
          relations {
            edges {
              relationType(version: 2)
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
    const res = await fetchWithTimeout(
      'https://graphql.anilist.co',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { search: title } })
      },
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const media = json?.data?.Media;
    if (!media) return result;

    result.title = media.title?.english || media.title?.romaji || media.title?.native || '';
    const rawAlts = [
      media.title?.english ? { title: media.title.english, source: 'anilist', lang: 'en' } : null,
      media.title?.romaji ? { title: media.title.romaji, source: 'anilist', lang: 'ja-ro' } : null,
      media.title?.native ? { title: media.title.native, source: 'anilist', lang: 'orig' } : null,
      ...(Array.isArray(media.synonyms)
        ? media.synonyms.map((s) => ({ title: s, source: 'anilist' }))
        : [])
    ];
    result.altTitles = normAltTitles(rawAlts);

    if (Array.isArray(media.genres) && media.genres.length) {
      result.genres = media.genres.slice(0, 8).join(', ');
    }
    result.coverUrl = media.coverImage?.large || media.coverImage?.medium || '';
    const staffNames = (media.staff?.nodes || [])
      .map((n) => n?.name?.full)
      .filter(Boolean);
    if (staffNames.length) {
      result.author = Array.from(new Set(staffNames)).slice(0, 3).join(', ');
    }
    if (media.countryOfOrigin === 'KR') result.type = 'Manhwa';
    else if (media.countryOfOrigin === 'CN' || media.countryOfOrigin === 'TW') result.type = 'Manhua';
    else if (media.countryOfOrigin === 'JP') result.type = 'Mangá';
    if (media.status) {
      const normStatus = normalizeSiteStatus(media.status);
      if (normStatus) result.siteStatus = normStatus;
    }
    if (media.chapters && Number.isFinite(Number(media.chapters)) && Number(media.chapters) > 0) {
      result.latestChapter = String(media.chapters);
    }
    result.siteRating = media.averageScore ? Number((media.averageScore / 10).toFixed(1)) : 0;
    const rawRelations = [];
    for (const edge of Array.isArray(media.relations?.edges) ? media.relations.edges : []) {
      const rt = edge?.relationType;
      const node = edge?.node;
      if ((rt !== 'SEQUEL' && rt !== 'PREQUEL') || (node?.type && node.type !== 'MANGA')) continue;
      const relTitle = node?.title?.english || node?.title?.romaji || node?.title?.native || '';
      if (!relTitle) continue;
      rawRelations.push({
        relation_type: rt === 'SEQUEL' ? 'sequel' : 'prequel',
        title: relTitle,
        source: 'anilist',
        external_id: String(node?.id || ''),
        url: node?.siteUrl || ''
      });
    }
    result.relations = normRelations(rawRelations);
  } catch {
    // Ignore AniList API errors
  }
  return result;
};

const fetchMangaDexMetadataByTitle = async (title) => {
  const result = {
    type: '',
    author: '',
    genres: '',
    coverUrl: '',
    siteStatus: '',
    latestChapter: '',
    latestChapterUrl: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const res = await fetchWithTimeout(
      `https://api.mangadex.org/manga?title=${encodeURIComponent(title)}&limit=1&includes[]=author&includes[]=artist&includes[]=cover_art&includes[]=manga`,
      {},
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const first = Array.isArray(json?.data) ? json.data[0] : null;
    if (!first) return result;

    const parsed = parseMangaDexMangaData(first, result);
    if (parsed.latestChapter && !parsed.latestChapterUrl && first.id) {
      parsed.latestChapterUrl = `https://mangadex.org/title/${first.id}`;
    }

    if (!parsed.latestChapter && first.id) {
      try {
        const feedRes = await fetchWithTimeout(
          `https://api.mangadex.org/manga/${first.id}/feed?order[chapter]=desc&limit=5`,
          {},
          4500
        );
        if (feedRes.ok) {
          const feedJson = await feedRes.json();
          const entries = Array.isArray(feedJson?.data) ? feedJson.data : [];
          let best = null;
          let bestNum = -Infinity;
          for (const e of entries) {
            const num = parseFloat(String(e?.attributes?.chapter || '').replace(',', '.'));
            if (!Number.isFinite(num) || num <= 0) continue;
            if (
              num > bestNum ||
              (num === bestNum &&
                e?.attributes?.translatedLanguage === 'pt-br' &&
                best?.attributes?.translatedLanguage !== 'pt-br')
            ) {
              bestNum = num;
              best = e;
            }
          }
          if (best?.attributes?.chapter) {
            parsed.latestChapter = String(best.attributes.chapter).replace(',', '.');
            parsed.latestChapterUrl = best.id
              ? `https://mangadex.org/chapter/${best.id}`
              : `https://mangadex.org/title/${first.id}`;
          }
        }
      } catch {
        // Ignore feed lookup errors
      }
    }

    return parsed;
  } catch {
    // Ignore MangaDex search errors
  }
  return result;
};

const fetchJikanMetadata = async (title) => {
  const result = {
    title: '',
    type: '',
    author: '',
    genres: '',
    coverUrl: '',
    siteStatus: '',
    siteRating: 0,
    latestChapter: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const res = await fetchWithTimeout(
      `https://api.jikan.moe/v4/manga?q=${encodeURIComponent(title)}&limit=3`,
      { headers: { Accept: 'application/json' } },
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    if (!list.length) return result;

    const normTitle = (s) =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
    const targetNorm = normTitle(title);
    const best =
      list.find((item) =>
        [item.title, item.title_english, ...(item.title_synonyms || [])]
          .filter(Boolean)
          .some((t) => normTitle(t) === targetNorm)
      ) || list[0];

    result.title = best.title_english || best.title || '';
    const rawAlts = [
      best.title ? { title: best.title, source: 'jikan' } : null,
      best.title_english ? { title: best.title_english, source: 'jikan', lang: 'en' } : null,
      best.title_japanese ? { title: best.title_japanese, source: 'jikan', lang: 'ja' } : null,
      ...(Array.isArray(best.title_synonyms)
        ? best.title_synonyms.map((s) => ({ title: s, source: 'jikan' }))
        : []),
      ...(Array.isArray(best.titles)
        ? best.titles.map((tObj) => {
            if (!tObj?.title) return null;
            const tType = String(tObj.type || '').toLowerCase();
            const lang = tType === 'english' ? 'en' : tType === 'japanese' ? 'ja' : '';
            return lang ? { title: tObj.title, source: 'jikan', lang } : { title: tObj.title, source: 'jikan' };
          })
        : [])
    ];
    result.altTitles = normAltTitles(rawAlts);

    const authors = (best.authors || []).map((a) => a?.name).filter(Boolean);
    if (authors.length) result.author = Array.from(new Set(authors)).slice(0, 3).join(', ');
    const genres = [...(best.genres || []), ...(best.themes || [])]
      .map((g) => g?.name)
      .filter(Boolean)
      .slice(0, 8);
    if (genres.length) result.genres = genres.join(', ');
    result.coverUrl = best.images?.jpg?.large_image_url || best.images?.jpg?.image_url || '';
    const rawType = String(best.type || '').toLowerCase();
    if (rawType === 'manhwa') result.type = 'Manhwa';
    else if (rawType === 'manhua') result.type = 'Manhua';
    else if (rawType === 'novel' || rawType === 'light novel') result.type = 'Novel';
    else if (rawType === 'manga') result.type = 'Mangá';
    if (best.status) {
      const normStatus = normalizeSiteStatus(best.status);
      if (normStatus) result.siteStatus = normStatus;
    }
    if (best.chapters && Number.isFinite(Number(best.chapters)) && Number(best.chapters) > 0) {
      result.latestChapter = String(best.chapters);
    }
    if (best.score && Number.isFinite(Number(best.score))) {
      result.siteRating = Number(Number(best.score).toFixed(1));
    }
    if (best?.mal_id) {
      try {
        const relRes = await fetchWithTimeout(
          `https://api.jikan.moe/v4/manga/${best.mal_id}/relations`,
          { headers: { Accept: 'application/json' } },
          4000
        );
        if (relRes.ok) {
          const relJson = await relRes.json();
          const rawRelations = [];
          for (const rel of relJson?.data || []) {
            if (!/^(?:sequel|prequel)$/i.test(String(rel?.relation || '').trim())) continue;
            const relType = String(rel.relation).trim().toLowerCase();
            for (const e of Array.isArray(rel?.entry) ? rel.entry : []) {
              if (!e?.name) continue;
              rawRelations.push({
                relation_type: relType,
                title: e.name || '',
                source: 'jikan',
                external_id: e.mal_id ? String(e.mal_id) : '',
                url: e.url || ''
              });
            }
          }
          result.relations = normRelations(rawRelations);
        }
      } catch {
        // Ignore non-fatal relations fetch errors
      }
    }
  } catch {
    // Ignore Jikan / MyAnimeList API errors
  }
  return result;
};

const fetchMangaUpdatesMetadata = async (title) => {
  const result = {
    title: '',
    type: '',
    author: '',
    genres: '',
    coverUrl: '',
    siteStatus: '',
    siteRating: 0,
    latestChapter: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const res = await fetchWithTimeout(
      'https://api.mangaupdates.com/v1/series/search',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ search: title, perpage: 3 })
      },
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const list = Array.isArray(json?.results) ? json.results : [];
    if (!list.length) return result;
    const rec = list[0]?.record || {};
    let src = rec;
    if (rec.series_id) {
      try {
        const dRes = await fetchWithTimeout(
          `https://api.mangaupdates.com/v1/series/${rec.series_id}`,
          { headers: { Accept: 'application/json' } },
          5000
        );
        if (dRes.ok) src = await dRes.json();
      } catch {
        // Ignore detail fetch errors
      }
    }
    result.title = src.title || '';
    const rawAlts = [
      src.title ? { title: src.title, source: 'mangaupdates' } : null,
      ...(Array.isArray(src.associated)
        ? src.associated.map((a) => (a?.title ? { title: a.title, source: 'mangaupdates' } : null))
        : [])
    ];
    result.altTitles = normAltTitles(rawAlts);

    const authors = Array.isArray(src.authors) ? src.authors.map((a) => a?.name).filter(Boolean) : [];
    if (authors.length) result.author = Array.from(new Set(authors)).slice(0, 3).join(', ');
    const genres = Array.isArray(src.genres)
      ? src.genres.map((g) => g?.genre).filter(Boolean).slice(0, 8)
      : [];
    if (genres.length) result.genres = genres.join(', ');
    result.coverUrl = src.image?.url?.original || src.image?.url?.thumb || '';
    const rawType = String(src.type || '').toLowerCase();
    if (rawType.includes('manhwa')) result.type = 'Manhwa';
    else if (rawType.includes('manhua')) result.type = 'Manhua';
    else if (rawType.includes('novel')) result.type = 'Novel';
    if (src.status) {
      const normStatus = normalizeSiteStatus(src.status);
      if (normStatus) result.siteStatus = normStatus;
    }
    if (src.latest_chapter && Number.isFinite(Number(src.latest_chapter)) && Number(src.latest_chapter) > 0) {
      result.latestChapter = String(src.latest_chapter);
    }
    if (src.bayesian_rating && Number.isFinite(Number(src.bayesian_rating))) {
      result.siteRating = Number(Number(src.bayesian_rating).toFixed(1));
    }
    const rawRelations = [];
    for (const r of Array.isArray(src.related_series) ? src.related_series : []) {
      if (!r || typeof r !== 'object') continue;
      if (!/^(?:sequel|prequel)$/i.test(String(r.relation_type || '').trim())) continue;
      if (!r.related_series_name) continue;
      const extId = r.related_series_id ? String(r.related_series_id) : '';
      rawRelations.push({
        relation_type: String(r.relation_type).trim().toLowerCase(),
        title: r.related_series_name,
        source: 'mangaupdates',
        external_id: extId,
        url: r.related_series_url || (extId ? `https://www.mangaupdates.com/series/${extId}` : '')
      });
    }
    result.relations = normRelations(rawRelations);
  } catch {
    // Ignore MangaUpdates API errors
  }
  return result;
};

const fetchKitsuMetadata = async (title) => {
  const result = {
    title: '',
    type: '',
    coverUrl: '',
    siteStatus: '',
    siteRating: 0,
    latestChapter: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const res = await fetchWithTimeout(
      `https://kitsu.io/api/edge/manga?filter[text]=${encodeURIComponent(title)}&page[limit]=3&include=mediaRelationships.destination`,
      { headers: { Accept: 'application/vnd.api+json' } },
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const best = json?.data?.[0];
    const attrs = best?.attributes;
    if (!attrs) return result;
    result.title = attrs.canonicalTitle || attrs.titles?.en || '';
    const rawAlts = [
      attrs.canonicalTitle ? { title: attrs.canonicalTitle, source: 'kitsu' } : null,
      ...Object.entries(attrs.titles || {}).map(([langKey, val]) =>
        val ? { title: val, source: 'kitsu', lang: langKey } : null
      ),
      ...(Array.isArray(attrs.abbreviatedTitles)
        ? attrs.abbreviatedTitles.map((t) => ({ title: t, source: 'kitsu' }))
        : [])
    ];
    result.altTitles = normAltTitles(rawAlts);
    result.coverUrl =
      attrs.posterImage?.large ||
      attrs.posterImage?.medium ||
      attrs.posterImage?.original ||
      '';
    const subtype = String(attrs.subtype || '').toLowerCase();
    if (subtype === 'manhwa') result.type = 'Manhwa';
    else if (subtype === 'manhua') result.type = 'Manhua';
    else if (subtype === 'novel') result.type = 'Novel';
    if (attrs.status) {
      const normStatus = normalizeSiteStatus(attrs.status);
      if (normStatus) result.siteStatus = normStatus;
    }
    if (attrs.chapterCount && Number.isFinite(Number(attrs.chapterCount)) && Number(attrs.chapterCount) > 0) {
      result.latestChapter = String(attrs.chapterCount);
    }
    if (attrs.averageRating && Number.isFinite(Number(attrs.averageRating))) {
      result.siteRating = Number((Number(attrs.averageRating) / 10).toFixed(1));
    }
    const includedMap = new Map();
    for (const inc of Array.isArray(json?.included) ? json.included : []) {
      if (inc?.type && inc?.id) {
        includedMap.set(`${inc.type}:${inc.id}`, inc);
      }
    }
    const rawRelations = [];
    const mediaRelRefs = best?.relationships?.mediaRelationships?.data;
    for (const relRef of Array.isArray(mediaRelRefs) ? mediaRelRefs : []) {
      const relItem = includedMap.get(`${relRef?.type}:${relRef?.id}`);
      const role = String(relItem?.attributes?.role || '').trim().toLowerCase();
      if (role !== 'sequel' && role !== 'prequel') continue;
      const destRef = relItem?.relationships?.destination?.data;
      if (!destRef?.id || (destRef.type && destRef.type !== 'manga')) continue;
      const dest = includedMap.get(`${destRef.type || 'manga'}:${destRef.id}`);
      const destAttrs = dest?.attributes || {};
      const relTitle =
        destAttrs.canonicalTitle ||
        destAttrs.titles?.en ||
        destAttrs.titles?.en_jp ||
        Object.values(destAttrs.titles || {})[0] ||
        '';
      if (!relTitle) continue;
      rawRelations.push({
        relation_type: role,
        title: relTitle,
        source: 'kitsu',
        external_id: String(dest.id),
        url: dest.id ? `https://kitsu.io/manga/${dest.id}` : ''
      });
    }
    result.relations = normRelations(rawRelations);
  } catch {
    // Ignore Kitsu API errors
  }
  return result;
};

const fetchMetronMetadata = async (title) => {
  const result = {
    title: '',
    type: '',
    genres: '',
    coverUrl: '',
    publisher: '',
    latestChapter: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const stored = await chrome.storage.local.get('metron_creds');
    const creds = stored?.metron_creds;
    if (!creds || typeof creds !== 'object') return result;
    const username = String(creds.username || creds.user || '').trim();
    const password = String(creds.password || creds.pass || '').trim();
    if (!username || !password) return result;

    const authHeader = 'Basic ' + btoa(`${username}:${password}`);
    const res = await fetchWithTimeout(
      `https://metron.cloud/api/series/?name=${encodeURIComponent(title)}`,
      { headers: { Accept: 'application/json', Authorization: authHeader } },
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const list = Array.isArray(json?.results) ? json.results : [];
    if (!list.length) return result;
    const best = list[0];
    let src = best;
    if (best?.id) {
      try {
        const dRes = await fetchWithTimeout(
          `https://metron.cloud/api/series/${best.id}/`,
          { headers: { Accept: 'application/json', Authorization: authHeader } },
          5000
        );
        if (dRes.ok) src = await dRes.json();
      } catch {
        // Ignore detail fetch errors
      }
    }
    result.title = src.name || '';
    result.type = 'HQ / Comic';
    result.publisher = src.publisher?.name || 'Metron';
    result.coverUrl = src.image || '';
    if (Array.isArray(src.genres) && src.genres.length) {
      result.genres = src.genres.map((g) => g?.name).filter(Boolean).slice(0, 8).join(', ');
    }
    if (src.issue_count && Number.isFinite(Number(src.issue_count)) && Number(src.issue_count) > 0) {
      result.latestChapter = String(src.issue_count);
    }
    result.altTitles = normAltTitles([
      src.name ? { title: src.name, source: 'metron' } : null,
      src.sort_name ? { title: src.sort_name, source: 'metron' } : null
    ]);
    const rawRelations = [];
    for (const arr of [src.associated, src.relations]) {
      if (!Array.isArray(arr)) continue;
      for (const r of arr) {
        if (!r || typeof r !== 'object') continue;
        const relType = String(r.relation_type || r.relation || r.type || '').trim().toLowerCase();
        if (relType !== 'sequel' && relType !== 'prequel') continue;
        const relTitle = String(r.title || r.name || r.series?.name || '').trim();
        if (!relTitle) continue;
        const extId = r.id || r.series?.id || '';
        rawRelations.push({
          relation_type: relType,
          title: relTitle,
          source: 'metron',
          external_id: extId ? String(extId) : '',
          url: r.url || (extId ? `https://metron.cloud/series/${extId}/` : '')
        });
      }
    }
    result.relations = normRelations(rawRelations);
  } catch {
    // Ignore Metron API errors
  }
  return result;
};

const mergeMetaFields = (target, source) => {
  if (!source) return target;
  if (!target.title && source.title) target.title = source.title;
  if (!target.genres && source.genres) target.genres = source.genres;
  if (!target.author && source.author) target.author = source.author;
  if (!target.publisher && source.publisher) target.publisher = source.publisher;
  if (!target.coverUrl && source.coverUrl) target.coverUrl = source.coverUrl;
  if (!target.siteStatus && source.siteStatus) target.siteStatus = source.siteStatus;
  if (!target.siteRating && source.siteRating) target.siteRating = Number(source.siteRating) || 0;
  if ((!target.type || target.type === 'Mangá') && source.type) target.type = source.type;
  if (source.latestChapter) {
    const srcNum = parseFloat(String(source.latestChapter).replace(',', '.'));
    const tgtNum = parseFloat(String(target.latestChapter || '').replace(',', '.'));
    if (!target.latestChapter || (Number.isFinite(srcNum) && (Number.isNaN(tgtNum) || srcNum > tgtNum))) {
      target.latestChapter = source.latestChapter;
      if (source.latestChapterUrl) target.latestChapterUrl = source.latestChapterUrl;
    }
  }
  if (Array.isArray(source.altTitles) && source.altTitles.length) {
    target.altTitles = mergeAlts(target.altTitles, source.altTitles);
  }
  if (Array.isArray(source.relations) && source.relations.length) {
    target.relations = mergeRels(target.relations, source.relations);
  }
  return target;
};

const enrichReadingFromSeriesPage = async (readingId, options = {}) => {
  const { forceRefresh = false, rules: providedRules = null } = options;
  try {
    const stored = await chrome.storage.local.get(READINGS_KEY);
    const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
    const idx = readings.findIndex((r) => r.id === readingId);
    if (idx < 0) return false;

    const item = readings[idx];
    const currentAuthorInvalid = !item.author || isSiteOrInvalidAuthor(item.author, '', item.url, item.publisher);
    const needsEnrich =
      !item.genres ||
      currentAuthorInvalid ||
      !item.coverUrl ||
      !item.siteStatus ||
      !item.latestChapter ||
      !Array.isArray(item.altTitles) ||
      item.altTitles.length === 0 ||
      !Array.isArray(item.relations);
    if (!forceRefresh && !needsEnrich) return false;

    let meta = {
      title: '',
      type: '',
      author: '',
      genres: '',
      publisher: '',
      coverUrl: '',
      siteStatus: '',
      siteRating: 0,
      latestChapter: '',
      latestChapterUrl: '',
      altTitles: [],
      relations: []
    };
    let scrapedTitle = '';
    const altMangaDexUrl = Array.isArray(item.altUrls)
      ? item.altUrls.find((u) => /mangadex\.org/i.test(typeof u === 'string' ? u : u?.url || ''))
      : '';
    const mangaDexUrl = /mangadex\.org/i.test(item.url)
      ? item.url
      : typeof altMangaDexUrl === 'string'
      ? altMangaDexUrl
      : altMangaDexUrl?.url || '';

    if (mangaDexUrl) {
      meta = mergeMetaFields(meta, await fetchMangaDexMetadata(mangaDexUrl));
    } else {
      const seriesUrl = getSeriesPageUrl(item.url) || globalThis.SiteRules.getSeriesUrl(item.url);
      if (seriesUrl && /^https?:\/\//i.test(seriesUrl)) {
        try {
          const res = await fetchWithTimeout(
            seriesUrl,
            { headers: { Accept: 'text/html,application/xhtml+xml' } },
            7000
          );
          if (res.ok) {
            const html = await res.text();
            const scraped = extractSeriesMetadataFromHtml(html, seriesUrl);
            if (scraped?.title && !isSiteOrGenericTitle(scraped.title, item.url)) {
              scrapedTitle = scraped.title;
            }
            meta = mergeMetaFields(meta, scraped);
          }
        } catch {
          // Scraping failed; fall back to external title search below
        }
      }
    }

    const currentTitleInvalid = isSiteOrGenericTitle(item.title, item.url);
    const slugTitle = deriveTitleFromSlug(item.url);
    const searchTitle =
      (!isSiteOrGenericTitle(meta.title, item.url) && meta.title) ||
      (!currentTitleInvalid && item.title) ||
      slugTitle;

    if (searchTitle) {
      const preferMangaDex = Boolean(mangaDexUrl) || /mangadex\.org/i.test(item.url);
      const apiProviders = preferMangaDex
        ? [
            ...(mangaDexUrl ? [] : [fetchMangaDexMetadataByTitle]),
            fetchAniListMetadata,
            fetchJikanMetadata,
            fetchMangaUpdatesMetadata,
            fetchKitsuMetadata,
            fetchMetronMetadata
          ]
        : [
            fetchAniListMetadata,
            fetchMangaDexMetadataByTitle,
            fetchJikanMetadata,
            fetchMangaUpdatesMetadata,
            fetchKitsuMetadata,
            fetchMetronMetadata
          ];
      const settled = await Promise.allSettled(apiProviders.map((fn) => fn(searchTitle)));
      for (const res of settled) {
        if (res.status === 'fulfilled' && res.value) {
          meta = mergeMetaFields(meta, res.value);
        }
      }
    }

    if (!meta.latestChapter) {
      let rules = providedRules;
      if (!rules) {
        const rulesStored = await chrome.storage.local.get(SITE_RULES_KEY);
        rules =
          rulesStored[SITE_RULES_KEY] && typeof rulesStored[SITE_RULES_KEY] === 'object'
            ? rulesStored[SITE_RULES_KEY]
            : {};
      }
      const chapCheck = await checkSingleReadingChapter(item, rules);
      if (chapCheck?.latestChapter) {
        meta = mergeMetaFields(meta, chapCheck);
      }
    }

    if (isSiteOrGenericTitle(meta.title, item.url)) {
      meta.title = currentTitleInvalid ? slugTitle : '';
    }

    const siteTitleEntries = [];
    if (item.title && !isSiteOrGenericTitle(item.title, item.url)) {
      siteTitleEntries.push({ title: item.title, source: 'site' });
    }
    if (scrapedTitle) {
      siteTitleEntries.push({ title: scrapedTitle, source: 'site' });
    }

    const applyEnrichmentToReading = (targetItem) => {
      const next = { ...targetItem };
      let didChange = false;

      if (
        meta.title &&
        !isSiteOrGenericTitle(meta.title, targetItem.url) &&
        (!next.title || isSiteOrGenericTitle(next.title, targetItem.url))
      ) {
        next.title = meta.title;
        didChange = true;
      }

      if (meta.coverUrl && String(meta.coverUrl).trim() && meta.coverUrl !== next.coverUrl) {
        next.coverUrl = String(meta.coverUrl).trim();
        didChange = true;
      }
      if (
        meta.author &&
        String(meta.author).trim() &&
        !isSiteOrInvalidAuthor(meta.author, '', targetItem.url, meta.publisher || next.publisher) &&
        meta.author !== next.author
      ) {
        next.author = String(meta.author).trim();
        didChange = true;
      }
      if (meta.genres && String(meta.genres).trim() && meta.genres !== next.genres) {
        next.genres = String(meta.genres).trim();
        didChange = true;
      }
      if (meta.siteStatus && String(meta.siteStatus).trim() && meta.siteStatus !== next.siteStatus) {
        next.siteStatus = String(meta.siteStatus).trim();
        didChange = true;
      }
      if (next.siteStatus === 'Hiatus' && next.releaseDay !== 'hiatus') {
        next.releaseDay = 'hiatus';
        didChange = true;
      }
      const nextSiteRating = Number(meta.siteRating);
      if (Number.isFinite(nextSiteRating) && nextSiteRating > 0 && nextSiteRating !== Number(next.siteRating)) {
        next.siteRating = nextSiteRating;
        didChange = true;
      }
      if (meta.type && String(meta.type).trim() && meta.type !== next.type) {
        next.type = String(meta.type).trim();
        didChange = true;
      }
      if (meta.latestChapter && String(meta.latestChapter).trim()) {
        const cleanLatest = String(meta.latestChapter).trim();
        const metaLatNum = parseFloat(cleanLatest.replace(',', '.'));
        if (Number.isFinite(metaLatNum) && metaLatNum > 0) {
          if (cleanLatest !== next.latestChapter) {
            next.latestChapter = cleanLatest;
            didChange = true;
          }
          if (meta.latestChapterUrl && meta.latestChapterUrl !== next.latestChapterUrl) {
            next.latestChapterUrl = meta.latestChapterUrl;
            didChange = true;
          }
        }
      }
      if (!next.publisher && meta.publisher) {
        next.publisher = meta.publisher;
        didChange = true;
      }

      const nextAltTitles = mergeAlts(next.altTitles, siteTitleEntries, meta.altTitles);
      const prevAltJson = JSON.stringify(normAltTitles(next.altTitles));
      const nextAltJson = JSON.stringify(nextAltTitles);
      if (prevAltJson !== nextAltJson) {
        next.altTitles = nextAltTitles;
        didChange = true;
      }

      const nextRelations = mergeRels(next.relations, meta.relations);
      const prevRelJson = JSON.stringify(normRelations(next.relations));
      const nextRelJson = JSON.stringify(nextRelations);
      if (!Array.isArray(next.relations) || prevRelJson !== nextRelJson) {
        next.relations = nextRelations;
        didChange = true;
      }

      return { mergedItem: next, didChange };
    };

    const preview = applyEnrichmentToReading(item);
    if (!preview.didChange) return false;

    // Re-read fresh readings before writing to avoid overwriting concurrent updates
    const freshStored = await chrome.storage.local.get(READINGS_KEY);
    const freshReadings = Array.isArray(freshStored[READINGS_KEY]) ? freshStored[READINGS_KEY] : [];
    const freshIdx = freshReadings.findIndex((r) => r.id === readingId);
    if (freshIdx < 0) return false;

    const currentFresh = freshReadings[freshIdx];
    const oldCoverUrl = currentFresh.coverUrl || '';
    const { mergedItem: merged, didChange } = applyEnrichmentToReading(currentFresh);
    if (!didChange) return false;

    if (oldCoverUrl && merged.coverUrl && oldCoverUrl !== merged.coverUrl) {
      await invalidateExtCoverCache(oldCoverUrl);
    }

    merged.updatedAt = Date.now();
    freshReadings[freshIdx] = merged;
    await chrome.storage.local.set({ [READINGS_KEY]: freshReadings });
    await pushItemToSupabase(merged);
    return true;
  } catch (err) {
    await globalThis.AppLogger.logError('background:enrichSeries', err);
    return false;
  }
};

const refreshAllReadingsMetadata = async () => {
  const stored = await chrome.storage.local.get([READINGS_KEY, SITE_RULES_KEY]);
  const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
  const rules =
    stored[SITE_RULES_KEY] && typeof stored[SITE_RULES_KEY] === 'object' ? stored[SITE_RULES_KEY] : {};
  let updatedCount = 0;
  const BATCH_SIZE = 4;

  for (let i = 0; i < readings.length; i += BATCH_SIZE) {
    const batch = readings.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((item) => enrichReadingFromSeriesPage(item.id, { forceRefresh: true, rules }))
    );
    updatedCount += results.filter(Boolean).length;
  }

  return { updatedCount, totalCount: readings.length };
};

// In-page floating prompt (Shadow DOM) for new mangas on auto-track domains
const injectNewMangaPrompt = (payload) => {
  const HOST_ID = 'manga-summary-float-prompt';
  const existing = document.getElementById(HOST_ID);
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    .card {
      width: 300px;
      background: #181b24;
      color: #eef1f7;
      border: 1px solid #7c5cff;
      border-radius: 12px;
      padding: 12px 14px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.55);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .hdr { display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: #b7a6ff; font-weight: 700; }
    .close { background: none; border: none; color: #9aa4b8; cursor: pointer; font-size: 14px; padding: 0 2px; }
    .title { font-weight: 700; font-size: 13px; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sub { font-size: 12px; color: #9aa4b8; }
    .btns { display: flex; gap: 6px; margin-top: 2px; }
    .btn { flex: 1; border: none; border-radius: 7px; padding: 7px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .btn-save { background: #7c5cff; color: #fff; }
    .btn-save:hover { background: #6a46f5; }
    .btn-no { background: #222633; color: #eef1f7; border: 1px solid #2e3446; }
    .mute { background: none; border: none; color: #9aa4b8; font-size: 11px; text-decoration: underline; cursor: pointer; align-self: flex-start; padding: 0; }
  `;

  const card = document.createElement('div');
  card.className = 'card';

  const hdr = document.createElement('div');
  hdr.className = 'hdr';
  const hdrTxt = document.createElement('span');
  hdrTxt.textContent = '📖 Novo mangá detectado';
  const closeBtn = document.createElement('button');
  closeBtn.className = 'close';
  closeBtn.textContent = '✕';
  closeBtn.onclick = () => host.remove();
  hdr.append(hdrTxt, closeBtn);

  const titleEl = document.createElement('div');
  titleEl.className = 'title';
  titleEl.textContent = payload.title;

  const subEl = document.createElement('div');
  subEl.className = 'sub';
  subEl.textContent = `Capítulo ${payload.chapter} • Salvar na sua lista?`;

  const btns = document.createElement('div');
  btns.className = 'btns';
  const saveBtn = document.createElement('button');
  saveBtn.className = 'btn btn-save';
  saveBtn.textContent = 'Salvar';
  saveBtn.onclick = () => {
    chrome.runtime.sendMessage({ type: 'SAVE_PROMPTED_READING', data: payload });
    host.remove();
  };

  const noBtn = document.createElement('button');
  noBtn.className = 'btn btn-no';
  noBtn.textContent = 'Agora não';
  noBtn.onclick = () => host.remove();
  btns.append(saveBtn, noBtn);

  const muteBtn = document.createElement('button');
  muteBtn.className = 'mute';
  muteBtn.textContent = 'Não perguntar para novos mangás';
  muteBtn.onclick = () => {
    chrome.runtime.sendMessage({ type: 'DISABLE_NEW_MANGA_PROMPT' });
    host.remove();
  };

  card.append(hdr, titleEl, subEl, btns, muteBtn);
  shadow.append(style, card);
  document.body.appendChild(host);
};

// Auto-track chapter reading on approved domains
const handleAutoTrackTab = async (tabId, tabUrl) => {
  const host = getHostname(tabUrl);
  if (!host) return;

  if (isNonReadingPage(tabUrl)) {
    chrome.action.setBadgeText({ text: '', tabId }).catch(() => {});
    return;
  }

  const stored = await chrome.storage.local.get([
    AUTO_DOMAINS_KEY,
    IGNORED_DOMAINS_KEY,
    READINGS_KEY,
    PROMPT_NEW_MANGA_KEY
  ]);
  const autoDomains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];
  const ignoredDomains = Array.isArray(stored[IGNORED_DOMAINS_KEY]) ? stored[IGNORED_DOMAINS_KEY] : [];
  const existingReadings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
  const promptNewManga = stored[PROMPT_NEW_MANGA_KEY] !== false;

  // Auto-capture search URL pattern when user searches on a saved/tracked reading site
  const readingHosts = existingReadings.map((r) => getHostname(r.url)).filter(Boolean);
  const knownHosts = Array.from(new Set([...autoDomains, ...readingHosts]));
  if (knownHosts.includes(host)) {
    globalThis.SearchEngines.captureFromUrl(tabUrl, knownHosts).catch(() => {});
  }

  if (!autoDomains.includes(host)) {
    if (
      !ignoredDomains.includes(host) &&
      /\/(?:chapter|cap[ií]tulo|cap|manga|manhwa|manhua|webtoon|comic|hq|leitor|read)\b/i.test(tabUrl)
    ) {
      chrome.action.setBadgeText({ text: '+', tabId }).catch(() => {});
      chrome.action.setBadgeBackgroundColor({ color: '#7c5cff', tabId }).catch(() => {});
    } else {
      chrome.action.setBadgeText({ text: '', tabId }).catch(() => {});
    }
    return;
  }

  // Wait briefly for SPAs (MangaDex, WEBTOON, etc.) to render chapter info
  await new Promise((r) => setTimeout(r, 1200));

  try {
    const rule = await globalThis.SiteRules.getRuleForUrl(tabUrl);
    if (rule && rule.regex) {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (r) => {
          globalThis.__MANGA_SITE_RULE__ = r;
        },
        args: [rule.regex]
      });
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId },
      files: ['extractor.js']
    });
    const data = results && results[0] && results[0].result;
    if (data?.searchTemplate) {
      await maybeRegisterDiscoveredTemplate({
        url: data.url || tabUrl,
        name: data.siteName || data.publisher,
        template: data.searchTemplate
      });
    }
    if (!data || !data.title || !data.chapter) return;

    const learnedRule = await globalThis.SiteRules.learnFromUrl(data.url || tabUrl, data.chapter);
    if (learnedRule) {
      await chrome.storage.local.set({ rules_updated_at: Date.now() });
    }
    await globalThis.SearchEngines.registerFromReadingUrl(data.url || tabUrl);

    // Re-read fresh readings before mutating to avoid overwriting concurrent changes
    const freshStored = await chrome.storage.local.get(READINGS_KEY);
    const readings = Array.isArray(freshStored[READINGS_KEY]) ? freshStored[READINGS_KEY] : [];
    const matched = globalThis.SiteRules.findMatchingReading(readings, {
      url: data.url || tabUrl,
      title: data.title
    });
    const idx = matched ? readings.findIndex((r) => r.id === matched.id) : -1;

    const now = Date.now();
    let savedItem;

    if (idx >= 0) {
      const existing = readings[idx];
      const oldNum = parseFloat(String(existing.chapter || '').replace(',', '.'));
      const newNum = parseFloat(String(data.chapter || '').replace(',', '.'));

      // Never regress a higher saved chapter when re-reading an older chapter
      if (!Number.isNaN(oldNum) && !Number.isNaN(newNum) && newNum < oldNum) {
        chrome.action.setBadgeText({ text: String(existing.chapter).slice(0, 4), tabId }).catch(() => {});
        chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }).catch(() => {});
        return;
      }

      if (existing.chapter === data.chapter && existing.url === data.url) {
        chrome.action.setBadgeText({ text: String(data.chapter).slice(0, 4), tabId }).catch(() => {});
        chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }).catch(() => {});
        return;
      }
      const baseSeriesUrl = globalThis.SiteRules.getSeriesUrl(data.url || existing.url);
      const nextChapter = data.chapter || existing.chapter;
      const nextUrl = baseSeriesUrl || existing.url;
      savedItem = {
        ...existing,
        chapter: nextChapter,
        url: nextUrl,
        publisher: existing.publisher || data.publisher,
        author: existing.author || data.author,
        genres: existing.genres || data.genres,
        coverUrl: existing.coverUrl || data.coverUrl,
        siteStatus: existing.siteStatus || data.siteStatus || '',
        siteRating: Number(existing.siteRating) || Number(data.siteRating) || 0,
        altTitles: mergeAlts(
          existing.altTitles,
          existing.title && !isSiteOrGenericTitle(existing.title, existing.url)
            ? [{ title: existing.title, source: 'site' }]
            : [],
          data.title && !isSiteOrGenericTitle(data.title, data.url || tabUrl)
            ? [{ title: data.title, source: 'site' }]
            : [],
          data.altTitles
        ),
        isFavorite: Boolean(existing.isFavorite),
        history: globalThis.ReadingExtras?.recordHistory
          ? globalThis.ReadingExtras.recordHistory(existing.history, nextChapter, nextUrl)
          : Array.isArray(existing.history)
          ? existing.history
          : [],
        updatedAt: now
      };
      if (savedItem.siteStatus === 'Hiatus' && savedItem.releaseDay !== 'hiatus') {
        savedItem.releaseDay = 'hiatus';
      }
      if (savedItem.latestChapter) {
        const latNum = parseFloat(String(savedItem.latestChapter).replace(',', '.'));
        if (!Number.isNaN(newNum) && !Number.isNaN(latNum) && newNum > latNum) {
          savedItem.latestChapter = String(nextChapter);
          savedItem.latestChapterUrl = tabUrl || savedItem.latestChapterUrl || '';
        }
      }
      readings[idx] = savedItem;
    } else {
      // New manga on an auto-track domain: ask user via floating card if enabled
      if (promptNewManga) {
        await chrome.scripting.executeScript({
          target: { tabId },
          func: injectNewMangaPrompt,
          args: [data]
        });
      }
      return;
    }

    await chrome.storage.local.set({ [READINGS_KEY]: readings });
    chrome.action.setBadgeText({ text: String(savedItem.chapter).slice(0, 4), tabId }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }).catch(() => {});

    await pushItemToSupabase(savedItem);
    await enrichReadingFromSeriesPage(savedItem.id);
  } catch (err) {
    const msg = err?.message || '';
    if (!msg.includes('No tab with id')) {
      await globalThis.AppLogger.logError('background:autoTrack', err, tabUrl);
    }
  }
};

// Debounced listener for both full page loads and SPA URL changes (changeInfo.url)
const scheduleAutoTrack = (tabId, tabUrl) => {
  if (tabTimers.has(tabId)) {
    clearTimeout(tabTimers.get(tabId));
  }
  const timer = setTimeout(() => {
    tabTimers.delete(tabId);
    handleAutoTrackTab(tabId, tabUrl);
  }, 1500);
  tabTimers.set(tabId, timer);
};

const extractJsonLdSearchFromPage = () => {
  const PLACEHOLDER = '%termo-da-busca%';
  const clean = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');
  const rawNodes = [];
  const seen = new Set();
  const pushNode = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(pushNode);
      return;
    }
    if (seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node['@graph'])) node['@graph'].forEach(pushNode);
    rawNodes.push(node);
    for (const k of ['mainEntity', 'mainEntityOfPage', 'about', 'isPartOf', 'potentialAction']) {
      if (node[k] && typeof node[k] === 'object') pushNode(node[k]);
    }
  };
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      pushNode(JSON.parse(script.textContent));
    } catch {
      // Ignore malformed JSON-LD
    }
  }
  if (!rawNodes.length) return null;
  const byId = new Map();
  for (const n of rawNodes) {
    if (typeof n['@id'] === 'string' && n['@id']) byId.set(n['@id'], n);
  }
  const resolveRef = (val) => {
    if (!val) return null;
    if (typeof val === 'string') return byId.get(val) || val;
    if (typeof val === 'object' && typeof val['@id'] === 'string' && byId.has(val['@id'])) {
      const target = byId.get(val['@id']);
      return Object.keys(val).length <= 1 ? target : { ...target, ...val };
    }
    return val;
  };
  const getTypes = (item) => {
    const t = item?.['@type'];
    return Array.isArray(t) ? t : t ? [t] : [];
  };
  let siteName = '';
  const ogMeta = document.querySelector('meta[property="og:site_name"], meta[name="application-name"]');
  if (ogMeta) siteName = clean(ogMeta.getAttribute('content') || '');
  if (!siteName) {
    for (const n of rawNodes) {
      const types = getTypes(n);
      if (types.includes('WebSite') || types.includes('Organization')) {
        const candidate = clean(n.name || n.alternateName);
        if (candidate) {
          siteName = candidate;
          break;
        }
      }
    }
  }
  const actions = [];
  const seenAct = new Set();
  const addAct = (act) => {
    const res = resolveRef(act);
    if (!res || typeof res !== 'object') return;
    if (Array.isArray(res)) {
      res.forEach(addAct);
      return;
    }
    if (seenAct.has(res)) return;
    seenAct.add(res);
    if (getTypes(res).some((t) => String(t || '').toLowerCase() === 'searchaction')) {
      actions.push(res);
    }
  };
  for (const n of rawNodes) {
    addAct(n);
    if (n.potentialAction) addAct(n.potentialAction);
  }
  const resolveValid = (raw) => {
    const s = clean(raw);
    if (!s || !s.includes(PLACEHOLDER)) return '';
    try {
      const u = new URL(s, window.location.origin);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return u.href.includes(PLACEHOLDER) ? u.href : '';
    } catch {
      return '';
    }
  };
  const getQiParam = (qiRaw) => {
    if (!qiRaw) return '';
    const list = Array.isArray(qiRaw) ? qiRaw : [qiRaw];
    for (const qi of list) {
      if (typeof qi === 'string') {
        const m = qi.match(/\bname=([a-zA-Z0-9_.-]+)/i);
        if (m && m[1]) return m[1];
      } else if (qi && typeof qi === 'object') {
        const v = clean(qi.valueName || qi.name || '');
        if (v) return v;
      }
    }
    return '';
  };
  for (const act of actions) {
    const targets = Array.isArray(act.target) ? act.target : [act.target];
    const cands = [];
    for (const t of targets) {
      const rt = resolveRef(t);
      if (!rt) continue;
      if (typeof rt === 'string') cands.push(rt);
      else if (typeof rt === 'object') {
        if (typeof rt.urlTemplate === 'string') cands.push(rt.urlTemplate);
        if (typeof rt.url === 'string') cands.push(rt.url);
      }
    }
    if (typeof act.urlTemplate === 'string') cands.push(act.urlTemplate);
    for (const c of cands) {
      if (/\{[^}]+\}/.test(c)) {
        const valid = resolveValid(c.replace(/\{[^}]+\}/g, PLACEHOLDER));
        if (valid) return { url: window.location.href, siteName, searchTemplate: valid };
      }
    }
    const qiParam = getQiParam(act['query-input']);
    if (qiParam) {
      const paramName = /^(?:search_term_string|search_term)$/i.test(qiParam) ? 'q' : qiParam;
      for (const c of cands) {
        const trimmed = clean(c);
        if (!trimmed) continue;
        const withParam = trimmed.endsWith('=')
          ? `${trimmed}${PLACEHOLDER}`
          : `${trimmed}${trimmed.includes('?') ? (/[?&]$/.test(trimmed) ? '' : '&') : '?'}${encodeURIComponent(paramName)}=${PLACEHOLDER}`;
        const valid = resolveValid(withParam);
        if (valid) return { url: window.location.href, siteName, searchTemplate: valid };
      }
    }
  }
  return null;
};

const discoverSearchTemplateFromTab = async (tabId, tabUrl) => {
  try {
    const host = getHostname(tabUrl);
    if (!host || !globalThis.SearchEngines?.registerDiscoveredTemplate) return;

    const [engines, stored] = await Promise.all([
      globalThis.SearchEngines.getEngines(),
      chrome.storage.local.get([AUTO_DOMAINS_KEY, IGNORED_DOMAINS_KEY, READINGS_KEY])
    ]);
    if (Array.isArray(engines) && engines.some((e) => e.host === host)) return;

    const autoDomains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];
    const ignoredDomains = Array.isArray(stored[IGNORED_DOMAINS_KEY]) ? stored[IGNORED_DOMAINS_KEY] : [];
    const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
    const readingHosts = readings.map((r) => getHostname(r.url)).filter(Boolean);
    const knownHosts = Array.from(new Set([...autoDomains, ...readingHosts]));
    const looksLikeReadingSite =
      !ignoredDomains.includes(host) &&
      /\/(?:chapter|cap[ií]tulo|cap|manga|manhwa|manhua|webtoon|comic|hq|leitor|read|series|comics|title)\b/i.test(
        tabUrl
      );
    if (!knownHosts.includes(host) && !looksLikeReadingSite) return;

    const res = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractJsonLdSearchFromPage
    });
    const info = res?.[0]?.result;
    if (info?.searchTemplate) {
      await maybeRegisterDiscoveredTemplate({
        url: info.url || tabUrl,
        name: info.siteName || '',
        template: info.searchTemplate
      });
    }
  } catch {
    // Ignore tabs that cannot be scripted (chrome://, PDF, closed, etc.)
  }
};

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' && !changeInfo.url) return;
  const targetUrl = changeInfo.url || tab?.url;
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) return;
  if (changeInfo.status === 'complete') {
    void discoverSearchTemplateFromTab(tabId, targetUrl);
  }
  scheduleAutoTrack(tabId, targetUrl);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabTimers.has(tabId)) {
    clearTimeout(tabTimers.get(tabId));
    tabTimers.delete(tabId);
  }
});

// Search verification helper
const verifySingleEngine = async (eng, term) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);

  try {
    const host = (eng.host || '').toLowerCase();

    // 1. Exact JSON API check for MangaDex
    if (host === 'mangadex.org' || host.endsWith('.mangadex.org')) {
      const apiRes = await fetch(
        `https://api.mangadex.org/manga?title=${encodeURIComponent(term)}&limit=3`,
        { signal: controller.signal }
      );
      if (apiRes.ok) {
        const json = await apiRes.json();
        const total = Number(json?.total || 0);
        return total > 0
          ? { id: eng.id, status: 'found', count: total }
          : { id: eng.id, status: 'not_found' };
      }
    }

    // 2. HTML fetch check for other sites
    const res = await fetch(eng.targetUrl, {
      signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml' }
    });

    if (res.status === 403 || res.status === 503 || res.headers.get('cf-mitigated')) {
      return { id: eng.id, status: 'unknown', reason: 'Proteção anti-bot' };
    }
    if (!res.ok) {
      return { id: eng.id, status: 'unknown', reason: `HTTP ${res.status}` };
    }

    const html = await res.text();
    if (
      /Just a moment\.\.\.|Attention Required!\s*\|\s*Cloudflare|Enable JavaScript and cookies to continue/i.test(
        html
      )
    ) {
      return { id: eng.id, status: 'unknown', reason: 'Cloudflare' };
    }

    // Strip scripts, styles, inputs, and <title> so the search input/title doesn't cause false positives
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<title[\s\S]*?<\/title>/gi, ' ')
      .replace(/<input[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length < 180) {
      return { id: eng.id, status: 'unknown', reason: 'Página dinâmica (JS)' };
    }

    if (
      /(?:no results found|nothing found|no comics found|no manga found|no series found|0 results|no matches found|nenhum resultado|nada encontrado|sem resultados)/i.test(
        cleaned
      )
    ) {
      return { id: eng.id, status: 'not_found' };
    }

    const normBody = normalizeText(cleaned);
    const words = normalizeText(term)
      .split(' ')
      .filter((w) => w.length >= 3);

    if (words.length === 0) {
      return { id: eng.id, status: 'unknown' };
    }

    const matchedWords = words.filter((w) => normBody.includes(w));
    const ratio = matchedWords.length / words.length;
    if (ratio >= 0.6) {
      return { id: eng.id, status: 'found' };
    }

    return { id: eng.id, status: 'not_found' };
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'Tempo esgotado' : 'Erro de rede';
    return { id: eng.id, status: 'unknown', reason };
  } finally {
    clearTimeout(timer);
  }
};

const fetchWithTimeout = async (url, options = {}, timeoutMs = 4500) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const scrapeSeriesPageLatestChapter = async (item, curNum, host, rule) => {
  const seriesUrl = globalThis.SiteRules.getSeriesUrl(item.url);
  if (!seriesUrl || !/^https?:\/\//i.test(seriesUrl)) return null;

  try {
    const res = await fetchWithTimeout(
      seriesUrl,
      {
        redirect: 'follow',
        headers: { Accept: 'text/html,application/xhtml+xml' }
      },
      5000
    );
    if (!res.ok) return null;

    const finalSeriesUrl = res.url || seriesUrl;
    const seriesMatchSlug = getSeriesMatchSlug(finalSeriesUrl) || getSeriesMatchSlug(item.url);
    const html = await res.text();
    const linkMatches = html.matchAll(/<a\b[^>]*href=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi);

    let maxNum = 0;
    let maxChapStr = '';
    let maxUrl = '';

    for (const m of linkMatches) {
      const rawHref = m[1].trim();
      if (!rawHref || /^(?:javascript|mailto|tel):/i.test(rawHref)) continue;

      let absUrl = '';
      try {
        absUrl = new URL(rawHref, finalSeriesUrl).href;
      } catch {
        continue;
      }

      if (!/^https?:\/\//i.test(absUrl) || absUrl === finalSeriesUrl) continue;
      const linkHost = getHostname(absUrl);
      if (host && linkHost && linkHost !== host) continue;
      if (seriesMatchSlug && seriesMatchSlug.length >= 4) {
        try {
          if (!new URL(absUrl).pathname.toLowerCase().includes(seriesMatchSlug)) continue;
        } catch {
          continue;
        }
      }

      let chapStr = extractChapterFromLinkUrl(absUrl, rule);
      if (!chapStr) {
        const hrefMatch =
          rawHref.match(/\/chapter[-_/]?(\d+(?:\.\d+)?)/i) ||
          rawHref.match(/cap[íi]tulo[-_/\s]*(\d+(?:\.\d+)?)/i) ||
          rawHref.match(/ch(?:ap)?\.?[-_/\s]*(\d+(?:\.\d+)?)/i);
        if (hrefMatch) chapStr = hrefMatch[1];
      }
      if (!chapStr) {
        const linkText = decodeHtmlEntities(stripTags(m[2]));
        const textMatch = linkText.match(
          /(?:chapter[-_/]?(\d+(?:\.\d+)?)|cap[íi]tulo\s*(\d+(?:\.\d+)?)|ch(?:ap)?\.?\s*(\d+(?:\.\d+)?))/i
        );
        if (textMatch) {
          chapStr = textMatch[1] || textMatch[2] || textMatch[3] || '';
        }
      }

      if (!chapStr) continue;
      const num = parseFloat(String(chapStr).replace(',', '.'));
      if (Number.isFinite(num) && num > 0 && num < 50000 && num > maxNum) {
        maxNum = num;
        maxChapStr = String(chapStr).replace(',', '.');
        maxUrl = absUrl;
      }
    }

    if (maxNum > 0 && maxUrl && (maxNum >= curNum || !item.latestChapter)) {
      return {
        latestChapter: maxChapStr,
        latestChapterUrl: maxUrl
      };
    }
  } catch {
    // Fall back to curNum + 1 probe
  }
  return null;
};

const checkSingleReadingChapter = async (item, rules) => {
  const curNum = parseFloat(String(item.chapter || '').replace(',', '.'));
  if (Number.isNaN(curNum) || !item.url) return null;

  try {
    const host = getHostname(item.url);

    // 1. MangaDex API check
    if (host === 'mangadex.org' || host.endsWith('.mangadex.org')) {
      let mangaId = '';
      const titleMatch = item.url.match(/mangadex\.org\/title\/([0-9a-f-]{36})/i);
      const chapMatch = item.url.match(/mangadex\.org\/chapter\/([0-9a-f-]{36})/i);

      if (titleMatch) {
        mangaId = titleMatch[1];
      } else if (chapMatch) {
        const chapRes = await fetchWithTimeout(`https://api.mangadex.org/chapter/${chapMatch[1]}`, {}, 4500);
        if (chapRes.ok) {
          const chapJson = await chapRes.json();
          const rel = (chapJson?.data?.relationships || []).find((r) => r.type === 'manga');
          if (rel) mangaId = rel.id;
        }
      }

      if (!mangaId) return null;

      const feedRes = await fetchWithTimeout(
        `https://api.mangadex.org/manga/${mangaId}/feed?translatedLanguage[]=pt-br&translatedLanguage[]=en&order[chapter]=desc&limit=20`,
        {},
        4500
      );
      if (!feedRes.ok) return null;
      const feedJson = await feedRes.json();
      const entries = Array.isArray(feedJson?.data) ? feedJson.data : [];
      let candidate = null;
      let bestNum = -Infinity;
      for (const e of entries) {
        const num = parseFloat(String(e?.attributes?.chapter || '').replace(',', '.'));
        if (!Number.isFinite(num) || num <= 0) continue;
        if (
          num > bestNum ||
          (num === bestNum &&
            e?.attributes?.translatedLanguage === 'pt-br' &&
            candidate?.attributes?.translatedLanguage !== 'pt-br')
        ) {
          bestNum = num;
          candidate = e;
        }
      }

      if (candidate?.attributes?.chapter && (bestNum >= curNum || !item.latestChapter)) {
        return {
          latestChapter: String(candidate.attributes.chapter).replace(',', '.'),
          latestChapterUrl: candidate.id
            ? `https://mangadex.org/chapter/${candidate.id}`
            : `https://mangadex.org/title/${mangaId}`
        };
      }
      return null;
    }

    // 2. Series-page chapter scraping for non-MangaDex sites
    const rule = host ? rules[host] : null;
    const scrapedLatest = await scrapeSeriesPageLatestChapter(item, curNum, host, rule);
    if (scrapedLatest) {
      return scrapedLatest;
    }

    // 3. Fallback: Learned SiteRules or common comic/series/manga path patterns (curNum + 1 probe)
    const hasKnownPath = /\/(?:comics|series|manga)\//i.test(item.url) || globalThis.SiteRules.hasChapterInUrl(item.url);
    if (!rule && !hasKnownPath) return null;

    const nextChap = String(Math.floor(curNum) + 1);
    const nextUrl = globalThis.SiteRules.ensureChapterUrl(item.url, nextChap, rule);
    if (!nextUrl || nextUrl === item.url) return null;

    const res = await fetchWithTimeout(
      nextUrl,
      {
        redirect: 'follow',
        headers: { Accept: 'text/html,application/xhtml+xml' }
      },
      4500
    );
    if (!res.ok) return null;

    const finalUrl = res.url || nextUrl;
    const stillHasChapter =
      globalThis.SiteRules.hasChapterInUrl(finalUrl) || finalUrl.includes(nextChap);
    if (!stillHasChapter || isNonReadingPage(finalUrl)) return null;

    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1] : '';
    if (/(?:404|page not found|not found|p[áa]gina n[ãa]o encontrada)/i.test(pageTitle)) {
      return null;
    }

    return {
      latestChapter: nextChap,
      latestChapterUrl: nextUrl
    };
  } catch {
    return null;
  }
};

const checkNewChapters = async (forceNotify = false) => {
  const stored = await chrome.storage.local.get([
    READINGS_KEY,
    SITE_RULES_KEY,
    NOTIFY_NEW_CHAPTERS_KEY
  ]);
  const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
  const rules =
    stored[SITE_RULES_KEY] && typeof stored[SITE_RULES_KEY] === 'object' ? stored[SITE_RULES_KEY] : {};
  const shouldNotify = forceNotify || stored[NOTIFY_NEW_CHAPTERS_KEY] !== false;

  const candidates = readings
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => {
      if (item.status !== 'Lendo') return false;
      const num = parseFloat(String(item.chapter || '').replace(',', '.'));
      return !Number.isNaN(num);
    });

  let anyChanged = false;
  const changedItems = [];
  const newlyFound = [];
  const CONCURRENCY = 3;

  for (let i = 0; i < candidates.length; i += CONCURRENCY) {
    const batch = candidates.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async ({ item, index }) => {
        const res = await checkSingleReadingChapter(item, rules);
        return { item, index, res };
      })
    );

    for (const { item, index, res } of results) {
      if (!res) continue;
      const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
      const resNum = parseFloat(String(res.latestChapter || '').replace(',', '.'));
      if (Number.isNaN(resNum)) continue;
      if (
        (!item.latestChapter || resNum >= curNum) &&
        (item.latestChapter !== res.latestChapter ||
          item.latestChapterUrl !== res.latestChapterUrl)
      ) {
        readings[index] = {
          ...item,
          latestChapter: res.latestChapter,
          latestChapterUrl: res.latestChapterUrl,
          updatedAt: Date.now()
        };
        anyChanged = true;
        changedItems.push(readings[index]);
        if (!Number.isNaN(curNum) && resNum > curNum) {
          newlyFound.push(readings[index]);
        }
      }
    }
  }

  if (anyChanged) {
    await chrome.storage.local.set({ [READINGS_KEY]: readings });
    await Promise.all(changedItems.map((updatedItem) => pushItemToSupabase(updatedItem)));
    for (const item of newlyFound) {
      await addAppNotification({
        id: 'chap_' + item.id + '_' + item.latestChapter,
        type: 'chapter',
        title: item.title,
        message: 'Próximo capítulo disponível: Cap. ' + item.latestChapter,
        url: item.latestChapterUrl || item.url || '',
        readingId: item.id,
        chapter: item.latestChapter
      });
    }
  }

  if (newlyFound.length > 0 && shouldNotify && chrome.notifications?.create) {
    const summary =
      newlyFound.length === 1
        ? `${newlyFound[0].title} — Cap. ${newlyFound[0].latestChapter}`
        : `${newlyFound
            .slice(0, 3)
            .map((r) => `${r.title} (Cap. ${r.latestChapter})`)
            .join(', ')}${newlyFound.length > 3 ? ` e +${newlyFound.length - 3}` : ''}`;

    const targetUrl = newlyFound[0].latestChapterUrl || newlyFound[0].url || '';
    const notifId = targetUrl
      ? `new-chap::${encodeURIComponent(targetUrl)}`
      : `new-chapters-${Date.now()}`;

    chrome.notifications.create(notifId, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title:
        newlyFound.length === 1
          ? 'Novo capítulo disponível!'
          : `${newlyFound.length} novos capítulos disponíveis!`,
      message: summary
    });
  } else if (newlyFound.length === 0 && forceNotify && chrome.notifications?.create) {
    chrome.notifications.create(`no-new-chapters-${Date.now()}`, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'ChapTrack',
      message: 'Nenhum capítulo novo encontrado no momento.'
    });
  }

  return newlyFound.length;
};

if (chrome.notifications?.onClicked) {
  chrome.notifications.onClicked.addListener((notifId) => {
    if (typeof notifId === 'string' && notifId.startsWith('new-chap::')) {
      const targetUrl = decodeURIComponent(notifId.slice('new-chap::'.length));
      if (/^https?:\/\//i.test(targetUrl) && chrome.tabs?.create) {
        chrome.tabs.create({ url: targetUrl });
      }
      chrome.notifications.clear?.(notifId);
    }
  });
}

const ensureCheckChaptersAlarm = () => {
  if (chrome.alarms?.create) {
    chrome.alarms.create(CHECK_CHAPTERS_ALARM, { periodInMinutes: 360 });
  }
};

// In-page Shadow DOM toast for quick feedback on context menu actions
const injectContextToast = (message, isError) => {
  const HOST_ID = 'manga-summary-context-toast';
  const existing = document.getElementById(HOST_ID);
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    .toast {
      max-width: 320px;
      background: #181b24;
      color: #eef1f7;
      border: 1px solid ${isError ? '#ef4444' : '#22c55e'};
      border-radius: 10px;
      padding: 10px 14px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      font-weight: 600;
      box-shadow: 0 10px 28px rgba(0,0,0,0.5);
      line-height: 1.35;
    }
  `;
  const box = document.createElement('div');
  box.className = 'toast';
  box.textContent = message;
  shadow.append(style, box);
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 3200);
};

const showFeedbackOnTab = async (tabId, message, isError = false) => {
  if (tabId) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: injectContextToast,
        args: [message, isError]
      });
      return;
    } catch {
      // Fallback to OS notification below when tab cannot be scripted
    }
  }
  if (chrome.notifications?.create) {
    chrome.notifications.create(`ctx-feedback-${Date.now()}`, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'ChapTrack',
      message
    });
  }
};

const extractChapterFromLinkUrl = (rawUrl, rule) => {
  if (!rawUrl) return '';
  if (rule?.regex) {
    try {
      const m = rawUrl.match(new RegExp(rule.regex, 'i'));
      if (m && m[1]) return m[1];
    } catch {
      // Ignore malformed stored regex
    }
  }
  const match =
    rawUrl.match(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep)[-_/]?(\d+(?:[.,]\d+)?)/i) ||
    rawUrl.match(/[?&](?:chapter|cap|ch|ep|episode)=(\d+(?:[.,]\d+)?)/i) ||
    rawUrl.match(/\/c(\d+(?:[.,]\d+)?)(?:\/|$)/i);
  return match && match[1] ? match[1].replace(',', '.') : '';
};

const upsertReadingFromData = async (d, tabId) => {
  const stored = await chrome.storage.local.get(READINGS_KEY);
  const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
  const matched = globalThis.SiteRules.findMatchingReading(readings, {
    url: d.url,
    title: d.title
  });
  const now = Date.now();
  let savedItem;
  let action = 'created';

  if (matched) {
    action = 'updated';
    const nextUrl = globalThis.SiteRules.getSeriesUrl(d.url || matched.url);
    const nextChapter = d.chapter || matched.chapter;
    savedItem = {
      ...matched,
      chapter: nextChapter,
      url: nextUrl,
      publisher: matched.publisher || d.publisher || '',
      author: matched.author || d.author || '',
      genres: matched.genres || d.genres || '',
      coverUrl: matched.coverUrl || d.coverUrl || '',
      siteStatus: matched.siteStatus || d.siteStatus || '',
      siteRating: Number(matched.siteRating) || Number(d.siteRating) || 0,
      altTitles: mergeAlts(
        matched.altTitles,
        matched.title && !isSiteOrGenericTitle(matched.title, matched.url)
          ? [{ title: matched.title, source: 'site' }]
          : [],
        d.title && !isSiteOrGenericTitle(d.title, d.url)
          ? [{ title: d.title, source: 'site' }]
          : [],
        d.altTitles
      ),
      isFavorite: Boolean(matched.isFavorite),
      history: globalThis.ReadingExtras?.recordHistory
        ? globalThis.ReadingExtras.recordHistory(matched.history, nextChapter, nextUrl)
        : Array.isArray(matched.history)
        ? matched.history
        : [],
      updatedAt: now
    };
    if (savedItem.siteStatus === 'Hiatus' && savedItem.releaseDay !== 'hiatus') {
      savedItem.releaseDay = 'hiatus';
    }
    if (savedItem.latestChapter && nextChapter) {
      const newNum = parseFloat(String(nextChapter).replace(',', '.'));
      const latNum = parseFloat(String(savedItem.latestChapter).replace(',', '.'));
      if (!Number.isNaN(newNum) && !Number.isNaN(latNum) && newNum > latNum) {
        savedItem.latestChapter = String(nextChapter);
        savedItem.latestChapterUrl = d.url || savedItem.latestChapterUrl || '';
      }
    } else if (!savedItem.latestChapter && d.latestChapter) {
      savedItem.latestChapter = d.latestChapter;
      savedItem.latestChapterUrl = d.latestChapterUrl || '';
    }
    const i = readings.findIndex((r) => r.id === matched.id);
    readings[i] = savedItem;
  } else {
    if (d.chapter) {
      const learnedRule = await globalThis.SiteRules.learnFromUrl(d.url, d.chapter);
      if (learnedRule) {
        await chrome.storage.local.set({ rules_updated_at: Date.now() });
      }
    }
    await globalThis.SearchEngines.registerFromReadingUrl(d.url).catch(() => {});
    const seriesUrl = globalThis.SiteRules.getSeriesUrl(d.url);
    savedItem = {
      id: generateId(),
      title: d.title,
      chapter: d.chapter || '',
      type: d.type || 'Mangá',
      url: seriesUrl,
      publisher: d.publisher || '',
      status: 'Lendo',
      siteStatus: d.siteStatus || '',
      author: d.author || '',
      genres: d.genres || '',
      coverUrl: d.coverUrl || '',
      notes: '',
      releaseDay: d.siteStatus === 'Hiatus' ? 'hiatus' : '',
      altUrls: [],
      altTitles: mergeAlts(
        d.title && !isSiteOrGenericTitle(d.title, d.url) ? [{ title: d.title, source: 'site' }] : [],
        d.altTitles
      ),
      rating: 0,
      siteRating: Number(d.siteRating) || 0,
      isFavorite: false,
      history:
        d.chapter && globalThis.ReadingExtras?.recordHistory
          ? globalThis.ReadingExtras.recordHistory([], d.chapter, seriesUrl)
          : [],
      createdAt: now,
      updatedAt: now
    };
    if (savedItem.siteStatus === 'Hiatus' && savedItem.releaseDay !== 'hiatus') {
      savedItem.releaseDay = 'hiatus';
    }
    readings.unshift(savedItem);
  }

  await chrome.storage.local.set({ [READINGS_KEY]: readings });
  if (tabId && savedItem.chapter) {
    chrome.action.setBadgeText({ text: String(savedItem.chapter).slice(0, 4), tabId }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }).catch(() => {});
  }
  await pushItemToSupabase(savedItem);
  await markChapterNotificationsRead(savedItem.id, savedItem.chapter);
  await enrichReadingFromSeriesPage(savedItem.id);
  return { action, item: savedItem };
};

const CTX_SAVE_PAGE_ID = 'save-reading-page';
const CTX_SAVE_LINK_ID = 'save-reading-link';

const ensureContextMenus = () => {
  if (!chrome.contextMenus?.create) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CTX_SAVE_PAGE_ID,
      title: 'Salvar / Atualizar página no ChapTrack',
      contexts: ['page', 'selection']
    });
    chrome.contextMenus.create({
      id: CTX_SAVE_LINK_ID,
      title: 'Salvar / Atualizar link no ChapTrack',
      contexts: ['link']
    });
  });
};

const prewarmExtensionCovers = async () => {
  if (typeof caches === 'undefined') return;
  try {
    const stored = await chrome.storage.local.get(READINGS_KEY);
    const list = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
    const urls = Array.from(
      new Set(
        list
          .map((r) => String(r?.coverUrl || '').trim())
          .filter((u) => u && /^https?:\/\//i.test(u))
      )
    );
    if (!urls.length) return;
    const cache = await caches.open(EXT_COVER_CACHE);
    const missing = [];
    for (const u of urls) {
      const hit = await cache.match(u);
      if (!hit) missing.push(u);
    }
    const CONCURRENCY = 4;
    for (let i = 0; i < missing.length; i += CONCURRENCY) {
      await Promise.all(
        missing.slice(i, i + CONCURRENCY).map(async (rawUrl) => {
          const candidates = [
            rawUrl,
            `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&w=240&output=webp`
          ];
          for (const target of candidates) {
            try {
              const res = await fetchWithTimeout(target, { referrerPolicy: 'no-referrer' }, 7000);
              if (!res.ok) continue;
              const blob = await res.blob();
              if (!blob || blob.size === 0) continue;
              await cache.put(
                rawUrl,
                new Response(blob, {
                  status: 200,
                  headers: { 'Content-Type': blob.type || 'image/jpeg' }
                })
              );
              return;
            } catch {
              // Try next candidate
            }
          }
        })
      );
    }
  } catch {
    // Ignore background cover prewarm errors
  }
};

chrome.runtime.onInstalled.addListener(() => {
  ensureCheckChaptersAlarm();
  ensureContextMenus();
  void prewarmExtensionCovers();
});

chrome.runtime.onStartup.addListener(() => {
  ensureCheckChaptersAlarm();
  ensureContextMenus();
  void prewarmExtensionCovers();
});

const extractAndSaveTab = async (tab, fallbackTitle = '') => {
  const tabId = tab?.id;
  if (!tabId || !tab?.url || !/^https?:\/\//i.test(tab.url)) {
    await showFeedbackOnTab(tabId, '⚠️ Abra uma página web válida para salvar.', true);
    return;
  }

  const rule = await globalThis.SiteRules.getRuleForUrl(tab.url);
  if (rule?.regex) {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (r) => {
        globalThis.__MANGA_SITE_RULE__ = r;
      },
      args: [rule.regex]
    });
  }
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    files: ['extractor.js']
  });
  const data = results?.[0]?.result || {};
  if (data.searchTemplate) {
    await maybeRegisterDiscoveredTemplate({
      url: data.url || tab.url,
      name: data.siteName || data.publisher,
      template: data.searchTemplate
    });
  }
  if (!data.title && fallbackTitle) {
    data.title = fallbackTitle.trim();
  }
  if (!data.url) {
    data.url = tab.url;
  }
  if (!data.title) {
    await showFeedbackOnTab(
      tabId,
      '⚠️ Não foi possível identificar o título desta página.',
      true
    );
    return;
  }

  const { action, item } = await upsertReadingFromData(data, tabId);
  const capLabel = item.chapter ? ` (Cap. ${item.chapter})` : '';
  await showFeedbackOnTab(
    tabId,
    action === 'updated'
      ? `🔄 Atualizado: ${item.title}${capLabel}`
      : `✅ Salvo: ${item.title}${capLabel}`
  );
};

if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    const tabId = tab?.id;
    try {
      if (info.menuItemId === CTX_SAVE_LINK_ID && info.linkUrl) {
        if (!/^https?:\/\//i.test(info.linkUrl)) {
          await showFeedbackOnTab(tabId, '⚠️ Link inválido para salvar.', true);
          return;
        }
        const linkUrl = info.linkUrl;
        const rule = await globalThis.SiteRules.getRuleForUrl(linkUrl);
        const chapter = extractChapterFromLinkUrl(linkUrl, rule);

        const stored = await chrome.storage.local.get(READINGS_KEY);
        const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
        let matched = globalThis.SiteRules.findMatchingReading(readings, { url: linkUrl, title: '' });
        let meta = {};

        if (!matched) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 7000);
          try {
            const res = await fetch(linkUrl, {
              signal: controller.signal,
              headers: { Accept: 'text/html,application/xhtml+xml' }
            });
            if (res.ok) {
              const html = await res.text();
              meta = extractSeriesMetadataFromHtml(html, linkUrl);
            }
          } catch {
            // Best-effort fetch; fallback below if blocked
          } finally {
            clearTimeout(timer);
          }
          if (meta.title) {
            matched = globalThis.SiteRules.findMatchingReading(readings, {
              url: linkUrl,
              title: meta.title
            });
          }
        }

        const resolvedTitle = matched?.title || meta.title || '';
        if (!resolvedTitle) {
          await showFeedbackOnTab(
            tabId,
            '⚠️ Não foi possível extrair o título deste link. Abra a página e tente novamente.',
            true
          );
          return;
        }

        const { action, item } = await upsertReadingFromData(
          {
            url: linkUrl,
            title: resolvedTitle,
            chapter,
            type: meta.type || matched?.type || 'Mangá',
            publisher: meta.publisher || '',
            author: meta.author || '',
            genres: meta.genres || '',
            coverUrl: meta.coverUrl || '',
            siteStatus: meta.siteStatus || ''
          },
          tabId
        );
        const capLabel = item.chapter ? ` (Cap. ${item.chapter})` : '';
        await showFeedbackOnTab(
          tabId,
          action === 'updated'
            ? `🔄 Atualizado: ${item.title}${capLabel}`
            : `✅ Salvo: ${item.title}${capLabel}`
        );
        return;
      }

      if (info.menuItemId === CTX_SAVE_PAGE_ID) {
        await extractAndSaveTab(tab, info.selectionText || '');
      }
    } catch (err) {
      await globalThis.AppLogger.logError('background:contextMenu', err, info.linkUrl || tab?.url);
      await showFeedbackOnTab(tabId, '❌ Erro ao salvar leitura pelo menu.', true);
    }
  });
}

if (chrome.commands?.onCommand) {
  chrome.commands.onCommand.addListener(async (command) => {
    try {
      if (command === 'quick-save-reading') {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await extractAndSaveTab(tab);
      } else if (command === 'check-new-chapters') {
        await checkNewChapters(true);
      }
    } catch (err) {
      await globalThis.AppLogger.logError(`background:command:${command}`, err);
    }
  });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm?.name === CHECK_CHAPTERS_ALARM) {
    checkNewChapters().catch((err) => {
      globalThis.AppLogger.logError('background:alarmCheckChapters', err);
    });
  }
});

// Runtime message handlers
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg) return false;

  if (msg.type === 'SAVE_PROMPTED_READING' && msg.data) {
    (async () => {
      try {
        await upsertReadingFromData(msg.data, _sender?.tab?.id);
        sendResponse({ ok: true });
      } catch (err) {
        await globalThis.AppLogger.logError('background:savePrompted', err);
        sendResponse({ ok: false, error: err?.message || 'Erro ao salvar.' });
      }
    })();
    return true;
  }

  if (msg.type === 'DISABLE_NEW_MANGA_PROMPT') {
    chrome.storage.local.set({ [PROMPT_NEW_MANGA_KEY]: false });
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'ENRICH_READING') {
    if (msg.id) {
      enrichReadingFromSeriesPage(msg.id);
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'VERIFY_SEARCH_RESULTS') {
    (async () => {
      try {
        const engines = Array.isArray(msg.engines) ? msg.engines : [];
        const term = String(msg.term || '').trim();
        const results = await Promise.all(engines.map((eng) => verifySingleEngine(eng, term)));
        sendResponse({ ok: true, results });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Erro ao verificar busca' });
      }
    })();
    return true;
  }

  if (msg.type === 'CHECK_NEW_CHAPTERS') {
    (async () => {
      try {
        const foundCount = await checkNewChapters();
        sendResponse({ ok: true, foundCount });
      } catch (err) {
        await globalThis.AppLogger.logError('background:checkNewChaptersMsg', err);
        sendResponse({ ok: false, foundCount: 0, error: err?.message || 'Erro ao verificar capítulos' });
      }
    })();
    return true;
  }

  if (msg.type === 'REFRESH_ALL_METADATA') {
    (async () => {
      try {
        const res = await refreshAllReadingsMetadata();
        sendResponse({ ok: true, ...res });
      } catch (err) {
        await globalThis.AppLogger.logError('background:refreshAllMetadata', err);
        sendResponse({ ok: false, updatedCount: 0, error: err?.message || 'Erro ao atualizar dados das obras' });
      }
    })();
    return true;
  }

  if (msg.type !== 'SUPABASE_GOOGLE_LOGIN') return false;

  (async () => {
    try {
      const [jsonCfg, stored] = await Promise.all([
        loadSupabaseJsonConfig(),
        chrome.storage.local.get(CONFIG_KEY)
      ]);
      const savedCfg = stored[CONFIG_KEY] || {};
      const url = (msg.url || jsonCfg.SUPABASE_URL || savedCfg.url || '').trim().replace(/\/+$/, '');
      const anonKey = (msg.anonKey || jsonCfg.SUPABASE_ANON_KEY || savedCfg.anonKey || '').trim();

      if (!url || !anonKey) {
        throw new Error('Configure a URL e Anon Key do Supabase primeiro.');
      }

      const redirectTo = chrome.identity.getRedirectURL();
      const authUrl = `${url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;

      const responseUrl = await new Promise((resolve, reject) => {
        chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (cbUrl) => {
          if (chrome.runtime.lastError || !cbUrl) {
            reject(
              new Error(
                chrome.runtime.lastError?.message ||
                  'Login cancelado ou Redirect URL não autorizada no Supabase.'
              )
            );
            return;
          }
          resolve(cbUrl);
        });
      });

      const parsed = parseHashParams(responseUrl);
      if (!parsed) {
        throw new Error('Token não retornado pelo Google/Supabase.');
      }

      const userRes = await fetch(`${url}/auth/v1/user`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${parsed.access_token}`
        }
      });
      if (!userRes.ok) {
        const body = await userRes.text().catch(() => '');
        throw new Error(`Falha ao obter usuário (${userRes.status}): ${body}`);
      }
      const user = await userRes.json();

      const session = { ...parsed, user };
      await chrome.storage.local.set({ [SESSION_KEY]: session });
      sendResponse({ ok: true, session });
    } catch (err) {
      await globalThis.AppLogger.logError('background:login', err);
      sendResponse({ ok: false, error: err?.message || 'Erro no login Google.' });
    }
  })();

  return true;
});
