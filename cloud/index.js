(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.CloudSync = api.defaultInstance;
  root.ChapTrackCloud.createCloudSync = api.createCloudSync;
  root.ChapTrackCloud.DESTINATIONS = api.DESTINATIONS;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const STORAGE_KEY = 'chaptrack_cloud_sync_config_v1';
  const DESTINATIONS = ['supabase', 'google', 'onedrive', 'dropbox', 'webdav'];

  const PROVIDER_LABELS = {
    supabase: 'Supabase',
    google: 'Google Drive',
    onedrive: 'OneDrive',
    dropbox: 'Dropbox',
    webdav: 'WebDAV'
  };

  const getSubmodule = (name, relPath) => {
    if (root.ChapTrackCloud && root.ChapTrackCloud[name]) return root.ChapTrackCloud[name];
    if (typeof require === 'function') return require(relPath);
    throw new Error(`ChapTrackCloud.${name} not loaded`);
  };

  const createDefaultStorage = () => {
    const isExt =
      typeof chrome !== 'undefined' &&
      typeof chrome.storage !== 'undefined' &&
      typeof chrome.storage.local !== 'undefined';
    return {
      async get(key) {
        if (isExt) {
          const res = await chrome.storage.local.get(key);
          return res[key] !== undefined ? res[key] : null;
        }
        try {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw) : null;
        } catch {
          return null;
        }
      },
      async set(key, value) {
        if (isExt) {
          await chrome.storage.local.set({ [key]: value });
          return;
        }
        try {
          localStorage.setItem(key, JSON.stringify(value));
        } catch {
          // Ignore quota errors
        }
      }
    };
  };

  const defaultConfig = () => ({
    destination: 'supabase',
    encryptWithPin: false,
    deviceId: `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    providers: {
      google: { clientId: '', clientSecret: '', token: null },
      onedrive: { clientId: '', clientSecret: '', token: null },
      dropbox: { clientId: '', clientSecret: '', token: null },
      webdav: { url: '', username: '', password: '', connected: false }
    }
  });

  const createCloudSync = (opts = {}) => {
    const storage = opts.storage || createDefaultStorage();
    const fetchImpl = opts.fetchImpl || null;
    const openAuthUrl = opts.openAuthUrl || null;
    const redirectUri = opts.redirectUri || '';
    const getPin = opts.getPin || null;
    let cachedConfig = null;
    let debounceTimer = null;

    const getConfig = async () => {
      if (cachedConfig) return cachedConfig;
      const saved = await storage.get(STORAGE_KEY);
      const base = defaultConfig();
      if (saved && typeof saved === 'object') {
        cachedConfig = {
          destination: DESTINATIONS.includes(saved.destination) ? saved.destination : 'supabase',
          encryptWithPin: Boolean(saved.encryptWithPin),
          deviceId: saved.deviceId || base.deviceId,
          providers: {
            google: { ...base.providers.google, ...(saved.providers?.google || {}) },
            onedrive: { ...base.providers.onedrive, ...(saved.providers?.onedrive || {}) },
            dropbox: { ...base.providers.dropbox, ...(saved.providers?.dropbox || {}) },
            webdav: { ...base.providers.webdav, ...(saved.providers?.webdav || {}) }
          }
        };
      } else {
        cachedConfig = base;
      }
      return cachedConfig;
    };

    const saveConfig = async (patch) => {
      const cur = await getConfig();
      const next = {
        ...cur,
        ...(patch.destination && DESTINATIONS.includes(patch.destination)
          ? { destination: patch.destination }
          : {}),
        ...(patch.encryptWithPin !== undefined ? { encryptWithPin: Boolean(patch.encryptWithPin) } : {}),
        providers: {
          google: { ...cur.providers.google, ...(patch.providers?.google || {}) },
          onedrive: { ...cur.providers.onedrive, ...(patch.providers?.onedrive || {}) },
          dropbox: { ...cur.providers.dropbox, ...(patch.providers?.dropbox || {}) },
          webdav: { ...cur.providers.webdav, ...(patch.providers?.webdav || {}) }
        }
      };
      cachedConfig = next;
      await storage.set(STORAGE_KEY, next);
      return next;
    };

    const setDestination = async (destination) => {
      if (!DESTINATIONS.includes(destination)) {
        throw new Error(`Destino inválido: ${destination}`);
      }
      return saveConfig({ destination });
    };

    const isConnected = async (destOverride = null) => {
      const cfg = await getConfig();
      const dest = destOverride || cfg.destination;
      if (dest === 'supabase') return false; // Handled by SupabaseSync
      if (dest === 'webdav') {
        const w = cfg.providers.webdav;
        return Boolean(w.url && w.connected);
      }
      const p = cfg.providers[dest];
      return Boolean(p && p.token && p.token.accessToken);
    };

    const resolveEffectiveClientId = (dest, explicitClientId = '') => {
      const custom = String(explicitClientId || '').trim();
      if (custom) return custom;
      try {
        const defaults = getSubmodule('defaults', './defaults.js');
        return defaults.getDefaultClientId(dest);
      } catch {
        return '';
      }
    };

    const resolveEffectiveClientSecret = (dest, explicitSecret = '', explicitClientId = '') => {
      const customSecret = String(explicitSecret || '').trim();
      if (customSecret) return customSecret;
      if (String(explicitClientId || '').trim()) return '';
      try {
        const defaults = getSubmodule('defaults', './defaults.js');
        return typeof defaults.getDefaultClientSecret === 'function'
          ? defaults.getDefaultClientSecret(dest)
          : '';
      } catch {
        return '';
      }
    };

    const getAccountLabel = async (destOverride = null) => {
      const cfg = await getConfig();
      const dest = destOverride || cfg.destination;
      if (dest === 'webdav') {
        const w = cfg.providers.webdav;
        return w?.connected ? w.username || w.url || '' : '';
      }
      const t = cfg.providers[dest]?.token;
      if (!t || !t.accessToken) return '';
      return t.accountEmail || t.accountName || '';
    };

    const getValidOAuthToken = async (dest) => {
      const cfg = await getConfig();
      const p = cfg.providers[dest];
      if (!p || !p.token || !p.token.accessToken) {
        throw new Error(`Conta ${PROVIDER_LABELS[dest] || dest} não conectada.`);
      }
      if (p.token.expiresAt && Date.now() < Number(p.token.expiresAt)) {
        return p.token.accessToken;
      }
      if (!p.token.refreshToken) {
        if (p.token.expiresAt && Date.now() >= Number(p.token.expiresAt)) {
          const err = new Error('TOKEN_EXPIRED: Sessão expirada. Conecte novamente.');
          err.code = 'TOKEN_EXPIRED';
          throw err;
        }
        return p.token.accessToken;
      }
      const mod = getSubmodule(dest, `./${dest}.js`);
      const oauth = getSubmodule('oauth', './oauth.js');
      const effectiveClientId = resolveEffectiveClientId(dest, p.clientId);
      const effectiveClientSecret = resolveEffectiveClientSecret(dest, p.clientSecret, p.clientId);
      const refreshed = await oauth.refreshAccessToken({
        tokenEndpoint: mod.TOKEN_ENDPOINT,
        clientId: effectiveClientId,
        clientSecret: effectiveClientSecret,
        refreshToken: p.token.refreshToken,
        scope: mod.SCOPE,
        fetchImpl
      });
      const mergedToken = {
        ...refreshed,
        accountEmail: p.token.accountEmail || '',
        accountName: p.token.accountName || ''
      };
      await saveConfig({ providers: { [dest]: { token: mergedToken } } });
      return mergedToken.accessToken;
    };

    const connect = async (destOverride = null, extraOpts = {}) => {
      const cfg = await getConfig();
      const dest = destOverride || cfg.destination;
      if (dest === 'supabase') {
        throw new Error('Use o login do Supabase para o destino Supabase.');
      }
      if (dest === 'webdav') {
        const w = { ...cfg.providers.webdav, ...(extraOpts || {}) };
        if (!w.url || !w.username || !w.password) {
          throw new Error('Preencha URL, usuário e senha de aplicativo do WebDAV.');
        }
        const webdavMod = getSubmodule('webdav', './webdav.js');
        const prov = webdavMod.createProvider({
          url: w.url,
          username: w.username,
          password: w.password,
          fetchImpl: extraOpts.fetchImpl || fetchImpl
        });
        await prov.ensureFolder();
        await saveConfig({
          destination: 'webdav',
          providers: { webdav: { url: w.url, username: w.username, password: w.password, connected: true } }
        });
        return { connected: true, destination: 'webdav' };
      }

      const p = { ...cfg.providers[dest], ...(extraOpts || {}) };
      const effectiveClientId = resolveEffectiveClientId(dest, p.clientId);
      const effectiveClientSecret = resolveEffectiveClientSecret(dest, p.clientSecret, p.clientId);
      if (!effectiveClientId) {
        throw new Error(
          `Client ID padrão do ${PROVIDER_LABELS[dest]} ainda não foi configurado em cloud/defaults.js (ou informe um Client ID em Configuração avançada).`
        );
      }
      const mod = getSubmodule(dest, `./${dest}.js`);
      const token = await mod.connect({
        clientId: effectiveClientId,
        clientSecret: effectiveClientSecret,
        redirectUri: extraOpts.redirectUri || redirectUri,
        openAuthUrl: extraOpts.openAuthUrl || openAuthUrl,
        fetchImpl: extraOpts.fetchImpl || fetchImpl,
        loginHint: extraOpts.loginHint || '',
        switchAccount: Boolean(extraOpts.switchAccount)
      });
      await saveConfig({
        destination: dest,
        providers: {
          [dest]: {
            clientId: p.clientId || '',
            clientSecret: p.clientSecret || '',
            token
          }
        }
      });
      return { connected: true, destination: dest, token };
    };

    const disconnect = async (destOverride = null) => {
      const cfg = await getConfig();
      const dest = destOverride || cfg.destination;
      if (dest === 'webdav') {
        return saveConfig({ providers: { webdav: { connected: false } } });
      }
      if (cfg.providers[dest]) {
        return saveConfig({ providers: { [dest]: { token: null } } });
      }
      return cfg;
    };

    const buildProvider = async (dest, customFetch = null) => {
      const cfg = await getConfig();
      const f = customFetch || fetchImpl;
      if (dest === 'webdav') {
        const w = cfg.providers.webdav;
        const mod = getSubmodule('webdav', './webdav.js');
        return mod.createProvider({
          url: w.url,
          username: w.username,
          password: w.password,
          fetchImpl: f
        });
      }
      const mod = getSubmodule(dest, `./${dest}.js`);
      return mod.createProvider({
        getToken: () => getValidOAuthToken(dest),
        fetchImpl: f
      });
    };

    const runSync = async ({ localData, mode = 'sync', pin = null, fetchImpl: customFetch = null }) => {
      const cfg = await getConfig();
      if (cfg.destination === 'supabase') {
        throw new Error('Destino atual é Supabase; use SupabaseSync.');
      }
      const connected = await isConnected(cfg.destination);
      if (!connected) {
        return { synced: false, reason: 'not_connected', destination: cfg.destination };
      }
      const resolvedPin = pin !== null && pin !== undefined ? pin : getPin ? await getPin() : null;
      const provider = await buildProvider(cfg.destination, customFetch);
      const syncMod = getSubmodule('sync', './sync.js');
      const res = await syncMod.runFileSync({
        provider,
        localData,
        mode,
        pin: resolvedPin,
        encrypt: Boolean(cfg.encryptWithPin),
        deviceId: cfg.deviceId
      });
      return { ...res, destination: cfg.destination, label: PROVIDER_LABELS[cfg.destination] };
    };

    const scheduleAutoSync = (getLocalData, onComplete, delayMs = 2000) => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(async () => {
        debounceTimer = null;
        try {
          const cfg = await getConfig();
          if (cfg.destination === 'supabase') return;
          if (!(await isConnected(cfg.destination))) return;
          if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
          const localData = await getLocalData();
          const res = await runSync({ localData, mode: 'sync' });
          if (typeof onComplete === 'function') onComplete(null, res);
        } catch (err) {
          if (typeof onComplete === 'function') onComplete(err, null);
        }
      }, delayMs);
    };

    return {
      DESTINATIONS,
      PROVIDER_LABELS,
      getConfig,
      saveConfig,
      setDestination,
      isConnected,
      getAccountLabel,
      resolveEffectiveClientId,
      connect,
      disconnect,
      runSync,
      scheduleAutoSync
    };
  };

  return {
    DESTINATIONS,
    createCloudSync,
    defaultInstance: createCloudSync()
  };
});
