import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Platform, Text, TouchableOpacity, View } from 'react-native';
import {
  computeChaptersToRead,
  ensureChapterUrl,
  formatReleaseSchedule,
  getDaysSinceUpdate,
  getFallbackChapterUrl,
  getRelatedReadings,
  getWorkStatusBorderColor,
  isReleaseToday,
  isStalledReading,
  normalizeCoverUrl,
  normalizeRelations,
  normalizeSearchText,
  normForDup,
  parseChapterNum,
  parseTags,
} from '../helpers';
import {
  cacheImageInBackground,
  recordSuccessfulStrategy,
} from '../imageCache';
import type { Reading } from '../types';
import { AppIcon } from './AppIcon';

import { styles } from './reading-card/styles';
import { resolveCardCover } from './reading-card/coverResolution';
import { renderCompactCard, renderShowcaseCard } from './reading-card/ShowcaseCompactCards';
import { renderListCard } from './reading-card/ListCard';
import { buildCardPills } from './reading-card/pills';
import type { FilterKind, ReadingCardProps } from './reading-card/types';

export type { FilterKind, ReadingCardProps };

function ReadingCardComponent({
  item,
  colors,
  allReadings,
  layoutPreset = 'modern',
  numCols = 1,
  isWide = false,
  selectMode,
  selected,
  onToggleSelect,
  onOpenUrl,
  onToggleFavorite,
  onOpenHistory,
  onEdit,
  onDelete,
  onFilterBy,
  onJumpToRelated,
  coverRetryNonce,
  onRecoverCover,
  siteRules = null,
}: ReadingCardProps) {
  const normalizedCover = normalizeCoverUrl(item.coverUrl);
  const [coverAttempt, setCoverAttempt] = useState(0);
  const [coverLoading, setCoverLoading] = useState(Boolean(normalizedCover));
  const [coverHovered, setCoverHovered] = useState(false);

  useEffect(() => {
    setCoverAttempt(0);
    setCoverLoading(Boolean(normalizeCoverUrl(item.coverUrl)));
  }, [item.coverUrl, coverRetryNonce]);
  const canUsePcProxy =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port === '48723';

  const coverResolution = useMemo(
    () =>
      resolveCardCover({
        normalizedCover,
        itemUrl: item.url,
        coverAttempt,
        coverRetryNonce,
        canUsePcProxy,
      }),
    [normalizedCover, item.url, coverAttempt, coverRetryNonce, canUsePcProxy]
  );
  const coverSource = coverResolution ? coverResolution.source : null;

  useEffect(() => {
    setCoverLoading(Boolean(normalizedCover && coverSource));
  }, [normalizedCover, coverAttempt, coverRetryNonce, Boolean(coverSource)]);

  const cardDerived = useMemo(() => {
    const fallbackChapterUrl = getFallbackChapterUrl(item);
    const titleUrl = item.url
      ? ensureChapterUrl(item.url, item.chapter, null, fallbackChapterUrl, siteRules)
      : '';
    const tags = parseTags(item.tags);
    const allGenres = parseTags(item.genres);
    const visibleGenres = isWide ? allGenres : allGenres.slice(0, 2);
    const remainingGenres = isWide ? [] : allGenres.slice(2);
    const scheduleLabel = formatReleaseSchedule(item.releaseDay);
    const releaseToday = isReleaseToday(item.releaseDay);

    const pub = String(item.publisher || '').trim();
    let siteLabel = pub;
    if (!siteLabel && item.url) {
      try {
        siteLabel = new URL(item.url).hostname.replace(/^www\./i, '');
      } catch {
        siteLabel = '';
      }
    }

    const stalled = isStalledReading(item);
    const stalledDays = stalled ? getDaysSinceUpdate(item) : 0;
    const relatedReadings = getRelatedReadings(allReadings, item);
    const itemRelations = normalizeRelations(item.relations);

    const curChapNum = parseChapterNum(item.chapter);
    const latestChapNum = parseChapterNum(item.latestChapter);
    const chaptersToRead = computeChaptersToRead(item);
    const hasNewChapter = Boolean(
      item.latestChapter &&
        Number.isFinite(latestChapNum) &&
        (!Number.isFinite(curChapNum) || latestChapNum > curChapNum)
    );
    const nextChapterToRead = hasNewChapter
      ? (() => {
          const nextNum = Number.isFinite(curChapNum) ? Math.floor(curChapNum) + 1 : 1;
          return nextNum <= latestChapNum ? String(nextNum) : String(item.latestChapter);
        })()
      : '';
    const nextAvailableUrl = hasNewChapter
      ? nextChapterToRead === String(item.latestChapter) && item.latestChapterUrl
        ? item.latestChapterUrl
        : item.url
          ? ensureChapterUrl(item.url, nextChapterToRead, null, fallbackChapterUrl, siteRules)
          : ''
      : '';

    return {
      fallbackChapterUrl,
      titleUrl,
      tags,
      allGenres,
      visibleGenres,
      remainingGenres,
      remainingGenresText: remainingGenres.length > 0 ? remainingGenres.join(', ') : '',
      scheduleLabel,
      releaseToday,
      siteLabel,
      stalled,
      stalledDays,
      relatedReadings,
      itemRelations,
      chaptersToRead,
      hasNewChapter,
      nextChapterToRead,
      nextAvailableUrl,
      authorName: String(item.author || '').trim(),
    };
  }, [allReadings, isWide, item, siteRules]);

  const {
    fallbackChapterUrl, titleUrl, tags, allGenres, visibleGenres, remainingGenres,
    remainingGenresText, scheduleLabel, releaseToday, siteLabel, stalled, stalledDays,
    relatedReadings, itemRelations, hasNewChapter, nextChapterToRead, nextAvailableUrl, authorName,
    chaptersToRead,
  } = cardDerived;

  const findRelatedReadingMatch = useCallback(
    (relTitle: string): Reading | undefined => {
      const targetDup = normForDup(relTitle);
      const targetSearch = normalizeSearchText(relTitle);
      if (!targetDup && !targetSearch) return undefined;
      return allReadings.find((r) => {
        if (!r || r.id === item.id) return false;
        const candidates = [r.title, ...(r.altTitles || []).map((a) => a.title)].filter(Boolean);
        return candidates.some((c) => {
          const cd = normForDup(c);
          if (targetDup && cd && cd === targetDup) return true;
          return Boolean(targetSearch) && normalizeSearchText(c) === targetSearch;
        });
      });
    },
    [allReadings, item.id]
  );

  const statusColor =
    item.status === 'Completo'
      ? colors.success
      : item.status === 'Em Pausa'
        ? colors.warning
        : item.status === 'Dropado'
          ? colors.danger
          : colors.accent;

  const statusBorderColor = getWorkStatusBorderColor(item.siteStatus);

  const effectiveStatusColor = statusBorderColor || statusColor;

  const siteStatusColor =
    statusBorderColor ||
    (item.siteStatus === 'Completa'
      ? colors.success
      : item.siteStatus === 'Hiatus' || item.siteStatus === 'Parada'
        ? colors.warning
        : item.siteStatus === 'Dropped' || item.siteStatus === 'Cancelada'
          ? colors.danger
          : colors.accent);

  const handlePrimaryPress = useCallback(() => {
    if (selectMode) {
      onToggleSelect(item.id);
    } else if (titleUrl) {
      onOpenUrl(titleUrl);
    }
  }, [item.id, onOpenUrl, onToggleSelect, selectMode, titleUrl]);

  const renderCoverImage = (
    imageStyle: object,
    variant: 'showcase' | 'compact' | 'default' = 'default'
  ) =>
    coverSource && coverResolution ? (
      <>
        <Image
          key={`${coverAttempt}-${coverSource.uri}`}
          testID="reading-card-cover-img"
          source={coverSource}
          style={imageStyle}
          resizeMode="cover"
          onLoad={() => {
            setCoverLoading(false);
            recordSuccessfulStrategy(normalizedCover, coverResolution.strategy);
            void cacheImageInBackground(coverResolution.requestUrl, coverSource.headers);
          }}
          onError={() => {
            setCoverLoading(false);
            setCoverAttempt((prev) => prev + 1);
          }}
        />
        {coverLoading && coverSource ? (
          <View style={styles.coverLoadingOverlay} pointerEvents="none">
            <ActivityIndicator size="small" color={colors.accent} />
          </View>
        ) : null}
      </>
    ) : (
      <AppIcon
        name="book"
        size={variant === 'compact' ? 18 : 28}
        color={colors.textMuted}
      />
    );

  const renderCoverRecoverButton = (
    variant: 'showcase' | 'compact' | 'default' = 'default'
  ) =>
    !(coverSource && coverResolution) && normalizedCover ? (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => onRecoverCover?.(item)}
        accessibilityLabel="Recuperar capa"
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        style={[
          styles.coverRecoverBtn,
          variant === 'showcase'
            ? styles.coverRecoverBtnShowcase
            : variant === 'compact'
              ? styles.coverRecoverBtnCompact
              : styles.coverRecoverBtnDefault,
          { backgroundColor: colors.accent },
        ]}
      >
        <AppIcon
          name="refresh"
          size={variant === 'showcase' ? 16 : variant === 'compact' ? 14 : 11}
          color={colors.accentText}
        />
        {variant !== 'compact' ? (
          <Text
            style={[
              variant === 'showcase'
                ? styles.coverRecoverText
                : styles.coverRecoverTextSmall,
              { color: colors.accentText },
            ]}
            numberOfLines={1}
          >
            Recuperar
          </Text>
        ) : null}
      </TouchableOpacity>
    ) : null;

  const {
    renderSitePill,
    renderTypePill,
    renderStatusPill,
    renderSiteStatusPill,
    renderCheckbox,
    renderRelationPills,
    renderChaptersToReadBadge,
  } = buildCardPills({
    item, colors, siteLabel, statusColor: effectiveStatusColor, siteStatusColor, chaptersToRead,
    itemRelations, findRelatedReadingMatch, onFilterBy, onJumpToRelated, onOpenUrl, selected, onToggleSelect,
  });
  const cardBaseStyle = [
    {
      backgroundColor: colors.surface,
      borderColor: selected ? colors.accent : statusBorderColor || colors.border,
      borderWidth: selected || statusBorderColor ? 1.5 : 1,
    },
    selected && styles.cardSelected,
  ];

  const colMaxWidthStyle =
    numCols > 1 ? ({ maxWidth: `${Math.floor(10000 / numCols) / 100}%` } as const) : null;

  const viewCtx = {
    item, colors, allReadings, siteRules, layoutPreset, numCols, isWide,
    selectMode, selected, onToggleSelect, onOpenUrl, onEdit, onDelete,
    onToggleFavorite, onOpenHistory, onRecoverCover, onFilterBy,
    onJumpToRelated, fallbackChapterUrl, titleUrl, tags, allGenres, visibleGenres,
    remainingGenres, remainingGenresText, scheduleLabel, releaseToday, siteLabel,
    stalled, stalledDays, relatedReadings, itemRelations, findRelatedReadingMatch,
    chaptersToRead, hasNewChapter, nextChapterToRead, nextAvailableUrl, authorName, statusColor: effectiveStatusColor,
    statusBorderColor, siteStatusColor, handlePrimaryPress, renderCheckbox, renderCoverImage, renderCoverRecoverButton,
    renderSitePill, renderTypePill, renderStatusPill, renderSiteStatusPill,
    renderRelationPills, renderChaptersToReadBadge, cardBaseStyle, colMaxWidthStyle, coverHovered, setCoverHovered,
  };

  if (layoutPreset === 'showcase') return renderShowcaseCard(viewCtx);
  if (layoutPreset === 'compact') return renderCompactCard(viewCtx);
  return renderListCard(viewCtx);
}

export const ReadingCard = React.memo(ReadingCardComponent);
