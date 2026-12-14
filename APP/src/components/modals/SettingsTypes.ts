import type { CloudConfig, CloudConnectOptions, CloudDestination } from '../../cloudSync';
import type { AutoBackupEntry } from '../../helpers';
import type { SiteRuleSnapshotEntry } from '../../supabase';
import type { GlobalMarinateRule, LayoutPreset, PaletteKey, Reading, SupabaseConfig, SupabaseSession, ThemeColors, ThemeMode } from '../../types';

export interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  colors: ThemeColors;
  themeMode: ThemeMode;
  onToggleThemeMode: () => void;
  paletteKey: PaletteKey;
  onSelectPalette: (key: PaletteKey) => void;
  layoutPreset: LayoutPreset;
  onSelectLayoutPreset: (preset: LayoutPreset) => void;
  supabaseConfig: SupabaseConfig;
  onSaveSupabase: (url: string, anonKey: string) => void;
  session: SupabaseSession | null;
  syncing?: boolean;
  onSignInGoogle: () => void;
  onSyncNow: () => void;
  onPushOnly?: () => void;
  onPullOnly?: () => void;
  onSignOut: () => void;
  cloudConfig?: CloudConfig | null;
  cloudConnected?: boolean;
  cloudConnecting?: boolean;
  cloudPin?: string;
  onSelectCloudDestination?: (dest: CloudDestination) => void;
  onConnectCloud?: (
    dest: Exclude<CloudDestination, 'supabase'>,
    params: CloudConnectOptions
  ) => Promise<void> | void;
  onDisconnectCloud?: (dest: Exclude<CloudDestination, 'supabase'>) => Promise<void> | void;
  onToggleCloudEncrypt?: (enabled: boolean, pin: string) => Promise<boolean> | boolean;
  onSaveCloudPin?: (pin: string) => Promise<void> | void;
  autoDomains?: string[];
  onAddAutoDomain?: (domain: string) => Promise<void> | void;
  onRemoveAutoDomain?: (domain: string) => Promise<void> | void;
  siteRules?: Record<string, SiteRuleSnapshotEntry>;
  onRemoveSiteRule?: (host: string) => Promise<void> | void;
  onSaveSiteRule?: (rule: SiteRuleSnapshotEntry, previousHost?: string) => Promise<void> | void;
  onUnlockSiteRule?: (host: string) => Promise<void> | void;
  onImportMalXml?: (xmlText: string) => Promise<string>;
  onImportAniList?: (username: string) => Promise<string>;
  autoBackups?: AutoBackupEntry[];
  onCreateBackup?: () => Promise<void> | void;
  onRestoreBackup?: (backup: AutoBackupEntry) => Promise<void> | void;
  onRefreshBackups?: () => Promise<void> | void;
  onFindDuplicates?: () => Reading[][];
  onMergeDuplicateGroup?: (group: Reading[]) => Promise<void> | void;
  globalMarinateRule?: GlobalMarinateRule;
  onSaveGlobalMarinateRule?: (rule: GlobalMarinateRule) => Promise<void> | void;
}

