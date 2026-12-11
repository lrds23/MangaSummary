import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { READING_TYPES } from '../../config';
import type { ThemeColors } from '../../types';
import { styles } from './styles';

export interface SettingsSiteRuleFormProps {
  colors: ThemeColors;
  inputStyle: any;
  editingHost: string | null;
  host: string;
  setHost: (v: string) => void;
  template: string;
  setTemplate: (v: string) => void;
  regex: string;
  setRegex: (v: string) => void;
  seriesPrefix: string;
  setSeriesPrefix: (v: string) => void;
  seriesPattern: string;
  setSeriesPattern: (v: string) => void;
  sampleUrl: string;
  setSampleUrl: (v: string) => void;
  workType: string;
  setWorkType: (v: string) => void;
  formError: string;
  onSave: () => void;
  onCancel: () => void;
}

export function SettingsSiteRuleForm({
  colors,
  inputStyle,
  editingHost,
  host,
  setHost,
  template,
  setTemplate,
  regex,
  setRegex,
  seriesPrefix,
  setSeriesPrefix,
  seriesPattern,
  setSeriesPattern,
  sampleUrl,
  setSampleUrl,
  workType,
  setWorkType,
  formError,
  onSave,
  onCancel,
}: SettingsSiteRuleFormProps) {
  return (
    <View
      style={{
        marginTop: 8,
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        gap: 4,
      }}
    >
      <Text style={[styles.sectionTitle, { color: colors.text, fontSize: 13 }]}>
        {editingHost ? `Editar regra: ${editingHost}` : 'Nova regra de URL'}
      </Text>

      <Text style={[styles.label, { color: colors.textMuted }]}>Domínio (host) *</Text>
      <TextInput
        value={host}
        onChangeText={setHost}
        placeholder="Ex: mangadex.org"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        style={inputStyle}
      />

      <Text style={[styles.label, { color: colors.textMuted }]}>Template do capítulo</Text>
      <TextInput
        value={template}
        onChangeText={setTemplate}
        placeholder="Ex: chapter/{chapter} ou ?chapter={chapter}"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        style={inputStyle}
      />

      <Text style={[styles.label, { color: colors.textMuted }]}>Regex do capítulo (opcional)</Text>
      <TextInput
        value={regex}
        onChangeText={setRegex}
        placeholder="Ex: (chapter\/)(\d+(?:[.,]\d+)?)"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        style={inputStyle}
      />

      <Text style={[styles.label, { color: colors.textMuted }]}>Prefixo da série (opcional)</Text>
      <TextInput
        value={seriesPrefix}
        onChangeText={setSeriesPrefix}
        placeholder="Ex: /manga/ ou https://site.com/series/"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        style={inputStyle}
      />

      <Text style={[styles.label, { color: colors.textMuted }]}>Regex da série (opcional)</Text>
      <TextInput
        value={seriesPattern}
        onChangeText={setSeriesPattern}
        placeholder="Ex: ^https?://[^/]+/manga/([^/]+)"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        style={inputStyle}
      />

      <Text style={[styles.label, { color: colors.textMuted }]}>URL de exemplo (opcional)</Text>
      <TextInput
        value={sampleUrl}
        onChangeText={setSampleUrl}
        placeholder="https://site.com/manga/obra/chapter-10"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        keyboardType="url"
        style={inputStyle}
      />

      <Text style={[styles.label, { color: colors.textMuted }]}>Tipo de obra padrão (opcional)</Text>
      <View style={[styles.chipsWrap, { marginBottom: 4 }]}>
        {READING_TYPES.map((t) => {
          const active = workType === t;
          return (
            <TouchableOpacity
              key={t}
              onPress={() => setWorkType(active ? '' : t)}
              accessibilityLabel={`Selecionar tipo ${t}`}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.accent : colors.surfaceAlt,
                  borderColor: active ? colors.accent : colors.border,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? colors.accentText : colors.text }]}>
                {t}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {formError ? (
        <Text style={[styles.helperText, { color: colors.danger, marginTop: 4 }]}>{formError}</Text>
      ) : null}

      <View style={[styles.syncBtnsRow, { marginTop: 8 }]}>
        <TouchableOpacity
          onPress={onSave}
          accessibilityLabel="Salvar regra de URL"
          style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
        >
          <Text style={[styles.btnText, { color: colors.accentText, fontSize: 13 }]}>
            Salvar regra (🔒 Manual)
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onCancel}
          accessibilityLabel="Cancelar edição de regra"
          style={[styles.secondaryBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
        >
          <Text style={[styles.btnText, { color: colors.text, fontSize: 13 }]}>Cancelar</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
