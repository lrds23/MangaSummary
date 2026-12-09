import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';

WebBrowser.maybeCompleteAuthSession();

/* eslint-disable @typescript-eslint/no-var-requires */
const cloudPack = require('../../../cloud/pack.js');
const cloudMerge = require('../../../cloud/merge.js');
const cloudSyncMod = require('../../../cloud/sync.js');
const cloudDefaults = require('../../../cloud/defaults.js');
const cloudOAuth = require('../../../cloud/oauth.js');
const cloudGoogle = require('../../../cloud/google.js');
const cloudOneDrive = require('../../../cloud/onedrive.js');
const cloudDropbox = require('../../../cloud/dropbox.js');
const cloudWebDav = require('../../../cloud/webdav.js');
/* eslint-enable @typescript-eslint/no-var-requires */

const g = globalThis as unknown as {
  ChapTrackCloud?: Record<string, unknown>;
  __CHAPTRACK_SHA256_BYTES__?: (data: Uint8Array) => Promise<Uint8Array>;
};
if (typeof g.__CHAPTRACK_SHA256_BYTES__ !== 'function') {
  g.__CHAPTRACK_SHA256_BYTES__ = async (data: Uint8Array) => {
    const input = new Uint8Array(data);
    const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, input);
    return new Uint8Array(digest);
  };
}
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

export { cloudPack, cloudMerge, cloudSyncMod, cloudDefaults, cloudOAuth, cloudGoogle, cloudOneDrive, cloudDropbox, cloudWebDav, getElectronBridge, isLocalDesktopServer, cloudFetchImpl, openAuthUrlAdapter, storageAdapter };
