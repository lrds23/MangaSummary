import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { fetchCoversByTitle, normalizeCoverUrl, type CoverSearchResult } from '../../helpers';
import type { Reading, ThemeColors } from '../../types';
import { AppIcon } from '../AppIcon';
import { ModalShell } from './ModalShell';
import { CoverPreviewThumb } from './ReadingFormTypes';
import { styles } from './styles';

export interface CoverRecoveryModalProps {
  visible: boolean;
  item?: Reading | null;
  colors: ThemeColors;
  onClose: () => void;
  onRetryReload?: (item: Reading) => void;
  onSaveNewCoverUrl?: (item: Reading, newUrl: string) => Promise<void> | void;
  formMode?: boolean;
  initialTitle?: string;
  initialCoverUrl?: string;
  sourceUrl?: string;
  onSaveFormCoverUrl?: (newUrl: string) => void;
  inline?: boolean;
}

export function CoverRecoveryModal({
  visible,
  item = null,
  colors,
  onClose,
  onRetryReload,
  onSaveNewCoverUrl,
  formMode = false,
  initialTitle = '',
  initialCoverUrl = '',
  sourceUrl = '',
  onSaveFormCoverUrl,
  inline = false,
}: CoverRecoveryModalProps) {
  const [altCoverUrl, setAltCoverUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [searchingCovers, setSearchingCovers] = useState(false);
  const [coverResults, setCoverResults] = useState<CoverSearchResult[]>([]);
  const [coverSearchError, setCoverSearchError] = useState('');

  const effectiveTitle = (formMode ? initialTitle : item?.title) || '';
  const effectiveSourceUrl = (formMode ? sourceUrl : item?.url) || '';

  useEffect(() => {
    if (!visible) return;
    setAltCoverUrl(formMode ? initialCoverUrl || '' : item?.coverUrl || '');
    setSaving(false);
    setSearchingCovers(false);
    setCoverResults([]);
    setCoverSearchError('');
  }, [visible, formMode, initialCoverUrl, item]);

  const handleSearchAlternativeCovers = async () => {
    const cleanTitle = effectiveTitle.trim();
    if (!cleanTitle) {
      setCoverSearchError('Informe o nome da obra antes de buscar capas.');
      return;
    }
    setSearchingCovers(true);
    setCoverSearchError('');
    try {
      const results = await fetchCoversByTitle(cleanTitle);
      setCoverResults(results);
      if (results.length === 0) {
        setCoverSearchError('Nenhuma capa alternativa encontrada para este título.');
      }
    } catch {
      setCoverSearchError('Erro ao buscar capas alternativas.');
    } finally {
      setSearchingCovers(false);
    }
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
  ];

  const trimmedUrl = altCoverUrl.trim();
  const canSave = formMode ? !saving : Boolean(item && trimmedUrl && !saving);

  return (
    <ModalShell
      visible={visible}
      onClose={onClose}
      inline={inline}
      title={formMode ? 'Editar Capa' : 'Recuperar Capa'}
      colors={colors}
    >
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        {effectiveTitle ? (
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{effectiveTitle}</Text>
        ) : null}
        <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
          {formMode
            ? 'Informe a URL da capa manualmente ou busque capas alternativas nos provedores.'
            : 'A imagem de capa falhou ao carregar. Você pode tentar recarregar, informar uma URL ou buscar capas alternativas.'}
        </Text>

        <View
          style={[
            styles.coverModalPreviewCard,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
        >
          <CoverPreviewThumb
            coverUrl={trimmedUrl}
            sourceUrl={effectiveSourceUrl}
            colors={colors}
            style={styles.coverModalPreviewImg}
            iconSize={28}
          />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.label, { color: colors.textMuted, marginTop: 0, marginBottom: 0 }]}>
              Pré-visualização
            </Text>
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={2}>
              {trimmedUrl || 'Nenhuma URL informada'}
            </Text>
            {!formMode && item && onRetryReload ? (
              <TouchableOpacity
                disabled={saving}
                accessibilityLabel="Tentar recarregar imagem"
                onPress={() => {
                  onRetryReload(item);
                  onClose();
                }}
                style={[
                  styles.coverRefreshBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    alignSelf: 'flex-start',
                    opacity: saving ? 0.6 : 1,
                  },
                ]}
              >
                <AppIcon name="refresh" size={14} color={colors.accent} />
                <Text style={[styles.coverRefreshText, { color: colors.text }]}>
                  Recarregar atual
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <Text style={[styles.label, { color: colors.textMuted, marginTop: 8 }]}>
          URL da Capa
        </Text>
        <TextInput
          value={altCoverUrl}
          onChangeText={setAltCoverUrl}
          placeholder="https://.../cover.jpg"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          keyboardType="url"
          style={inputStyle}
        />

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <TouchableOpacity
            disabled={searchingCovers}
            accessibilityLabel="Buscar capas alternativas"
            onPress={() => void handleSearchAlternativeCovers()}
            style={[
              styles.secondaryBtn,
              {
                flexDirection: 'row',
                gap: 6,
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                opacity: searchingCovers ? 0.6 : 1,
              },
            ]}
          >
            {searchingCovers ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <AppIcon name="search" size={14} color={colors.accent} />
            )}
            <Text style={[styles.btnText, { color: colors.text, fontSize: 13 }]}>
              Buscar capas alternativas
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            disabled={!canSave}
            accessibilityLabel={formMode ? 'Aplicar capa' : 'Salvar nova capa'}
            onPress={async () => {
              if (!canSave) return;
              if (formMode) {
                onSaveFormCoverUrl?.(trimmedUrl);
                return;
              }
              if (!item || !onSaveNewCoverUrl) return;
              setSaving(true);
              try {
                await onSaveNewCoverUrl(item, trimmedUrl);
              } finally {
                setSaving(false);
              }
            }}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: colors.accent,
                opacity: canSave ? 1 : 0.5,
              },
            ]}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.accentText} />
            ) : (
              <Text style={[styles.btnText, { color: colors.accentText, fontSize: 13 }]}>
                {formMode ? 'Aplicar Capa' : 'Salvar nova capa'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {coverSearchError ? (
          <Text style={[styles.helperText, { color: colors.textMuted }]}>{coverSearchError}</Text>
        ) : null}

        {coverResults.length > 0 ? (
          <View style={{ marginTop: 8, gap: 8 }}>
            <Text style={[styles.label, { color: colors.textMuted, marginTop: 0 }]}>
              Capas encontradas ({coverResults.length})
            </Text>
            <View style={styles.coverResultsGrid}>
              {coverResults.map((res) => {
                const selected = normalizeCoverUrl(trimmedUrl) === normalizeCoverUrl(res.coverUrl);
                return (
                  <TouchableOpacity
                    key={`${res.source}-${res.coverUrl}`}
                    activeOpacity={0.8}
                    onPress={() => setAltCoverUrl(res.coverUrl)}
                    accessibilityLabel={`Selecionar capa de ${res.source}`}
                    style={[
                      styles.coverResultCard,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderColor: selected ? colors.accent : colors.border,
                        borderWidth: selected ? 2 : 1,
                      },
                    ]}
                  >
                    <CoverPreviewThumb
                      coverUrl={res.coverUrl}
                      sourceUrl={effectiveSourceUrl}
                      colors={colors}
                      style={styles.coverResultThumb}
                      iconSize={20}
                    />
                    <View
                      style={[
                        styles.coverResultBadge,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.altTitleBadgeText, { color: colors.accent }]} numberOfLines={1}>
                        {res.source}
                      </Text>
                    </View>
                    <Text
                      style={[styles.helperText, { color: colors.text, marginTop: 0 }]}
                      numberOfLines={2}
                    >
                      {res.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// 8. CloudLoginModal
// ============================================================================

