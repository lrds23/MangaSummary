(() => {
  const B = globalThis.__CT_PwaSupabase || {};
  window.SupabaseSync = {
    getConfig: B.getConfig,
    saveConfig: B.saveConfig,
    getSession: B.getSession,
    ensureValidSession: B.ensureValidSession,
    getRedirectUrl: B.getRedirectUrl,
    signInWithGoogle: B.signInWithGoogle,
    handleWebOAuthCallback: B.handleWebOAuthCallback,
    signOut: B.signOut,
    upsertReading: B.upsertReading,
    upsertBatch: B.upsertBatch,
    deleteReading: B.deleteReading,
    syncReadings: B.syncReadings,
    pushReadingsOnly: B.pushReadingsOnly,
    pullReadingsOnly: B.pullReadingsOnly,
    upsertSearchEngine: B.upsertSearchEngine,
    deleteSearchEngine: B.deleteSearchEngine,
    syncSearchEngines: B.syncSearchEngines,
    upsertNotification: B.upsertNotification,
    deleteNotification: B.deleteNotification,
    syncNotifications: B.syncNotifications,
    pushAppearance: B.pushAppearance,
    syncAppearance: B.syncAppearance,
    pushRulesMetadata: B.pushRulesMetadata,
    syncRulesMetadata: B.syncRulesMetadata
  };
})();
