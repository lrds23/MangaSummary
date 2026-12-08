import React, { useMemo } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { RELEASE_DAYS, RELEASE_SPECIAL_SCHEDULES } from '../../config';
import { formatReleaseSchedule, parseReleaseSchedule } from '../../helpers';
import type { Reading, ThemeColors } from '../../types';
import { ModalShell, openExternalUrl } from './ModalShell';
import { styles } from './styles';

export interface ScheduleModalProps {
  visible: boolean;
  onClose: () => void;
  readings: Reading[];
  onSelectReading: (reading: Reading) => void;
  colors: ThemeColors;
}

export function ScheduleModal({
  visible,
  onClose,
  readings,
  onSelectReading,
  colors,
}: ScheduleModalProps) {
  const todayValue = String(new Date().getDay());

  const { groupedDays, groupedSpecial } = useMemo(() => {
    const daysMap: Record<string, Reading[]> = {};
    const specialMap: Record<string, Reading[]> = {};
    for (const d of RELEASE_DAYS) daysMap[d.value] = [];
    for (const s of RELEASE_SPECIAL_SCHEDULES) specialMap[s.value] = [];
    for (const r of readings) {
      const { days, special } = parseReleaseSchedule(r.releaseDay);
      for (const d of days) {
        if (daysMap[d]) daysMap[d].push(r);
      }
      if (special && specialMap[special]) {
        specialMap[special].push(r);
      }
    }
    return { groupedDays: daysMap, groupedSpecial: specialMap };
  }, [readings]);

  return (
    <ModalShell visible={visible} onClose={onClose} title="Agenda Semanal" colors={colors}>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {RELEASE_DAYS.map((day) => {
          const isToday = day.value === todayValue;
          const items = groupedDays[day.value] || [];
          return (
            <View
              key={day.value}
              style={[
                styles.daySection,
                {
                  backgroundColor: isToday ? colors.accent + '14' : colors.surfaceAlt,
                  borderColor: isToday ? colors.accent : colors.border,
                },
              ]}
            >
              <View style={styles.dayHeader}>
                <Text
                  style={[
                    styles.dayTitle,
                    { color: isToday ? colors.accent : colors.text },
                  ]}
                >
                  {day.label}
                  {isToday ? ' (Hoje)' : ''}
                </Text>
                <Text style={[styles.dayCount, { color: colors.textMuted }]}>
                  {items.length}
                </Text>
              </View>

              {items.length === 0 ? (
                <Text style={[styles.emptyDayText, { color: colors.textMuted }]}>
                  Sem lançamentos agendados
                </Text>
              ) : (
                items.map((item) => {
                  const schedLabel = formatReleaseSchedule(item.releaseDay);
                  return (
                    <TouchableOpacity
                      key={`${day.value}-${item.id}`}
                      onPress={() => onSelectReading(item)}
                      accessibilityLabel={`Abrir obra: ${item.title}`}
                      style={[
                        styles.scheduleItem,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.scheduleTitle, { color: colors.text }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={[styles.scheduleMeta, { color: colors.textMuted }]}>
                        Cap. {item.chapter || '0'} · {item.status || 'Lendo'}
                        {schedLabel ? ` · ${schedLabel}` : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          );
        })}

        {RELEASE_SPECIAL_SCHEDULES.map((sched: any) => {
          const items = groupedSpecial[sched.value] || [];
          if (items.length === 0) return null;
          return (
            <View
              key={sched.value}
              style={[
                styles.daySection,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.dayHeader}>
                <Text style={[styles.dayTitle, { color: colors.text }]}>
                  {sched.label}
                </Text>
                <Text style={[styles.dayCount, { color: colors.textMuted }]}>
                  {items.length}
                </Text>
              </View>

              {items.map((item) => (
                <TouchableOpacity
                  key={`${sched.value}-${item.id}`}
                  onPress={() => onSelectReading(item)}
                  accessibilityLabel={`Abrir obra: ${item.title}`}
                  style={[
                    styles.scheduleItem,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.scheduleTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={[styles.scheduleMeta, { color: colors.textMuted }]}>
                    Cap. {item.chapter || '0'} · {item.status || 'Lendo'} · {formatReleaseSchedule(item.releaseDay)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          );
        })}
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// 4. StatsModal
// ============================================================================

