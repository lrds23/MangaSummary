import React, { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { RELEASE_DAYS } from '../config';
import {
  ensureChapterUrl,
  getDaysSinceUpdate,
  getRelatedReadings,
  isStalledReading,
  normalizeCoverUrl,
  parseChapterNum,
  parseTags,
} from '../helpers';
import type { Reading, ThemeColors } from '../types';

export type FilterKind =
  | 'type'
  | 'status'
  | 'publisher'
  | 'tag'
  | 'genre'
  | 'today'
  | 'stalled'
  | 'schedule';

export interface ReadingCardProps {
  item: Reading;
  colors: ThemeColors;
  allReadings: Reading[];
  selectMode: boolean;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onOpenUrl: (url: string) => void;
  onPlusOne: (item: Reading) => void;
  onToggleFavorite: (item: Reading) => void;
  onOpenHistory: (item: Reading) => void;
  onEdit: (item: Reading) => void;
  onDelete: (item: Reading) => void;
  onFilterBy: (kind: FilterKind, value: string) => void;
  onJumpToRelated: (id: string) => void;
}

/**
 * Renders a reading entry card with cover, metadata pills, subtitle, chapter actions, and quick tools.
 */
export function ReadingCard({
  item,
  colors,
  allReadings,
  selectMode,
  selected,
  onToggleSelect,
  onOpenUrl,
  onPlusOne,
  onToggleFavorite,
  onOpenHistory,
  onEdit,
  onDelete,
  onFilterBy,
  onJumpToRelated,
}: ReadingCardProps) {
  const [coverAttempt, setCoverAttempt] = useState(0);

  useEffect(() => {
    setCoverAttempt(0);
  }, [item.coverUrl]);

  const normalizedCover = normalizeCoverUrl(item.coverUrl);
  const canUsePcProxy =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port === '48723';

  const getCoverSource = () => {
    if (!normalizedCover) return null;
    if (Platform.OS === 'web') {
      if (coverAttempt === 0) return { uri: normalizedCover };
      if (coverAttempt === 1 && canUsePcProxy) {
        return {
          uri: `/img-proxy?url=${encodeURIComponent(normalizedCover)}&ref=${encodeURIComponent(item.url || '')}`,
        };
      }
      return null;
    }
    const baseHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
    };
    if (coverAttempt === 0) {
      return { uri: normalizedCover, headers: baseHeaders };
    }
    if (coverAttempt === 1 && item.url && /^https?:\/\//i.test(item.url)) {
      try {
        return {
          uri: normalizedCover,
          headers: { ...baseHeaders, Referer: `${new URL(item.url).origin}/` },
        };
      } catch {
        return null;
      }
    }
    return null;
  };

  const coverSource = getCoverSource();

  const titleUrl = item.url ? ensureChapterUrl(item.url, item.chapter) : '';
  const tags = parseTags(item.tags);
  const allGenres = parseTags(item.genres);
  const topGenres = allGenres.slice(0, 3);
  const remainingGenres = allGenres.slice(3);

  const releaseDayStr = item.releaseDay !== undefined && item.releaseDay !== null ? String(item.releaseDay).trim() : '';
  const releaseDayInfo = releaseDayStr
    ? RELEASE_DAYS.find((d) => d.value === releaseDayStr)
    : undefined;
  const isReleaseToday = releaseDayStr !== '' && String(new Date().getDay()) === releaseDayStr;

  const stalled = isStalledReading(item);
  const stalledDays = stalled ? getDaysSinceUpdate(item) : 0;
  const relatedReadings = getRelatedReadings(allReadings, item);

  const curChapNum = parseChapterNum(item.chapter);
  const latestChapNum = parseChapterNum(item.latestChapter);
  const hasNewChapter = Boolean(
    item.latestChapter &&
      Number.isFinite(latestChapNum) &&
      (!Number.isFinite(curChapNum) || latestChapNum > curChapNum)
  );
  const nextAvailableUrl =
    item.latestChapterUrl || (item.url ? ensureChapterUrl(item.url, item.latestChapter) : '');

  const subtitleParts = [
    item.author?.trim(),
    remainingGenres.length > 0 ? remainingGenres.join(', ') : '',
  ].filter(Boolean);
  const subtitle = subtitleParts.join(' • ');

  const statusColor =
    item.status === 'Completo'
      ? colors.success
      : item.status === 'Em Pausa'
        ? colors.warning
        : item.status === 'Dropado'
          ? colors.danger
          : colors.accent;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: selected ? colors.accent : colors.border,
        },
        selected && styles.cardSelected,
      ]}
    >
      <View style={styles.mainRow}>
        {selectMode && (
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
          >
            {selected ? (
              <Text style={[styles.checkboxMark, { color: colors.accentText }]}>✓</Text>
            ) : null}
          </TouchableOpacity>
        )}

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => {
            if (selectMode) {
              onToggleSelect(item.id);
            } else if (titleUrl) {
              onOpenUrl(titleUrl);
            }
          }}
          style={[
            styles.coverBox,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.border,
            },
          ]}
        >
          {coverSource ? (
            <Image
              source={coverSource}
              style={styles.coverImage}
              resizeMode="cover"
              onError={() => setCoverAttempt((prev) => prev + 1)}
            />
          ) : (
            <Text style={styles.coverFallback}>📖</Text>
          )}
        </TouchableOpacity>

        <View style={styles.infoCol}>
          <TouchableOpacity
            activeOpacity={titleUrl ? 0.7 : 1}
            disabled={!titleUrl && !selectMode}
            onPress={() => {
              if (selectMode) {
                onToggleSelect(item.id);
              } else if (titleUrl) {
                onOpenUrl(titleUrl);
              }
            }}
          >
            <Text
              style={[
                styles.title,
                { color: titleUrl ? colors.text : colors.text },
              ]}
              numberOfLines={2}
            >
              {item.title || 'Sem título'}
            </Text>
          </TouchableOpacity>

          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}

          <View style={styles.pillsWrap}>
            {item.type ? (
              <TouchableOpacity
                onPress={() => onFilterBy('type', item.type)}
                style={[
                  styles.pill,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.pillText, { color: colors.text }]}>{item.type}</Text>
              </TouchableOpacity>
            ) : null}

            {item.status ? (
              <TouchableOpacity
                onPress={() => onFilterBy('status', item.status)}
                style={[
                  styles.pill,
                  { backgroundColor: colors.surfaceAlt, borderColor: statusColor },
                ]}
              >
                <Text style={[styles.pillText, { color: statusColor }]}>{item.status}</Text>
              </TouchableOpacity>
            ) : null}

            {item.publisher ? (
              <TouchableOpacity
                onPress={() => onFilterBy('publisher', item.publisher)}
                style={[
                  styles.pill,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.pillText, { color: colors.textMuted }]}>{item.publisher}</Text>
              </TouchableOpacity>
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

            {topGenres.map((genre) => (
              <TouchableOpacity
                key={`genre-${genre}`}
                onPress={() => onFilterBy('genre', genre)}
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
                style={[
                  styles.pill,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.accent },
                ]}
              >
                <Text style={[styles.pillText, { color: colors.accent }]}>#{tag}</Text>
              </TouchableOpacity>
            ))}

            {releaseDayInfo ? (
              <TouchableOpacity
                onPress={() =>
                  onFilterBy(isReleaseToday ? 'today' : 'schedule', releaseDayInfo.value)
                }
                style={[
                  styles.pill,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: isReleaseToday ? colors.success : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillText,
                    { color: isReleaseToday ? colors.success : colors.textMuted },
                  ]}
                >
                  📅 {releaseDayInfo.short}
                </Text>
              </TouchableOpacity>
            ) : null}

            {stalled ? (
              <TouchableOpacity
                onPress={() => onFilterBy('stalled', String(stalledDays))}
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
          </View>
        </View>
      </View>

      <View style={[styles.actionRow, { borderTopColor: colors.border }]}>
        <View style={styles.chapterCol}>
          <View style={styles.chapterInline}>
            <Text style={[styles.chapterLabel, { color: colors.text }]}>
              Cap. {item.chapter || '0'}
            </Text>
            <TouchableOpacity
              onPress={() => onPlusOne(item)}
              style={[styles.plusOneBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.plusOneText, { color: colors.accentText }]}>+1</Text>
            </TouchableOpacity>
          </View>

          {hasNewChapter ? (
            <TouchableOpacity
              onPress={() => {
                if (nextAvailableUrl) onOpenUrl(nextAvailableUrl);
              }}
              disabled={!nextAvailableUrl}
              style={[
                styles.newChapterBtn,
                {
                  backgroundColor: colors.success,
                  borderColor: colors.success,
                },
              ]}
            >
              <Text style={styles.newChapterText}>
                🆕 Próximo Cap. Disponível {item.latestChapter}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.iconActions}>
          <TouchableOpacity
            onPress={() => onToggleFavorite(item)}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <Text style={styles.iconText}>{item.isFavorite ? '⭐' : '☆'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onOpenHistory(item)}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <Text style={styles.iconText}>🕒</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onEdit(item)}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <Text style={styles.iconText}>✏️</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onDelete(item)}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.danger },
            ]}
          >
            <Text style={styles.iconText}>🗑️</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    gap: 10,
  },
  cardSelected: {
    borderWidth: 2,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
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
    width: 48,
    height: 68,
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  coverImage: {
    width: 48,
    height: 68,
  },
  coverFallback: {
    fontSize: 22,
  },
  infoCol: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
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
    alignItems: 'flex-start',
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
});

export default ReadingCard;
