import React from 'react';
import { ActivityIndicator, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '../AppIcon';
import type { AutoBackupEntry } from '../../helpers';
import type { Reading } from '../../types';
import { formatDateTime } from './ModalShell';
import { SettingsGlobalMarinateCard } from './SettingsGlobalMarinateCard';
import { PROVIDER_LABELS } from '../../cloudSync';
import { styles } from './styles';

export function renderSettingsRulesImportSection(ctx: any) {
  const {
    colors, autoBackups, onRefreshBackups, onCreateBackup, onRestoreBackup, setSavedMsg,
    duplicateGroups, setDuplicateGroups, dupChecked, setDupChecked,
    mergingDupIdx, setMergingDupIdx, onFindDuplicates, onMergeDuplicateGroup,
    globalMarinateRule, onSaveGlobalMarinateRule,
    cloudConfig, logsText, refreshLogs, clearAppLogs, setLogsText, Share, getAppLogsText,
  } = ctx;
  return (
    <>
        <SettingsGlobalMarinateCard
          colors={colors}
          globalMarinateRule={globalMarinateRule}
          onSaveGlobalMarinateRule={onSaveGlobalMarinateRule}
        />
        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Backups automáticos ({autoBackups.length}/5)
            </Text>
            <TouchableOpacity
              onPress={() => void onCreateBackup?.()}
              accessibilityLabel="Criar backup"
              style={[
                styles.headerActionBtn,
                { backgroundColor: colors.surface, borderColor: colors.accent },
              ]}
            >
              <Text style={[styles.headerActionText, { color: colors.accent }]}>
                Criar backup
              </Text>
            </TouchableOpacity>
          </View>
          {autoBackups.length === 0 ? (
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
              Nenhum backup salvo neste dispositivo.
            </Text>
          ) : (
            <View style={styles.altTitlesList}>
              {autoBackups.map((bkp: AutoBackupEntry) => (
                <View
                  key={bkp.id}
                  style={[
                    styles.settingsRowItem,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.settingsRowTitle, { color: colors.text }]} numberOfLines={1}>
                      {bkp.reason} · {bkp.count} obra(s)
                    </Text>
                    <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 1 }]}>
                      {formatDateTime(bkp.createdAt)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => void onRestoreBackup?.(bkp)}
                    accessibilityLabel={`Restaurar backup ${formatDateTime(bkp.createdAt)}`}
                    style={[
                      styles.headerActionBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.headerActionText, { color: colors.accent }]}>
                      Restaurar
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Mesclar duplicatas
            </Text>
            <TouchableOpacity
              onPress={() => {
                const groups = onFindDuplicates ? onFindDuplicates() : [];
                setDuplicateGroups(groups);
                setDupChecked(true);
              }}
              accessibilityLabel="Buscar obras parecidas"
              style={[
                styles.headerActionBtn,
                { backgroundColor: colors.surface, borderColor: colors.accent },
              ]}
            >
              <Text style={[styles.headerActionText, { color: colors.accent }]}>
                Buscar obras parecidas
              </Text>
            </TouchableOpacity>
          </View>
          {dupChecked && duplicateGroups.length === 0 ? (
            <Text style={[styles.helperText, { color: colors.success, marginTop: 0 }]}>
              Nenhuma duplicata encontrada na sua biblioteca.
            </Text>
          ) : null}
          {duplicateGroups.length > 0 ? (
            <View style={styles.altTitlesList}>
              {duplicateGroups.map((group: Reading[], idx: number) => (
                <View
                  key={group.map((g: Reading) => g.id).join('-')}
                  style={[
                    styles.dupGroupCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    {group.map((g: Reading) => (
                      <Text
                        key={g.id}
                        style={[styles.settingsRowTitle, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        • {g.title} (Cap. {g.chapter || '0'}
                        {g.publisher ? ` · ${g.publisher}` : ''})
                      </Text>
                    ))}
                  </View>
                  <TouchableOpacity
                    disabled={mergingDupIdx === idx}
                    onPress={async () => {
                      if (!onMergeDuplicateGroup || mergingDupIdx === idx) return;
                      setMergingDupIdx(idx);
                      try {
                        await onMergeDuplicateGroup(group);
                        setDuplicateGroups((prev: any) => prev.filter((_: any, i: number) => i !== idx));
                      } finally {
                        setMergingDupIdx(null);
                      }
                    }}
                    accessibilityLabel="Mesclar grupo duplicado"
                    style={[
                      styles.headerActionBtn,
                      {
                        backgroundColor: colors.accent,
                        borderColor: colors.accent,
                        opacity: mergingDupIdx === idx ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.headerActionText, { color: colors.accentText }]}>
                      Mesclar
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
              Logs de Diagnóstico
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <TouchableOpacity
                accessibilityLabel="Copiar logs"
                onPress={async () => {
                  const text = logsText || getAppLogsText();
                  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                    try {
                      await navigator.clipboard.writeText(text);
                      setSavedMsg('Logs copiados para a área de transferência.');
                      return;
                    } catch {
                      // fallback below
                    }
                  }
                  await Share.share({ message: text });
                }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  borderWidth: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderColor: colors.accent,
                  backgroundColor: colors.surface,
                }}
              >
                <AppIcon name="clipboard" size={15} color={colors.accent} />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityLabel="Atualizar logs"
                onPress={() => void refreshLogs()}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  borderWidth: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                }}
              >
                <AppIcon name="refresh" size={15} color={colors.text} />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityLabel="Limpar logs"
                onPress={async () => {
                  await clearAppLogs();
                  setLogsText(getAppLogsText());
                }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  borderWidth: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                }}
              >
                <AppIcon name="trash" size={15} color={colors.danger} />
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView
            style={{
              maxHeight: 180,
              marginTop: 8,
              backgroundColor: colors.surface,
              borderRadius: 6,
              padding: 8,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Text selectable style={{ color: colors.textMuted, fontSize: 11, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>
              {logsText || 'Nenhum log registrado ainda.'}
            </Text>
          </ScrollView>
        </View>
    </>
  );
}
