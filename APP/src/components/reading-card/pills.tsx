import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '../AppIcon';
import type { RelationEntry, Reading, ThemeColors } from '../../types';
import { styles } from './styles';
import type { FilterKind } from './types';

export function buildCardPills(ctx: {
  item: Reading;
  colors: ThemeColors;
  siteLabel: string;
  statusColor: string;
  siteStatusColor: string;
  itemRelations: RelationEntry[];
  findRelatedReadingMatch: (title: string) => Reading | undefined;
  onFilterBy: (kind: FilterKind, value: string) => void;
  onJumpToRelated: (id: string) => void;
  onOpenUrl: (url: string) => void;
  selected: boolean;
  onToggleSelect: (id: string) => void;
}) {
  const {
    item, colors, siteLabel, statusColor, siteStatusColor,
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

  return {
    renderCheckbox,
    renderSitePill,
    renderTypePill,
    renderStatusPill,
    renderSiteStatusPill,
    renderRelationPills,
  };
}
