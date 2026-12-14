import React from 'react';
import { Platform, Pressable, Text, TouchableOpacity, View } from 'react-native';
import { formatReleaseSchedule } from '../../helpers';
import { AppIcon } from '../AppIcon';
import { CoverProgressOverlay } from './CoverProgressOverlay';
import { styles } from './styles';
import type { ReadingCardViewCtx } from './types';

export function renderListCard(ctx: ReadingCardViewCtx) {
  const {
    item, colors, selectMode, isSelected, onToggleSelect,
    onOpenUrl, onEdit, onDelete, onPlusOne, onToggleFavorite, onOpenHistory, onFilterBy,
    cardBaseStyle, handlePrimaryPress, renderCheckbox, renderCoverImage, renderCoverRecoverButton,
    titleUrl, fallbackChapterUrl, chaptersToRead, nextChapterToRead, nextAvailableUrl, hasNewChapter,
    statusColor, siteStatusColor, siteLabel, scheduleLabel, releaseToday,
    stalled, stalledDays, visibleGenres, remainingGenres, remainingGenresText, tags,
    authorName, renderSitePill, renderTypePill, renderStatusPill, renderSiteStatusPill,
    renderRelationPills, renderChaptersToReadBadge, plusOneBusy, isDesktop, isWide, onOpenCoverRecovery,
    onJumpToRelated, relatedReadings, itemRelations, findRelatedReadingMatch,
    coverHovered, setCoverHovered,
  } = ctx;
  const webHoverProps =
    Platform.OS === 'web'
      ? ({
          onMouseEnter: () => setCoverHovered(true),
          onMouseLeave: () => setCoverHovered(false),
        } as Record<string, unknown>)
      : undefined;
  return (
    <View
      testID="reading-card-root"
      {...({ dataSet: { chaptersToRead: String(chaptersToRead) } } as Record<string, unknown>)}
      {...webHoverProps}
      style={[styles.card, ...cardBaseStyle]}
    >
      <View style={styles.mainRow}>
        {selectMode ? renderCheckbox() : null}

        <View
          style={[
            styles.coverBox,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={handlePrimaryPress}
            onLongPress={() => setCoverHovered((prev: boolean) => !prev)}
            accessibilityLabel={selectMode ? 'Selecionar obra' : titleUrl ? 'Abrir capítulo atual' : 'Sem link'}
            style={({ pressed }) => [
              styles.coverPressLayer,
              { opacity: pressed ? 0.8 : 1 },
            ]}
          >
            {renderCoverImage(styles.coverImage, 'default')}
          </Pressable>
          <CoverProgressOverlay
            item={item}
            colors={colors}
            size={46}
            visible={coverHovered}
            onPress={handlePrimaryPress}
          />
          {renderCoverRecoverButton('default')}
        </View>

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

            {visibleGenres.map((genre: string) => (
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

            {tags.map((tag: string) => (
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

            {relatedReadings.map((rel: any) => (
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
            {renderChaptersToReadBadge()}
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
