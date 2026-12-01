importScripts('logger.js', 'site-rules.js', 'search-engines.js');

const CONFIG_KEY = 'supabase_config';
const SESSION_KEY = 'supabase_session';
const READINGS_KEY = 'readings';
const AUTO_DOMAINS_KEY = 'auto_track_domains';
const IGNORED_DOMAINS_KEY = 'ignored_domains';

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

// Sync a single item to Supabase from background if logged in
const pushItemToSupabase = async (item) => {
  try {
    const stored = await chrome.storage.local.get([CONFIG_KEY, SESSION_KEY]);
    const cfg = stored[CONFIG_KEY];
    let session = stored[SESSION_KEY];
    if (!cfg?.url || !cfg?.anonKey || !session?.access_token) return;

    const url = cfg.url.trim().replace(/\/+$/, '');
    const anonKey = cfg.anonKey.trim();

    if (session.expires_at && Date.now() > session.expires_at - 60000 && session.refresh_token) {
      const refRes = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      if (!refRes.ok) return;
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
    if (!userId) return;

    const row = {
      id: item.id,
      user_id: userId,
      title: item.title,
      chapter: item.chapter || '',
      type: item.type || 'Mangá',
      url: item.url,
      publisher: item.publisher || '',
      status: item.status || 'Lendo',
      author: item.author || '',
      genres: item.genres || '',
      cover_url: item.coverUrl || '',
      notes: item.notes || '',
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
    }
  } catch (err) {
    await globalThis.AppLogger.logError('background:autoSync', err);
  }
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
    READINGS_KEY
  ]);
  const autoDomains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];
  const ignoredDomains = Array.isArray(stored[IGNORED_DOMAINS_KEY]) ? stored[IGNORED_DOMAINS_KEY] : [];
  const existingReadings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];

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
    if (!data || !data.title || !data.chapter) return;

    await globalThis.SiteRules.learnFromUrl(data.url || tabUrl, data.chapter);
    await globalThis.SearchEngines.registerFromReadingUrl(data.url || tabUrl);

    const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
    const matched = globalThis.SiteRules.findMatchingReading(readings, {
      url: data.url || tabUrl,
      title: data.title
    });
    const idx = matched ? readings.findIndex((r) => r.id === matched.id) : -1;

    const now = Date.now();
    let savedItem;

    if (idx >= 0) {
      const existing = readings[idx];
      if (existing.chapter === data.chapter && existing.url === data.url) {
        chrome.action.setBadgeText({ text: String(data.chapter).slice(0, 4), tabId }).catch(() => {});
        chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }).catch(() => {});
        return;
      }
      savedItem = {
        ...existing,
        chapter: data.chapter || existing.chapter,
        url: data.url || existing.url,
        publisher: existing.publisher || data.publisher,
        author: existing.author || data.author,
        genres: existing.genres || data.genres,
        coverUrl: existing.coverUrl || data.coverUrl,
        updatedAt: now
      };
      readings[idx] = savedItem;
    } else {
      savedItem = {
        id: generateId(),
        title: data.title,
        chapter: data.chapter,
        type: data.type || 'Mangá',
        url: data.url,
        publisher: data.publisher || '',
        status: 'Lendo',
        author: data.author || '',
        genres: data.genres || '',
        coverUrl: data.coverUrl || '',
        notes: '',
        createdAt: now,
        updatedAt: now
      };
      readings.unshift(savedItem);
    }

    await chrome.storage.local.set({ [READINGS_KEY]: readings });
    chrome.action.setBadgeText({ text: String(savedItem.chapter).slice(0, 4), tabId }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }).catch(() => {});

    await pushItemToSupabase(savedItem);
  } catch (err) {
    const msg = err?.message || '';
    if (!msg.includes('No tab with id')) {
      await globalThis.AppLogger.logError('background:autoTrack', err, tabUrl);
    }
  }
};

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete') return;
  if (!tab?.url || !/^https?:\/\//i.test(tab.url)) return;
  handleAutoTrackTab(tabId, tab.url);
});

// Google OAuth login handler
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'SUPABASE_GOOGLE_LOGIN') return false;

  (async () => {
    try {
      const stored = await chrome.storage.local.get(CONFIG_KEY);
      const savedCfg = stored[CONFIG_KEY] || {};
      const url = (msg.url || savedCfg.url || '').trim().replace(/\/+$/, '');
      const anonKey = (msg.anonKey || savedCfg.anonKey || '').trim();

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
