import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { parseChapterNum } from '../../helpers';
import type { Reading, ThemeColors } from '../../types';

export interface CoverProgressOverlayProps {
  item: Reading;
  colors: ThemeColors;
  size?: number;
  visible: boolean;
  onPress?: () => void;
}

const FEMININE_TYPES = new Set([
  'hq', 'webtoon', 'novel', 'light novel', 'visual novel', 'revista', 'série', 'serie', 'obra',
]);

const MASCULINE_TYPES = new Set([
  'mangá', 'manga', 'manhua', 'manhwa', 'quadrinho', 'doujinshi', 'one-shot', 'oneshot', 'livro',
]);

export function getCoverProgressState(item: Reading, accentColor: string) {
  const cur = parseChapterNum(item.chapter);
  const total = parseChapterNum(item.latestChapter);

  if (!Number.isFinite(total) || total <= 0) {
    return {
      centerText: '?',
      fillColor: '#64748b',
      pct: 100,
      tooltip: 'Total de capítulos não cadastrado',
    };
  }

  if (Number.isFinite(cur) && cur > total) {
    return {
      centerText: '!',
      fillColor: '#ef4444',
      pct: 100,
      tooltip: 'valor total de capítulos ou total incorreto',
    };
  }

  const safeCur = Number.isFinite(cur) ? Math.max(0, cur) : 0;
  const pct = Math.max(0, Math.min(100, Math.round((safeCur / total) * 100)));
  const rawType = String(item.type || '').trim();
  const displayType = rawType || 'obra';
  const normalizedType = displayType.toLowerCase();

  let agreement = `da(o) ${displayType} lida(o)`;
  if (FEMININE_TYPES.has(normalizedType)) {
    agreement = `da ${displayType} lida`;
  } else if (MASCULINE_TYPES.has(normalizedType)) {
    agreement = `do ${displayType} lido`;
  }

  return {
    centerText: `${pct}%`,
    fillColor: accentColor,
    pct,
    tooltip: `${pct}% ${agreement}`,
  };
}

export function CoverProgressOverlay({
  item,
  colors,
  size = 46,
  visible,
  onPress,
}: CoverProgressOverlayProps) {
  if (!visible) return null;

  const { centerText, fillColor, pct, tooltip } = getCoverProgressState(item, colors.accent);
  const isCompact = size <= 34;
  const strokeWidth = Math.max(4, Math.round(size * 0.14));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);
  const half = size / 2;

  const webTitleProp =
    Platform.OS === 'web' ? ({ title: tooltip } as Record<string, unknown>) : undefined;

  const backdropStyle =
    Platform.OS === 'web'
      ? ({
          backgroundColor: 'rgba(10, 14, 24, 0.52)',
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
        } as Record<string, unknown>)
      : { backgroundColor: 'rgba(10, 14, 24, 0.62)' };

  return (
    <View
      testID="cover-progress-overlay"
      pointerEvents="box-none"
      style={styles.overlay}
    >
      <View pointerEvents="none" style={[styles.backdrop, backdropStyle]} />

      <Pressable
        pointerEvents="auto"
        onPress={onPress}
        accessibilityLabel={tooltip}
        {...webTitleProp}
        style={[styles.chartWrap, { width: size, height: size }]}
      >
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <G rotation="-90" origin={`${half}, ${half}`}>
            <Circle
              cx={half} cy={half} r={radius}
              stroke="rgba(255, 255, 255, 0.2)" strokeWidth={strokeWidth}
              fill="rgba(10, 14, 24, 0.45)"
            />
            <Circle
              cx={half} cy={half} r={radius}
              stroke={fillColor} strokeWidth={strokeWidth}
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={dashOffset}
              strokeLinecap={pct > 0 ? 'round' : 'butt'}
              fill="none"
            />
          </G>
        </Svg>
        <View pointerEvents="none" style={styles.centerTextWrap}>
          <Text style={[styles.centerText, { fontSize: isCompact ? 9 : 11 }]} numberOfLines={1}>
            {centerText}
          </Text>
        </View>
      </Pressable>

      <View pointerEvents="none" style={[styles.tooltipPill, isCompact && styles.tooltipPillCompact]}>
        <Text
          style={[styles.tooltipText, isCompact && styles.tooltipTextCompact]}
          numberOfLines={isCompact ? 2 : 3}
        >
          {tooltip}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
    gap: 4,
    zIndex: 2,
  },
  backdrop: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    zIndex: 0,
  },
  chartWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  centerTextWrap: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: {
    color: '#ffffff',
    fontWeight: '800',
    textAlign: 'center',
  },
  tooltipPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    maxWidth: '96%',
    zIndex: 1,
  },
  tooltipPillCompact: {
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 4,
  },
  tooltipText: {
    color: '#f8fafc',
    fontSize: 9.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 12,
  },
  tooltipTextCompact: {
    fontSize: 7.5,
    lineHeight: 9,
  },
});
