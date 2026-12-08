import React, { useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { READING_STATUSES, READING_TYPES } from '../../config';
import { computeStats, parseTags } from '../../helpers';
import type { Reading, ThemeColors } from '../../types';
import { ModalShell } from './ModalShell';
import { renderStatsFilterRow, renderStatsPieCard } from './StatsModalCharts';
import { styles } from './styles';

export interface StatsModalProps {
  visible: boolean;
  onClose: () => void;
  readings: Reading[];
  colors: ThemeColors;
  isWide?: boolean;
}

export function StatsModal({ visible, onClose, readings, colors, isWide }: StatsModalProps) {
  const { width } = useWindowDimensions();
  const effectiveIsWide = isWide ?? width >= 768;
  const [filterSite, setFilterSite] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterGenre, setFilterGenre] = useState('');
  const [hoveredPieSlice, setHoveredPieSlice] = useState<{
    chart: 'status' | 'type';
    label: string;
    pct: string;
    count: number;
  } | null>(null);
  const genreScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const genreScrollX = useRef(0);
  const genreDragRef = useRef<{ active: boolean; startX: number; scrollLeft: number }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
  });

  const { availableSites, availableTypes, availableGenres } = useMemo(() => {
    const sitesMap = new Map<string, string>();
    const typesSet = new Set<string>();
    const genresMap = new Map<string, string>();

    for (const r of readings) {
      const pub = String(r.publisher || '').trim();
      let siteName = pub;
      if (!siteName && r.url) {
        try {
          siteName = new URL(r.url).hostname.replace(/^www\./i, '');
        } catch {
          siteName = '';
        }
      }
      if (siteName && !sitesMap.has(siteName.toLowerCase())) {
        sitesMap.set(siteName.toLowerCase(), siteName);
      }

      typesSet.add(r.type || 'Mangá');

      for (const g of parseTags(r.genres)) {
        if (!genresMap.has(g.toLowerCase())) {
          genresMap.set(g.toLowerCase(), g);
        }
      }
    }

    return {
      availableSites: Array.from(sitesMap.values()).sort((a, b) => a.localeCompare(b)),
      availableTypes: Array.from(typesSet).sort((a, b) => a.localeCompare(b)),
      availableGenres: Array.from(genresMap.values()).sort((a, b) => a.localeCompare(b)),
    };
  }, [readings]);

  const stats = useMemo(
    () =>
      computeStats(readings, {
        site: filterSite || undefined,
        type: filterType || undefined,
        genre: filterGenre || undefined,
      }),
    [readings, filterSite, filterType, filterGenre]
  );
  const maxDaily = useMemo(
    () => Math.max(1, ...stats.dailyActivity.map((d) => d.count)),
    [stats.dailyActivity]
  );

  const statusEntries = Object.entries(stats.byStatus).sort((a, b) => b[1] - a[1]);
  const typeEntries = Object.entries(stats.byType).sort((a, b) => b[1] - a[1]);
  const genreEntries = Object.entries(stats.byGenre || {}).sort(
    (a, b) => b[1].count - a[1].count || b[1].chapters - a[1].chapters
  );
  const maxGenreCount = useMemo(
    () => Math.max(1, ...genreEntries.map(([, info]) => info.count)),
    [genreEntries]
  );

  const piePalette = useMemo(
    () => [
      colors.accent,
      colors.success,
      colors.warning,
      colors.danger,
      '#8b5cf6',
      '#ec4899',
      '#06b6d4',
      '#f97316',
    ],
    [colors.accent, colors.danger, colors.success, colors.warning]
  );

  const statusPieData = useMemo(
    () =>
      statusEntries.map(([label, value], idx) => ({
        label,
        value,
        color: piePalette[idx % piePalette.length],
      })),
    [piePalette, statusEntries]
  );

  const typePieData = useMemo(
    () =>
      typeEntries.map(([label, value], idx) => ({
        label,
        value,
        color: piePalette[idx % piePalette.length],
      })),
    [piePalette, typeEntries]
  );

  const renderPieCard = (chartKey: 'status' | 'type', title: string, slices: { label: string; value: number; color: string }[]) =>
    renderStatsPieCard(chartKey, title, slices, colors, effectiveIsWide, hoveredPieSlice, setHoveredPieSlice);
  const renderFilterRow = (label: string, options: string[], selectedValue: string, onSelect: (val: string) => void, wrap = false) =>
    renderStatsFilterRow(label, options, selectedValue, onSelect, colors, wrap);

  return (
    <ModalShell visible={visible} onClose={onClose} title="Estatísticas" colors={colors}>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {(availableSites.length > 0 || availableTypes.length > 0 || availableGenres.length > 0) ? (
          <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            {renderFilterRow('Site', availableSites, filterSite, setFilterSite)}
            {renderFilterRow('Tipo', availableTypes, filterType, setFilterType)}
            {renderFilterRow('Gênero', availableGenres, filterGenre, setFilterGenre, true)}
          </View>
        ) : null}

        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.accent }]}>{stats.total}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Obras</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.text }]}>{stats.totalChapters}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Capítulos</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.warning }]}>{stats.favorites}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Favoritos</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.success }]}>{stats.streakDays}d</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Sequência</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.text }]}>{stats.chaptersThisWeek}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Últimos 7d</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.text }]}>{stats.chaptersThisMonth}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Últimos 30d</Text>
          </View>
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Atividade (Últimos 14 dias)
          </Text>
          <View style={styles.barChart}>
            {stats.dailyActivity.map((day) => {
              const heightPct = day.count > 0 ? Math.max(8, Math.round((day.count / maxDaily) * 100)) : 4;
              return (
                <View key={day.date} style={styles.barCol}>
                  <Text style={[styles.barCount, { color: colors.textMuted }]}>
                    {day.count > 0 ? day.count : ''}
                  </Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: `${heightPct}%`,
                          backgroundColor: day.count > 0 ? colors.accent : colors.border,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barLabel, { color: colors.textMuted }]} numberOfLines={1}>
                    {day.label.slice(0, 2)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.pieRow}>
          {renderPieCard('status', 'Por Status', statusPieData)}
          {renderPieCard('type', 'Por Tipo', typePieData)}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Por Gênero</Text>
          {genreEntries.length === 0 ? (
            <Text style={[styles.emptyDayText, { color: colors.textMuted }]}>Sem dados</Text>
          ) : (
            <View
              {...(Platform.OS === 'web'
                ? ({
                    onWheel: (e: any) => {
                      const dy = e?.nativeEvent?.deltaY ?? e?.deltaY ?? 0;
                      const dx = e?.nativeEvent?.deltaX ?? e?.deltaX ?? 0;
                      const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
                      if (delta !== 0 && genreScrollRef.current) {
                        e.preventDefault?.();
                        const nextX = Math.max(0, genreScrollX.current + delta);
                        genreScrollX.current = nextX;
                        genreScrollRef.current.scrollTo({ x: nextX, animated: false });
                      }
                    },
                    onMouseDown: (e: any) => {
                      const clientX = e?.nativeEvent?.clientX ?? e?.clientX ?? 0;
                      genreDragRef.current = {
                        active: true,
                        startX: clientX,
                        scrollLeft: genreScrollX.current,
                      };
                    },
                    onMouseMove: (e: any) => {
                      if (!genreDragRef.current.active || !genreScrollRef.current) return;
                      const clientX = e?.nativeEvent?.clientX ?? e?.clientX ?? 0;
                      const dx = clientX - genreDragRef.current.startX;
                      const nextX = Math.max(0, genreDragRef.current.scrollLeft - dx);
                      genreScrollX.current = nextX;
                      genreScrollRef.current.scrollTo({ x: nextX, animated: false });
                    },
                    onMouseUp: () => {
                      genreDragRef.current.active = false;
                    },
                    onMouseLeave: () => {
                      genreDragRef.current.active = false;
                    },
                  } as Record<string, unknown>)
                : {})}
            >
              <ScrollView
                ref={genreScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={16}
                onScroll={(e: any) => {
                  genreScrollX.current = e.nativeEvent.contentOffset.x;
                }}
                contentContainerStyle={styles.genreBarChart}
              >
                {genreEntries.map(([name, info]) => {
                  const heightPct =
                    info.count > 0 ? Math.max(8, Math.round((info.count / maxGenreCount) * 100)) : 4;
                  return (
                    <View key={name} style={styles.genreBarCol}>
                      <Text style={[styles.barCount, { color: colors.textMuted }]}>
                        {info.count > 0 ? info.count : ''}
                      </Text>
                      <View style={styles.genreBarTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: `${heightPct}%`,
                              backgroundColor: colors.warning,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.barLabel, { color: colors.textMuted }]} numberOfLines={1}>
                        {name}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          )}
        </View>
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// 5. HistoryModal
// ============================================================================

