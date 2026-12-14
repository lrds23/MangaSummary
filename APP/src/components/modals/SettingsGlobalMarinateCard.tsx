import React, { useEffect, useState } from 'react';
import { Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { DEFAULT_GLOBAL_MARINATE_RULE } from '../../helpers';
import type { GlobalMarinateRule, ThemeColors } from '../../types';
import { formatDateTime } from './ModalShell';
import { styles } from './styles';

interface Props {
  colors: ThemeColors;
  globalMarinateRule?: GlobalMarinateRule;
  onSaveGlobalMarinateRule?: (rule: GlobalMarinateRule) => Promise<void> | void;
}

export function SettingsGlobalMarinateCard({
  colors,
  globalMarinateRule = DEFAULT_GLOBAL_MARINATE_RULE,
  onSaveGlobalMarinateRule,
}: Props) {
  const [notifEnabled, setNotifEnabled] = useState(globalMarinateRule.notificationsEnabled !== false);
  const [daysInput, setDaysInput] = useState(
    globalMarinateRule.marinateDays > 0 ? String(globalMarinateRule.marinateDays) : ''
  );
  const [minChaptersInput, setMinChaptersInput] = useState(
    globalMarinateRule.marinateMinChapters > 0 ? String(globalMarinateRule.marinateMinChapters) : ''
  );

  useEffect(() => {
    setNotifEnabled(globalMarinateRule.notificationsEnabled !== false);
    setDaysInput(globalMarinateRule.marinateDays > 0 ? String(globalMarinateRule.marinateDays) : '');
    setMinChaptersInput(
      globalMarinateRule.marinateMinChapters > 0 ? String(globalMarinateRule.marinateMinChapters) : ''
    );
  }, [
    globalMarinateRule.notificationsEnabled,
    globalMarinateRule.marinateDays,
    globalMarinateRule.marinateMinChapters,
  ]);

  const buildNextRule = (nextEnabled: boolean): GlobalMarinateRule => {
    const parsedDays = Math.max(0, Math.floor(parseInt(daysInput, 10) || 0));
    const parsedMin = Math.max(0, Math.floor(parseInt(minChaptersInput, 10) || 0));
    const prevDays = Math.max(0, Math.floor(Number(globalMarinateRule.marinateDays) || 0));
    const prevUntil = Math.max(0, Number(globalMarinateRule.marinateUntil) || 0);
    const nextUntil =
      parsedDays <= 0
        ? 0
        : parsedDays === prevDays && prevUntil > Date.now()
          ? prevUntil
          : Date.now() + parsedDays * 86_400_000;
    return {
      notificationsEnabled: nextEnabled,
      marinateDays: parsedDays,
      marinateUntil: nextUntil,
      marinateMinChapters: parsedMin,
    };
  };

  const handleToggleSwitch = (val: boolean) => {
    setNotifEnabled(val);
    void onSaveGlobalMarinateRule?.(buildNextRule(val));
  };

  const handleSaveInputs = () => {
    void onSaveGlobalMarinateRule?.(buildNextRule(notifEnabled));
  };

  const activeHoldDate =
    globalMarinateRule.marinateUntil > Date.now()
      ? formatDateTime(globalMarinateRule.marinateUntil)
      : '';

  return (
    <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 2 }]}>
            Notificações de novos capítulos
          </Text>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
            Regra global (Deixar marinando) aplicada às obras sem regra própria.
          </Text>
        </View>
        <TouchableOpacity
          onPress={handleSaveInputs}
          accessibilityLabel="Salvar regra global de notificações"
          style={[styles.headerActionBtn, { backgroundColor: colors.surface, borderColor: colors.accent }]}
        >
          <Text style={[styles.headerActionText, { color: colors.accent }]}>Salvar</Text>
        </TouchableOpacity>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={[styles.altTitleText, { color: colors.text, flex: 1 }]}>
          Receber notificações de novos capítulos
        </Text>
        <Switch
          value={notifEnabled}
          onValueChange={handleToggleSwitch}
          trackColor={{ false: colors.border, true: colors.accent + '88' }}
          thumbColor={notifEnabled ? colors.accent : colors.textMuted}
          accessibilityLabel="Receber notificações de novos capítulos"
        />
      </View>

      <View style={styles.twoCol}>
        <View style={styles.flex1}>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0, marginBottom: 4 }]}>
            Tempo sem notificar (dias)
          </Text>
          <TextInput
            value={daysInput}
            onChangeText={(v) => setDaysInput(v.replace(/[^0-9]/g, ''))}
            onBlur={handleSaveInputs}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Tempo sem notificar (dias)"
            style={[
              styles.input,
              { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text, paddingVertical: 7 },
            ]}
          />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0, marginBottom: 4 }]}>
            Quantidade mínima de capítulos acumulados para notificar
          </Text>
          <TextInput
            value={minChaptersInput}
            onChangeText={(v) => setMinChaptersInput(v.replace(/[^0-9]/g, ''))}
            onBlur={handleSaveInputs}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Quantidade mínima de capítulos acumulados para notificar"
            style={[
              styles.input,
              { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text, paddingVertical: 7 },
            ]}
          />
        </View>
      </View>

      {activeHoldDate ? (
        <Text style={[styles.helperText, { color: colors.accent, marginTop: 0 }]}>
          Pausado até {activeHoldDate}
        </Text>
      ) : null}
    </View>
  );
}
