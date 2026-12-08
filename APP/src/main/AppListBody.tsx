import React from 'react';
import { FlatList, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type { SiteRuleInput } from '../helpers';
import { AppIcon } from '../components/AppIcon';
import { ReadingCard } from '../components/ReadingCard';
import { READING_STATUSES } from '../config';
import type { Reading } from '../types';
import { LETTER_FILTERS } from './constants';
import { styles } from './styles';

export function renderAppListBody(ctx: any) {
  const {
    colors, isWide, filterLetter, setFilterLetter, letterScrollRef, letterScrollXRef,
    selectMode, selectedIds, filteredReadings, setSelectedIds, handleBulkStatus, handleBulkDelete,
    flatListRef, numCols, readings, layoutPreset, coverRetryNonces, siteRules,
    setShowScrollTop, handleToggleSelect, openUrl, handlePlusOne, handleToggleFavorite,
    handleOpenHistory, handleOpenEdit, handleDeleteReading, handleFilterBy,
    handleJumpToRelated, handleOpenCoverRecovery, searchQuery, activeFilterCount,
    clearAllFilters, setEditingReading, setFormModalVisible,
  } = ctx;

  return (
    <>
              {isWide ? (
                <View style={styles.letterBarWrap}>
                  {LETTER_FILTERS.map((letter) => {
                    const active = filterLetter === letter;
                    return (
                      <TouchableOpacity
                        key={letter || 'ALL'}
                        onPress={() => setFilterLetter(active && letter !== '' ? '' : letter)}
                        style={[
                          styles.letterChip,
                          {
                            backgroundColor: active ? colors.accent : colors.surface,
                            borderColor: active ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.letterChipText,
                            { color: active ? colors.accentText : colors.text },
                          ]}
                        >
                          {letter === '' ? 'Todos' : letter}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.letterBarMobileWrap}>
                  <ScrollView
                    ref={letterScrollRef}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    onScroll={(e) => {
                      letterScrollXRef.current = e.nativeEvent.contentOffset.x;
                    }}
                    scrollEventThrottle={16}
                    contentContainerStyle={styles.letterScrollContent}
                    style={styles.letterScrollView}
                  >
                    {LETTER_FILTERS.map((letter) => {
                      const active = filterLetter === letter;
                      return (
                        <TouchableOpacity
                          key={letter || 'ALL'}
                          onPress={() => setFilterLetter(active && letter !== '' ? '' : letter)}
                          style={[
                            styles.letterChip,
                            {
                              backgroundColor: active ? colors.accent : colors.surface,
                              borderColor: active ? colors.accent : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.letterChipText,
                              { color: active ? colors.accentText : colors.text },
                            ]}
                          >
                            {letter === '' ? 'Todos' : letter}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                  <TouchableOpacity
                    onPress={() => {
                      letterScrollRef.current?.scrollTo({
                        x: letterScrollXRef.current + 140,
                        animated: true,
                      });
                    }}
                    accessibilityLabel="Rolar letras para a direita"
                    style={[
                      styles.letterScrollNextBtn,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <AppIcon name="chevronRight" size={14} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              )}

                {/* Bulk Selection Bar */}
                {selectMode && (
                  <View
                    style={[
                      styles.bulkBar,
                      { backgroundColor: colors.surface, borderColor: colors.accent },
                    ]}
                  >
                    <Text style={[styles.bulkCount, { color: colors.text }]}>
                      {selectedIds.length} selecionado(s)
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={styles.bulkActions}
                      contentContainerStyle={styles.bulkActionsContent}
                    >
                      {READING_STATUSES.map((st) => (
                        <TouchableOpacity
                          key={st}
                          onPress={() => handleBulkStatus(st)}
                          disabled={selectedIds.length === 0}
                          style={[
                            styles.quickActionBtn,
                            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                            selectedIds.length === 0 && styles.quickActionBtnDisabled,
                          ]}
                        >
                          <AppIcon name="check" size={13} color={colors.textMuted} />
                          <Text style={[styles.chipText, { color: colors.text }]}>
                            Mudar status: {st}
                          </Text>
                        </TouchableOpacity>
                      ))}
                      <TouchableOpacity
                        onPress={handleBulkDelete}
                        disabled={selectedIds.length === 0}
                        style={[
                          styles.quickActionBtn,
                          { backgroundColor: colors.danger, borderColor: colors.danger },
                          selectedIds.length === 0 && styles.quickActionBtnDisabled,
                        ]}
                      >
                        <AppIcon name="trash" size={13} color="#ffffff" />
                        <Text style={[styles.chipText, { color: '#ffffff' }]}>Excluir</Text>
                      </TouchableOpacity>
                    </ScrollView>
                  </View>
                )}

              {/* Readings List */}
              <FlatList
                key={`grid-${layoutPreset}-${numCols}`}
                ref={flatListRef}
                data={filteredReadings}
                numColumns={numCols}
                columnWrapperStyle={numCols > 1 ? { gap: 10 } : undefined}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                onScroll={(e) => setShowScrollTop(e.nativeEvent.contentOffset.y > 260)}
                scrollEventThrottle={16}
                initialNumToRender={12}
                maxToRenderPerBatch={12}
                windowSize={7}
                removeClippedSubviews={Platform.OS !== 'web'}
                renderItem={({ item }) => (
                  <ReadingCard
                    item={item}
                    colors={colors}
                    allReadings={readings}
                    layoutPreset={layoutPreset}
                    numCols={numCols}
                    isWide={isWide}
                    selectMode={selectMode}
                    selected={selectedIds.includes(item.id)}
                    coverRetryNonce={coverRetryNonces[item.id] || 0}
                    onToggleSelect={handleToggleSelect}
                    onOpenUrl={openUrl}
                    onPlusOne={handlePlusOne}
                    onToggleFavorite={handleToggleFavorite}
                    onOpenHistory={handleOpenHistory}
                    onEdit={handleOpenEdit}
                    onDelete={handleDeleteReading}
                    onFilterBy={handleFilterBy}
                    onJumpToRelated={handleJumpToRelated}
                    onRecoverCover={handleOpenCoverRecovery}
                    siteRules={siteRules as Record<string, SiteRuleInput>}
                  />
                )}
                ListEmptyComponent={
                  <View style={styles.emptyWrap}>
                    <Text style={[styles.emptyTitle, { color: colors.text }]}>
                      Nenhuma leitura encontrada
                    </Text>
                    <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                      Toque em &quot;+ Nova&quot; para adicionar um mangá, manhwa, comic ou novel.
                    </Text>
                  </View>
                }
              />
    </>
  );
}
