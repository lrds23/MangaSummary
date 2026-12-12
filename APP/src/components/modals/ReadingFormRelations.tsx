import React from 'react';
import { ActivityIndicator, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { Reading, RelationEntry, ThemeColors } from '../../types';
import { AppIcon } from '../AppIcon';
import { styles } from './styles';

export function renderFormRelations(ctx: any) {
  const {
    colors, inputStyle, relations, handleRemoveRelation, newRelType, setNewRelType,
    newRelTitle, setNewRelTitle, newRelUrl, setNewRelUrl,
    handleAddRelation, allReadings, relatedIds, toggleRelatedId,
    relatedQuery, setRelatedQuery, availableRelated,
    notificationsEnabled, setNotificationsEnabled, marinateDays, setMarinateDays,
    marinateUntil, marinateMinChapters, setMarinateMinChapters,
  } = ctx;
  const activeHoldDate =
    marinateUntil > Date.now() ? new Date(marinateUntil).toLocaleDateString('pt-BR') : '';
  return (
    <>
        <Text style={[styles.label, { color: colors.textMuted }]}>
          Sequências e Prequels ({relations.length})
        </Text>
        <View
          style={[
            styles.altTitlesBox,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
        >
          {relations.length > 0 ? (
            <View style={styles.altTitlesList}>
              {relations.map((rel: RelationEntry, idx: number) => (
                <View
                  key={`${rel.relation_type}-${rel.title}-${idx}`}
                  style={[
                    styles.relationItemRow,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.altTitleMetaRow}>
                      <View
                        style={[
                          styles.altTitleBadge,
                          {
                            backgroundColor:
                              rel.relation_type === 'sequel' ? '#38bdf822' : '#a855f722',
                            borderColor:
                              rel.relation_type === 'sequel' ? '#38bdf8' : '#a855f7',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.altTitleBadgeText,
                            {
                              color:
                                rel.relation_type === 'sequel' ? '#38bdf8' : '#a855f7',
                            },
                          ]}
                        >
                          {rel.relation_type === 'sequel' ? '⏭ Sequência' : '⏮ Prequel'}
                        </Text>
                      </View>
                      {rel.source ? (
                        <View
                          style={[
                            styles.altTitleBadge,
                            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                          ]}
                        >
                          <Text style={[styles.altTitleBadgeText, { color: colors.textMuted }]}>
                            {rel.source}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.altTitleText, { color: colors.text }]} numberOfLines={2}>
                      {rel.title}
                    </Text>
                    {rel.url ? (
                      <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={1}>
                        {rel.url}
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    onPress={() => handleRemoveRelation(idx)}
                    accessibilityLabel={`Remover relação ${rel.title}`}
                    style={[
                      styles.altTitleRemoveBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <AppIcon name="close" size={12} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
              Nenhuma sequência ou prequel cadastrada.
            </Text>
          )}

          <View style={styles.relationAddBox}>
            <View style={styles.relationTypeToggle}>
              {(['sequel', 'prequel'] as const).map((rt) => {
                const active = newRelType === rt;
                return (
                  <TouchableOpacity
                    key={rt}
                    onPress={() => setNewRelType(rt)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.accent : colors.surface,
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
                      {rt === 'sequel' ? '⏭ Sequência' : '⏮ Prequel'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              value={newRelTitle}
              onChangeText={setNewRelTitle}
              placeholder="Título da sequência/prequel..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                  paddingVertical: 7,
                },
              ]}
            />
            <View style={styles.altTitleAddRow}>
              <TextInput
                value={newRelUrl}
                onChangeText={setNewRelUrl}
                placeholder="URL opcional (https://...)"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                keyboardType="url"
                style={[
                  styles.input,
                  styles.flex1,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.text,
                    paddingVertical: 7,
                  },
                ]}
              />
              <TouchableOpacity
                onPress={handleAddRelation}
                disabled={!newRelTitle.trim()}
                accessibilityLabel="Adicionar relação"
                style={[
                  styles.relationAddBtn,
                  {
                    backgroundColor: colors.accent,
                    opacity: newRelTitle.trim() ? 1 : 0.45,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: colors.accentText }]}>+ Adicionar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {allReadings.length > 1 ? (
          <>
            <Text style={[styles.label, { color: colors.textMuted }]}>
              Leituras Relacionadas ({relatedIds.length})
            </Text>
            <Text style={[styles.helperText, { color: colors.textMuted, marginBottom: 6 }]}>
              Vincule continuações, prequels ou spin-offs para navegar entre obras relacionadas diretamente pelo card.
            </Text>
            <TextInput
              value={relatedQuery}
              onChangeText={setRelatedQuery}
              placeholder="Filtrar leituras para vincular..."
              placeholderTextColor={colors.textMuted}
              style={[...inputStyle, { marginBottom: 8 }]}
            />
            <View style={styles.chipsWrap}>
              {availableRelated.slice(0, 20).map((r: Reading) => {
                const selected = relatedIds.includes(r.id);
                return (
                  <TouchableOpacity
                    key={r.id}
                    onPress={() => toggleRelatedId(r.id)}
                    accessibilityLabel={`Vincular obra relacionada: ${r.title}`}
                    style={[
                      styles.chip,
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor: selected ? colors.accent : colors.surfaceAlt,
                        borderColor: selected ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    {selected ? (
                      <AppIcon name="check" size={12} color={colors.accentText} />
                    ) : null}
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? colors.accentText : colors.text },
                      ]}
                      numberOfLines={1}
                    >
                      {r.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        ) : null}

        <Text style={[styles.label, { color: colors.textMuted }]}>Deixar marinando</Text>
        <View style={[styles.altTitlesBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, gap: 10 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Text style={[styles.altTitleText, { color: colors.text, flex: 1 }]}>
              Receber notificações desta obra
            </Text>
            <Switch
              value={notificationsEnabled !== false}
              onValueChange={setNotificationsEnabled}
              trackColor={{ false: colors.border, true: colors.accent + '88' }}
              thumbColor={notificationsEnabled !== false ? colors.accent : colors.textMuted}
              accessibilityLabel="Receber notificações desta obra"
            />
          </View>
          <View style={styles.twoCol}>
            <View style={styles.flex1}>
              <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0, marginBottom: 4 }]}>
                Tempo sem notificar (dias)
              </Text>
              <TextInput
                value={marinateDays}
                onChangeText={(v) => setMarinateDays(v.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="Tempo sem notificar (dias)"
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text, paddingVertical: 7 }]}
              />
            </View>
            <View style={styles.flex1}>
              <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0, marginBottom: 4 }]}>
                Mínimo de capítulos acumulados para notificar
              </Text>
              <TextInput
                value={marinateMinChapters}
                onChangeText={(v) => setMarinateMinChapters(v.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="Mínimo de capítulos acumulados para notificar"
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text, paddingVertical: 7 }]}
              />
            </View>
          </View>
          {activeHoldDate ? (
            <Text style={[styles.helperText, { color: colors.accent, marginTop: 0 }]}>
              Pausado até {activeHoldDate}
            </Text>
          ) : null}
        </View>

    </>
  );
}

export function renderFormStickyFooter(ctx: {
  colors: ThemeColors;
  editing: Reading | null | undefined;
  fetchingMeta: boolean;
  bottomInset: number;
  onClose: () => void;
  handleFetchMetadata: () => void;
  handleSubmit: () => void;
}) {
  const {
    colors,
    editing,
    fetchingMeta,
    bottomInset,
    onClose,
    handleFetchMetadata,
    handleSubmit,
  } = ctx;

  return (
    <View
      style={[
        styles.readingFormFooter,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: Math.max(12, bottomInset + 8),
        },
      ]}
    >
      <TouchableOpacity
        onPress={handleFetchMetadata}
        disabled={fetchingMeta}
        accessibilityLabel="Buscar dados"
        style={[
          styles.readingFormFooterMetaBtn,
          {
            backgroundColor: colors.accent + '22',
            borderColor: colors.accent,
            opacity: fetchingMeta ? 0.6 : 1,
          },
        ]}
      >
        {fetchingMeta ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <>
            <AppIcon name="sparkles" size={14} color={colors.accent} />
            <Text style={[styles.metaBtnText, { color: colors.accent }]} numberOfLines={1}>
              Buscar dados
            </Text>
          </>
        )}
      </TouchableOpacity>

      <View style={styles.readingFormFooterRight}>
        <TouchableOpacity
          onPress={onClose}
          accessibilityLabel="Cancelar"
          style={[
            styles.readingFormFooterActionBtn,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.border,
              borderWidth: 1,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: colors.text }]}>Cancelar</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={handleSubmit}
          accessibilityLabel={editing ? 'Salvar alterações' : 'Adicionar leitura'}
          style={[
            styles.readingFormFooterActionBtn,
            { backgroundColor: colors.accent },
          ]}
        >
          <Text style={[styles.btnText, { color: colors.accentText }]}>
            {editing ? 'Salvar' : 'Adicionar'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
