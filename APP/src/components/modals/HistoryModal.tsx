import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { normalizeText } from '../../helpers';
import type { Reading, ThemeColors } from '../../types';
import { formatDateTime, ModalShell, openExternalUrl } from './ModalShell';
import { styles } from './styles';

export interface HistoryModalProps {
  visible: boolean;
  onClose: () => void;
  readings: Reading[];
  initialQuery?: string;
  onOpenUrl?: (url: string) => void;
  colors: ThemeColors;
}

export function HistoryModal({
  visible,
  onClose,
  readings,
  initialQuery = '',
  onOpenUrl,
  colors,
}: HistoryModalProps) {
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    if (visible) {
      setQuery(initialQuery || '');
    }
  }, [visible, initialQuery]);

  const entries = useMemo(() => {
    const all: Array<{
      key: string;
      readingTitle: string;
      chapter: string;
      url: string;
      readAt: number;
    }> = [];

    for (const r of readings) {
      const hist = Array.isArray(r.history) ? r.history : [];
      hist.forEach((h, idx) => {
        all.push({
          key: `${r.id}_${h.readAt}_${h.chapter}_${idx}`,
          readingTitle: r.title || 'Sem título',
          chapter: String(h.chapter || ''),
          url: h.url || r.url || '',
          readAt: Number(h.readAt) || 0,
        });
      });
    }

    all.sort((a, b) => b.readAt - a.readAt);

    const normQ = normalizeText(query);
    if (!normQ) return all;
    return all.filter(
      (item) =>
        normalizeText(item.readingTitle).includes(normQ) ||
        normalizeText(item.chapter).includes(normQ)
    );
  }, [readings, query]);

  return (
    <ModalShell visible={visible} onClose={onClose} title="Histórico de Leitura" colors={colors}>
      <View style={styles.searchWrap}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar por título ou capítulo..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
        />
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {entries.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Nenhum registro de histórico encontrado.
            </Text>
          </View>
        ) : (
          entries.map((entry) => (
            <View
              key={entry.key}
              style={[
                styles.card,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <View style={styles.notifContent}>
                <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                  {entry.readingTitle}
                </Text>
                <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                  Capítulo {entry.chapter}
                  {entry.readAt ? ` · ${formatDateTime(entry.readAt)}` : ''}
                </Text>
              </View>
              {entry.url ? (
                <TouchableOpacity
                  onPress={() => openExternalUrl(entry.url, onOpenUrl)}
                  accessibilityLabel={`Abrir ${entry.readingTitle} capítulo ${entry.chapter}`}
                  style={[styles.linkBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={[styles.linkBtnText, { color: colors.accentText }]}>Abrir</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// 6. SettingsModal
// ============================================================================

