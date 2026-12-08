import React from 'react';
import { ActivityIndicator, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { AltTitle, ThemeColors } from '../../types';
import { invalidateCoverCache } from '../../imageCache';
import { normalizeCoverUrl } from '../../helpers';
import { AppIcon } from '../AppIcon';
import { CoverPreviewThumb } from './ReadingFormTypes';
import { styles } from './styles';

export function renderFormTopAndTitleSection(ctx: any) {
  const {
    colors, coverUrl, url, coverPreviewNonce, setCoverPreviewNonce, setCoverModalOpen,
    isRefreshingCover, setIsRefreshingCover, title, setTitle, setTitleOpenSnapshot,
    titleDropdownOpen, setTitleDropdownOpen, titleOpenSnapshot, remainingAltTitles,
    filteredAltTitles, altTitles, handlePromoteAltTitle, handleRemoveAltTitle,
    newAltTitle, setNewAltTitle, handleAddManualAltTitle, metaMessage,
    isPcProxyEnv, handleFetchMetadata, fetchingMeta, error, setError, inputStyle,
  } = ctx;
  return (
    <>
        <View style={styles.topPreviewRow}>
          <View
            nativeID="coverPreviewBox"
            testID="coverPreviewBox"
            style={[
              styles.coverPreviewBox,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <CoverPreviewThumb
              coverUrl={coverUrl}
              sourceUrl={url}
              nonce={coverPreviewNonce}
              colors={colors}
              style={styles.coverBoxImage}
              iconSize={26}
            />
            <View style={styles.coverBoxActions}>
              <TouchableOpacity
                disabled={!coverUrl.trim() || isRefreshingCover}
                accessibilityLabel="Recarregar Capa"
                {...(Platform.OS === 'web'
                  ? ({
                      title: 'Recarregar Capa',
                      'data-tooltip': 'Recarregar Capa',
                    } as Record<string, unknown>)
                  : {})}
                onPress={async () => {
                  const normalized = normalizeCoverUrl(coverUrl);
                  if (!normalized || isRefreshingCover) return;
                  setIsRefreshingCover(true);
                  try {
                    await invalidateCoverCache(normalized, url, isPcProxyEnv());
                    setCoverPreviewNonce((n: number) => n + 1);
                  } finally {
                    setIsRefreshingCover(false);
                  }
                }}
                style={[
                  styles.coverBoxActionBtn,
                  { opacity: !coverUrl.trim() || isRefreshingCover ? 0.5 : 1 },
                ]}
              >
                {isRefreshingCover ? (
                  <ActivityIndicator size="small" color="#f8fafc" />
                ) : (
                  <AppIcon name="refresh" size={13} color="#f8fafc" />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setCoverModalOpen(true)}
                accessibilityLabel="Editar a URL da capa"
                {...(Platform.OS === 'web'
                  ? ({
                      title: 'Editar a URL da capa',
                      'data-tooltip': 'Editar a URL da capa',
                    } as Record<string, unknown>)
                  : {})}
                style={styles.coverBoxActionBtn}
              >
                <AppIcon name="pencil" size={13} color="#f8fafc" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.topFieldsCol}>
            <View style={[styles.labelRow, { marginTop: 0, gap: 6, flexWrap: 'wrap' }]}>
              <Text style={[styles.label, { color: colors.textMuted, marginTop: 0, marginBottom: 0 }]}>
                Nome da obra *
              </Text>
              <TouchableOpacity
                onPress={handleFetchMetadata}
                disabled={fetchingMeta}
                accessibilityLabel="Buscar dados"
                style={[
                  styles.metaBtn,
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
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <AppIcon name="sparkles" size={13} color={colors.accent} />
                    <Text style={[styles.metaBtnText, { color: colors.accent }]}>Buscar dados</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
            <View style={[styles.comboboxWrap, styles.topComboboxWrap]}>
              <View style={styles.comboboxInputRow}>
                <TextInput
                  value={title}
                  onFocus={() => {
                    if (!titleDropdownOpen) {
                      setTitleOpenSnapshot(title);
                      setTitleDropdownOpen(true);
                    }
                  }}
                  onChangeText={(v: string) => {
                    setTitle(v);
                    if (!titleDropdownOpen) {
                      setTitleDropdownOpen(true);
                    }
                    if (error) setError('');
                  }}
                  placeholder="Ex: Solo Leveling"
                  placeholderTextColor={colors.textMuted}
                  style={[...inputStyle, styles.flex1, { paddingRight: 44 }]}
                />
                <TouchableOpacity
                  onPress={() => {
                    if (!titleDropdownOpen) {
                      setTitleOpenSnapshot(title);
                    }
                    setTitleDropdownOpen((prev: boolean) => !prev);
                  }}
                  accessibilityLabel="Alternar títulos alternativos"
                  style={[
                    styles.comboboxToggleBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  {remainingAltTitles.length > 0 ? (
                    <Text style={[styles.comboboxBadgeText, { color: colors.accent }]}>
                      {remainingAltTitles.length}
                    </Text>
                  ) : null}
                  <AppIcon
                    name={titleDropdownOpen ? 'chevronUp' : 'chevronDown'}
                    size={14}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              </View>

              {titleDropdownOpen ? (
                <View
                  style={[
                    styles.comboboxDropdown,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                  ]}
                >
                  <ScrollView
                    style={styles.comboboxListScroll}
                    contentContainerStyle={styles.comboboxListContent}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    {filteredAltTitles.length > 0 ? (
                      filteredAltTitles.map((entry: AltTitle) => (
                        <View
                          key={entry.title.toLowerCase()}
                          style={[
                            styles.comboboxOptionRow,
                            { backgroundColor: colors.surface, borderColor: colors.border },
                          ]}
                        >
                          <TouchableOpacity
                            style={styles.comboboxOptionMain}
                            onPress={() => handlePromoteAltTitle(entry)}
                            accessibilityLabel={`Definir "${entry.title}" como título principal`}
                          >
                            <Text
                              style={[styles.altTitleText, { color: colors.text }]}
                              numberOfLines={2}
                            >
                              {entry.title}
                            </Text>
                            <View style={styles.altTitleMetaRow}>
                              <View
                                style={[
                                  styles.altTitleBadge,
                                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                                ]}
                              >
                                <Text style={[styles.altTitleBadgeText, { color: colors.textMuted }]}>
                                  {entry.source}
                                </Text>
                              </View>
                              {entry.lang ? (
                                <View
                                  style={[
                                    styles.altTitleBadge,
                                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                                  ]}
                                >
                                  <Text style={[styles.altTitleBadgeText, { color: colors.accent }]}>
                                    {entry.lang}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => handleRemoveAltTitle(entry.title)}
                            accessibilityLabel={`Remover título alternativo "${entry.title}"`}
                            style={[
                              styles.altTitleRemoveBtn,
                              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                            ]}
                          >
                            <AppIcon name="close" size={12} color={colors.textMuted} />
                          </TouchableOpacity>
                        </View>
                      ))
                    ) : (
                      <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 2 }]}>
                        {remainingAltTitles.length === 0
                          ? 'Nenhum título alternativo cadastrado.'
                          : 'Nenhum título alternativo correspondente.'}
                      </Text>
                    )}
                  </ScrollView>

                  <View
                    style={[
                      styles.comboboxStickyFooter,
                      { backgroundColor: colors.surface, borderTopColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.comboboxFooterLabel, { color: colors.textMuted }]}>
                      Adicionar título alternativo
                    </Text>
                    <View style={styles.altTitleAddRow}>
                      <TextInput
                        value={newAltTitle}
                        onChangeText={setNewAltTitle}
                        onSubmitEditing={handleAddManualAltTitle}
                        placeholder="Novo título alternativo..."
                        placeholderTextColor={colors.textMuted}
                        style={[
                          styles.input,
                          styles.flex1,
                          {
                            backgroundColor: colors.surfaceAlt,
                            borderColor: colors.border,
                            color: colors.text,
                            paddingVertical: 6,
                          },
                        ]}
                      />
                      <TouchableOpacity
                        onPress={handleAddManualAltTitle}
                        disabled={!newAltTitle.trim()}
                        accessibilityLabel="Adicionar título alternativo"
                        style={[
                          styles.altTitleAddBtn,
                          {
                            backgroundColor: colors.accent,
                            opacity: newAltTitle.trim() ? 1 : 0.45,
                          },
                        ]}
                      >
                        <AppIcon name="plus" size={16} color={colors.accentText} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ) : null}
            </View>
            {metaMessage ? (
              <Text style={[styles.helperText, { color: colors.textMuted }]}>{metaMessage}</Text>
            ) : null}
          </View>
        </View>

    </>
  );
}
