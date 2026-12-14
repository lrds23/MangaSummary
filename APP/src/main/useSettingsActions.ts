import { useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  PROVIDER_LABELS,
  connectCloudProvider, disconnectCloudProvider, getCloudConfig, isCloudConnected,
  saveCloudConfig, saveCloudPin, setCloudDestination, type CloudConnectOptions, type CloudDestination,
} from '../cloudSync';
import { getConfig, saveConfig, signInWithGoogle, signOut } from '../supabase';
import { normalizeGlobalMarinateRule } from '../helpers';
import type { GlobalMarinateRule, LayoutPreset, PaletteKey, ThemeMode } from '../types';
import { STORAGE_KEYS } from './constants';
export function useSettingsActions(s: any) {
  const { setPaletteKey, themeMode, setThemeMode, setLayoutPreset, setGlobalMarinateRule, persistRulesSnapshot, readings, notifications, searchEngines, setSupabaseConfig, setSession, cloudConfig, setCloudConfig, setCloudConnected, cloudConnecting, setCloudConnecting, cloudPin, setCloudPin, authLoading, setAuthLoading, setLastSyncedAt, setLastCloudSyncError, setCloudLoginVisible, appearanceUpdatedAtRef, showToast, latestStateRef, addSystemNotification, runSync, runSyncRef } = s;

  const handleToggleThemeMode = useCallback(async () => {
    const next: ThemeMode = themeMode === 'dark' ? 'light' : 'dark';
    const now = Date.now();
    appearanceUpdatedAtRef.current = now;
    setThemeMode(next);
    latestStateRef.current = { ...latestStateRef.current, themeMode: next };
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.MODE, next),
      AsyncStorage.setItem(STORAGE_KEYS.APPEARANCE_UPDATED_AT, String(now)),
    ]);
  }, [themeMode]);

  const handleSelectPalette = useCallback(async (key: PaletteKey) => {
    const now = Date.now();
    appearanceUpdatedAtRef.current = now;
    setPaletteKey(key);
    latestStateRef.current = { ...latestStateRef.current, paletteKey: key };
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.PALETTE, key),
      AsyncStorage.setItem(STORAGE_KEYS.APPEARANCE_UPDATED_AT, String(now)),
    ]);
  }, []);

  const handleSelectLayoutPreset = useCallback(async (preset: LayoutPreset) => {
    const now = Date.now();
    appearanceUpdatedAtRef.current = now;
    setLayoutPreset(preset);
    latestStateRef.current = { ...latestStateRef.current, layoutPreset: preset };
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.LAYOUT_PRESET, preset),
      AsyncStorage.setItem(STORAGE_KEYS.APPEARANCE_UPDATED_AT, String(now)),
    ]);
  }, []);

  // File-cloud destination handlers
  const handleSelectCloudDestination = useCallback(
    async (dest: CloudDestination) => {
      try {
        const updated = await setCloudDestination(dest);
        const connected = await isCloudConnected(dest);
        setCloudConfig(updated);
        setCloudConnected(connected);
        setLastCloudSyncError?.(null);
        latestStateRef.current = {
          ...latestStateRef.current,
          cloudConfig: updated,
          cloudConnected: connected,
        };
        showToast(`Destino alterado para ${PROVIDER_LABELS[dest]}.`, 'info');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao alterar destino.';
        showToast(msg, 'error');
      }
    },
    [showToast]
  );

  const handleConnectCloud = useCallback(
    async (dest: Exclude<CloudDestination, 'supabase'>, params: CloudConnectOptions) => {
      if (cloudConnecting) return;
      setCloudConnecting(true);
      try {
        await connectCloudProvider(dest, params);
        const updated = await getCloudConfig();
        const connected = await isCloudConnected(dest);
        setCloudConfig(updated);
        setCloudConnected(connected);
        setLastCloudSyncError?.(null);
        latestStateRef.current = {
          ...latestStateRef.current,
          cloudConfig: updated,
          cloudConnected: connected,
        };
        showToast(`${PROVIDER_LABELS[dest]} conectado com sucesso!`, 'success');
        if (connected) {
          await runSyncRef.current(
            latestStateRef.current.readings,
            latestStateRef.current.notifications,
            latestStateRef.current.searchEngines,
            false
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : `Falha ao conectar ${PROVIDER_LABELS[dest]}.`;
        showToast(msg, 'error');
        addSystemNotification('Erro ao conectar nuvem', msg, 'error');
      } finally {
        setCloudConnecting(false);
      }
    },
    [addSystemNotification, cloudConnecting, showToast]
  );

  const handleDisconnectCloud = useCallback(
    async (dest: Exclude<CloudDestination, 'supabase'>) => {
      try {
        const updated = await disconnectCloudProvider(dest);
        const connected = await isCloudConnected(dest);
        setCloudConfig(updated);
        setCloudConnected(connected);
        latestStateRef.current = {
          ...latestStateRef.current,
          cloudConfig: updated,
          cloudConnected: connected,
        };
        showToast(`${PROVIDER_LABELS[dest]} desconectado.`, 'info');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao desconectar.';
        showToast(msg, 'error');
      }
    },
    [showToast]
  );

  const handleSaveCloudPin = useCallback(
    async (pin: string) => {
      const clean = pin.trim();
      await saveCloudPin(clean);
      setCloudPin(clean);
      latestStateRef.current = { ...latestStateRef.current, cloudPin: clean };
      if (!clean && cloudConfig?.encryptWithPin) {
        const updated = await saveCloudConfig({ encryptWithPin: false });
        setCloudConfig(updated);
        latestStateRef.current = { ...latestStateRef.current, cloudConfig: updated };
      }
      showToast(clean ? 'PIN salvo.' : 'PIN removido.', 'info');
    },
    [cloudConfig?.encryptWithPin, showToast]
  );

  const handleToggleCloudEncrypt = useCallback(
    async (enabled: boolean, pin: string): Promise<boolean> => {
      const cleanPin = pin.trim();
      if (enabled && !cleanPin) {
        showToast('Defina um PIN antes de ativar a criptografia AES-GCM.', 'error');
        return false;
      }
      if (cleanPin && cleanPin !== cloudPin) {
        await saveCloudPin(cleanPin);
        setCloudPin(cleanPin);
        latestStateRef.current = { ...latestStateRef.current, cloudPin: cleanPin };
      }
      const updated = await saveCloudConfig({ encryptWithPin: enabled });
      setCloudConfig(updated);
      latestStateRef.current = { ...latestStateRef.current, cloudConfig: updated };
      return true;
    },
    [cloudPin, showToast]
  );

  // Auth handlers
  const handleSignInGoogle = useCallback(async () => {
    if (authLoading) return;
    setAuthLoading(true);
    try {
      const newSession = await signInWithGoogle();
      if (newSession) {
        setSession(newSession);
        showToast('Login realizado com sucesso!', 'success');
        await runSync(readings, notifications, searchEngines, true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao entrar com Google.';
      showToast(msg, 'error');
      addSystemNotification('Erro de autenticação', msg, 'error');
    } finally {
      setAuthLoading(false);
    }
  }, [addSystemNotification, authLoading, notifications, readings, runSync, searchEngines, showToast]);

  const handleSignOut = useCallback(async () => {
    await signOut();
    setSession(null);
    setLastSyncedAt(null);
    showToast('Você saiu da conta.', 'info');
  }, [showToast]);

  const handleSaveSupabase = useCallback(
    async (url: string, anonKey: string) => {
      await saveConfig(url, anonKey);
      const updated = await getConfig();
      setSupabaseConfig(updated);
      showToast('Configuração do Supabase salva.', 'success');
    },
    [showToast]
  );

  const handleCloudLoginSelectProvider = useCallback(
    async (provider: 'google' | 'onedrive' | 'dropbox') => {
      const prevDest: CloudDestination =
        latestStateRef.current.cloudConfig?.destination || 'supabase';
      await handleConnectCloud(provider, {});
      if (
        latestStateRef.current.cloudConnected &&
        latestStateRef.current.cloudConfig?.destination === provider
      ) {
        setCloudLoginVisible(false);
      } else if (latestStateRef.current.cloudConfig?.destination !== prevDest) {
        await handleSelectCloudDestination(prevDest);
      }
    },
    [handleConnectCloud, handleSelectCloudDestination]
  );

  const handleCloudLoginSelectSupabase = useCallback(async () => {
    setCloudLoginVisible(false);
    if (latestStateRef.current.cloudConfig?.destination !== 'supabase') {
      await handleSelectCloudDestination('supabase');
    }
    await handleSignInGoogle();
  }, [handleSelectCloudDestination, handleSignInGoogle]);

  const handleSaveGlobalMarinateRule = useCallback(
    async (nextRule: GlobalMarinateRule) => {
      const normalized: GlobalMarinateRule = {
        ...normalizeGlobalMarinateRule(nextRule),
        updatedAt: Date.now(),
      };
      setGlobalMarinateRule(normalized);
      latestStateRef.current = { ...latestStateRef.current, globalMarinateRule: normalized };
      await AsyncStorage.setItem(STORAGE_KEYS.GLOBAL_MARINATE_RULE, JSON.stringify(normalized));
      const cur = latestStateRef.current;
      await persistRulesSnapshot(cur.autoDomains, cur.siteRules, cur.searchHistory, normalized);
      showToast('Regra global de notificações salva.', 'success');
    },
    [persistRulesSnapshot, setGlobalMarinateRule, showToast]
  );

  // Reading CRUD

  return { handleToggleThemeMode, handleSelectPalette, handleSelectLayoutPreset, handleSaveGlobalMarinateRule, handleSelectCloudDestination, handleConnectCloud, handleDisconnectCloud, handleSaveCloudPin, handleToggleCloudEncrypt, handleSignInGoogle, handleSignOut, handleSaveSupabase, handleCloudLoginSelectProvider, handleCloudLoginSelectSupabase };
}
