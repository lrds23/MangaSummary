import React from 'react';
import { ActivityIndicator, Animated, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '../components/AppIcon';
import { renderFilterDrawerExtra } from './AppListFilterDrawer';
import { styles } from './styles';

export function renderAppListToolbar(ctx: any) {
  const {
    colors, isWide, searchQuery, setSearchQuery, setEditingReading, setFormModalVisible,
    selectMode, setSelectMode, setSelectedIds, activeFilterCount, clearAllFilters,
    showCompletedOnly, setShowCompletedOnly, completed100Count,
    onlyUnreadChapters, setOnlyUnreadChapters, newChaptersCount,
    setScheduleVisible, setStatsVisible, handleCheckUpdates, checkingUpdates, checkUpdatesProgress,
    filterDrawerOpen, setFilterDrawerOpen, filterAnim, filterContentHeight, setFilterContentHeight,
  } = ctx;
  const checkUpdatesLabel = checkingUpdates
    ? checkUpdatesProgress
      ? `Verificando... (${checkUpdatesProgress.current}/${checkUpdatesProgress.total})`
      : 'Verificando...'
    : 'Verificar novos';

  return (
    <>
              {/* Top Controls: Quick Actions + Search + Attached Persiana Filter Drawer + Letter Filter Bar */}
              <View style={styles.listToolbar}>
                {/* Separate Quick Action Bar ABOVE the search/filter accordion */}
                <View style={styles.quickActionsBar}>
                  {!isWide && (
                    <>
                      <TouchableOpacity
                        onPress={() => setScheduleVisible(true)}
                        accessibilityLabel="Abrir agenda semanal"
                        style={[
                          styles.quickActionBtn,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        <AppIcon name="calendar" size={13} color={colors.text} />
                        <Text style={[styles.chipText, { color: colors.text }]}>Agenda</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={handleCheckUpdates}
                        disabled={checkingUpdates}
                        accessibilityLabel="Verificar novos capítulos"
                        style={[
                          styles.quickActionBtn,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                          checkingUpdates && styles.quickActionBtnDisabled,
                        ]}
                      >
                        {checkingUpdates ? (
                          <ActivityIndicator size="small" color={colors.accent} />
                        ) : (
                          <AppIcon name="refresh" size={13} color={colors.text} />
                        )}
                        <Text style={[styles.chipText, { color: colors.text }]}>
                          {checkUpdatesLabel}
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}

                  <TouchableOpacity
                    onPress={() => {
                      setSelectMode((v: boolean) => !v);
                      setSelectedIds([]);
                    }}
                    accessibilityLabel="Selecionar várias obras"
                    style={[
                      styles.quickActionBtn,
                      {
                        backgroundColor: selectMode ? colors.accent : colors.surface,
                        borderColor: selectMode ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <AppIcon
                      name="check"
                      size={13}
                      color={selectMode ? colors.accentText : colors.text}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        { color: selectMode ? colors.accentText : colors.text },
                      ]}
                    >
                      Selecionar
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      setShowCompletedOnly((v: boolean) => !v);
                      setSelectedIds([]);
                    }}
                    accessibilityLabel="Mostrar apenas obras concluídas 100%"
                    style={[
                      styles.quickActionBtn,
                      {
                        backgroundColor: showCompletedOnly ? colors.accent : colors.surface,
                        borderColor: showCompletedOnly ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <AppIcon
                      name="check"
                      size={13}
                      color={showCompletedOnly ? colors.accentText : colors.text}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        { color: showCompletedOnly ? colors.accentText : colors.text },
                      ]}
                    >
                      Concluídas (100%)
                    </Text>
                    {completed100Count > 0 && (
                      <View
                        style={[
                          styles.quickActionBadge,
                          {
                            backgroundColor: showCompletedOnly ? colors.accentText : colors.surfaceAlt,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.quickActionBadgeText,
                            { color: showCompletedOnly ? colors.accent : colors.textMuted },
                          ]}
                        >
                          {completed100Count}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      setOnlyUnreadChapters((v: boolean) => !v);
                      setSelectedIds([]);
                    }}
                    accessibilityLabel="Mostrar apenas obras com capítulos novos"
                    style={[
                      styles.quickActionBtn,
                      {
                        backgroundColor: onlyUnreadChapters ? colors.accent : colors.surface,
                        borderColor: onlyUnreadChapters ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <AppIcon
                      name="sparkles"
                      size={13}
                      color={onlyUnreadChapters ? colors.accentText : colors.text}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        { color: onlyUnreadChapters ? colors.accentText : colors.text },
                      ]}
                    >
                      {`Novos capítulos (${newChaptersCount})`}
                    </Text>
                  </TouchableOpacity>

                  {!isWide && (
                    <TouchableOpacity
                      onPress={() => setStatsVisible(true)}
                      accessibilityLabel="Ver estatísticas"
                      style={[
                        styles.quickActionBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <AppIcon name="chart" size={13} color={colors.text} />
                      <Text style={[styles.chipText, { color: colors.text }]}>Resumo</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.searchDrawerWrap}>
                  <View style={styles.searchBoxWrap}>
                    <TextInput
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      placeholder="Buscar título, autor, gênero..."
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.searchInput,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                    {searchQuery.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setSearchQuery('')}
                        accessibilityLabel="Limpar busca"
                        style={styles.clearSearchBtn}
                      >
                        <AppIcon name="close" size={14} color={colors.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Collapsible Filter Drawer inside the persiana (smooth animated transition) */}
                  <Animated.View
                    pointerEvents={filterDrawerOpen ? 'auto' : 'none'}
                    style={{
                      overflow: 'hidden',
                      opacity: filterAnim,
                      maxHeight: filterAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, Math.max(240, filterContentHeight + 16)],
                      }),
                    }}
                  >
                    <View
                      onLayout={(e) => {
                        const h = Math.ceil(e.nativeEvent.layout.height);
                        if (h > 40 && Math.abs(h - filterContentHeight) > 1) {
                          setFilterContentHeight(h);
                        }
                      }}
                      style={[
                        styles.filterDrawer,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
      {renderFilterDrawerExtra(ctx)}
                    </View>
                  </Animated.View>

                {/* Attached bottom filter handle (persiana) */}
                <TouchableOpacity
                  onPress={() => setFilterDrawerOpen((v: boolean) => !v)}
                  accessibilityLabel="Abrir ou fechar filtros"
                  style={[
                    styles.filterToggleBar,
                    {
                      backgroundColor: filterDrawerOpen ? colors.surface : colors.surfaceAlt,
                      borderColor: filterDrawerOpen ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <AppIcon
                    name="funnel"
                    size={12}
                    color={filterDrawerOpen || activeFilterCount > 0 ? colors.accent : colors.textMuted}
                  />
                  <AppIcon
                    name={filterDrawerOpen ? 'chevronUp' : 'chevronDown'}
                    size={13}
                    color={filterDrawerOpen ? colors.text : colors.textMuted}
                  />
                  {activeFilterCount > 0 && (
                    <View style={[styles.filterBadge, { backgroundColor: colors.accent }]}>
                      <Text style={[styles.filterBadgeText, { color: colors.accentText }]}>
                        {activeFilterCount}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            </View>
    </>
  );
}
