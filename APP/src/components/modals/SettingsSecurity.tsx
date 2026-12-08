import React from 'react';
import { ActivityIndicator, Platform, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '../AppIcon';
import type { SiteRuleSnapshotEntry } from '../../supabase';
import { styles } from './styles';

export function renderSettingsSecuritySection(ctx: any) {
  const {
    colors, inputStyle, autoDomains, newDomainInput, setNewDomainInput, onAddAutoDomain, onRemoveAutoDomain,
    siteRules, onRemoveSiteRule,
    showMalPaste, setShowMalPaste, malXmlText, setMalXmlText, importingMal, setImportingMal,
    onImportMalXml, aniListUser, setAniListUser, importingAniList, setImportingAniList,
    onImportAniList, importFeedback, setImportFeedback, importError, setImportError,
  } = ctx;
  return (
    <>
        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Domínios com gravação automática ({autoDomains.length})
          </Text>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
            Domínios onde capítulos lidos são registrados automaticamente.
          </Text>
          <View style={styles.altTitleAddRow}>
            <TextInput
              value={newDomainInput}
              onChangeText={setNewDomainInput}
              onSubmitEditing={() => {
                const clean = newDomainInput.trim();
                if (!clean || !onAddAutoDomain) return;
                void onAddAutoDomain(clean);
                setNewDomainInput('');
              }}
              placeholder="Ex: mangadex.org"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={[...inputStyle, styles.flex1]}
            />
            <TouchableOpacity
              onPress={() => {
                const clean = newDomainInput.trim();
                if (!clean || !onAddAutoDomain) return;
                void onAddAutoDomain(clean);
                setNewDomainInput('');
              }}
              disabled={!newDomainInput.trim()}
              accessibilityLabel="Adicionar domínio automático"
              style={[
                styles.altTitleAddBtn,
                {
                  backgroundColor: colors.accent,
                  opacity: newDomainInput.trim() ? 1 : 0.45,
                },
              ]}
            >
              <AppIcon name="plus" size={16} color={colors.accentText} />
            </TouchableOpacity>
          </View>
          {autoDomains.length === 0 ? (
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
              Nenhum domínio automático cadastrado.
            </Text>
          ) : (
            <View style={styles.altTitlesList}>
              {autoDomains.map((dom: string) => (
                <View
                  key={dom}
                  style={[
                    styles.settingsRowItem,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.settingsRowTitle, { color: colors.text }]} numberOfLines={1}>
                    {dom}
                  </Text>
                  <TouchableOpacity
                    onPress={() => void onRemoveAutoDomain?.(dom)}
                    accessibilityLabel={`Remover domínio ${dom}`}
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
          )}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Regras de URL aprendidas ({Object.keys(siteRules).length})
          </Text>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
            Padrões detectados automaticamente ao salvar leituras com número de capítulo.
          </Text>
          {Object.keys(siteRules).length === 0 ? (
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
              Nenhuma regra aprendida ainda.
            </Text>
          ) : (
            <View style={styles.altTitlesList}>
              {Object.entries(siteRules).map(([host, rule]: [string, any]) => (
                <View
                  key={host}
                  style={[
                    styles.settingsRowItem,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.settingsRowTitle, { color: colors.text }]} numberOfLines={1}>
                      {host} → {rule.template}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => void onRemoveSiteRule?.(host)}
                    accessibilityLabel={`Remover regra de ${host}`}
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
          )}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Importar MAL / AniList
          </Text>

          <Text style={[styles.label, { color: colors.textMuted, marginTop: 2 }]}>
            MyAnimeList (Arquivo XML)
          </Text>
          <View style={styles.syncBtnsRow}>
            {Platform.OS === 'web' && typeof document !== 'undefined' ? (
              <TouchableOpacity
                disabled={importingMal}
                accessibilityLabel="Selecionar arquivo XML do MAL"
                onPress={() => {
                  if (!onImportMalXml || importingMal) return;
                  const input = document.createElement('input');
                  input.type = 'file';
                  input.accept = '.xml,text/xml,application/xml';
                  input.onchange = async () => {
                    const file = input.files?.[0];
                    if (!file) return;
                    setImportingMal(true);
                    setImportFeedback('');
                    setImportError('');
                    try {
                      const text = await file.text();
                      const msg = await onImportMalXml(text);
                      setImportFeedback(msg);
                    } catch (err) {
                      setImportError(err instanceof Error ? err.message : 'Falha ao importar XML do MAL.');
                    } finally {
                      setImportingMal(false);
                    }
                  };
                  input.click();
                }}
                style={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: importingMal ? 0.6 : 1,
                  },
                ]}
              >
                {importingMal ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Text style={[styles.btnText, { color: colors.text, fontSize: 13 }]}>
                    Escolher arquivo XML
                  </Text>
                )}
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              onPress={() => setShowMalPaste((prev: boolean) => !prev)}
              accessibilityLabel="Colar XML do MAL"
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.btnText, { color: colors.text, fontSize: 13 }]}>
                {showMalPaste ? 'Ocultar XML' : 'Colar XML do MAL'}
              </Text>
            </TouchableOpacity>
          </View>

          {showMalPaste ? (
            <View style={{ gap: 8, marginTop: 4 }}>
              <TextInput
                value={malXmlText}
                onChangeText={setMalXmlText}
                placeholder="Cole aqui o conteúdo exportado do MyAnimeList (.xml)..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={4}
                style={[...inputStyle, styles.textArea]}
              />
              <TouchableOpacity
                disabled={!malXmlText.trim() || importingMal}
                accessibilityLabel="Importar XML colado do MAL"
                onPress={async () => {
                  if (!onImportMalXml || !malXmlText.trim() || importingMal) return;
                  setImportingMal(true);
                  setImportFeedback('');
                  setImportError('');
                  try {
                    const msg = await onImportMalXml(malXmlText);
                    setImportFeedback(msg);
                    setMalXmlText('');
                  } catch (err) {
                    setImportError(err instanceof Error ? err.message : 'Falha ao importar XML do MAL.');
                  } finally {
                    setImportingMal(false);
                  }
                }}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: colors.accent,
                    opacity: !malXmlText.trim() || importingMal ? 0.5 : 1,
                  },
                ]}
              >
                {importingMal ? (
                  <ActivityIndicator size="small" color={colors.accentText} />
                ) : (
                  <Text style={[styles.btnText, { color: colors.accentText, fontSize: 13 }]}>
                    Importar XML do MAL
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}

          <Text style={[styles.label, { color: colors.textMuted, marginTop: 10 }]}>
            AniList (Usuário público)
          </Text>
          <View style={styles.altTitleAddRow}>
            <TextInput
              value={aniListUser}
              onChangeText={setAniListUser}
              placeholder="Nome de usuário do AniList"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={[...inputStyle, styles.flex1]}
            />
            <TouchableOpacity
              disabled={!aniListUser.trim() || importingAniList}
              accessibilityLabel="Importar do AniList"
              onPress={async () => {
                if (!onImportAniList || !aniListUser.trim() || importingAniList) return;
                setImportingAniList(true);
                setImportFeedback('');
                setImportError('');
                try {
                  const msg = await onImportAniList(aniListUser.trim());
                  setImportFeedback(msg);
                } catch (err) {
                  setImportError(err instanceof Error ? err.message : 'Falha ao importar do AniList.');
                } finally {
                  setImportingAniList(false);
                }
              }}
              style={[
                styles.relationAddBtn,
                {
                  backgroundColor: colors.accent,
                  opacity: !aniListUser.trim() || importingAniList ? 0.5 : 1,
                },
              ]}
            >
              {importingAniList ? (
                <ActivityIndicator size="small" color={colors.accentText} />
              ) : (
                <Text style={[styles.chipText, { color: colors.accentText }]}>Importar</Text>
              )}
            </TouchableOpacity>
          </View>

          {importFeedback ? (
            <Text style={[styles.helperText, { color: colors.success }]}>{importFeedback}</Text>
          ) : null}
          {importError ? (
            <Text style={[styles.helperText, { color: colors.danger }]}>{importError}</Text>
          ) : null}
        </View>

    </>
  );
}
