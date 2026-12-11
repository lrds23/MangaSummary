import React, { useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { isSiteRuleLocked } from '../../helpers';
import type { SiteRuleSnapshotEntry } from '../../supabase';
import type { ThemeColors } from '../../types';
import { AppIcon } from '../AppIcon';
import { SettingsSiteRuleForm } from './SettingsSiteRuleForm';
import { styles } from './styles';

export interface SettingsSiteRulesTabProps {
  colors: ThemeColors;
  inputStyle: any;
  siteRules: Record<string, SiteRuleSnapshotEntry>;
  onSaveSiteRule?: (rule: SiteRuleSnapshotEntry, previousHost?: string) => Promise<void> | void;
  onUnlockSiteRule?: (host: string) => Promise<void> | void;
  onRemoveSiteRule?: (host: string) => Promise<void> | void;
}

function normalizeHostInput(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .toLowerCase();
}

function isValidHost(host: string): boolean {
  return Boolean(host) && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) && !host.includes('..');
}

function validateRegex(pattern: string): boolean {
  if (!pattern.trim()) return true;
  try {
    new RegExp(pattern, 'i');
    return true;
  } catch {
    return false;
  }
}

export function SettingsSiteRulesTab({
  colors,
  inputStyle,
  siteRules,
  onSaveSiteRule,
  onUnlockSiteRule,
  onRemoveSiteRule,
}: SettingsSiteRulesTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingHost, setEditingHost] = useState<string | null>(null);

  const [host, setHost] = useState('');
  const [template, setTemplate] = useState('');
  const [regex, setRegex] = useState('');
  const [seriesPrefix, setSeriesPrefix] = useState('');
  const [seriesPattern, setSeriesPattern] = useState('');
  const [sampleUrl, setSampleUrl] = useState('');
  const [workType, setWorkType] = useState('');
  const [formError, setFormError] = useState('');

  const allEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.entries(siteRules)
      .filter(([key, rule]) => {
        if (!q) return true;
        return (
          key.toLowerCase().includes(q) ||
          (rule.template || '').toLowerCase().includes(q) ||
          (rule.workType || '').toLowerCase().includes(q) ||
          (rule.sampleUrl || '').toLowerCase().includes(q)
        );
      })
      .sort(([a], [b]) => a.localeCompare(b));
  }, [siteRules, searchQuery]);

  const resetForm = () => {
    setFormOpen(false);
    setEditingHost(null);
    setHost('');
    setTemplate('');
    setRegex('');
    setSeriesPrefix('');
    setSeriesPattern('');
    setSampleUrl('');
    setWorkType('');
    setFormError('');
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (ruleHost: string, rule: SiteRuleSnapshotEntry) => {
    setEditingHost(ruleHost);
    setHost(rule.host || ruleHost);
    setTemplate(rule.template || '');
    setRegex(rule.regex || '');
    setSeriesPrefix(rule.seriesPrefix || '');
    setSeriesPattern(rule.seriesPattern || '');
    setSampleUrl(rule.sampleUrl || '');
    setWorkType(rule.workType || '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async () => {
    const cleanHost = normalizeHostInput(host);
    if (!isValidHost(cleanHost)) {
      setFormError('Informe um domínio válido (ex: mangadex.org).');
      return;
    }
    const cleanTemplate = template.trim();
    const cleanRegex = regex.trim();
    const cleanSeriesPattern = seriesPattern.trim();
    if (!cleanTemplate && !cleanRegex) {
      setFormError('Informe ao menos o template ou a regex do capítulo.');
      return;
    }
    if (!validateRegex(cleanRegex)) {
      setFormError('Regex do capítulo inválida.');
      return;
    }
    if (!validateRegex(cleanSeriesPattern)) {
      setFormError('Regex da série inválida.');
      return;
    }

    const entry: SiteRuleSnapshotEntry = {
      host: cleanHost,
      template: cleanTemplate,
      ...(cleanRegex ? { regex: cleanRegex } : {}),
      ...(seriesPrefix.trim() ? { seriesPrefix: seriesPrefix.trim() } : {}),
      ...(cleanSeriesPattern ? { seriesPattern: cleanSeriesPattern } : {}),
      ...(sampleUrl.trim() ? { sampleUrl: sampleUrl.trim() } : {}),
      ...(workType.trim() ? { workType: workType.trim() } : {}),
      manual: true,
      locked: true,
      updatedAt: Date.now(),
    };

    await onSaveSiteRule?.(entry, editingHost || undefined);
    resetForm();
  };

  const totalCount = Object.keys(siteRules).length;

  return (
    <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 2 }]}>
            Regras de URL ({totalCount})
          </Text>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
            Padrões usados para montar e atualizar links de capítulos. Regras manuais ficam protegidas contra sobrescrita automática.
          </Text>
        </View>
        <TouchableOpacity
          onPress={formOpen ? resetForm : openCreateForm}
          accessibilityLabel={formOpen ? 'Fechar formulário de regra' : 'Nova regra de URL'}
          style={[
            styles.headerActionBtn,
            {
              backgroundColor: formOpen ? colors.surface : colors.accent,
              borderColor: formOpen ? colors.border : colors.accent,
            },
          ]}
        >
          <Text style={[styles.headerActionText, { color: formOpen ? colors.text : colors.accentText }]}>
            {formOpen ? 'Fechar' : '+ Nova regra de URL'}
          </Text>
        </TouchableOpacity>
      </View>

      {formOpen ? (
        <SettingsSiteRuleForm
          colors={colors}
          inputStyle={inputStyle}
          editingHost={editingHost}
          host={host}
          setHost={setHost}
          template={template}
          setTemplate={setTemplate}
          regex={regex}
          setRegex={setRegex}
          seriesPrefix={seriesPrefix}
          setSeriesPrefix={setSeriesPrefix}
          seriesPattern={seriesPattern}
          setSeriesPattern={setSeriesPattern}
          sampleUrl={sampleUrl}
          setSampleUrl={setSampleUrl}
          workType={workType}
          setWorkType={setWorkType}
          formError={formError}
          onSave={() => void handleSave()}
          onCancel={resetForm}
        />
      ) : null}

      <TextInput
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Filtrar por domínio, template ou tipo..."
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        style={[...inputStyle, { marginTop: 6 }]}
      />

      {allEntries.length === 0 ? (
        <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 6 }]}>
          {totalCount === 0
            ? 'Nenhuma regra cadastrada ou aprendida ainda.'
            : 'Nenhuma regra encontrada para este filtro.'}
        </Text>
      ) : (
        <View style={[styles.altTitlesList, { marginTop: 6 }]}>
          {allEntries.map(([ruleHost, rule]) => {
            const locked = isSiteRuleLocked(rule);
            return (
              <View
                key={ruleHost}
                style={[
                  styles.settingsRowItem,
                  {
                    backgroundColor: colors.surface,
                    borderColor: locked ? colors.accent + '66' : colors.border,
                    alignItems: 'flex-start',
                    paddingVertical: 10,
                  },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <Text style={[styles.settingsRowTitle, { color: colors.text }]} numberOfLines={1}>
                      {ruleHost}
                    </Text>
                    {locked ? (
                      <View
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 999,
                          backgroundColor: colors.accent + '22',
                        }}
                      >
                        <Text style={{ color: colors.accent, fontSize: 10, fontWeight: '700' }}>
                          🔒 Manual
                        </Text>
                      </View>
                    ) : null}
                    {rule.workType ? (
                      <View
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 999,
                          backgroundColor: colors.surfaceAlt,
                        }}
                      >
                        <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '600' }}>
                          {rule.workType}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {rule.template ? (
                    <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={1}>
                      Template: {rule.template}
                    </Text>
                  ) : null}
                  {rule.regex ? (
                    <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={1}>
                      Regex: {rule.regex}
                    </Text>
                  ) : null}
                  {rule.seriesPrefix ? (
                    <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={1}>
                      Prefixo série: {rule.seriesPrefix}
                    </Text>
                  ) : null}
                  {rule.seriesPattern ? (
                    <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={1}>
                      Regex série: {rule.seriesPattern}
                    </Text>
                  ) : null}
                  {rule.sampleUrl ? (
                    <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={1}>
                      Exemplo: {rule.sampleUrl}
                    </Text>
                  ) : null}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {locked && onUnlockSiteRule ? (
                    <TouchableOpacity
                      onPress={() => void onUnlockSiteRule(ruleHost)}
                      accessibilityLabel={`Desbloquear regra de ${ruleHost}`}
                      style={[
                        styles.headerActionBtn,
                        { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.headerActionText, { color: colors.text, fontSize: 11 }]}>
                        Desbloquear
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    onPress={() => openEditForm(ruleHost, rule)}
                    accessibilityLabel={`Editar regra de ${ruleHost}`}
                    style={[
                      styles.altTitleRemoveBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <AppIcon name="pencil" size={12} color={colors.text} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void onRemoveSiteRule?.(ruleHost)}
                    accessibilityLabel={`Remover regra de ${ruleHost}`}
                    style={[
                      styles.altTitleRemoveBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <AppIcon name="close" size={12} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
