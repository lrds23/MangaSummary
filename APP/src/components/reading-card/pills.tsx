import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '../AppIcon';
import type { RelationEntry, Reading, ThemeColors } from '../../types';
import { styles } from './styles';
import type { FilterKind } from './types';

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixHex(baseHex: string, mixHexColor: string, weight: number): string {
  const a = parseHexRgb(baseHex);
  const b = parseHexRgb(mixHexColor);
  if (!a || !b) return baseHex;
  const w = Math.max(0, Math.min(1, weight));
  const r = Math.round(a[0] * (1 - w) + b[0] * w);
  const g = Math.round(a[1] * (1 - w) + b[1] * w);
  const bl = Math.round(a[2] * (1 - w) + b[2] * w);
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function getStatusPillColors(accentColor: string, baseSurfaceColor: string) {
  const surf = parseHexRgb(baseSurfaceColor);
  const isLight = surf ? (0.299 * surf[0] + 0.587 * surf[1] + 0.114 * surf[2]) / 255 > 0.55 : false;
  return {
    borderColor: accentColor,
    backgroundColor: mixHex(baseSurfaceColor, accentColor, isLight ? 0.12 : 0.18),
    textColor: isLight ? mixHex(accentColor, '#0f172a', 0.32) : accentColor,
  };
}

export function buildCardPills(ctx: {
  item: Reading;
  colors: ThemeColors;
  siteLabel: string;
  statusColor: string;
  siteStatusColor: string;
  chaptersToRead: number;
  itemRelations: RelationEntry[];
  findRelatedReadingMatch: (title: string) => Reading | undefined;
  onFilterBy: (kind: FilterKind, value: string) => void;
  onJumpToRelated: (id: string) => void;
  onOpenUrl: (url: string) => void;
  selected: boolean;
  onToggleSelect: (id: string) => void;
}) {
  const {
    item, colors, siteLabel, statusColor, siteStatusColor, chaptersToRead,
    itemRelations, findRelatedReadingMatch, onFilterBy, onJumpToRelated, onOpenUrl, selected, onToggleSelect,
  } = ctx;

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

  const renderStatusPill = () => {
    if (!item.status) return null;
    const scheme = getStatusPillColors(statusColor, colors.surfaceAlt);
    return (
      <TouchableOpacity
        onPress={() => onFilterBy('status', item.status)}
        accessibilityLabel={`Filtrar por status: ${item.status}`}
        style={[
          styles.pill,
          { backgroundColor: scheme.backgroundColor, borderColor: scheme.borderColor },
        ]}
      >
        <Text style={[styles.pillText, { color: scheme.textColor }]}>{item.status}</Text>
      </TouchableOpacity>
    );
  };

  const renderSiteStatusPill = () => {
    if (!item.siteStatus) return null;
    const scheme = getStatusPillColors(siteStatusColor, colors.surfaceAlt);
    return (
      <TouchableOpacity
        onPress={() => onFilterBy('siteStatus', item.siteStatus)}
        accessibilityLabel={`Filtrar por status no site: ${item.siteStatus}`}
        style={[
          styles.pill,
          { backgroundColor: scheme.backgroundColor, borderColor: scheme.borderColor },
        ]}
      >
        <Text style={[styles.pillText, { color: scheme.textColor }]} numberOfLines={1}>
          {item.siteStatus}
        </Text>
      </TouchableOpacity>
    );
  };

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

  const renderChaptersToReadBadge = () => {
    if (!(chaptersToRead > 0)) return null;
    const count = Number.isInteger(chaptersToRead) ? chaptersToRead : Number(chaptersToRead.toFixed(1));
    const label = count === 1 ? '+1 cap' : `+${count} novos`;
    return (
      <View
        style={[
          styles.pill,
          {
            backgroundColor: colors.success + '22',
            borderColor: colors.success,
          },
        ]}
      >
        <Text style={[styles.pillText, { color: colors.success }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    );
  };

  return {
    renderCheckbox,
    renderSitePill,
    renderTypePill,
    renderStatusPill,
    renderSiteStatusPill,
    renderRelationPills,
    renderChaptersToReadBadge,
  };
}
