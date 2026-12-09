import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Platform, ScrollView, View } from 'react-native';
import { styles } from './src/main/styles';
import { buildAppChrome } from './src/main/AppChrome';
import { AppShell } from './src/main/AppShell';
import { useAppState } from './src/main/useAppState';
import { useAppBootEffect } from './src/main/useAppBootEffect';
import { useCloudSyncActions } from './src/main/useCloudSyncActions';
import { useSyncEngine } from './src/main/useSyncEngine';
import { useAppEffects } from './src/main/useAppEffects';
import { useSettingsActions } from './src/main/useSettingsActions';
import { useReadingActions } from './src/main/useReadingActions';
import { useNotificationsAndUpdates } from './src/main/useNotificationsAndUpdates';
import { useImportBackupDup } from './src/main/useImportBackupDup';
import { useFilteredList } from './src/main/useFilteredList';
import { useBulkAndEngines } from './src/main/useBulkAndEngines';

export default function App() {
  const s: any = useAppState();
  useAppBootEffect(s);
  Object.assign(s, useCloudSyncActions(s));
  Object.assign(s, useSyncEngine(s));
  useAppEffects(s);
  Object.assign(s, useSettingsActions(s));
  Object.assign(s, useReadingActions(s));
  Object.assign(s, useNotificationsAndUpdates(s));
  Object.assign(s, useImportBackupDup(s));
  Object.assign(s, useFilteredList(s));
  Object.assign(s, useBulkAndEngines(s));

  const isPcFilter = Platform.OS === 'web' && s.isWide;
  s.renderChipGroup = (children: React.ReactNode) =>
    isPcFilter ? (
      <View style={[styles.chipWrapRow, styles.chipWrapRowPc]}>{children}</View>
    ) : s.isWide ? (
      <View style={styles.chipWrapRow}>{children}</View>
    ) : (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
        {children}
      </ScrollView>
    );

  Object.assign(s, buildAppChrome(s));

  return (
    <SafeAreaProvider>
      <AppShell ctx={s} />
    </SafeAreaProvider>
  );
}
