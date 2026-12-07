import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import type { AppNotification, Reading, SearchEngine } from './types';

WebBrowser.maybeCompleteAuthSession();

// Preload all shared cloud submodules so globalThis.ChapTrackCloud.* is registered
// before cloud/index.js accesses them (required for Metro bundler).
/* eslint-disable @typescript-eslint/no-var-requires */
const cloudPack = require('../../cloud/pack.js');
const cloudMerge = require('../../cloud/merge.js');
const cloudSyncMod = require('../../cloud/sync.js');
const cloudDefaults = require('../../cloud/defaults.js');
const cloudOAuth = require('../../cloud/oauth.js');
const cloudGoogle = require('../../cloud/google.js');
const cloudOneDrive = require('../../cloud/onedrive.js');
const cloudDropbox = require('../../cloud/dropbox.js');
const cloudWebDav = require('../../cloud/webdav.js');
/* eslint-enable @typescript-eslint/no-var-requires */

// Ensure global registration even in strict module environments
const g = globalThis as unknown as { ChapTrackCloud?: Record<string, unknown> };
g.ChapTrackCloud = {
  ...(g.ChapTrackCloud || {}),
  pack: cloudPack,
  merge: cloudMerge,
  sync: cloudSyncMod,
  defaults: cloudDefaults,
  oauth: cloudOAuth,
  google: cloudGoogle,
  onedrive: cloudOneDrive,
  dropbox: cloudDropbox,
  webdav: cloudWebDav,
};

export type CloudDestination = 'supabase' | 'google' | 'onedrive' | 'dropbox' | 'webdav';
export type CloudSyncMode = 'sync' | 'push' | 'pull';

export interface CloudOAuthToken {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  scope?: string;
  tokenType?: string;
  accountEmail?: string;
  accountName?: string;
}

export interface CloudConnectOptions {
  clientId?: string;
  clientSecret?: string;
  url?: string;
  username?: string;
  password?: string;
  loginHint?: string;
  switchAccount?: boolean;
  [key: string]: unknown;
}

export interface CloudOAuthProviderConfig {
  clientId: string;
  clientSecret: string;
  token: CloudOAuthToken | null;
}

export interface CloudWebDavConfig {
  url: string;
  username: string;
  password: string;
  connected: boolean;
}

export interface CloudConfig {
  destination: CloudDestination;
  encryptWithPin: boolean;
  deviceId: string;
  providers: {
    google: CloudOAuthProviderConfig;
    onedrive: CloudOAuthProviderConfig;
    dropbox: CloudOAuthProviderConfig;
    webdav: CloudWebDavConfig;
  };
}

export interface CloudConfigPatch {
  destination?: CloudDestination;
  encryptWithPin?: boolean;
  providers?: {
    google?: Partial<CloudOAuthProviderConfig>;
    onedrive?: Partial<CloudOAuthProviderConfig>;
    dropbox?: Partial<CloudOAuthProviderConfig>;
    webdav?: Partial<CloudWebDavConfig>;
  };
}

export interface CloudAppearanceData {
  paletteKey?: string;
  themeMode?: string;
  layoutPreset?: string;
  updatedAt?: number;
  [key: string]: unknown;
}

export interface CloudLocalData {
  readings: Array<Reading & { deletedAt?: number }>;
  searchEngines: SearchEngine[];
  appearance?: CloudAppearanceData | null;
  rules?: Record<string, unknown> | null;
  notifications: Array<AppNotification & { deletedAt?: number }>;
}

export interface CloudEnvelope {
  format: number;
  writtenAt: number;
  deviceId: string;
  readings: Array<Reading & { deletedAt?: number }>;
  searchEngines: SearchEngine[];
  appearance: CloudAppearanceData | null;
  rules: Record<string, unknown> | null;
  notifications: Array<AppNotification & { deletedAt?: number }>;
}

export interface CloudSyncResult {
  synced: boolean;
  reason?: string;
  destination: CloudDestination;
  label?: string;
  mode?: CloudSyncMode;
  merged?: CloudEnvelope;
  wroteRemote?: boolean;
  localChanged?: boolean;
  etag?: string | null;
  attempts?: number;
}

export const CLOUD_DESTINATIONS: CloudDestination[] = [
  'supabase',
  'google',
  'onedrive',
  'dropbox',
  'webdav',
];

export const PROVIDER_LABELS: Record<CloudDestination, string> = {
  supabase: 'Supabase',
  google: 'Google Drive',
  onedrive: 'OneDrive',
  dropbox: 'Dropbox',
  webdav: 'WebDAV',
};

const CLOUD_PIN_STORAGE_KEY = 'chaptrack_cloud_pin_v1';

interface ElectronBridge {
  isDesktop?: boolean;
  cloudFetch?: (
    url: string,
    options: { method?: string; headers?: Record<string, string>; bodyBase64?: string | null }
  ) => Promise<{ status: number; headers?: Record<string, string>; bodyBase64?: string }>;
  cloudOAuth?: (authUrl: string) => Promise<string>;
}

function getElectronBridge(): ElectronBridge | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const win = window as unknown as { electronAPI?: ElectronBridge };
  return win.electronAPI || null;
}

function isLocalDesktopServer(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  return (
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port === '48723'
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, Math.min(i + chunk, bytes.length));
    for (let j = 0; j < slice.length; j++) {
      bin += String.fromCharCode(slice[j]);
    }
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  if (!b64) return new Uint8Array(0);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function encodeBodyToBase64(body: unknown): string | null {
  if (body === null || body === undefined) return null;
  if (body instanceof Uint8Array) return bytesToBase64(body);
  if (body instanceof ArrayBuffer) return bytesToBase64(new Uint8Array(body));
  if (typeof body === 'string') {
    return bytesToBase64(new TextEncoder().encode(body));
  }
  return null;
}

function normalizeHeaders(headers: unknown): Record<string, string> {
  if (!headers) return {};
  if (headers instanceof Headers) {
    const out: Record<string, string> = {};
    headers.forEach((v, k) => {
      out[k] = v;
    });
    return out;
  }
  if (Array.isArray(headers)) {
    const out: Record<string, string> = {};
    for (const [k, v] of headers) {
      out[String(k)] = String(v);
    }
    return out;
  }
  if (typeof headers === 'object') {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(headers as Record<string, unknown>)) {
      if (v !== undefined && v !== null) out[k] = String(v);
    }
    return out;
  }
  return {};
}

function buildProxyResponse(res: {
  status: number;
  headers?: Record<string, string>;
  bodyBase64?: string;
}) {
  const bytes = base64ToBytes(res.bodyBase64 || '');
  const headerMap = new Map<string, string>(
    Object.entries(res.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)])
  );
  return {
    ok: res.status >= 200 && res.status < 300,
    status: res.status,
    headers: {
      get: (key: string) => headerMap.get(String(key).toLowerCase()) || null,
    },
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    text: async () => new TextDecoder().decode(bytes),
    json: async () => JSON.parse(new TextDecoder().decode(bytes) || '{}'),
  };
}

async function cloudFetchImpl(
  url: string,
  init?: { method?: string; headers?: unknown; body?: unknown }
): Promise<unknown> {
  const method = String(init?.method || 'GET').toUpperCase();
  const headers = normalizeHeaders(init?.headers);
  const bodyBase64 = encodeBodyToBase64(init?.body);

  const electronApi = getElectronBridge();
  if (electronApi?.cloudFetch) {
    const res = await electronApi.cloudFetch(url, { method, headers, bodyBase64 });
    return buildProxyResponse(res);
  }

  if (isLocalDesktopServer()) {
    const proxyRes = await fetch('/cloud-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, method, headers, bodyBase64 }),
    });
    if (!proxyRes.ok) {
      const errTxt = await proxyRes.text().catch(() => '');
      throw new Error(`Falha no proxy local (${proxyRes.status}): ${errTxt.slice(0, 140)}`);
    }
    const payload = (await proxyRes.json()) as {
      status: number;
      headers?: Record<string, string>;
      bodyBase64?: string;
    };
    return buildProxyResponse(payload);
  }

  return fetch(url, init as RequestInit);
}

export function getCloudRedirectUri(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (getElectronBridge()?.isDesktop || isLocalDesktopServer()) {
      const origin = window.location.origin.replace(/^http:\/\/127\.0\.0\.1\b/i, 'http://localhost');
      return `${origin}/auth/callback`;
    }
    return `${window.location.origin}${window.location.pathname}`;
  }
  return AuthSession.makeRedirectUri({ scheme: 'chaptrack', path: 'auth' });
}

function normalizeCallbackUrl(raw: string, redirectUri: string): string {
  const trimmed = String(raw || '').trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('?') || trimmed.startsWith('#')) {
    return `${redirectUri}${trimmed}`;
  }
  return `${redirectUri}?${trimmed}`;
}

async function openAuthUrlAdapter(authUrl: string, redirectUri: string): Promise<string> {
  if (Platform.OS !== 'web') {
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
    if (result.type === 'success' && result.url) {
      return result.url;
    }
    throw new Error('Autenticação cancelada pelo usuário.');
  }

  const electronApi = getElectronBridge();
  if (electronApi?.cloudOAuth) {
    const raw = await electronApi.cloudOAuth(authUrl);
    if (!raw) throw new Error('Autenticação cancelada pelo usuário.');
    return normalizeCallbackUrl(raw, redirectUri);
  }

  if (isLocalDesktopServer()) {
    const openRes = await fetch('/auth/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ authUrl }),
    });
    if (!openRes.ok) {
      throw new Error('Não foi possível abrir o navegador para autenticação.');
    }
    const deadline = Date.now() + 180000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1000));
      const pollRes = await fetch('/auth/poll');
      if (pollRes.ok) {
        const data = (await pollRes.json()) as { ready?: boolean; tokenUrl?: string };
        if (data.ready && data.tokenUrl) {
          return normalizeCallbackUrl(data.tokenUrl, redirectUri);
        }
      }
    }
    throw new Error('Tempo limite excedido aguardando autenticação OAuth.');
  }

  // Fallback for standard web: open popup via cloud/oauth.js
  throw new Error('USE_DEFAULT_POPUP');
}

export async function getCloudPin(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(CLOUD_PIN_STORAGE_KEY)) || '';
  } catch {
    return '';
  }
}

export async function saveCloudPin(pin: string): Promise<void> {
  const clean = String(pin || '').trim();
  if (!clean) {
    await AsyncStorage.removeItem(CLOUD_PIN_STORAGE_KEY);
  } else {
    await AsyncStorage.setItem(CLOUD_PIN_STORAGE_KEY, clean);
  }
}

const storageAdapter = {
  async get(key: string): Promise<unknown> {
    try {
      const raw = await AsyncStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  async set(key: string, value: unknown): Promise<void> {
    if (value === null || value === undefined) {
      await AsyncStorage.removeItem(key);
    } else {
      await AsyncStorage.setItem(key, JSON.stringify(value));
    }
  },
};

const STORAGE_KEY = 'chaptrack_cloud_sync_config_v1';

const OAUTH_PROVIDERS = {
  google: cloudGoogle,
  onedrive: cloudOneDrive,
  dropbox: cloudDropbox,
} as const;

export type OAuthDestination = keyof typeof OAUTH_PROVIDERS;

export function resolveEffectiveClientId(
  dest: OAuthDestination,
  customClientId = ''
): string {
  const custom = String(customClientId || '').trim();
  if (custom) return custom;
  const surface = Platform.OS === 'web' ? 'web' : 'native';
  return String(cloudDefaults.getDefaultClientId(dest, surface) || '').trim();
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
    return p.token.accessToken;
  }
  const mod = OAUTH_PROVIDERS[dest];
  const effectiveClientId = resolveEffectiveClientId(dest, p.clientId);
  const refreshed = (await cloudOAuth.refreshAccessToken({
    tokenEndpoint: mod.TOKEN_ENDPOINT,
    clientId: effectiveClientId,
    clientSecret: p.clientSecret,
    refreshToken: p.token.refreshToken,
    scope: mod.SCOPE,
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
  if (!effectiveClientId) {
    throw new Error(
      `Client ID padrão do ${PROVIDER_LABELS[destination]} ainda não foi configurado em cloud/defaults.js (ou informe um Client ID em Configuração avançada).`
    );
  }
  const mod = OAUTH_PROVIDERS[destination];
  const token = (await mod.connect({
    clientId: effectiveClientId,
    clientSecret: p.clientSecret || '',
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
      const res = await runCloudFileSync({ localData, mode: 'push' });
      onComplete?.(null, res);
    } catch (err) {
      onComplete?.(err instanceof Error ? err : new Error(String(err)), null);
    }
  }, delayMs);
}
