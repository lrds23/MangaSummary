import type { AltTitle, GlobalMarinateRule, RelationEntry, WorkStatusCategory } from '../types';

export type { AltTitle, GlobalMarinateRule, RelationEntry, WorkStatusCategory };

export interface HistoryEntry {
  chapter: string;
  url: string;
  readAt: number;
}

export interface AltUrlEntry {
  url?: string;
  label?: string;
}

export interface ReadingItem {
  id?: string;
  title?: string;
  url?: string;
  altUrls?: AltUrlEntry[];
  altTitles?: AltTitle[];
  relations?: RelationEntry[];
  chapter?: string | number;
  type?: string;
  status?: string;
  previousStatus?: string;
  siteStatus?: string;
  publisher?: string;
  author?: string;
  genres?: string;
  coverUrl?: string;
  notes?: string;
  tags?: string;
  rating?: number;
  siteRating?: number;
  releaseDay?: string;
  isFavorite?: boolean;
  history?: HistoryEntry[];
  relatedIds?: string[];
  latestChapter?: string;
  latestChapterUrl?: string;
  notificationsEnabled?: boolean;
  marinateDays?: number;
  marinateUntil?: number;
  marinateMinChapters?: number;
  hasCustomMarinate?: boolean;
  updatedAt?: number | string;
  createdAt?: number | string;
}

export interface SiteRulePattern {
  template?: string;
  regex?: string;
  seriesPrefix?: string;
  seriesPattern?: string;
  sampleUrl?: string;
  workType?: string;
  manual?: boolean;
  locked?: boolean;
  updatedAt?: number;
}

export type SiteRuleInput =
  | SiteRulePattern
  | SiteRulePattern[]
  | { patterns?: SiteRulePattern[]; template?: string; regex?: string; manual?: boolean; locked?: boolean }
  | null
  | undefined;

export interface DailyActivityPoint {
  date: string;
  label: string;
  count: number;
}

export interface LibraryStats {
  total: number;
  totalChapters: number;
  favorites: number;
  streakDays: number;
  chaptersThisWeek: number;
  chaptersThisMonth: number;
  dailyActivity: DailyActivityPoint[];
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  byGenre: Record<string, { count: number; chapters: number }>;
}

export interface MetadataResult {
  title: string;
  type: string;
  author: string;
  genres: string;
  coverUrl: string;
  publisher: string;
  sourceUrl: string;
  siteStatus?: string;
  siteRating?: number;
  latestChapter?: string;
  altTitles?: AltTitle[];
  relations?: RelationEntry[];
}

export interface CoverSearchResult {
  source: string;
  title: string;
  coverUrl: string;
}

export interface LearnedSiteRule {
  host: string;
  regex: string;
  template: string;
  seriesPrefix?: string;
  seriesPattern?: string;
  sampleUrl?: string;
  workType?: string;
  manual?: boolean;
  locked?: boolean;
  updatedAt: number;
}

export type SiteRule = LearnedSiteRule;

export interface AutoBackupEntry {
  id: string;
  createdAt: number;
  reason: string;
  count: number;
  readings: ReadingItem[];
}

export interface MangaDexChapterResult {
  latestChapter: string;
  latestChapterUrl: string;
}

const MAX_HISTORY = 500;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEARCH_PLACEHOLDER = '%termo-da-busca%';


export { MAX_HISTORY, DAY_MS, SEARCH_PLACEHOLDER };

export interface JikanMangaItem {
  mal_id?: number;
  url?: string;
  type?: string;
  status?: string;
  chapters?: number | null;
  score?: number | null;
  title?: string;
  title_english?: string;
  title_japanese?: string;
  title_synonyms?: string[];
  titles?: Array<{ type?: string; title?: string }>;
  authors?: Array<{ name?: string }>;
  genres?: Array<{ name?: string }>;
  themes?: Array<{ name?: string }>;
  images?: { jpg?: { large_image_url?: string; image_url?: string } };
}

export interface KitsuMangaItem {
  id?: string;
  attributes?: {
    canonicalTitle?: string;
    titles?: Record<string, string>;
    abbreviatedTitles?: string[];
    subtype?: string;
    status?: string;
    averageRating?: string | number | null;
    chapterCount?: number | null;
    posterImage?: {
      large?: string;
      medium?: string;
      original?: string;
      small?: string;
    };
  };
  relationships?: {
    mediaRelationships?: {
      data?: Array<{ id?: string; type?: string }>;
    };
  };
}

export interface KitsuIncludedItem {
  id?: string;
  type?: string;
  attributes?: {
    role?: string;
    canonicalTitle?: string;
    titles?: Record<string, string>;
  };
  relationships?: {
    destination?: {
      data?: { id?: string; type?: string };
    };
  };
}

export interface AniListMedia {
  siteUrl?: string;
  format?: string;
  status?: string;
  chapters?: number | null;
  countryOfOrigin?: string;
  averageScore?: number;
  genres?: string[];
  synonyms?: string[];
  title?: { english?: string; romaji?: string; native?: string };
  coverImage?: { large?: string; medium?: string };
  staff?: {
    edges?: Array<{
      role?: string;
      node?: { name?: { full?: string } };
    }>;
  };
  relations?: {
    edges?: Array<{
      relationType?: string;
      node?: {
        id?: number;
        type?: string;
        siteUrl?: string;
        title?: { english?: string; romaji?: string; native?: string };
      };
    }>;
  };
}
