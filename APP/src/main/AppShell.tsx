import React from 'react';
import { ActivityIndicator, Image, Platform, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon } from '../components/AppIcon';
import { renderAppListBody } from './AppListBody';
import { renderAppListToolbar } from './AppListToolbar';
import { renderAppModals } from './AppModals';
import { renderSearchAndSitesTabs } from './AppSearchSitesTabs';
import { styles } from './styles';

export function AppShell({ ctx }: { ctx: any }) {
  const {
    colors, themeMode, isWide, isDesktopSidebar, activeTab, activeTabInfo, readings,
    renderSidebar, renderTabBar, renderHeaderActionIcons, renderSyncButtons,
    mobileMenuOpen, setMobileMenuOpen, syncDotColor, syncStatusLabel,
    setEditingReading, setFormModalVisible, setScheduleVisible, setStatsVisible,
    setHistoryVisible, setNotificationsVisible, setSettingsVisible,
    handleCheckUpdates, checkingUpdates, checkUpdatesProgress,
    handleRefreshAllCovers, refreshingCovers, refreshCoversProgress,
    unreadCount, showScrollTop, flatListRef, toast,
  } = ctx;

  const mainContent = (
    <View style={styles.content}>
      {activeTab === 'list' && (
        <View style={styles.tabPane}>
          {renderAppListToolbar(ctx)}
          {renderAppListBody(ctx)}
        </View>
      )}
      {renderSearchAndSitesTabs(ctx)}
    </View>
  );

  return (
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[
          styles.safeArea,
          {
            backgroundColor: colors.bg,
          },
        ]}
      >
        <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />

      {isDesktopSidebar ? (
        <View style={styles.desktopShell}>
          {renderSidebar()}
          <View style={styles.desktopMain}>
            <View
              style={[
                styles.desktopTopBar,
                { backgroundColor: colors.surface, borderBottomColor: colors.border },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <AppIcon name={activeTabInfo.icon} size={17} color={colors.accent} />
                <Text style={[styles.desktopTopBarTitle, { color: colors.text }]}>
                  {activeTabInfo.label}
                </Text>
              </View>
              {renderHeaderActionIcons()}
            </View>
            {mainContent}
          </View>
        </View>
      ) : (
        <View style={[styles.shell, isWide && styles.shellWide]}>
          {/* Header */}
          <View
            style={[
              styles.header,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}
          >
            <View style={styles.brandRow}>
              <Image source={require('../../assets/icon.png')} style={styles.brandIcon} />
              <View style={styles.brandCol}>
                <Text style={[styles.brandTitle, { color: colors.text }]}>ChapTrack</Text>
                <Text style={[styles.brandSub, { color: colors.textMuted }]}>
                  {readings.length} {readings.length === 1 ? 'obra' : 'obras'}
                </Text>
              </View>
            </View>

            {isWide && renderTabBar(true)}

            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={() => {
                  setEditingReading(null);
                  setFormModalVisible(true);
                }}
                accessibilityLabel="+ Nova leitura"
                style={[styles.newBtnHeader, { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.newBtnText, { color: colors.accentText }]}>+ Nova</Text>
              </TouchableOpacity>
              {renderHeaderActionIcons()}
              <TouchableOpacity
                onPress={() => setMobileMenuOpen((v: boolean) => !v)}
                accessibilityLabel="Abrir menu"
                style={[
                  styles.iconBtn,
                  {
                    backgroundColor: mobileMenuOpen ? colors.accent : colors.surfaceAlt,
                    borderColor: mobileMenuOpen ? colors.accent : colors.border,
                  },
                ]}
              >
                <AppIcon
                  name="bars3"
                  size={16}
                  color={mobileMenuOpen ? colors.accentText : colors.text}
                />
              </TouchableOpacity>
            </View>
          </View>

          {mobileMenuOpen && (
            <View
              style={[
                styles.mobileMenuDropdown,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <TouchableOpacity
                onPress={() => {
                  setMobileMenuOpen(false);
                  handleRefreshAllCovers();
                }}
                disabled={refreshingCovers}
                accessibilityLabel="Atualizar todas as capas"
                style={[styles.mobileMenuItem, refreshingCovers && { opacity: 0.6 }]}
              >
                {refreshingCovers ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <AppIcon name="refresh" size={15} color={colors.text} />
                )}
                <Text style={[styles.mobileMenuItemText, { color: colors.text }]}>
                  {refreshingCovers
                    ? refreshCoversProgress
                      ? `Atualizando... (${refreshCoversProgress.current}/${refreshCoversProgress.total})`
                      : 'Atualizando capas...'
                    : 'Atualizar capas'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMobileMenuOpen(false);
                  handleCheckUpdates();
                }}
                disabled={checkingUpdates}
                accessibilityLabel="Verificar novos capítulos"
                style={[styles.mobileMenuItem, checkingUpdates && { opacity: 0.6 }]}
              >
                <AppIcon name="sparkles" size={15} color={colors.text} />
                <Text style={[styles.mobileMenuItemText, { color: colors.text }]}>
                  {checkingUpdates
                    ? checkUpdatesProgress
                      ? `Verificando... (${checkUpdatesProgress.current}/${checkUpdatesProgress.total})`
                      : 'Verificando...'
                    : 'Verificar novos'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMobileMenuOpen(false);
                  setScheduleVisible(true);
                }}
                accessibilityLabel="Abrir agenda semanal"
                style={styles.mobileMenuItem}
              >
                <AppIcon name="calendar" size={15} color={colors.text} />
                <Text style={[styles.mobileMenuItemText, { color: colors.text }]}>Agenda</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMobileMenuOpen(false);
                  setStatsVisible(true);
                }}
                accessibilityLabel="Ver estatísticas"
                style={styles.mobileMenuItem}
              >
                <AppIcon name="chart" size={15} color={colors.text} />
                <Text style={[styles.mobileMenuItemText, { color: colors.text }]}>Estatísticas</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Compact Sync Strip */}
          <View
            style={[
              styles.syncBar,
              { backgroundColor: colors.bg, borderBottomColor: colors.border },
            ]}
          >
            <View style={styles.syncInfo}>
              <View style={[styles.syncDot, { backgroundColor: syncDotColor }]} />
              <Text style={[styles.syncText, { color: colors.textMuted }]} numberOfLines={1}>
                {syncStatusLabel}
              </Text>
            </View>
            {renderSyncButtons()}
          </View>

          {mainContent}

          {!isWide && renderTabBar()}
        </View>
      )}

      {activeTab === 'list' && showScrollTop && (
        <TouchableOpacity
          onPress={() => flatListRef.current?.scrollToOffset({ offset: 0, animated: true })}
          activeOpacity={0.85}
          accessibilityLabel="Voltar ao topo"
          style={[
            styles.scrollTopBtn,
            !isWide && styles.scrollTopBtnMobile,
            { backgroundColor: colors.accent },
          ]}
        >
          <AppIcon name="arrowUp" size={18} color={colors.accentText} />
        </TouchableOpacity>
      )}

      {/* Toast Feedback Banner */}
      {toast && (
        <View
          style={[
            styles.toast,
            !isWide && styles.toastMobile,
            {
              backgroundColor:
                toast.tone === 'error'
                  ? colors.danger
                  : toast.tone === 'success'
                    ? colors.success
                    : colors.surfaceAlt,
              borderColor: colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.toastText,
              { color: toast.tone === 'info' ? colors.text : '#ffffff' },
            ]}
          >
            {toast.message}
          </Text>
        </View>
      )}
      {renderAppModals(ctx)}
      </SafeAreaView>
  );
}
