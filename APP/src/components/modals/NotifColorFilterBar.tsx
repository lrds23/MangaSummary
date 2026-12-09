import React, { useState } from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import type { ThemeColors } from '../../types';
import { AppIcon } from '../AppIcon';
import {
  getNotifFilterTooltip,
  type NotifColorFilterOption,
  type NotifFilterKey,
} from './notificationFilterHelpers';
import { styles } from './styles';

export interface NotifColorFilterBarProps {
  options: NotifColorFilterOption[];
  activeFilters: Set<NotifFilterKey>;
  totalCount: number;
  visibleCount: number;
  onToggleFilter: (key: NotifFilterKey) => void;
  onClearFilters: () => void;
  colors: ThemeColors;
}

export function NotifColorFilterBar({
  options,
  activeFilters,
  totalCount,
  visibleCount,
  onToggleFilter,
  onClearFilters,
  colors,
}: NotifColorFilterBarProps) {
  const [hoveredKey, setHoveredKey] = useState<NotifFilterKey | null>(null);

  if (options.length === 0) return null;

  const hasAnyFilter = activeFilters.size > 0;
  const hovered = hoveredKey ? options.find((f) => f.key === hoveredKey) : null;
  const hintText = hovered
    ? `${hovered.label} (${hovered.count})`
    : hasAnyFilter
      ? `${visibleCount} de ${totalCount}`
      : 'Multi-seleção';

  return (
    <View
      style={[
        styles.notifFilterBar,
        { borderBottomColor: colors.border, backgroundColor: colors.surface },
      ]}
    >
      <View style={styles.notifFilterDotsRow}>
        <Text style={[styles.notifFilterLabel, { color: colors.textMuted }]}>Filtrar:</Text>
        {options.map((option) => {
          const isActive = activeFilters.has(option.key);
          const tooltipText = getNotifFilterTooltip(option, isActive);
          return (
            <TouchableOpacity
              key={option.key}
              onPress={() => onToggleFilter(option.key)}
              onLongPress={() => setHoveredKey(option.key)}
              onPressOut={() => setHoveredKey((prev) => (prev === option.key ? null : prev))}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={tooltipText}
              {...(Platform.OS === 'web'
                ? ({
                    title: tooltipText,
                    'data-tooltip': tooltipText,
                    onMouseEnter: () => setHoveredKey(option.key),
                    onMouseLeave: () =>
                      setHoveredKey((prev) => (prev === option.key ? null : prev)),
                  } as Record<string, unknown>)
                : {})}
              style={[
                styles.notifFilterDotBtn,
                {
                  borderColor: isActive ? option.color : 'transparent',
                  backgroundColor: isActive ? option.color + '22' : 'transparent',
                  opacity: hasAnyFilter && !isActive ? 0.35 : 1,
                  transform: [{ scale: isActive ? 1.12 : hasAnyFilter ? 0.92 : 1 }],
                },
              ]}
            >
              <View style={[styles.notifFilterDot, { backgroundColor: option.color }]} />
            </TouchableOpacity>
          );
        })}
        {hasAnyFilter ? (
          <TouchableOpacity
            onPress={onClearFilters}
            accessibilityRole="button"
            accessibilityLabel="Limpar filtros"
            accessibilityHint="Remove todos os filtros ativos e exibe todas as notificações"
            {...(Platform.OS === 'web'
              ? ({ title: 'Limpar filtros', 'data-tooltip': 'Limpar filtros' } as Record<string, unknown>)
              : {})}
            style={[
              styles.notifClearFiltersBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <AppIcon name="close" size={11} color={colors.textMuted} />
            <Text style={[styles.notifClearFiltersText, { color: colors.textMuted }]}>
              Limpar filtros
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <Text style={[styles.notifFilterHint, { color: colors.textMuted }]} numberOfLines={1}>
        {hintText}
      </Text>
    </View>
  );
}
