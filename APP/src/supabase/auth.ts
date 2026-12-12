import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import Constants from 'expo-constants';
import * as ExpoLinking from 'expo-linking';
import { addAppLog } from '../logger';
import { isSafeHttpUrl } from '../helpers';
import { DEFAULT_SUPABASE_CONFIG } from '../config';
import { STORAGE_KEYS, type SupabaseConfig, type SupabaseUser, type SupabaseSession, type SessionContext, type ParsedTokens } from './types';

WebBrowser.maybeCompleteAuthSession();

async function storageGet<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function storageSet<T>(key: string, val: T | null | undefined): Promise<void> {
  if (val === null || val === undefined) {
    await AsyncStorage.removeItem(key);
  } else {
    await AsyncStorage.setItem(key, JSON.stringify(val));
  }
}

async function getPendingIds(key: string): Promise<string[]> {
  return (await storageGet<string[]>(key)) || [];
}

async function savePendingIds(key: string, ids: string[]): Promise<void> {
  await storageSet(key, ids);
}

async function addPendingId(key: string, id: string): Promise<void> {
  const ids = await getPendingIds(key);
  if (!ids.includes(id)) {
    ids.push(id);
    await savePendingIds(key, ids);
  }
}

// ---------------------------------------------------------------------------
// Config & Session
// ---------------------------------------------------------------------------

export async function getConfig(): Promise<SupabaseConfig> {
  const saved = await storageGet<{ url?: string; anonKey?: string }>(STORAGE_KEYS.CONFIG);
  const fallback =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? ((window as unknown as { APP_CONFIG?: { SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string } })
          .APP_CONFIG ?? {})
      : {};
  const url = (DEFAULT_SUPABASE_CONFIG.url || saved?.url || fallback.SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const anonKey = (
    DEFAULT_SUPABASE_CONFIG.anonKey ||
    saved?.anonKey ||
    fallback.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  return { url, anonKey, isConfigured: Boolean(url && anonKey) };
}

export async function saveConfig(url: string, anonKey: string): Promise<void> {
  await storageSet(STORAGE_KEYS.CONFIG, {
    url: (url || '').trim().replace(/\/+$/, ''),
    anonKey: (anonKey || '').trim(),
  });
}

export async function getSession(): Promise<SupabaseSession | null> {
  return storageGet<SupabaseSession>(STORAGE_KEYS.SESSION);
}

export async function saveSession(session: SupabaseSession | null): Promise<void> {
  await storageSet(STORAGE_KEYS.SESSION, session);
}

function parseHashParams(hashOrUrl: string): ParsedTokens | null {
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
    expires_at: Date.now() + (Number.isFinite(expires_in) ? expires_in : 3600) * 1000,
  };
}

async function fetchUser(url: string, anonKey: string, accessToken: string): Promise<SupabaseUser> {
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!res.ok) throw new Error('Falha ao obter usuário');
  return (await res.json()) as SupabaseUser;
}

export async function ensureValidSession(): Promise<SessionContext | null> {
  const cfg = await getConfig();
  if (!cfg.isConfigured) return null;

  let session = await getSession();
  if (!session || !session.access_token) return null;

  // Auto-refresh token if within 60s of expiry
  if (session.expires_at && Date.now() > session.expires_at - 60000) {
    if (!session.refresh_token) {
      await saveSession(null);
      return null;
    }

    const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: cfg.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });

    if (!res.ok) {
      await saveSession(null);
      return null;
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
      user?: SupabaseUser;
    };

    session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || session.refresh_token,
      expires_at: Date.now() + (data.expires_in || 3600) * 1000,
      user: data.user || session.user,
    };
    await saveSession(session);
  }

  return { cfg, session };
}

// ---------------------------------------------------------------------------
// Auth (Google OAuth + Sign Out)
// ---------------------------------------------------------------------------

async function completeSessionFromUrl(
  cfg: SupabaseConfig,
  callbackUrl: string
): Promise<SupabaseSession> {
  const parsed = parseHashParams(callbackUrl);
  if (!parsed) {
    throw new Error('Token não retornado pelo Google/Supabase.');
  }
  const user = await fetchUser(cfg.url, cfg.anonKey, parsed.access_token);
  const session: SupabaseSession = { ...parsed, user };
  await saveSession(session);
  return session;
}

export function getOAuthRedirectUri(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const isLocalDesktop =
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
      window.location.port === '48723';
    if (isLocalDesktop) {
      return `${window.location.origin}/auth/callback`;
    }
    return window.location.origin + window.location.pathname;
  }

  // Inside Expo Go, custom schemes (chaptrack://) are not registered by Android/iOS;
  // we must use the exp://<hostUri>/--/auth URL so Expo Go intercepts the OAuth callback.
  const c = Constants as unknown as {
    executionEnvironment?: string;
    appOwnership?: string | null;
    linkingUri?: string;
    expoConfig?: { hostUri?: string };
    expoGoConfig?: { developer?: unknown; debuggerHost?: string };
  };
  const linkingUri = c.linkingUri || '';
  const hostUri = c.expoConfig?.hostUri || c.expoGoConfig?.debuggerHost || '';
  const isExpoGo =
    c.executionEnvironment === 'storeClient' ||
    c.appOwnership === 'expo' ||
    Boolean(c.expoGoConfig?.developer) ||
    /^exp:\/\//i.test(linkingUri);

  if (isExpoGo) {
    if (hostUri) {
      const cleanHost = hostUri.split('?')[0].replace(/\/+$/, '');
      return `exp://${cleanHost}/--/auth`;
    }
    if (linkingUri && /^exp:\/\//i.test(linkingUri)) {
      const base = linkingUri.replace(/\/--(?:\/.*)?$/, '').replace(/\/+$/, '');
      return `${base}/--/auth`;
    }
  }

  const expoUrl = ExpoLinking.createURL('auth');
  if (expoUrl && /^exp:\/\//i.test(expoUrl)) {
    return expoUrl;
  }
  return AuthSession.makeRedirectUri({ scheme: 'chaptrack', path: 'auth' });
}

let authInProgress = false;

export async function signInWithGoogle(): Promise<SupabaseSession | null> {
  if (authInProgress) {
    await addAppLog('AUTH', 'Login já em andamento; ignorando chamada duplicada.');
    return null;
  }
  authInProgress = true;
  try {
    return await signInWithGoogleInternal();
  } finally {
    authInProgress = false;
  }
}

async function signInWithGoogleInternal(): Promise<SupabaseSession | null> {
  const cfg = await getConfig();
  if (!cfg.isConfigured) {
    throw new Error('Configure a URL e Anon Key do Supabase primeiro.');
  }

  await addAppLog('AUTH', `Iniciando login Google (Platform=${Platform.OS})`);

  if (Platform.OS === 'web') {
    const win = window as unknown as {
      electronAPI?: {
        signInWithGoogle?: (authUrl: string) => Promise<string | { url?: string; access_token?: string; refresh_token?: string; expires_in?: number }>;
      };
    };

    // Electron loopback OAuth flow
    if (win.electronAPI?.signInWithGoogle) {
      const redirectTo = window.location.origin + window.location.pathname;
      const authUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
      await addAppLog('AUTH', `Electron redirectTo=${redirectTo}`);
      const result = await win.electronAPI.signInWithGoogle(authUrl);

      if (typeof result === 'string') {
        return completeSessionFromUrl(cfg, result);
      }

      if (result && typeof result === 'object') {
        if (result.url) {
          return completeSessionFromUrl(cfg, result.url);
        }
        if (result.access_token) {
          const expiresIn = Number(result.expires_in) || 3600;
          const user = await fetchUser(cfg.url, cfg.anonKey, result.access_token);
          const session: SupabaseSession = {
            access_token: result.access_token,
            refresh_token: result.refresh_token || '',
            expires_at: Date.now() + expiresIn * 1000,
            user,
          };
          await saveSession(session);
          return session;
        }
      }

      throw new Error('Token não retornado pelo fluxo OAuth do Electron.');
    }

    // Desktop PC Launcher (127.0.0.1:48723): open in user's default browser + poll /auth/poll
    const isLocalDesktop =
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
      window.location.port === '48723';
    if (isLocalDesktop) {
      const redirectTo = `${window.location.origin}/auth/callback`;
      const authUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
      await addAppLog('AUTH', `PC Launcher redirectTo=${redirectTo}`);
      const openRes = await fetch('/auth/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authUrl }),
      });
      if (openRes.ok) {
        const deadline = Date.now() + 180000;
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 1000));
          const pollRes = await fetch('/auth/poll');
          if (pollRes.ok) {
            const data = (await pollRes.json()) as { ready?: boolean; tokenUrl?: string };
            if (data.ready && data.tokenUrl) {
              await addAppLog('AUTH', `PC poll recebeu token (len=${data.tokenUrl.length})`);
              return completeSessionFromUrl(cfg, data.tokenUrl);
            }
          }
        }
        await addAppLog('AUTH', 'PC poll expirou após 180s');
        throw new Error('Tempo limite do login Google expirado.');
      }
    }

    // Normal browser: redirect in same window
    const redirectTo = window.location.origin + window.location.pathname;
    const authUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
    await addAppLog('AUTH', `Web redirect redirectTo=${redirectTo}`);
    window.location.href = authUrl;
    return null;
  }

  // Android / iOS: open in system browser; callback returns via Linking -> handleDeepLinkOAuthCallback
  const redirectUri = getOAuthRedirectUri();
  const bridgeUrl = `https://lrds23.github.io/MangaSummary/auth-bridge.html?target=${encodeURIComponent(redirectUri)}`;
  const authUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(bridgeUrl)}`;
  await addAppLog('AUTH', `Mobile redirectUri=${redirectUri}`);
  await addAppLog('AUTH', `Mobile bridgeUrl=${bridgeUrl}`);
  await addAppLog('AUTH', `Abrindo navegador externo para OAuth`);

  if (!isSafeHttpUrl(authUrl)) {
    throw new Error('URL de autenticação inválida.');
  }
  await Linking.openURL(authUrl);
  return null;
}

export async function handleWebOAuthCallback(): Promise<SupabaseSession | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.location.hash) {
    return null;
  }
  const parsed = parseHashParams(window.location.hash);
  if (!parsed) return null;

  const cfg = await getConfig();
  if (!cfg.isConfigured) return null;

  const user = await fetchUser(cfg.url, cfg.anonKey, parsed.access_token);
  const session: SupabaseSession = { ...parsed, user };
  await saveSession(session);
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return session;
}

export async function handleDeepLinkOAuthCallback(url?: string | null): Promise<SupabaseSession | null> {
  if (Platform.OS === 'web') return null;
  const targetUrl = url ?? (await Linking.getInitialURL());
  if (!targetUrl) return null;

  const safeTargetLabel = targetUrl.split(/[?#]/)[0].slice(0, 120);
  await addAppLog('AUTH', `DeepLink recebido: ${safeTargetLabel}`);
  const parsed = parseHashParams(targetUrl);
  if (!parsed) return null;

  const cfg = await getConfig();
  if (!cfg.isConfigured) return null;

  const user = await fetchUser(cfg.url, cfg.anonKey, parsed.access_token);
  const session: SupabaseSession = { ...parsed, user };
  await saveSession(session);
  await addAppLog('AUTH', `Sessão concluída via DeepLink para ${user.email || user.id}`);
  return session;
}

export async function signOut(): Promise<void> {
  const ctx = await ensureValidSession();
  if (ctx) {
    try {
      await fetch(`${ctx.cfg.url}/auth/v1/logout`, {
        method: 'POST',
        headers: {
          apikey: ctx.cfg.anonKey,
          Authorization: `Bearer ${ctx.session.access_token}`,
        },
      });
    } catch {
      // Ignore network errors on logout
    }
  }
  await saveSession(null);
}

// ---------------------------------------------------------------------------
// Error & REST helpers
// ---------------------------------------------------------------------------


export { storageGet, storageSet, getPendingIds, savePendingIds, addPendingId, fetchUser };
