import type { LayoutPreset, PaletteKey, SearchEngine, SupabaseConfig, ThemePalette } from './types';

export const LAYOUT_PRESETS: Array<{
  key: LayoutPreset;
  label: string;
  desc: string;
  icon: string;
}> = [
  {
    key: 'modern',
    label: 'Moderno',
    desc: 'Sidebar no PC, cards amplos e visual equilibrado',
    icon: '✨',
  },
  {
    key: 'compact',
    label: 'Compacto',
    desc: 'Lista densa para bibliotecas grandes',
    icon: '⚡',
  },
  {
    key: 'showcase',
    label: 'Vitrine',
    desc: 'Grade de capas em destaque estilo catálogo',
    icon: '🖼️',
  },
];

// eslint-disable-next-line @typescript-eslint/no-var-requires
const supabaseJson = require('../../cloud/supabase-config.json') as {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
};

const defaultSupabaseUrl = (supabaseJson.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const defaultSupabaseAnonKey = (supabaseJson.SUPABASE_ANON_KEY || '').trim();

export const DEFAULT_SUPABASE_CONFIG: SupabaseConfig = {
  url: defaultSupabaseUrl,
  anonKey: defaultSupabaseAnonKey,
  isConfigured: Boolean(defaultSupabaseUrl && defaultSupabaseAnonKey),
};

export const READING_TYPES = [
  'Mangá',
  'Manhwa',
  'Manhua',
  'Webtoon',
  'HQ / Comic',
  'Novel',
  'Outro',
] as const;

export const READING_STATUSES = [
  'Lendo',
  'Completo',
  'Planejando',
  'Em Pausa',
  'Dropado',
] as const;

export const SITE_STATUSES = [
  'On Going',
  'Hiatus',
  'Completa',
  'Dropped',
  'Parada',
  'Cancelada',
  'Axed',
] as const;

export const RELEASE_DAYS = [
  { value: '0', label: 'Domingo', short: 'Dom' },
  { value: '1', label: 'Segunda-feira', short: 'Seg' },
  { value: '2', label: 'Terça-feira', short: 'Ter' },
  { value: '3', label: 'Quarta-feira', short: 'Qua' },
  { value: '4', label: 'Quinta-feira', short: 'Qui' },
  { value: '5', label: 'Sexta-feira', short: 'Sex' },
  { value: '6', label: 'Sábado', short: 'Sáb' },
] as const;

export const RELEASE_SPECIAL_SCHEDULES = [
  { value: 'biweekly', label: 'Quinzenal' },
  { value: 'monthly', label: 'Mensal' },
  { value: 'bimonthly', label: 'Bimestral' },
  { value: 'hiatus', label: 'Hiato' },
  { value: 'none', label: 'Sem periodicidade' },
] as const;

export const PALETTES: Record<PaletteKey, ThemePalette> = {
  default: {
    id: 'default',
    name: 'Padrão (Roxo)',
    accent: '#7c5cff',
    dark: {
      bg: '#0f1117',
      surface: '#171a24',
      surfaceAlt: '#1f2433',
      border: '#2a3042',
      text: '#f1f5f9',
      textMuted: '#94a3b8',
      accent: '#7c5cff',
      accentText: '#ffffff',
      danger: '#ef4444',
      success: '#22c55e',
      warning: '#f59e0b',
    },
    light: {
      bg: '#ebeef4',
      surface: '#ffffff',
      surfaceAlt: '#f4f6fa',
      border: '#d6dce6',
      text: '#0f172a',
      textMuted: '#64748b',
      accent: '#7c5cff',
      accentText: '#ffffff',
      danger: '#dc2626',
      success: '#16a34a',
      warning: '#d97706',
    },
  },
  ocean: {
    id: 'ocean',
    name: 'Oceano (Azul)',
    accent: '#3b82f6',
    dark: {
      bg: '#05060a',
      surface: '#0d111a',
      surfaceAlt: '#151c2b',
      border: '#1f2a40',
      text: '#f1f5f9',
      textMuted: '#94a3b8',
      accent: '#3b82f6',
      accentText: '#ffffff',
      danger: '#ef4444',
      success: '#22c55e',
      warning: '#f59e0b',
    },
    light: {
      bg: '#e2e8f4',
      surface: '#ffffff',
      surfaceAlt: '#edf2fa',
      border: '#cbd5e1',
      text: '#0f172a',
      textMuted: '#475569',
      accent: '#3b82f6',
      accentText: '#ffffff',
      danger: '#dc2626',
      success: '#16a34a',
      warning: '#d97706',
    },
  },
  sakura: {
    id: 'sakura',
    name: 'Sakura (Rosa)',
    accent: '#ec4899',
    dark: {
      bg: '#140d14',
      surface: '#1e141e',
      surfaceAlt: '#2a1c2a',
      border: '#3d283d',
      text: '#fdf2f8',
      textMuted: '#c49cb3',
      accent: '#ec4899',
      accentText: '#ffffff',
      danger: '#f43f5e',
      success: '#22c55e',
      warning: '#f59e0b',
    },
    light: {
      bg: '#f3e8ee',
      surface: '#ffffff',
      surfaceAlt: '#faf3f7',
      border: '#e5cedb',
      text: '#291521',
      textMuted: '#7a5269',
      accent: '#ec4899',
      accentText: '#ffffff',
      danger: '#e11d48',
      success: '#16a34a',
      warning: '#d97706',
    },
  },
  emerald: {
    id: 'emerald',
    name: 'Esmeralda (Verde)',
    accent: '#10b981',
    dark: {
      bg: '#091210',
      surface: '#101d19',
      surfaceAlt: '#172924',
      border: '#223b33',
      text: '#ecfdf5',
      textMuted: '#86b5a5',
      accent: '#10b981',
      accentText: '#ffffff',
      danger: '#ef4444',
      success: '#22c55e',
      warning: '#f59e0b',
    },
    light: {
      bg: '#e6f2ed',
      surface: '#ffffff',
      surfaceAlt: '#f2f9f6',
      border: '#c7e0d6',
      text: '#0b261d',
      textMuted: '#4d7366',
      accent: '#10b981',
      accentText: '#ffffff',
      danger: '#dc2626',
      success: '#16a34a',
      warning: '#d97706',
    },
  },
  amber: {
    id: 'amber',
    name: 'Âmbar / Sépia',
    accent: '#d97706',
    dark: {
      bg: '#1c1610',
      surface: '#261e16',
      surfaceAlt: '#32271d',
      border: '#473829',
      text: '#fef3c7',
      textMuted: '#bda88c',
      accent: '#d97706',
      accentText: '#ffffff',
      danger: '#ef4444',
      success: '#22c55e',
      warning: '#f59e0b',
    },
    light: {
      bg: '#efe6d5',
      surface: '#fbf7ef',
      surfaceAlt: '#f5ede0',
      border: '#dfd1b8',
      text: '#291e12',
      textMuted: '#78624a',
      accent: '#d97706',
      accentText: '#ffffff',
      danger: '#dc2626',
      success: '#16a34a',
      warning: '#b45309',
    },
  },
  crimson: {
    id: 'crimson',
    name: 'Carmesim (Vermelho)',
    accent: '#ef4444',
    dark: {
      bg: '#140b0d',
      surface: '#1f1215',
      surfaceAlt: '#2b191d',
      border: '#42262c',
      text: '#fef2f2',
      textMuted: '#c29399',
      accent: '#ef4444',
      accentText: '#ffffff',
      danger: '#f87171',
      success: '#22c55e',
      warning: '#f59e0b',
    },
    light: {
      bg: '#f5e6e8',
      surface: '#ffffff',
      surfaceAlt: '#fcf2f3',
      border: '#e5c8cc',
      text: '#2b1115',
      textMuted: '#7a4d54',
      accent: '#ef4444',
      accentText: '#ffffff',
      danger: '#dc2626',
      success: '#16a34a',
      warning: '#d97706',
    },
  },
};

export const DEFAULT_SEARCH_ENGINES: SearchEngine[] = [
  {
    id: 'eng_mangadex',
    name: 'MangaDex',
    host: 'mangadex.org',
    template: 'https://mangadex.org/search?q=%termo-da-busca%',
    enabled: true,
    updatedAt: 0,
  },
  {
    id: 'eng_asura',
    name: 'Asura Comic',
    host: 'asuracomic.net',
    template: 'https://asuracomic.net/series?name=%termo-da-busca%',
    enabled: true,
    updatedAt: 0,
  },
  {
    id: 'eng_webtoons',
    name: 'Webtoons',
    host: 'webtoons.com',
    template: 'https://www.webtoons.com/en/search?keyword=%termo-da-busca%',
    enabled: true,
    updatedAt: 0,
  },
  {
    id: 'eng_comick',
    name: 'Comick',
    host: 'comick.io',
    template: 'https://comick.io/search?q=%termo-da-busca%',
    enabled: true,
    updatedAt: 0,
  },
  {
    id: 'eng_batoto',
    name: 'Bato.to',
    host: 'bato.to',
    template: 'https://bato.to/search?word=%termo-da-busca%',
    enabled: true,
    updatedAt: 0,
  },
  {
    id: 'eng_tapas',
    name: 'Tapas',
    host: 'tapas.io',
    template: 'https://tapas.io/search?q=%termo-da-busca%',
    enabled: true,
    updatedAt: 0,
  },
  {
    id: 'eng_mangaplus',
    name: 'MangaPlus',
    host: 'mangaplus.shueisha.co.jp',
    template: 'https://mangaplus.shueisha.co.jp/search_result?keyword=%termo-da-busca%',
    enabled: true,
    updatedAt: 0,
  },
];

export function getDefaultSearchEngines(
  tombstones?: Array<{ id: string; deletedAt?: number; updatedAt?: number }>
): SearchEngine[] {
  if (!Array.isArray(tombstones) || tombstones.length === 0) {
    return DEFAULT_SEARCH_ENGINES.map((e) => ({ ...e }));
  }
  const tombMap = new Map<string, number>();
  for (const t of tombstones) {
    if (!t?.id) continue;
    const del = Number(t.deletedAt) || 0;
    if (del > 0) tombMap.set(t.id, del);
  }
  return DEFAULT_SEARCH_ENGINES
    .filter((e) => {
      const delAt = tombMap.get(e.id);
      return !(delAt && delAt > (Number(e.updatedAt) || 0));
    })
    .map((e) => ({ ...e }));
}
