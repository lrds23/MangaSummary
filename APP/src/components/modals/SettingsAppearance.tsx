import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { LAYOUT_PRESETS, PALETTES } from '../../config';
import type { LayoutPreset, PaletteKey } from '../../types';
import { AppIcon, type AppIconName } from '../AppIcon';
import { styles } from './styles';

export function renderSettingsAppearanceSection(ctx: any) {
  const { colors, layoutPreset, onSelectLayoutPreset, themeMode, onToggleThemeMode, paletteKey, onSelectPalette } = ctx;
  return (
    <>
        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View style={styles.sectionTitleRow}>
            <AppIcon name="grid" size={16} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Layout / Estilo Visual</Text>
          </View>
          <View style={styles.presetList}>
            {LAYOUT_PRESETS.map((preset) => {
              const active = layoutPreset === preset.key;
              const presetIconName: AppIconName =
                preset.key === 'modern'
                  ? 'sparkles'
                  : preset.key === 'compact'
                  ? 'bars3'
                  : 'grid';
              return (
                <TouchableOpacity
                  key={preset.key}
                  onPress={() => onSelectLayoutPreset(preset.key)}
                  accessibilityLabel={`Selecionar layout: ${preset.label}`}
                  style={[
                    styles.presetCard,
                    {
                      backgroundColor: active ? colors.accent + '18' : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <View style={styles.presetIconWrap}>
                    <AppIcon
                      name={presetIconName}
                      size={18}
                      color={active ? colors.accent : colors.textMuted}
                    />
                  </View>
                  <View style={styles.presetTextWrap}>
                    <Text style={[styles.presetTitle, { color: active ? colors.accent : colors.text }]}>
                      {preset.label}
                    </Text>
                    <Text style={[styles.presetDesc, { color: colors.textMuted }]}>
                      {preset.desc}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View style={styles.sectionTitleRow}>
            <AppIcon name="palette" size={16} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Aparência</Text>
          </View>

          <View style={styles.themeToggleRow}>
            <Text style={[styles.labelInline, { color: colors.text }]}>Modo do Tema</Text>
            <TouchableOpacity
              onPress={onToggleThemeMode}
              accessibilityLabel="Alternar tema claro/escuro"
              style={[
                styles.themeBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <AppIcon
                  name={themeMode === 'dark' ? 'moon' : 'sun'}
                  size={15}
                  color={colors.text}
                />
                <Text style={[styles.themeBtnText, { color: colors.text }]}>
                  {themeMode === 'dark' ? 'Escuro' : 'Claro'}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, { color: colors.textMuted, marginTop: 12 }]}>Paleta de Cores</Text>
          <View style={styles.chipsWrap}>
            {(Object.keys(PALETTES) as PaletteKey[]).map((key) => {
              const pal = PALETTES[key];
              const active = paletteKey === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => onSelectPalette(key)}
                  accessibilityLabel={`Selecionar paleta: ${pal.name}`}
                  style={[
                    styles.paletteChip,
                    {
                      backgroundColor: active ? pal.accent + '22' : colors.surface,
                      borderColor: active ? pal.accent : colors.border,
                    },
                  ]}
                >
                  <View style={[styles.swatch, { backgroundColor: pal.accent }]} />
                  <Text style={[styles.chipText, { color: colors.text }]}>{pal.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

    </>
  );
}
