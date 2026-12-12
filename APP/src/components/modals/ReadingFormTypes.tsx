import React, { useEffect, useMemo, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { fetchMetadataByTitle, incrementChapterString, mergeAltTitles, mergeRelations, normalizeAltTitles, normalizeCoverUrl, normalizeRelations, parseChapterNum } from '../../helpers';
import type { AltTitle, Reading, RelationEntry, ThemeColors } from '../../types';
import { AppIcon } from '../AppIcon';

export interface ReadingFormData {
  title: string;
  altTitles: AltTitle[];
  relations: RelationEntry[];
  chapter: string;
  latestChapter: string;
  type: string;
  status: string;
  siteStatus: string;
  url: string;
  publisher: string;
  author: string;
  genres: string;
  tags: string;
  coverUrl: string;
  releaseDay: string;
  rating: number;
  siteRating: number;
  notes: string;
  relatedIds: string[];
  notificationsEnabled?: boolean;
  marinateDays?: number;
  marinateUntil?: number;
  marinateMinChapters?: number;
}

export type ReadingFormValues = ReadingFormData;

export interface ReadingFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (data: ReadingFormData) => void;
  editing?: Reading | null;
  allReadings: Reading[];
  colors: ThemeColors;
  isWide?: boolean;
}

export function isPcProxyEnv(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port === '48723'
  );
}

function CoverPreviewThumb({
  coverUrl,
  sourceUrl = '',
  nonce = 0,
  colors,
  style,
  iconSize = 24,
}: {
  coverUrl: string;
  sourceUrl?: string;
  nonce?: number;
  colors: ThemeColors;
  style: object;
  iconSize?: number;
}) {
  const normalized = normalizeCoverUrl(coverUrl);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAttempt(0);
  }, [normalized, nonce]);

  const resolvedUri = useMemo(() => {
    if (!normalized) return '';
    if (Platform.OS === 'web') {
      const strategies = isPcProxyEnv() ? (['pcProxy', 'direct'] as const) : (['direct'] as const);
      const strategy = strategies[attempt];
      if (!strategy) return '';
      if (strategy === 'pcProxy') {
        return `/img-proxy?url=${encodeURIComponent(normalized)}&ref=${encodeURIComponent(sourceUrl || '')}${nonce ? `&refresh=1&v=${nonce}` : ''}`;
      }
      return nonce
        ? `${normalized}${normalized.includes('?') ? '&' : '?'}_r=${nonce}`
        : normalized;
    }
    const strategies = ['direct', 'wsrv'] as const;
    const strategy = strategies[attempt];
    if (!strategy) return '';
    if (strategy === 'wsrv') {
      return `https://wsrv.nl/?url=${encodeURIComponent(normalized)}&w=400&output=webp`;
    }
    return normalized;
  }, [attempt, nonce, normalized, sourceUrl]);

  return (
    <View
      style={[
        style,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        },
      ]}
    >
      {resolvedUri ? (
        <Image
          key={`${attempt}-${resolvedUri}`}
          source={{ uri: resolvedUri }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
          onError={() => setAttempt((prev) => prev + 1)}
        />
      ) : (
        <AppIcon name="book" size={iconSize} color={colors.textMuted} />
      )}
    </View>
  );
}


export { CoverPreviewThumb };

export async function runReadingFormMetadataFetch(params: {
  title: string;
  url: string;
  type: string;
  author: string;
  publisher: string;
  genres: string;
  coverUrl: string;
  siteStatus: string;
  customSiteStatus: string;
  latestChapter: string;
  siteRating: string;
  altTitles: AltTitle[];
  relations: RelationEntry[];
  setType: (v: string) => void;
  setAuthor: (v: string) => void;
  setPublisher: (v: string) => void;
  setGenres: (v: string) => void;
  setCoverUrl: (v: string) => void;
  applySiteStatus: (v: string) => void;
  setLatestChapter: (v: string) => void;
  setSiteRating: (v: string) => void;
  setAltTitles: React.Dispatch<React.SetStateAction<AltTitle[]>>;
  setRelations: React.Dispatch<React.SetStateAction<RelationEntry[]>>;
  setError: (v: string) => void;
  setFetchingMeta: (v: boolean) => void;
}) {
  const {
    title, url, type, author, publisher, genres, coverUrl,
    siteStatus, customSiteStatus, latestChapter, siteRating,
    setType, setAuthor, setPublisher, setGenres, setCoverUrl,
    applySiteStatus, setLatestChapter, setSiteRating, setAltTitles,
    setRelations, setError, setFetchingMeta,
  } = params;
  const clean = title.trim();
  if (!clean) {
    setError('Informe o título da obra antes de buscar dados.');
    return;
  }
  setError('');
  setFetchingMeta(true);
  try {
    const meta = await fetchMetadataByTitle(clean, url.trim());
    if (!meta) {
      setError('Nenhum dado encontrado nas fontes para esse título.');
      return;
    }
    if (meta.type && (!type || type === 'Mangá')) setType(meta.type);
    if (meta.author && !author.trim()) setAuthor(meta.author);
    if (meta.publisher && !publisher.trim()) setPublisher(meta.publisher);
    if (meta.genres && !genres.trim()) setGenres(meta.genres);
    if (meta.coverUrl && !coverUrl.trim()) setCoverUrl(normalizeCoverUrl(meta.coverUrl));
    if (meta.siteStatus && !siteStatus && !customSiteStatus.trim()) {
      applySiteStatus(meta.siteStatus);
    }
    if (meta.latestChapter) {
      const nextNum = parseChapterNum(meta.latestChapter);
      const curLatestNum = parseChapterNum(latestChapter);
      if (!latestChapter.trim() || (!Number.isNaN(nextNum) && (Number.isNaN(curLatestNum) || nextNum > curLatestNum))) {
        setLatestChapter(incrementChapterString(meta.latestChapter));
      }
    }
    if (meta.siteRating != null && !siteRating.trim()) {
      setSiteRating(String(meta.siteRating));
    }
    if (meta.altTitles && meta.altTitles.length > 0) {
      setAltTitles((prev) => mergeAltTitles(prev, meta.altTitles));
    }
    if (meta.relations && meta.relations.length > 0) {
      setRelations((prev) => mergeRelations(prev, meta.relations));
    }
  } catch (err: any) {
    setError(err?.message || 'Erro ao buscar metadados.');
  } finally {
    setFetchingMeta(false);
  }
}
