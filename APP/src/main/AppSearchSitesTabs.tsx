import React from 'react';
import { ScrollView, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '../components/AppIcon';
import type { SearchEngine } from '../types';
import { styles } from './styles';

export function renderSearchAndSitesTabs(ctx: any) {
  const {
    activeTab, colors, multiSearchQuery, setMultiSearchQuery,
    handleOpenAllEngines, searchHistory, setSearchHistory, persistSearchHistory, enabledEngines,
    searchEngines, handleOpenEngineSearch, handleToggleEngine, handleDeleteEngine,
    newEngineName, setNewEngineName, newEngineTemplate, setNewEngineTemplate, handleAddEngine,
  } = ctx;

  return (
    <>
          {activeTab === 'search' && (
            <ScrollView style={styles.tabPane} contentContainerStyle={styles.scrollTabContent}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Busca Multi-Site
              </Text>
              <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
                Pesquise em seus sites favoritos de uma só vez.
              </Text>

              <View style={styles.searchRow}>
                <TextInput
                  value={multiSearchQuery}
                  onChangeText={setMultiSearchQuery}
                  onSubmitEditing={handleOpenAllEngines}
                  placeholder="Nome da obra..."
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.searchInput,
                    styles.multiSearchInput,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <TouchableOpacity
                  onPress={handleOpenAllEngines}
                  style={[styles.newBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={[styles.newBtnText, { color: colors.accentText }]}>Abrir todos</Text>
                </TouchableOpacity>
              </View>

              {searchHistory.length > 0 && (
                <View style={styles.historyBlock}>
                  <View style={styles.historyHeader}>
                    <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>
                      Histórico de buscas
                    </Text>
                    <TouchableOpacity onPress={() => persistSearchHistory([])}>
                      <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>
                        Limpar
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.historyWrap}>
                    {searchHistory.map((term: any) => (
                      <TouchableOpacity
                        key={term}
                        onPress={() => setMultiSearchQuery(term)}
                        style={[
                          styles.chip,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: colors.text }]}>{term}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              <Text style={[styles.drawerLabel, { color: colors.textMuted, marginTop: 12 }]}>
                Sites habilitados ({enabledEngines.length})
              </Text>
              {enabledEngines.length === 0 ? (
                <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
                  Habilite pelo menos um site na aba Sites.
                </Text>
              ) : (
                enabledEngines.map((eng: any) => (
                  <TouchableOpacity
                    key={eng.id}
                    onPress={() => handleOpenEngineSearch(eng)}
                    style={[
                      styles.engineCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.engineInfo}>
                      <Text style={[styles.engineName, { color: colors.text }]}>{eng.name}</Text>
                      <Text style={[styles.engineHost, { color: colors.textMuted }]} numberOfLines={1}>
                        {eng.host || eng.template}
                      </Text>
                    </View>
                    <Text style={[styles.engineAction, { color: colors.accent }]}>Buscar ↗</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          )}

          {activeTab === 'sites' && (
            <ScrollView style={styles.tabPane} contentContainerStyle={styles.scrollTabContent}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Sites de Busca
              </Text>
              <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
                Ative, desative ou adicione sites personalizados usando %termo-da-busca% na URL.
              </Text>

              {/* Add Custom Engine */}
              <View
                style={[
                  styles.addEngineBox,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <TextInput
                  value={newEngineName}
                  onChangeText={setNewEngineName}
                  placeholder="Nome do site (ex: MangaLivre)"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.inputField,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <TextInput
                  value={newEngineTemplate}
                  onChangeText={setNewEngineTemplate}
                  placeholder="URL com %termo-da-busca%"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={[
                    styles.inputField,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <TouchableOpacity
                  onPress={handleAddEngine}
                  style={[styles.addEngineBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={[styles.newBtnText, { color: colors.accentText }]}>
                    + Adicionar site
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Engines List */}
              {searchEngines.map((eng: any) => (
                <View
                  key={eng.id}
                  style={[
                    styles.engineCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.engineInfo}>
                    <Text style={[styles.engineName, { color: colors.text }]}>{eng.name}</Text>
                    <Text style={[styles.engineHost, { color: colors.textMuted }]} numberOfLines={1}>
                      {eng.template}
                    </Text>
                  </View>

                  <View style={styles.engineControls}>
                    <Switch
                      value={eng.enabled}
                      onValueChange={() => handleToggleEngine(eng)}
                      trackColor={{ false: colors.border, true: colors.accent }}
                    />
                    <TouchableOpacity
                      onPress={() => handleDeleteEngine(eng)}
                      style={[styles.deleteEngineBtn, { borderColor: colors.border }]}
                    >
                      <Text style={{ color: colors.danger, fontSize: 13 }}>🗑</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>
          )}
    </>
  );
}
