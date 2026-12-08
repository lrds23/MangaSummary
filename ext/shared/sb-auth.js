(() => {
  const B = (globalThis.__CT_Supabase = globalThis.__CT_Supabase || {});
  const isExtension =
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined';

  const CONFIG_KEY = 'supabase_config';
  const SESSION_KEY = 'supabase_session';
  const PENDING_DELETES_KEY = 'pending_deletes';
  const KNOWN_REMOTE_IDS_KEY = 'known_remote_reading_ids';

  const storageGet = async (key) => {
    if (isExtension) {
      const res = await chrome.storage.local.get(key);
      return res[key] ?? null;
    }
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const storageSet = async (key, val) => {
    if (isExtension) {
      await chrome.storage.local.set({ [key]: val });
      return;
    }
    if (val === null || val === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(val));
    }
  };

  let cachedJsonConfig = null;
  const loadJsonConfig = async () => {
    if (cachedJsonConfig) return cachedJsonConfig;
    try {
      const configUrl =
        isExtension && typeof chrome.runtime?.getURL === 'function'
          ? chrome.runtime.getURL('cloud/supabase-config.json')
          : 'cloud/supabase-config.json';
      const res = await fetch(configUrl, { cache: 'no-store' });
      if (res.ok) {
        cachedJsonConfig = (await res.json()) || {};
        return cachedJsonConfig;
      }
    } catch {
      // Fallback to storage/window config
    }
    return {};
  };

  const getConfig = async () => {
    const [jsonCfg, saved] = await Promise.all([loadJsonConfig(), storageGet(CONFIG_KEY)]);
    const fallback = window.APP_CONFIG || {};
    const url = (jsonCfg.SUPABASE_URL || (saved && saved.url) || fallback.SUPABASE_URL || '')
      .trim()
      .replace(/\/+$/, '');
    const anonKey = (
      jsonCfg.SUPABASE_ANON_KEY ||
      (saved && saved.anonKey) ||
      fallback.SUPABASE_ANON_KEY ||
      ''
    ).trim();
    return { url, anonKey, isConfigured: Boolean(url && anonKey) };
  };

  const saveConfig = async (url, anonKey) => {
    await storageSet(CONFIG_KEY, {
      url: (url || '').trim().replace(/\/+$/, ''),
      anonKey: (anonKey || '').trim()
    });
  };

  const getSession = async () => storageGet(SESSION_KEY);
  const saveSession = async (session) => storageSet(SESSION_KEY, session);

  const getPendingDeletes = async () => (await storageGet(PENDING_DELETES_KEY)) || [];
  const savePendingDeletes = async (ids) => storageSet(PENDING_DELETES_KEY, ids);

  const getKnownRemoteIds = async () => new Set((await storageGet(KNOWN_REMOTE_IDS_KEY)) || []);
  const saveKnownRemoteIds = async (ids) => storageSet(KNOWN_REMOTE_IDS_KEY, Array.from(ids));

  const addPendingDelete = async (id) => {
    const ids = await getPendingDeletes();
    if (!ids.includes(id)) {
      ids.push(id);
      await savePendingDeletes(ids);
    }
  };

  const parseHashParams = (hashOrUrl) => {
    const idx = hashOrUrl.indexOf('#');
    const hash = idx >= 0 ? hashOrUrl.slice(idx + 1) : hashOrUrl;
    const params = new URLSearchParams(hash);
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

  const fetchUser = async (url, anonKey, accessToken) => {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`
      }
    });
    if (!res.ok) throw new Error('Falha ao obter usuário');
    return res.json();
  };

  const ensureValidSession = async () => {
    const cfg = await getConfig();
    if (!cfg.isConfigured) return null;
    let session = await getSession();
    if (!session || !session.access_token) return null;

    if (session.expires_at && Date.now() > session.expires_at - 60000) {
      if (!session.refresh_token) {
        await saveSession(null);
        return null;
      }
      const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          apikey: cfg.anonKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      if (!res.ok) {
        await saveSession(null);
        return null;
      }
      const data = await res.json();
      session = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || session.refresh_token,
        expires_at: Date.now() + (data.expires_in || 3600) * 1000,
        user: data.user || session.user
      };
      await saveSession(session);
    }
    return { cfg, session };
  };

  const getRedirectUrl = () => {
    if (isExtension && chrome.identity && chrome.identity.getRedirectURL) {
      return chrome.identity.getRedirectURL();
    }
    return window.location.origin + window.location.pathname;
  };

  const signInWithGoogle = async () => {
    const cfg = await getConfig();
    if (!cfg.isConfigured) {
      throw new Error('Configure a URL e Anon Key do Supabase primeiro.');
    }

    const redirectTo = getRedirectUrl();
    const authUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;

    if (isExtension && chrome.runtime && chrome.runtime.sendMessage) {
      const res = await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: 'SUPABASE_GOOGLE_LOGIN', url: cfg.url, anonKey: cfg.anonKey },
          (response) => {
            if (chrome.runtime.lastError) {
              const rawMsg = chrome.runtime.lastError.message || '';
              if (rawMsg.includes('Receiving end does not exist')) {
                resolve({
                  ok: false,
                  error: 'Recarregue a extensão em chrome://extensions (↻) e tente novamente.',
                  raw: rawMsg
                });
                return;
              }
              resolve({ ok: false, error: rawMsg });
              return;
            }
            resolve(response || { ok: false, error: 'Sem resposta do service worker.' });
          }
        );
      });
      if (!res.ok) {
        if (globalThis.AppLogger) {
          await globalThis.AppLogger.logError('supabase:signInWithGoogle', res.error, res.raw || '');
        }
        throw new Error(res.error || 'Falha no login Google.');
      }
      return res.session;
    }

    // Web / PWA: redirect in same window
    window.location.href = authUrl;
    return null;
  };

  const handleWebOAuthCallback = async () => {
    if (isExtension || !window.location.hash) return null;
    const parsed = parseHashParams(window.location.hash);
    if (!parsed) return null;

    const cfg = await getConfig();
    if (!cfg.isConfigured) return null;

    const user = await fetchUser(cfg.url, cfg.anonKey, parsed.access_token);
    const session = { ...parsed, user };
    await saveSession(session);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return session;
  };

  const signOut = async () => {
    const ctx = await ensureValidSession();
    if (ctx) {
      try {
        await fetch(`${ctx.cfg.url}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: ctx.cfg.anonKey,
            Authorization: `Bearer ${ctx.session.access_token}`
          }
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    await saveSession(null);
  };

  Object.assign(B, {
    storageGet, storageSet, getPendingDeletes, savePendingDeletes,
    getKnownRemoteIds, saveKnownRemoteIds, addPendingDelete, fetchUser,
    ensureValidSession, getConfig, saveConfig, getSession, saveSession,
    getRedirectUrl, signInWithGoogle, handleWebOAuthCallback, signOut
  });
})();
