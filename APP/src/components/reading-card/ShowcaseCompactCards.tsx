import React from 'react';
import { Platform, Pressable, Text, TouchableOpacity, View } from 'react-native';
import { formatReleaseSchedule } from '../../helpers';
import { AppIcon } from '../AppIcon';
import { CoverProgressOverlay } from './CoverProgressOverlay';
import { getStatusPillColors } from './pills';
import { styles } from './styles';
import type { ReadingCardViewCtx } from './types';

export function renderShowcaseCard(ctx: ReadingCardViewCtx) {
  const {
    item, colors, layoutPreset, selectMode, isSelected, onToggleSelect,
    onOpenUrl, onEdit, onDelete, onToggleFavorite, onOpenHistory, onFilterBy,
    colMaxWidthStyle, cardBaseStyle, handlePrimaryPress, renderCheckbox, renderCoverImage, renderCoverRecoverButton,
    titleUrl, fallbackChapterUrl, chaptersToRead, nextChapterToRead, nextAvailableUrl, hasNewChapter,
    statusColor, siteStatusColor, siteLabel, scheduleLabel, releaseToday,
    stalled, stalledDays, visibleGenres, remainingGenres, remainingGenresText, tags,
    authorName, renderSitePill, renderTypePill, renderStatusPill, renderSiteStatusPill,
    renderRelationPills, renderChaptersToReadBadge, plusOneBusy, isDesktop, coverHovered, setCoverHovered,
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
        style={[styles.showcaseCard, colMaxWidthStyle, ...cardBaseStyle]}
      >
        <View style={[styles.showcaseCoverBox, { backgroundColor: colors.surfaceAlt }]}>
          <Pressable
            onPress={handlePrimaryPress}
            onLongPress={() => setCoverHovered((prev: boolean) => !prev)}
            accessibilityLabel={selectMode ? 'Selecionar obra' : titleUrl ? 'Abrir capítulo atual' : 'Sem link'}
            style={({ pressed }) => [
              styles.coverPressLayer,
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            {renderCoverImage(styles.showcaseCoverImage, 'showcase')}
          </Pressable>
          <CoverProgressOverlay
            item={item}
            colors={colors}
            size={46}
            visible={coverHovered}
            onPress={handlePrimaryPress}
          />
          {renderCoverRecoverButton('showcase')}

          {item.status ? (() => {
            const pillScheme = getStatusPillColors(statusColor, colors.surface);
            return (
              <TouchableOpacity
                onPress={() => onFilterBy('status', item.status)}
                accessibilityLabel={`Filtrar por status: ${item.status}`}
                style={[
                  styles.showcaseStatusBadge,
                  { backgroundColor: pillScheme.backgroundColor, borderColor: pillScheme.borderColor },
                ]}
              >
                <Text style={[styles.pillText, { color: pillScheme.textColor }]} numberOfLines={1}>
                  {item.status}
                </Text>
              </TouchableOpacity>
            );
          })() : null}

          <View pointerEvents="box-none" style={styles.showcaseTopRight}>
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
            <View pointerEvents="box-none" style={styles.showcaseBottomLeft}>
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
        </View>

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
            {renderRelationPills()}
          </View>

          <View style={styles.showcaseFooter}>
            <View style={styles.chapterInline}>
              <Text style={[styles.showcaseChapterLabel, { color: colors.text }]}>
                {`Cap. ${item.chapter || '0'} / ${item.latestChapter || '???'}`}
              </Text>
              {renderChaptersToReadBadge()}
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

export function renderCompactCard(ctx: ReadingCardViewCtx) {
  const {
    item, colors, selectMode, isSelected, onToggleSelect,
    onOpenUrl, onEdit, onDelete, onToggleFavorite, onOpenHistory, onFilterBy,
    cardBaseStyle, handlePrimaryPress, renderCheckbox, renderCoverImage, renderCoverRecoverButton,
    titleUrl, fallbackChapterUrl, chaptersToRead, nextChapterToRead, nextAvailableUrl, hasNewChapter,
    statusColor, siteStatusColor, siteLabel, scheduleLabel, releaseToday,
    stalled, stalledDays, visibleGenres, remainingGenres, remainingGenresText, tags,
    authorName, renderSitePill, renderTypePill, renderStatusPill, renderSiteStatusPill,
    renderRelationPills, renderChaptersToReadBadge, plusOneBusy, isDesktop, coverHovered, setCoverHovered,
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
        style={[styles.compactCard, ...cardBaseStyle]}
      >
        <View style={styles.compactRow}>
          {selectMode ? renderCheckbox() : null}

          <View
            style={[
              styles.compactCoverBox,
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
              {renderCoverImage(styles.compactCoverImage, 'compact')}
            </Pressable>
            <CoverProgressOverlay
              item={item}
              colors={colors}
              size={30}
              visible={coverHovered}
              onPress={handlePrimaryPress}
            />
            {renderCoverRecoverButton('compact')}
          </View>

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
                {renderChaptersToReadBadge()}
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
