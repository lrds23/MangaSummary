import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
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
  type SiteRuleInput,
} from '../helpers';
import {
  cacheImageInBackground,
  type CoverStrategy,
  getCachedStrategy,
  getCachedWebBlobUrl,
  recordSuccessfulStrategy,
} from '../imageCache';
import type { LayoutPreset, Reading, ThemeColors } from '../types';
import { AppIcon } from './AppIcon';

export type FilterKind =
  | 'type'
  | 'status'
  | 'siteStatus'
  | 'publisher'
  | 'author'
  | 'tag'
  | 'genre'
  | 'today'
  | 'stalled'
  | 'schedule';

export interface ReadingCardProps {
  item: Reading;
  colors: ThemeColors;
  allReadings: Reading[];
  layoutPreset?: LayoutPreset;
  numCols?: number;
  isWide?: boolean;
  selectMode: boolean;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onOpenUrl: (url: string) => void;
  onPlusOne?: (item: Reading) => void;
  onToggleFavorite: (item: Reading) => void;
  onOpenHistory: (item: Reading) => void;
  onEdit: (item: Reading) => void;
  onDelete: (item: Reading) => void;
  onFilterBy: (kind: FilterKind, value: string) => void;
  onJumpToRelated: (id: string) => void;
  coverRetryNonce?: number;
  onRecoverCover?: (item: Reading) => void;
  siteRules?: Record<string, SiteRuleInput> | null;
}

/**
 * Renders a reading entry card with cover, metadata pills, subtitle, chapter actions, and quick tools.
 */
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

  useEffect(() => {
    setCoverAttempt(0);
    setCoverLoading(Boolean(normalizeCoverUrl(item.coverUrl)));
  }, [item.coverUrl, coverRetryNonce]);
  const canUsePcProxy =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port === '48723';

  interface ResolvedCover {
    strategy: CoverStrategy;
    source: {
      uri: string;
      headers?: Record<string, string>;
      cache?: 'default' | 'reload' | 'force-cache' | 'only-if-cached';
    };
    requestUrl: string;
  }

  const getCoverResolution = (): ResolvedCover | null => {
    if (!normalizedCover) return null;
    const cachedStrategy = getCachedStrategy(normalizedCover);

    if (Platform.OS === 'web') {
      // On PC (Electron/local proxy), prefer /img-proxy first so every cover is cached to disk
      // and browser CacheStorage instead of bypassing cache with cross-origin direct URLs.
      const orderedStrategies: CoverStrategy[] = canUsePcProxy
        ? ['pcProxy', 'direct']
        : cachedStrategy && cachedStrategy === 'direct'
          ? ['direct']
          : ['direct'];

      const strategy = orderedStrategies[coverAttempt];
      if (!strategy) return null;

      if (strategy === 'direct') {
        const directUri = coverRetryNonce
          ? `${normalizedCover}${normalizedCover.includes('?') ? '&' : '?'}_r=${coverRetryNonce}`
          : normalizedCover;
        return {
          strategy,
          source: { uri: directUri },
          requestUrl: directUri,
        };
      }

      const proxyUrl = `/img-proxy?url=${encodeURIComponent(normalizedCover)}&ref=${encodeURIComponent(item.url || '')}${coverRetryNonce ? `&refresh=1&v=${coverRetryNonce}` : ''}`;
      const cachedBlob = getCachedWebBlobUrl(proxyUrl);
      return {
        strategy,
        source: { uri: cachedBlob || proxyUrl },
        requestUrl: proxyUrl,
      };
    }

    const baseHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
    };
    let refererOrigin: string | null = null;
    if (item.url && /^https?:\/\//i.test(item.url)) {
      try {
        refererOrigin = `${new URL(item.url).origin}/`;
      } catch {
        refererOrigin = null;
      }
    }

    const baseStrategies: CoverStrategy[] = [
      'direct',
      ...(refererOrigin ? (['referer'] as CoverStrategy[]) : []),
      'wsrv',
    ];
    const orderedStrategies =
      cachedStrategy && baseStrategies.includes(cachedStrategy)
        ? [cachedStrategy, ...baseStrategies.filter((s) => s !== cachedStrategy)]
        : baseStrategies;

    const strategy = orderedStrategies[coverAttempt];
    if (!strategy) return null;

    const cachePolicy = coverRetryNonce ? ('reload' as const) : ('force-cache' as const);

    if (strategy === 'direct') {
      return {
        strategy,
        source: { uri: normalizedCover, headers: baseHeaders, cache: cachePolicy },
        requestUrl: normalizedCover,
      };
    }
    if (strategy === 'referer' && refererOrigin) {
      return {
        strategy,
        source: {
          uri: normalizedCover,
          headers: { ...baseHeaders, Referer: refererOrigin },
          cache: cachePolicy,
        },
        requestUrl: normalizedCover,
      };
    }
    const wsrvUrl = `https://wsrv.nl/?url=${encodeURIComponent(normalizedCover)}&w=400&output=webp`;
    return {
      strategy: 'wsrv',
      source: { uri: wsrvUrl, cache: cachePolicy },
      requestUrl: wsrvUrl,
    };
  };

  const coverResolution = getCoverResolution();
  const coverSource = coverResolution ? coverResolution.source : null;

  useEffect(() => {
    setCoverLoading(Boolean(normalizedCover && coverSource));
  }, [normalizedCover, coverAttempt, coverRetryNonce, Boolean(coverSource)]);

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

  const siteLabel = (() => {
    const pub = String(item.publisher || '').trim();
    if (pub) return pub;
    if (item.url) {
      try {
        return new URL(item.url).hostname.replace(/^www\./i, '');
      } catch {
        return '';
      }
    }
    return '';
  })();

  const stalled = isStalledReading(item);
  const stalledDays = stalled ? getDaysSinceUpdate(item) : 0;
  const relatedReadings = getRelatedReadings(allReadings, item);
  const itemRelations = normalizeRelations(item.relations);

  const findRelatedReadingMatch = (relTitle: string): Reading | undefined => {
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
  };

  const curChapNum = parseChapterNum(item.chapter);
  const latestChapNum = parseChapterNum(item.latestChapter);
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

  const authorName = String(item.author || '').trim();
  const remainingGenresText = remainingGenres.length > 0 ? remainingGenres.join(', ') : '';

  const statusColor =
    item.status === 'Completo'
      ? colors.success
      : item.status === 'Em Pausa'
        ? colors.warning
        : item.status === 'Dropado'
          ? colors.danger
          : colors.accent;

  const statusBorderColor = getWorkStatusBorderColor(item.siteStatus);

  const siteStatusColor =
    statusBorderColor ||
    (item.siteStatus === 'Completa'
      ? colors.success
      : item.siteStatus === 'Hiatus' || item.siteStatus === 'Parada'
        ? colors.warning
        : item.siteStatus === 'Dropped' || item.siteStatus === 'Cancelada'
          ? colors.danger
          : colors.accent);

  const handlePrimaryPress = () => {
    if (selectMode) {
      onToggleSelect(item.id);
    } else if (titleUrl) {
      onOpenUrl(titleUrl);
    }
  };

  const renderCheckbox = () => (
    <TouchableOpacity
      onPress={() => onToggleSelect(item.id)}
      style={[
        styles.checkbox,
        {
          borderColor: selected ? colors.accent : colors.border,
          backgroundColor: selected ? colors.accent : colors.surfaceAlt,
        },
      ]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={selected ? 'Desmarcar obra' : 'Selecionar obra'}
    >
      {selected ? (
        <AppIcon name="check" size={13} color={colors.accentText} />
      ) : null}
    </TouchableOpacity>
  );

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
      <>
        <AppIcon
          name="book"
          size={variant === 'compact' ? 18 : 28}
          color={colors.textMuted}
        />
        {normalizedCover ? (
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
        ) : null}
      </>
    );

  const renderSitePill = () =>
    siteLabel ? (
      <TouchableOpacity
        onPress={() => onFilterBy('publisher', siteLabel)}
        accessibilityLabel={`Filtrar por site: ${siteLabel}`}
        style={[
          styles.pill,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.pillText, { color: colors.textMuted }]} numberOfLines={1}>
          {siteLabel}
        </Text>
      </TouchableOpacity>
    ) : null;

  const renderTypePill = () =>
    item.type ? (
      <TouchableOpacity
        onPress={() => onFilterBy('type', item.type)}
        accessibilityLabel={`Filtrar por tipo: ${item.type}`}
        style={[
          styles.pill,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.pillText, { color: colors.text }]}>{item.type}</Text>
      </TouchableOpacity>
    ) : null;

  const renderStatusPill = () =>
    item.status ? (
      <TouchableOpacity
        onPress={() => onFilterBy('status', item.status)}
        accessibilityLabel={`Filtrar por status: ${item.status}`}
        style={[
          styles.pill,
          { backgroundColor: colors.surfaceAlt, borderColor: statusColor },
        ]}
      >
        <Text style={[styles.pillText, { color: statusColor }]}>{item.status}</Text>
      </TouchableOpacity>
    ) : null;

  const renderSiteStatusPill = () =>
    item.siteStatus ? (
      <TouchableOpacity
        onPress={() => onFilterBy('siteStatus', item.siteStatus)}
        accessibilityLabel={`Filtrar por status no site: ${item.siteStatus}`}
        style={[
          styles.pill,
          { backgroundColor: colors.surfaceAlt, borderColor: siteStatusColor },
        ]}
      >
        <Text style={[styles.pillText, { color: siteStatusColor }]} numberOfLines={1}>
          {item.siteStatus}
        </Text>
      </TouchableOpacity>
    ) : null;

  const renderRelationPills = () =>
    itemRelations.map((rel, idx) => {
      const matched = findRelatedReadingMatch(rel.title);
      const isSequel = rel.relation_type === 'sequel';
      const prefix = isSequel ? '⏭ Sequência' : '⏮ Prequel';
      const label = `${prefix}: ${rel.title}`;
      const clickable = Boolean(matched || rel.url);
      const pillBorderColor = matched ? colors.accent : isSequel ? '#38bdf8' : '#a855f7';
      return (
        <TouchableOpacity
          key={`rel-entry-${rel.relation_type}-${rel.title}-${idx}`}
          disabled={!clickable}
          onPress={() => {
            if (matched) {
              onJumpToRelated(matched.id);
            } else if (rel.url) {
              onOpenUrl(rel.url);
            }
          }}
          accessibilityLabel={label}
          style={[
            styles.pill,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: pillBorderColor,
              opacity: clickable ? 1 : 0.78,
            },
          ]}
        >
          <Text style={[styles.pillText, { color: pillBorderColor }]} numberOfLines={1}>
            {label}
          </Text>
        </TouchableOpacity>
      );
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
    numCols > 1
      ? ({ maxWidth: `${Math.floor(10000 / numCols) / 100}%` } as const)
      : null;

  if (layoutPreset === 'showcase') {
    return (
      <View testID="reading-card-root" style={[styles.showcaseCard, colMaxWidthStyle, ...cardBaseStyle]}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handlePrimaryPress}
          accessibilityLabel={selectMode ? 'Selecionar obra' : titleUrl ? 'Abrir capítulo atual' : 'Sem link'}
          style={[styles.showcaseCoverBox, { backgroundColor: colors.surfaceAlt }]}
        >
          {renderCoverImage(styles.showcaseCoverImage, 'showcase')}

          {item.status ? (
            <TouchableOpacity
              onPress={() => onFilterBy('status', item.status)}
              accessibilityLabel={`Filtrar por status: ${item.status}`}
              style={[
                styles.showcaseStatusBadge,
                { backgroundColor: colors.surface, borderColor: statusColor },
              ]}
            >
              <Text style={[styles.pillText, { color: statusColor }]} numberOfLines={1}>
                {item.status}
              </Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.showcaseTopRight}>
            <TouchableOpacity
              onPress={() => onToggleFavorite(item)}
              accessibilityLabel={item.isFavorite ? 'Remover dos favoritos' : 'Favoritar obra'}
              style={[
                styles.showcaseFavBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <AppIcon
                name={item.isFavorite ? 'star' : 'starOutline'}
                size={14}
                color={item.isFavorite ? '#f59e0b' : colors.textMuted}
              />
            </TouchableOpacity>
            {selectMode ? renderCheckbox() : null}
          </View>

          {item.url || titleUrl ? (
            <View style={styles.showcaseBottomLeft}>
              {item.url ? (
                <TouchableOpacity
                  onPress={() => onOpenUrl(item.url)}
                  accessibilityLabel="Abrir página inicial"
                  style={[
                    styles.showcaseQuickLinkBtn,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <AppIcon name="home" size={13} color={colors.text} />
                </TouchableOpacity>
              ) : null}
              {titleUrl ? (
                <TouchableOpacity
                  onPress={() => onOpenUrl(titleUrl)}
                  accessibilityLabel="Abrir capítulo atual"
                  style={[
                    styles.showcaseQuickLinkBtn,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <AppIcon name="book" size={13} color={colors.text} />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {hasNewChapter ? (
            <TouchableOpacity
              onPress={() => {
                if (nextAvailableUrl) onOpenUrl(nextAvailableUrl);
              }}
              disabled={!nextAvailableUrl}
              accessibilityLabel={`Abrir próximo capítulo (${nextChapterToRead})`}
              style={[
                styles.showcaseNewBadge,
                {
                  backgroundColor: 'rgba(15, 28, 22, 0.88)',
                  borderColor: 'rgba(74, 222, 128, 0.85)',
                },
              ]}
            >
              <AppIcon name="sparkles" size={11} color="#4ade80" />
              <Text style={styles.showcaseNewText} numberOfLines={1}>
                Cap. {nextChapterToRead}
              </Text>
            </TouchableOpacity>
          ) : null}
        </TouchableOpacity>

        <View style={styles.showcaseBody}>
          <TouchableOpacity
            activeOpacity={titleUrl ? 0.7 : 1}
            disabled={!titleUrl && !selectMode}
            onPress={handlePrimaryPress}
            accessibilityLabel={selectMode ? 'Selecionar obra' : titleUrl ? 'Abrir capítulo atual' : 'Sem link'}
          >
            <Text style={[styles.showcaseTitle, { color: colors.text }]} numberOfLines={2}>
              {item.title || 'Sem título'}
            </Text>
          </TouchableOpacity>

          {authorName || item.siteRating > 0 ? (
            <View style={styles.subtitleRow}>
              {authorName ? (
                <TouchableOpacity
                  onPress={() => onFilterBy('author', item.author)}
                  activeOpacity={0.7}
                  accessibilityLabel={`Filtrar por autor: ${authorName}`}
                >
                  <Text
                    style={[styles.showcaseSubtext, styles.authorLink, { color: colors.textMuted }]}
                    numberOfLines={1}
                  >
                    {authorName}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {authorName && item.siteRating > 0 ? (
                <Text style={[styles.showcaseSubtext, { color: colors.textMuted }]}> • </Text>
              ) : null}
              {item.siteRating > 0 ? (
                <Text style={[styles.showcaseSubtext, { color: colors.textMuted }]} numberOfLines={1}>
                  {`Avaliação do site: ${item.siteRating.toFixed(1).replace(/\.0$/, '')} ★`}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={styles.showcaseMetaRow}>
            {renderSitePill()}
            {renderTypePill()}
            {renderSiteStatusPill()}
            {visibleGenres.map((genre) => (
              <TouchableOpacity
                key={`genre-${genre}`}
                onPress={() => onFilterBy('genre', genre)}
                accessibilityLabel={`Filtrar por gênero: ${genre}`}
                style={[
                  styles.pill,
                  styles.pillGenre,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.pillText, { color: colors.textMuted }]}>{genre}</Text>
              </TouchableOpacity>
            ))}
            {renderRelationPills()}
          </View>

          <View style={styles.showcaseFooter}>
            <View style={styles.chapterInline}>
              <Text style={[styles.showcaseChapterLabel, { color: colors.text }]}>
                {`Cap. ${item.chapter || '0'} / ${item.latestChapter || '???'}`}
              </Text>
            </View>

            <View style={styles.compactIcons}>
              <TouchableOpacity
                onPress={() => onEdit(item)}
                accessibilityLabel="Editar obra"
                style={[
                  styles.compactIconBtn,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <AppIcon name="pencil" size={14} color={colors.text} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => onDelete(item)}
                accessibilityLabel="Excluir obra"
                style={[
                  styles.compactIconBtn,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.danger },
                ]}
              >
                <AppIcon name="trash" size={14} color={colors.danger} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    );
  }

  if (layoutPreset === 'compact') {
    return (
      <View testID="reading-card-root" style={[styles.compactCard, ...cardBaseStyle]}>
        <View style={styles.compactRow}>
          {selectMode ? renderCheckbox() : null}

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handlePrimaryPress}
            accessibilityLabel={selectMode ? 'Selecionar obra' : titleUrl ? 'Abrir capítulo atual' : 'Sem link'}
            style={[
              styles.compactCoverBox,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            {renderCoverImage(styles.compactCoverImage, 'compact')}
          </TouchableOpacity>

          <View style={styles.compactInfoCol}>
            <TouchableOpacity
              activeOpacity={titleUrl ? 0.7 : 1}
              disabled={!titleUrl && !selectMode}
              onPress={handlePrimaryPress}
              accessibilityLabel={selectMode ? 'Selecionar obra' : titleUrl ? 'Abrir capítulo atual' : 'Sem link'}
            >
              <Text style={[styles.compactTitle, { color: colors.text }]} numberOfLines={1}>
                {item.title || 'Sem título'}
              </Text>
            </TouchableOpacity>

            <View style={styles.compactPillsRow}>
              {renderSitePill()}
              {renderTypePill()}
              {renderStatusPill()}
              {renderSiteStatusPill()}
              {renderRelationPills()}
            </View>

            <View style={styles.compactActionRow}>
              <View style={styles.compactChapterGroup}>
                <Text style={[styles.compactChapterLabel, { color: colors.text }]}>
                  {`Cap. ${item.chapter || '0'} / ${item.latestChapter || '???'}`}
                </Text>
                {hasNewChapter ? (
                  <TouchableOpacity
                    onPress={() => {
                      if (nextAvailableUrl) onOpenUrl(nextAvailableUrl);
                    }}
                    disabled={!nextAvailableUrl}
                    accessibilityLabel={`Abrir próximo capítulo (${nextChapterToRead})`}
                    style={[styles.compactNewBtn, { backgroundColor: colors.success }]}
                  >
                    <AppIcon name="sparkles" size={12} color="#ffffff" />
                    <Text style={styles.compactNewText}>Cap. {nextChapterToRead}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.compactIcons}>
                <TouchableOpacity
                  onPress={() => onToggleFavorite(item)}
                  accessibilityLabel={item.isFavorite ? 'Remover dos favoritos' : 'Favoritar obra'}
                  style={[
                    styles.compactIconBtn,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                  ]}
                >
                  <AppIcon
                    name={item.isFavorite ? 'star' : 'starOutline'}
                    size={14}
                    color={item.isFavorite ? '#f59e0b' : colors.textMuted}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => onEdit(item)}
                  accessibilityLabel="Editar obra"
                  style={[
                    styles.compactIconBtn,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                  ]}
                >
                  <AppIcon name="pencil" size={14} color={colors.text} />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => onDelete(item)}
                  accessibilityLabel="Excluir obra"
                  style={[
                    styles.compactIconBtn,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.danger },
                  ]}
                >
                  <AppIcon name="trash" size={14} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View testID="reading-card-root" style={[styles.card, ...cardBaseStyle]}>
      <View style={styles.mainRow}>
        {selectMode ? renderCheckbox() : null}

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={handlePrimaryPress}
          accessibilityLabel={selectMode ? 'Selecionar obra' : titleUrl ? 'Abrir capítulo atual' : 'Sem link'}
          style={[
            styles.coverBox,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.border,
            },
          ]}
        >
          {renderCoverImage(styles.coverImage, 'default')}
        </TouchableOpacity>

        <View style={styles.infoCol}>
          <TouchableOpacity
            activeOpacity={titleUrl ? 0.7 : 1}
            disabled={!titleUrl && !selectMode}
            onPress={handlePrimaryPress}
            accessibilityLabel={selectMode ? 'Selecionar obra' : titleUrl ? 'Abrir capítulo atual' : 'Sem link'}
          >
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
              {item.title || 'Sem título'}
            </Text>
          </TouchableOpacity>

          {authorName || remainingGenresText ? (
            <View style={styles.subtitleRow}>
              {authorName ? (
                <TouchableOpacity
                  onPress={() => onFilterBy('author', item.author)}
                  activeOpacity={0.7}
                  accessibilityLabel={`Filtrar por autor: ${authorName}`}
                >
                  <Text style={[styles.subtitle, styles.authorLink, { color: colors.textMuted }]} numberOfLines={1}>
                    {authorName}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {authorName && remainingGenresText ? (
                <Text style={[styles.subtitle, { color: colors.textMuted }]}> • </Text>
              ) : null}
              {remainingGenresText ? (
                <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={1}>
                  {remainingGenresText}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={styles.pillsWrap}>
            {renderSitePill()}
            {renderTypePill()}
            {renderStatusPill()}
            {renderSiteStatusPill()}

            {item.siteRating > 0 ? (
              <View
                style={[
                  styles.pill,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.pillText, { color: colors.textMuted }]}>
                  {`Avaliação do site: ${item.siteRating.toFixed(1).replace(/\.0$/, '')} ★`}
                </Text>
              </View>
            ) : null}

            {item.rating > 0 ? (
              <View
                style={[
                  styles.pill,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.warning },
                ]}
              >
                <Text style={[styles.pillText, { color: colors.warning }]}>★ {item.rating}</Text>
              </View>
            ) : null}

            {visibleGenres.map((genre) => (
              <TouchableOpacity
                key={`genre-${genre}`}
                onPress={() => onFilterBy('genre', genre)}
                accessibilityLabel={`Filtrar por gênero: ${genre}`}
                style={[
                  styles.pill,
                  styles.pillGenre,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.pillText, { color: colors.textMuted }]}>{genre}</Text>
              </TouchableOpacity>
            ))}

            {tags.map((tag) => (
              <TouchableOpacity
                key={`tag-${tag}`}
                onPress={() => onFilterBy('tag', tag)}
                accessibilityLabel={`Filtrar por tag: ${tag}`}
                style={[
                  styles.pill,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.accent },
                ]}
              >
                <Text style={[styles.pillText, { color: colors.accent }]}>#{tag}</Text>
              </TouchableOpacity>
            ))}

            {scheduleLabel ? (
              <TouchableOpacity
                onPress={() =>
                  onFilterBy(releaseToday ? 'today' : 'schedule', String(item.releaseDay || '').trim())
                }
                accessibilityLabel="Filtrar por agenda"
                style={[
                  styles.pill,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: releaseToday ? colors.success : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillText,
                    { color: releaseToday ? colors.success : colors.textMuted },
                  ]}
                >
                  📅 {scheduleLabel}
                </Text>
              </TouchableOpacity>
            ) : null}

            {stalled ? (
              <TouchableOpacity
                onPress={() => onFilterBy('stalled', String(stalledDays))}
                accessibilityLabel="Filtrar por obras paradas"
                style={[
                  styles.pill,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.warning },
                ]}
              >
                <Text style={[styles.pillText, { color: colors.warning }]}>⏳ {stalledDays}d</Text>
              </TouchableOpacity>
            ) : null}

            {relatedReadings.map((rel) => (
              <TouchableOpacity
                key={`rel-${rel.id}`}
                onPress={() => onJumpToRelated(rel.id)}
                accessibilityLabel={`Ir para obra relacionada: ${rel.title}`}
                style={[
                  styles.pill,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.accent },
                ]}
              >
                <Text style={[styles.pillText, { color: colors.accent }]} numberOfLines={1}>
                  📚 {rel.title}
                </Text>
              </TouchableOpacity>
            ))}
            {renderRelationPills()}
          </View>
        </View>
      </View>

      <View style={[styles.actionRow, { borderTopColor: colors.border }]}>
        <View style={styles.chapterCol}>
          <View style={styles.chapterInline}>
            <Text style={[styles.chapterLabel, { color: colors.text }]}>
              {`Cap. ${item.chapter || '0'} / ${item.latestChapter || '???'}`}
            </Text>
          </View>

          {hasNewChapter ? (
            <TouchableOpacity
              onPress={() => {
                if (nextAvailableUrl) onOpenUrl(nextAvailableUrl);
              }}
              disabled={!nextAvailableUrl}
              accessibilityLabel={`Abrir próximo capítulo (${nextChapterToRead})`}
              style={[
                styles.newChapterBtn,
                {
                  backgroundColor: colors.success,
                  borderColor: colors.success,
                },
              ]}
            >
              <AppIcon name="sparkles" size={12} color="#ffffff" />
              <Text style={styles.newChapterText}>
                Próximo Cap. Disponível {nextChapterToRead}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.iconActions}>
          <TouchableOpacity
            onPress={() => onToggleFavorite(item)}
            accessibilityLabel={item.isFavorite ? 'Remover dos favoritos' : 'Favoritar obra'}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <AppIcon
              name={item.isFavorite ? 'star' : 'starOutline'}
              size={14}
              color={item.isFavorite ? '#f59e0b' : colors.textMuted}
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onOpenHistory(item)}
            accessibilityLabel="Ver histórico de leitura"
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <AppIcon name="clock" size={14} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onEdit(item)}
            accessibilityLabel="Editar obra"
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <AppIcon name="pencil" size={14} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onDelete(item)}
            accessibilityLabel="Excluir obra"
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.danger },
            ]}
          >
            <AppIcon name="trash" size={14} color={colors.danger} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },
  cardSelected: {
    borderWidth: 2,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxMark: {
    fontSize: 13,
    fontWeight: '700',
  },
  coverBox: {
    width: 64,
    height: 92,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  coverImage: {
    width: 64,
    height: 92,
  },
  coverLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverFallback: {
    fontSize: 24,
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  subtitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  authorLink: {
    textDecorationLine: 'underline',
  },
  pillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: 180,
  },
  pillGenre: {
    borderStyle: 'dashed',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  actionRow: {
    borderTopWidth: 1,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  chapterCol: {
    alignItems: 'flex-start',
    gap: 6,
    flexShrink: 1,
  },
  chapterInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chapterLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  plusOneBtn: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  plusOneText: {
    fontSize: 12,
    fontWeight: '700',
  },
  newChapterBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  newChapterText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    fontSize: 15,
  },

  // Compact preset
  compactCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
    marginBottom: 8,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactCoverBox: {
    width: 40,
    height: 56,
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  compactCoverImage: {
    width: 40,
    height: 56,
  },
  compactCoverFallback: {
    fontSize: 18,
  },
  compactInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  compactTitle: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
  compactPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  compactActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexWrap: 'wrap',
    marginTop: 2,
  },
  compactChapterGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  compactChapterLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  compactPlusOneBtn: {
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  compactNewBtn: {
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  compactNewText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  compactIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  compactIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactIconText: {
    fontSize: 13,
  },

  // Showcase preset
  showcaseCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 8,
  },
  showcaseCoverBox: {
    width: '100%',
    aspectRatio: 0.76,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  showcaseCoverImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  showcaseStatusBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: '58%',
  },
  showcaseTopRight: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  showcaseFavBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  showcaseFavText: {
    fontSize: 14,
  },
  showcaseBottomLeft: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  showcaseQuickLinkBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.9,
  },
  showcaseNewBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 3,
    maxWidth: '58%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  showcaseNewText: {
    color: '#4ade80',
    fontSize: 10,
    fontWeight: '700',
  },
  showcaseBody: {
    padding: 8,
    gap: 4,
    flex: 1,
  },
  showcaseTitle: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 16,
  },
  showcaseSubtext: {
    fontSize: 11,
    lineHeight: 14,
  },
  showcaseMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  showcaseFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginTop: 'auto',
    paddingTop: 3,
  },
  showcaseChapterLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  coverRecoverBtn: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  coverRecoverBtnShowcase: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 6,
  },
  coverRecoverBtnDefault: {
    paddingHorizontal: 5,
    paddingVertical: 4,
    gap: 2,
    maxWidth: '94%',
  },
  coverRecoverBtnCompact: {
    padding: 5,
  },
  coverRecoverText: {
    fontSize: 12,
    fontWeight: '700',
  },
  coverRecoverTextSmall: {
    fontSize: 9,
    fontWeight: '700',
  },
});

export const ReadingCard = React.memo(ReadingCardComponent);
export default ReadingCard;
