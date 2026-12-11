import type { AppNotification, Reading, SearchEngine } from '../types';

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

export interface CloudSearchEngineTombstone {
  id: string;
  deletedAt: number;
  updatedAt: number;
}

export interface CloudLocalData {
  readings: Array<Reading & { deletedAt?: number }>;
  searchEngines: Array<(SearchEngine & { deletedAt?: number }) | CloudSearchEngineTombstone>;
  appearance?: CloudAppearanceData | null;
  rules?: Record<string, unknown> | null;
  notifications: Array<AppNotification & { deletedAt?: number }>;
}

export interface CloudEnvelope {
  format: number;
  writtenAt: number;
  deviceId: string;
  readings: Array<Reading & { deletedAt?: number }>;
  searchEngines: Array<(SearchEngine & { deletedAt?: number }) | CloudSearchEngineTombstone>;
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

