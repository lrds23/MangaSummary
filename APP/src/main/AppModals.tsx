import React from 'react';
import {
  CloudLoginModal,
  CoverRecoveryModal,
  HistoryModal,
  NotificationsModal,
  ReadingFormModal,
  ScheduleModal,
  SettingsModal,
  StatsModal,
} from '../components/Modals';

export function renderAppModals(ctx: any) {
  const {
    formModalVisible, setFormModalVisible, setEditingReading, handleSaveReading,
    editingReading, readings, colors,
    recoveringReading, setRecoveringReading, handleRetryCoverReload, handleSaveNewCoverUrl,
    notificationsVisible, setNotificationsVisible, notifications, handleToggleNotifRead,
    notifAnchor, notifBtnRef, newChaptersCount, setOnlyUnreadChapters, activeTab, setActiveTab,
    handleMarkSelectedNotifsRead, handleDeleteNotif, handleDeleteSelectedNotifs, openUrl,
    scheduleVisible, setScheduleVisible,
    statsVisible, setStatsVisible, isWide,
    historyVisible, setHistoryVisible, historyQuery, setHistoryQuery,
    settingsVisible, setSettingsVisible, themeMode, handleToggleThemeMode,
    paletteKey, handleSelectPalette, layoutPreset, handleSelectLayoutPreset,
    supabaseConfig, handleSaveSupabase, session, handleSignInGoogle,
    runSync, handlePushOnlySync, handlePullOnlySync, handleSignOut, syncing,
    searchEngines, activeCloudDestination, refreshBackupsList, cloudConfig, cloudConnected, cloudConnecting, cloudPin,
    handleSelectCloudDestination, handleConnectCloud, handleDisconnectCloud,
    handleToggleCloudEncrypt, handleSaveCloudPin, autoDomains,
    handleAddAutoDomain, handleRemoveAutoDomain, siteRules, handleRemoveSiteRule, handleSaveSiteRule, handleUnlockSiteRule,
    handleImportMalXml, handleImportAniList, autoBackups,
    handleCreateBackup, handleRestoreBackup, setAutoBackups,
    handleFindDuplicates, handleMergeDuplicateGroup,
    globalMarinateRule, handleSaveGlobalMarinateRule,
    cloudLoginVisible, setCloudLoginVisible, handleCloudLoginSelectProvider,
    handleCloudLoginSelectSupabase, authLoading,
  } = ctx;

  return (
    <>
      <ReadingFormModal
        visible={formModalVisible}
        onClose={() => {
          setFormModalVisible(false);
          setEditingReading(null);
        }}
        onSave={handleSaveReading}
        editing={editingReading}
        allReadings={readings}
        colors={colors}
        isWide={isWide}
      />

      <CoverRecoveryModal
        visible={Boolean(recoveringReading)}
        item={recoveringReading}
        colors={colors}
        onClose={() => setRecoveringReading(null)}
        onRetryReload={handleRetryCoverReload}
        onSaveNewCoverUrl={handleSaveNewCoverUrl}
      />

      <NotificationsModal
        visible={notificationsVisible}
        onClose={() => setNotificationsVisible(false)}
        notifications={notifications}
        onMarkSelectedRead={handleMarkSelectedNotifsRead}
        onDeleteSelected={handleDeleteSelectedNotifs}
        onToggleRead={handleToggleNotifRead}
        onDelete={handleDeleteNotif}
        onOpenUrl={openUrl}
        colors={colors}
        anchorRect={notifAnchor}
        anchorRef={notifBtnRef}
        newChaptersCount={newChaptersCount}
        onFilterNewChapters={() => {
          setOnlyUnreadChapters(true);
          if (activeTab !== 'list') setActiveTab('list');
          setNotificationsVisible(false);
        }}
      />

      <ScheduleModal
        visible={scheduleVisible}
        onClose={() => setScheduleVisible(false)}
        readings={readings}
        onSelectReading={(rd) => {
          setScheduleVisible(false);
          setEditingReading(rd);
          setFormModalVisible(true);
        }}
        colors={colors}
      />

      <StatsModal
        visible={statsVisible}
        onClose={() => setStatsVisible(false)}
        readings={readings}
        colors={colors}
      />

      <HistoryModal
        visible={historyVisible}
        onClose={() => setHistoryVisible(false)}
        readings={readings}
        initialQuery={historyQuery}
        onOpenUrl={openUrl}
        colors={colors}
      />

      <SettingsModal
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        colors={colors}
        themeMode={themeMode}
        onToggleThemeMode={handleToggleThemeMode}
        paletteKey={paletteKey}
        onSelectPalette={handleSelectPalette}
        layoutPreset={layoutPreset}
        onSelectLayoutPreset={handleSelectLayoutPreset}
        supabaseConfig={supabaseConfig}
        onSaveSupabase={handleSaveSupabase}
        session={session}
        syncing={syncing}
        onSignInGoogle={handleSignInGoogle}
        onSyncNow={() => runSync(readings, notifications, searchEngines, false)}
        onPushOnly={handlePushOnlySync}
        onPullOnly={handlePullOnlySync}
        onSignOut={handleSignOut}
        cloudConfig={cloudConfig}
        cloudConnected={cloudConnected}
        cloudConnecting={cloudConnecting}
        cloudPin={cloudPin}
        onSelectCloudDestination={handleSelectCloudDestination}
        onConnectCloud={handleConnectCloud}
        onDisconnectCloud={handleDisconnectCloud}
        onToggleCloudEncrypt={handleToggleCloudEncrypt}
        onSaveCloudPin={handleSaveCloudPin}
        autoDomains={autoDomains}
        onAddAutoDomain={handleAddAutoDomain}
        onRemoveAutoDomain={handleRemoveAutoDomain}
        siteRules={siteRules}
        onRemoveSiteRule={handleRemoveSiteRule}
        onSaveSiteRule={handleSaveSiteRule}
        onUnlockSiteRule={handleUnlockSiteRule}
        onImportMalXml={handleImportMalXml}
        onImportAniList={handleImportAniList}
        autoBackups={autoBackups}
        onCreateBackup={handleCreateBackup}
        onRestoreBackup={handleRestoreBackup}
        onRefreshBackups={refreshBackupsList}
        onFindDuplicates={handleFindDuplicates}
        onMergeDuplicateGroup={handleMergeDuplicateGroup}
        globalMarinateRule={globalMarinateRule}
        onSaveGlobalMarinateRule={handleSaveGlobalMarinateRule}
      />

      <CloudLoginModal
        visible={cloudLoginVisible}
        onClose={() => setCloudLoginVisible(false)}
        colors={colors}
        activeDestination={activeCloudDestination}
        connecting={cloudConnecting || authLoading}
        onSelectCloudProvider={handleCloudLoginSelectProvider}
        onSelectSupabase={handleCloudLoginSelectSupabase}
        onOpenSettings={() => {
          setCloudLoginVisible(false);
          setSettingsVisible(true);
        }}
      />
    </>
  );
}
