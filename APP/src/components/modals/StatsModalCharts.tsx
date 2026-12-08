import React from 'react';
import { Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { ThemeColors } from '../../types';
import { styles } from './styles';

export function renderStatsPieCard(
  chartKey: 'status' | 'type',
  title: string,
  slices: { label: string; value: number; color: string }[],
  colors: ThemeColors,
  effectiveIsWide: boolean,
  hoveredPieSlice: any,
  setHoveredPieSlice: React.Dispatch<React.SetStateAction<any>>,
) {
  const total = slices.reduce((acc, s) => acc + s.value, 0);
    const size = effectiveIsWide ? 170 : 96;
    const cx = size / 2;
    const cy = size / 2;
    const r = effectiveIsWide ? 74 : 42;
    const innerR = effectiveIsWide ? 32 : 18;
    let currentAngle = -Math.PI / 2;
    const activeSlice = hoveredPieSlice?.chart === chartKey ? hoveredPieSlice : null;

    const getSliceProps = (slice: { label: string; value: number }) => {
      const pct = ((slice.value / total) * 100).toFixed(1).replace(/\.0$/, '');
      const payload = {
        chart: chartKey,
        label: slice.label,
        pct,
        count: slice.value,
      };
      const webHoverProps =
        Platform.OS === 'web'
          ? ({
              onMouseEnter: () => setHoveredPieSlice(payload),
            } as Record<string, unknown>)
          : {};
      return {
        onPress: () =>
          setHoveredPieSlice((prev: any) =>
            prev && prev.chart === chartKey && prev.label === slice.label ? null : payload
          ),
        ...webHoverProps,
      };
    };

    const pieWrapWebProps =
      Platform.OS === 'web'
        ? ({
            onMouseLeave: () =>
              setHoveredPieSlice((prev: any) => (prev?.chart === chartKey ? null : prev)),
          } as Record<string, unknown>)
        : {};

    return (
      <View
        style={[
          styles.sectionBox,
          styles.pieCard,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
        {total === 0 ? (
          <Text style={[styles.emptyDayText, { color: colors.textMuted }]}>Sem dados</Text>
        ) : (
          <View style={styles.pieContent} {...pieWrapWebProps}>
            <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
              {slices.length === 1 ? (
                <Circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={slices[0].color}
                  {...getSliceProps(slices[0])}
                />
              ) : (
                slices.map((slice) => {
                  const angle = (slice.value / total) * Math.PI * 2;
                  const startAngle = currentAngle;
                  const endAngle = startAngle + angle;
                  currentAngle = endAngle;
                  const x1 = cx + r * Math.cos(startAngle);
                  const y1 = cy + r * Math.sin(startAngle);
                  const x2 = cx + r * Math.cos(endAngle);
                  const y2 = cy + r * Math.sin(endAngle);
                  const largeArc = angle > Math.PI ? 1 : 0;
                  const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                  return (
                    <Path
                      key={slice.label}
                      d={d}
                      fill={slice.color}
                      {...getSliceProps(slice)}
                    />
                  );
                })
              )}
              <Circle cx={cx} cy={cy} r={innerR} fill={colors.surfaceAlt} />
            </Svg>
            {activeSlice ? (
              <View
                style={[
                  styles.pieTooltip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.pieTooltipText, { color: colors.text }]} numberOfLines={1}>
                  {`${activeSlice.label}: ${activeSlice.pct}% (${activeSlice.count})`}
                </Text>
              </View>
            ) : null}
          </View>
        )}
      </View>
    );
}

export function renderStatsFilterRow(
  label: string,
  options: string[],
  selectedValue: string,
  onSelect: (val: string) => void,
  colors: ThemeColors,
  wrap = false,
) {
    if (options.length === 0) return null;
    const chipsContent = (
      <>
        <TouchableOpacity
          onPress={() => onSelect('')}
          accessibilityLabel={`Filtrar ${label}: Todos`}
          style={[
            styles.chip,
            {
              backgroundColor: selectedValue === '' ? colors.accent : colors.surfaceAlt,
              borderColor: selectedValue === '' ? colors.accent : colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.chipText,
              { color: selectedValue === '' ? colors.accentText : colors.text },
            ]}
          >
            Todos
          </Text>
        </TouchableOpacity>
        {options.map((opt) => {
          const active = selectedValue.toLowerCase() === opt.toLowerCase();
          return (
            <TouchableOpacity
              key={opt}
              onPress={() => onSelect(active ? '' : opt)}
              accessibilityLabel={`Filtrar ${label}: ${opt}`}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.accent : colors.surfaceAlt,
                  borderColor: active ? colors.accent : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: active ? colors.accentText : colors.text },
                ]}
              >
                {opt}
              </Text>
            </TouchableOpacity>
          );
        })}
      </>
    );

    return (
      <View style={styles.statsFilterGroup}>
        <Text style={[styles.statsFilterLabel, { color: colors.textMuted }]}>{label}</Text>
        {wrap ? (
          <View style={[styles.statsFilterChips, styles.statsFilterChipsWrap]}>{chipsContent}</View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.statsFilterChips}
          >
            {chipsContent}
          </ScrollView>
        )}
      </View>
    );
  };
