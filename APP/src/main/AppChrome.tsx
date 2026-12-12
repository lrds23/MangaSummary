import React, { useMemo } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { PROVIDER_LABELS, type CloudDestination } from '../cloudSync';
import type { ActiveTab } from './constants';
import { AppIcon, type AppIconName } from '../components/AppIcon';
import { measureAnchorRect } from '../components/modals/notifPopoverPosition';
import { styles } from './styles';

export function buildAppChrome(ctx: any) {
  const {
    colors, activeTab, setActiveTab, readings, notifications, unreadCount,
    syncing, lastSyncedAt, lastCloudSyncError, isWide, isDesktopSidebar, layoutPreset, session,
    cloudConnected, cloudConfig, runSync, setFormModalVisible, setEditingReading,
    setNotificationsVisible, setScheduleVisible, setStatsVisible, setHistoryVisible,
    notifBtnRef, setNotifAnchor,
    setSettingsVisible, setCloudLoginVisible, handleCheckUpdates, checkingUpdates, checkUpdatesProgress,
    handleRefreshAllCovers, refreshingCovers, refreshCoversProgress, mobileMenuOpen, setMobileMenuOpen,
    unreadNotifsCount, handleToggleThemeMode, themeMode, isSupabaseDestination, searchEngines,
    handleSignOut, authLoading, cloudConnecting, activeCloudDestination, isAnyCloudConnected,
  } = ctx;

  const syncDotColor = syncing
    ? colors.warning
    : lastCloudSyncError
      ? colors.danger
      : isAnyCloudConnected
        ? colors.success
        : colors.textMuted;

  const tabs: Array<{ key: ActiveTab; label: string; icon: AppIconName }> = [
    { key: 'list', label: 'Minha Lista', icon: 'book' },
    { key: 'search', label: 'Buscar', icon: 'search' },
    { key: 'sites', label: 'Sites', icon: 'link' },
  ];

  const renderTabBar = (inline = false) => {
    return (
      <View
        style={[
          inline ? styles.tabBarInline : styles.tabBar,
          !inline && (isWide ? styles.tabBarTop : styles.tabBarBottom),
          {
            backgroundColor: inline ? colors.surfaceAlt : colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              accessibilityLabel={tab.label}
              style={[
                inline ? styles.tabItemInline : styles.tabItem,
                active && {
                  borderColor: inline ? colors.border : colors.accent,
                  backgroundColor: inline ? colors.surface : colors.surfaceAlt,
                },
              ]}
            >
              <AppIcon
                name={tab.icon}
                size={15}
                color={active ? colors.accent : colors.textMuted}
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: active ? colors.accent : colors.textMuted },
                  active && styles.tabLabelActive,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderHeaderActionIcons = () => (
    <View style={styles.headerActions}>
      <TouchableOpacity
        ref={notifBtnRef}
        onPress={() => measureAnchorRect(notifBtnRef?.current, (rect) => { setNotifAnchor?.(rect); setNotificationsVisible(true); })}
        accessibilityLabel="Notificações"
        style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
      >
        <AppIcon name="bell" size={16} color={colors.text} />
        {unreadNotifsCount > 0 && (
          <View style={[styles.badge, { backgroundColor: colors.danger }]}>
            <Text style={styles.badgeText}>{unreadNotifsCount > 99 ? '99+' : unreadNotifsCount}</Text>
          </View>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        onPress={handleToggleThemeMode}
        accessibilityLabel="Alternar tema claro/escuro"
        style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
      >
        <AppIcon name={themeMode === 'dark' ? 'sun' : 'moon'} size={16} color={colors.text} />
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => setSettingsVisible(true)}
        accessibilityLabel="Configurações"
        style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
      >
        <AppIcon name="settings" size={16} color={colors.text} />
      </TouchableOpacity>
    </View>
  );

  const renderSyncButtons = () => (
    <View style={styles.syncActions}>
      {isSupabaseDestination ? (
        session ? (
          <>
            <TouchableOpacity
              onPress={() => runSync(readings, notifications, searchEngines, false)}
              disabled={syncing}
              accessibilityLabel="Sincronizar com a nuvem"
              style={[
                styles.syncActionBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {syncing ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Text style={[styles.syncActionText, { color: colors.text }]}>↻ Sync</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleSignOut}
              accessibilityLabel="Sair da conta"
              style={[
                styles.syncActionBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.syncActionText, { color: colors.textMuted }]}>Sair</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            disabled={authLoading || cloudConnecting}
            onPress={() => setCloudLoginVisible(true)}
            accessibilityLabel="Entrar e sincronizar"
            style={[
              styles.syncActionBtn,
              {
                backgroundColor: colors.accent,
                borderColor: colors.accent,
                opacity: authLoading || cloudConnecting ? 0.6 : 1,
              },
            ]}
          >
            <Text style={[styles.syncActionText, { color: colors.accentText }]}>
              {authLoading || cloudConnecting ? 'Entrando...' : 'Entrar'}
            </Text>
          </TouchableOpacity>
        )
      ) : cloudConnected ? (
        <>
          <TouchableOpacity
            onPress={() => runSync(readings, notifications, searchEngines, false)}
            disabled={syncing}
            accessibilityLabel={`Sincronizar com ${PROVIDER_LABELS[activeCloudDestination as CloudDestination]}`}
            style={[
              styles.syncActionBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {syncing ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Text style={[styles.syncActionText, { color: colors.text }]}>↻ Sync</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSettingsVisible(true)}
            accessibilityLabel="Configurar nuvem"
            style={[
              styles.syncActionBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.syncActionText, { color: colors.textMuted }]}>Nuvem</Text>
          </TouchableOpacity>
        </>
      ) : (
        <TouchableOpacity
          disabled={authLoading || cloudConnecting}
          onPress={() => setCloudLoginVisible(true)}
          accessibilityLabel="Entrar e sincronizar"
          style={[
            styles.syncActionBtn,
            {
              backgroundColor: colors.accent,
              borderColor: colors.accent,
              opacity: authLoading || cloudConnecting ? 0.6 : 1,
            },
          ]}
        >
          <Text style={[styles.syncActionText, { color: colors.accentText }]}>
            {authLoading || cloudConnecting ? 'Entrando...' : 'Entrar'}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const activeCloudAccountEmail = useMemo(() => {
    if (!cloudConfig || activeCloudDestination === 'supabase') return '';
    if (activeCloudDestination === 'webdav') {
      const w = cloudConfig.providers.webdav;
      return w?.connected ? w.username || '' : '';
    }
    const t = (cloudConfig.providers as any)[activeCloudDestination]?.token;
    return t?.accessToken ? t.accountEmail || t.accountName || '' : '';
  }, [cloudConfig, activeCloudDestination]);

  const syncStatusLabel = syncing
    ? 'Sincronizando...'
    : lastCloudSyncError
      ? `Erro sync: ${lastCloudSyncError}`
      : isSupabaseDestination
      ? session
        ? session.user?.email || 'Conectado'
        : 'Modo local'
      : cloudConnected
        ? activeCloudAccountEmail
          ? `${PROVIDER_LABELS[activeCloudDestination as CloudDestination]} • ${activeCloudAccountEmail}`
          : `${PROVIDER_LABELS[activeCloudDestination as CloudDestination]} conectado`
        : `${PROVIDER_LABELS[activeCloudDestination as CloudDestination]} (local)`;

  const activeTabInfo = tabs.find((t) => t.key === activeTab) || tabs[0];

  const renderSidebar = () => (
    <View
      style={[
        styles.sidebar,
        { backgroundColor: colors.surface, borderRightColor: colors.border },
      ]}
    >
      <View style={styles.sidebarTop}>
        <View style={styles.brandRow}>
          <Image source={require('../../assets/icon.png')} style={styles.sidebarBrandIcon} />
          <View style={styles.brandCol}>
            <Text style={[styles.brandTitle, { color: colors.text }]}>ChapTrack</Text>
            <Text style={[styles.brandSub, { color: colors.textMuted }]}>
              {readings.length} {readings.length === 1 ? 'obra' : 'obras'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => {
            setEditingReading(null);
            setFormModalVisible(true);
          }}
          accessibilityLabel="+ Nova leitura"
          style={[styles.sidebarNewBtn, { backgroundColor: colors.accent }]}
        >
          <Text style={[styles.sidebarNewBtnText, { color: colors.accentText }]}>+ Nova Leitura</Text>
        </TouchableOpacity>

        <View style={styles.sidebarNav}>
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                accessibilityLabel={tab.label}
                style={[
                  styles.sidebarNavItem,
                  active && {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: colors.border,
                  },
                ]}
              >
                <AppIcon
                  name={tab.icon}
                  size={15}
                  color={active ? colors.accent : colors.textMuted}
                />
                <Text
                  style={[
                    styles.sidebarNavLabel,
                    { color: active ? colors.accent : colors.textMuted },
                    active && styles.tabLabelActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.sidebarDivider, { backgroundColor: colors.border }]} />

        <View style={styles.sidebarNav}>
          <Text style={[styles.sidebarSectionLabel, { color: colors.textMuted }]}>Acesso rápido</Text>
          <TouchableOpacity
            onPress={() => setScheduleVisible(true)}
            accessibilityLabel="Abrir agenda semanal"
            style={styles.sidebarNavItem}
          >
            <AppIcon name="calendar" size={15} color={colors.textMuted} />
            <Text style={[styles.sidebarNavLabel, { color: colors.text }]}>Agenda</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setStatsVisible(true)}
            accessibilityLabel="Ver estatísticas"
            style={styles.sidebarNavItem}
          >
            <AppIcon name="chart" size={15} color={colors.textMuted} />
            <Text style={[styles.sidebarNavLabel, { color: colors.text }]}>Estatísticas</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleCheckUpdates}
            disabled={checkingUpdates}
            accessibilityLabel="Verificar novos capítulos"
            style={[styles.sidebarNavItem, checkingUpdates && { opacity: 0.6 }]}
          >
            {checkingUpdates ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <AppIcon name="refresh" size={15} color={colors.textMuted} />
            )}
            <Text style={[styles.sidebarNavLabel, { color: colors.text }]}>
              {checkingUpdates
                ? checkUpdatesProgress
                  ? `Verificando... (${checkUpdatesProgress.current}/${checkUpdatesProgress.total})`
                  : 'Verificando...'
                : 'Verificar novos'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleRefreshAllCovers}
            disabled={refreshingCovers}
            accessibilityLabel="Atualizar todas as capas"
            style={[styles.sidebarNavItem, refreshingCovers && { opacity: 0.6 }]}
          >
            {refreshingCovers ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <AppIcon name="refresh" size={15} color={colors.textMuted} />
            )}
            <Text style={[styles.sidebarNavLabel, { color: colors.text }]}>
              {refreshingCovers
                ? refreshCoversProgress
                  ? `Atualizando... (${refreshCoversProgress.current}/${refreshCoversProgress.total})`
                  : 'Atualizando capas...'
                : 'Atualizar capas'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View
        style={[
          styles.sidebarAccountCard,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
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
    </View>
  );


  return { syncDotColor, syncStatusLabel, renderTabBar, renderHeaderActionIcons, renderSyncButtons, renderSidebar, activeTabInfo };
}
