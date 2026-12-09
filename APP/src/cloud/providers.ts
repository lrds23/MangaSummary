import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  CLOUD_DESTINATIONS,
  PROVIDER_LABELS,
  type CloudAppearanceData,
  type CloudConfig,
  type CloudConfigPatch,
  type CloudConnectOptions,
  type CloudDestination,
  type CloudLocalData,
  type CloudOAuthToken,
  type CloudSyncMode,
  type CloudSyncResult,
  type CloudOAuthProviderConfig,
  type CloudWebDavConfig,
} from './types';
import {
  cloudPack,
  cloudMerge,
  cloudSyncMod,
  cloudDefaults,
  cloudOAuth,
  cloudGoogle,
  cloudOneDrive,
  cloudDropbox,
  cloudWebDav,
  cloudFetchImpl,
  openAuthUrlAdapter,
  storageAdapter,
  getCloudPin,
  getElectronBridge,
  isLocalDesktopServer,
  getCloudRedirectUri,
} from './transport';


const STORAGE_KEY = 'chaptrack_cloud_sync_config_v1';

const OAUTH_PROVIDERS = {
  google: cloudGoogle,
  onedrive: cloudOneDrive,
  dropbox: cloudDropbox,
} as const;

export type OAuthDestination = keyof typeof OAUTH_PROVIDERS;

const detectAppCloudSurface = (): 'desktop' | 'web' | 'native' => {
  if (Platform.OS !== 'web') return 'native';
  if (getElectronBridge()?.isDesktop || isLocalDesktopServer()) return 'desktop';
  return 'web';
};

export function resolveEffectiveClientId(
  dest: OAuthDestination,
  customClientId = ''
): string {
  const custom = String(customClientId || '').trim();
  if (custom) return custom;
  return String(cloudDefaults.getDefaultClientId(dest, detectAppCloudSurface()) || '').trim();
}

export function resolveEffectiveClientSecret(
  dest: OAuthDestination,
  customClientSecret = '',
  customClientId = ''
): string {
  const customSecret = String(customClientSecret || '').trim();
  if (customSecret) return customSecret;
  if (String(customClientId || '').trim()) return '';
  if (typeof cloudDefaults.getDefaultClientSecret !== 'function') return '';
  return String(cloudDefaults.getDefaultClientSecret(dest, detectAppCloudSurface()) || '').trim();
}

const shouldUseCustomOpenAuth = (): boolean =>
  Platform.OS !== 'web' || Boolean(getElectronBridge()?.cloudOAuth) || isLocalDesktopServer();

const defaultConfig = (): CloudConfig => ({
  destination: 'supabase',
  encryptWithPin: false,
  deviceId: `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
  providers: {
    google: { clientId: '', clientSecret: '', token: null },
    onedrive: { clientId: '', clientSecret: '', token: null },
    dropbox: { clientId: '', clientSecret: '', token: null },
    webdav: { url: '', username: '', password: '', connected: false },
  },
});

let cachedConfig: CloudConfig | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

export async function getCloudConfig(): Promise<CloudConfig> {
  if (cachedConfig) return cachedConfig;
  const saved = (await storageAdapter.get(STORAGE_KEY)) as Partial<CloudConfig> | null;
  const base = defaultConfig();
  if (saved && typeof saved === 'object') {
    const dest =
      saved.destination && CLOUD_DESTINATIONS.includes(saved.destination)
        ? saved.destination
        : 'supabase';
    cachedConfig = {
      destination: dest,
      encryptWithPin: Boolean(saved.encryptWithPin),
      deviceId: saved.deviceId || base.deviceId,
      providers: {
        google: { ...base.providers.google, ...(saved.providers?.google || {}) },
        onedrive: { ...base.providers.onedrive, ...(saved.providers?.onedrive || {}) },
        dropbox: { ...base.providers.dropbox, ...(saved.providers?.dropbox || {}) },
        webdav: { ...base.providers.webdav, ...(saved.providers?.webdav || {}) },
      },
    };
  } else {
    cachedConfig = base;
  }
  return cachedConfig;
}

export async function saveCloudConfig(patch: CloudConfigPatch): Promise<CloudConfig> {
  const cur = await getCloudConfig();
  const next: CloudConfig = {
    ...cur,
    ...(patch.destination && CLOUD_DESTINATIONS.includes(patch.destination)
      ? { destination: patch.destination }
      : {}),
    ...(patch.encryptWithPin !== undefined
      ? { encryptWithPin: Boolean(patch.encryptWithPin) }
      : {}),
    providers: {
      google: { ...cur.providers.google, ...(patch.providers?.google || {}) },
      onedrive: { ...cur.providers.onedrive, ...(patch.providers?.onedrive || {}) },
      dropbox: { ...cur.providers.dropbox, ...(patch.providers?.dropbox || {}) },
      webdav: { ...cur.providers.webdav, ...(patch.providers?.webdav || {}) },
    },
  };
  cachedConfig = next;
  await storageAdapter.set(STORAGE_KEY, next);
  return next;
}

export async function setCloudDestination(destination: CloudDestination): Promise<CloudConfig> {
  if (!CLOUD_DESTINATIONS.includes(destination)) {
    throw new Error(`Destino inválido: ${destination}`);
  }
  return saveCloudConfig({ destination });
}

export async function isCloudConnected(destOverride?: CloudDestination | null): Promise<boolean> {
  const cfg = await getCloudConfig();
  const dest = destOverride || cfg.destination;
  if (dest === 'supabase') return false;
  if (dest === 'webdav') {
    const w = cfg.providers.webdav;
    return Boolean(w.url && w.connected);
  }
  const p = cfg.providers[dest];
  return Boolean(p && p.token && p.token.accessToken);
}

export async function getCloudAccountLabel(
  destOverride?: CloudDestination | null
): Promise<string> {
  const cfg = await getCloudConfig();
  const dest = destOverride || cfg.destination;
  if (dest === 'supabase') return '';
  if (dest === 'webdav') {
    const w = cfg.providers.webdav;
    return w?.connected ? w.username || w.url || '' : '';
  }
  const t = cfg.providers[dest]?.token;
  if (!t || !t.accessToken) return '';
  return t.accountEmail || t.accountName || '';
}

async function getValidOAuthToken(dest: OAuthDestination): Promise<string> {
  const cfg = await getCloudConfig();
  const p = cfg.providers[dest];
  if (!p || !p.token || !p.token.accessToken) {
    throw new Error(`Conta ${PROVIDER_LABELS[dest]} não conectada.`);
  }
  if (p.token.expiresAt && Date.now() < Number(p.token.expiresAt)) {
    return p.token.accessToken;
  }
  if (!p.token.refreshToken) {
    if (p.token.expiresAt && Date.now() >= Number(p.token.expiresAt)) {
      const err = new Error(
        `Sessão ${PROVIDER_LABELS[dest]} expirada. Reconecte a conta nas configurações.`
      ) as Error & { code?: string };
      err.code = 'TOKEN_EXPIRED';
      throw err;
    }
    return p.token.accessToken;
  }
  const mod = OAUTH_PROVIDERS[dest];
  const effectiveClientId = resolveEffectiveClientId(dest, p.clientId);
  const effectiveClientSecret = resolveEffectiveClientSecret(dest, p.clientSecret, p.clientId);
  const refreshed = (await cloudOAuth.refreshAccessToken({
    tokenEndpoint: mod.TOKEN_ENDPOINT,
    clientId: effectiveClientId,
    clientSecret: effectiveClientSecret,
    refreshToken: p.token.refreshToken,
    fetchImpl: cloudFetchImpl,
  })) as CloudOAuthToken;
  const mergedToken: CloudOAuthToken = {
    ...refreshed,
    accountEmail: refreshed.accountEmail || p.token.accountEmail || '',
    accountName: refreshed.accountName || p.token.accountName || '',
  };
  await saveCloudConfig({ providers: { [dest]: { token: mergedToken } } });
  return mergedToken.accessToken;
}

async function buildProvider(dest: Exclude<CloudDestination, 'supabase'>) {
  const cfg = await getCloudConfig();
  if (dest === 'webdav') {
    const w = cfg.providers.webdav;
    return cloudWebDav.createProvider({
      url: w.url,
      username: w.username,
      password: w.password,
      fetchImpl: cloudFetchImpl,
    });
  }
  const mod = OAUTH_PROVIDERS[dest];
  return mod.createProvider({
    getToken: () => getValidOAuthToken(dest),
    fetchImpl: cloudFetchImpl,
  });
}

export async function connectCloudProvider(
  destination: Exclude<CloudDestination, 'supabase'>,
  extraOpts: CloudConnectOptions = {}
): Promise<{ connected: boolean; destination: CloudDestination; token?: CloudOAuthToken }> {
  const cfg = await getCloudConfig();
  if (destination === 'webdav') {
    const w = { ...cfg.providers.webdav, ...(extraOpts as Partial<CloudWebDavConfig>) };
    if (!w.url || !w.username || !w.password) {
      throw new Error('Preencha URL, usuário e senha de aplicativo do WebDAV.');
    }
    const prov = cloudWebDav.createProvider({
      url: w.url,
      username: w.username,
      password: w.password,
      fetchImpl: cloudFetchImpl,
    });
    await prov.ensureFolder();
    await saveCloudConfig({
      destination: 'webdav',
      providers: {
        webdav: { url: w.url, username: w.username, password: w.password, connected: true },
      },
    });
    return { connected: true, destination: 'webdav' };
  }

  const p = { ...cfg.providers[destination], ...(extraOpts as Partial<CloudOAuthProviderConfig>) };
  const effectiveClientId = resolveEffectiveClientId(destination, p.clientId);
  const effectiveClientSecret = resolveEffectiveClientSecret(destination, p.clientSecret, p.clientId);
  if (!effectiveClientId) {
    throw new Error(
      `Client ID padrão do ${PROVIDER_LABELS[destination]} ainda não foi configurado em cloud/defaults.js (ou informe um Client ID em Configuração avançada).`
    );
  }
  const mod = OAUTH_PROVIDERS[destination];
  const token = (await mod.connect({
    clientId: effectiveClientId,
    clientSecret: effectiveClientSecret,
    redirectUri: getCloudRedirectUri(),
    openAuthUrl: shouldUseCustomOpenAuth() ? openAuthUrlAdapter : null,
    fetchImpl: cloudFetchImpl,
    loginHint: String(extraOpts.loginHint || '').trim(),
    switchAccount: Boolean(extraOpts.switchAccount),
  })) as CloudOAuthToken;
  await saveCloudConfig({
    destination,
    providers: {
      [destination]: {
        clientId: String(p.clientId || '').trim(),
        clientSecret: p.clientSecret || '',
        token,
      },
    },
  });
  return { connected: true, destination, token };
}

export async function disconnectCloudProvider(
  destOverride?: CloudDestination | null
): Promise<CloudConfig> {
  const cfg = await getCloudConfig();
  const dest = destOverride || cfg.destination;
  if (dest === 'webdav') {
    return saveCloudConfig({ providers: { webdav: { connected: false } } });
  }
  if (dest === 'google' || dest === 'onedrive' || dest === 'dropbox') {
    return saveCloudConfig({ providers: { [dest]: { token: null } } });
  }
  return cfg;
}

export async function runCloudFileSync(params: {
  localData: CloudLocalData;
  mode?: CloudSyncMode;
  pin?: string | null;
}): Promise<CloudSyncResult> {
  const cfg = await getCloudConfig();
  if (cfg.destination === 'supabase') {
    throw new Error('Destino atual é Supabase; use SupabaseSync.');
  }
  const connected = await isCloudConnected(cfg.destination);
  if (!connected) {
    return { synced: false, reason: 'not_connected', destination: cfg.destination };
  }
  const resolvedPin =
    params.pin !== null && params.pin !== undefined ? params.pin : (await getCloudPin()) || null;
  const provider = await buildProvider(cfg.destination);
  const res = (await cloudSyncMod.runFileSync({
    provider,
    localData: params.localData,
    mode: params.mode || 'sync',
    pin: resolvedPin,
    encrypt: Boolean(cfg.encryptWithPin),
    deviceId: cfg.deviceId,
  })) as Omit<CloudSyncResult, 'destination' | 'label'>;
  return {
    ...res,
    destination: cfg.destination,
    label: PROVIDER_LABELS[cfg.destination],
  };
}

export function scheduleCloudAutoSync(
  getLocalData: () => Promise<CloudLocalData> | CloudLocalData,
  onComplete?: (err: Error | null, res: CloudSyncResult | null) => void,
  delayMs = 2000
): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(async () => {
    debounceTimer = null;
    try {
      const cfg = await getCloudConfig();
      if (cfg.destination === 'supabase') return;
      if (!(await isCloudConnected(cfg.destination))) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const localData = await getLocalData();
      const res = await runCloudFileSync({ localData, mode: 'sync' });
      onComplete?.(null, res);
    } catch (err) {
      onComplete?.(err instanceof Error ? err : new Error(String(err)), null);
    }
  }, delayMs);
}

