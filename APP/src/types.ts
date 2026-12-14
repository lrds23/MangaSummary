export interface AltUrl {
  label: string;
  url: string;
}

export interface AltTitle {
  title: string;
  source: string;
  lang?: string;
}

export interface RelationEntry {
  relation_type: 'sequel' | 'prequel';
  title: string;
  source?: string;
  external_id?: string;
  url?: string;
}

export type WorkStatusCategory = 'hiatus' | 'ongoing' | 'completed' | 'dropped' | 'axed' | '';

export interface HistoryEntry {
  chapter: string;
  url: string;
  readAt: number;
}

export interface Reading {
  id: string;
  title: string;
  chapter: string;
  type: string;
  url: string;
  publisher: string;
  status: string;
  previousStatus?: string;
  siteStatus: string;
  author: string;
  genres: string;
  coverUrl: string;
  notes: string;
  tags: string;
  rating: number;
  siteRating: number;
  releaseDay: string;
  altUrls: AltUrl[];
  altTitles: AltTitle[];
  relations: RelationEntry[];
  isFavorite: boolean;
  history: HistoryEntry[];
  relatedIds: string[];
  latestChapter: string;
  latestChapterUrl: string;
  notificationsEnabled?: boolean;
  marinateDays?: number;
  marinateUntil?: number;
  marinateMinChapters?: number;
  hasCustomMarinate?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface GlobalMarinateRule {
  notificationsEnabled: boolean;
  marinateDays: number;
  marinateUntil: number;
  marinateMinChapters: number;
  updatedAt?: number;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  url: string;
  readingId: string;
  chapter: string;
  isRead: boolean;
  readAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface SearchEngine {
  id: string;
  name: string;
  host: string;
  template: string;
  enabled: boolean;
  updatedAt: number;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  isConfigured?: boolean;
}

export interface SupabaseUser {
  id: string;
  email?: string;
  [key: string]: unknown;
}

export interface SupabaseSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user?: SupabaseUser;
}

export type PaletteKey = 'default' | 'ocean' | 'sakura' | 'emerald' | 'amber' | 'crimson';

export type ThemeMode = 'dark' | 'light';

export type LayoutPreset = 'modern' | 'compact' | 'showcase';

export interface ThemeColors {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
  danger: string;
  success: string;
  warning: string;
}

export interface ThemePalette {
  id: PaletteKey;
  name: string;
  accent: string;
  dark: ThemeColors;
  light: ThemeColors;
}

export interface ActivityDay {
  date: string;
  label: string;
  count: number;
}

export interface LibraryStats {
  total: number;
  totalChapters: number;
  favorites: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  byGenre: Record<string, { count: number; chapters: number }>;
  streakDays: number;
  chaptersThisWeek: number;
  chaptersThisMonth: number;
  dailyActivity: ActivityDay[];
}
