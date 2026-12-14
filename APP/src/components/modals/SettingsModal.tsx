import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Share, Text, TouchableOpacity, View } from 'react-native';
import { PROVIDER_LABELS, resolveEffectiveClientId, type CloudDestination } from '../../cloudSync';
import { clearAppLogs, getAppLogsText, loadAppLogs } from '../../logger';
import type { Reading } from '../../types';
import { ModalShell } from './ModalShell';
import { renderSettingsAppearanceSection } from './SettingsAppearance';
import { renderSettingsCloudSection } from './SettingsCloud';
import { renderSettingsRulesImportSection } from './SettingsRulesImport';
import { renderSettingsSecuritySection } from './SettingsSecurity';
import { SettingsSiteRulesTab } from './SettingsSiteRulesTab';
import type { SettingsModalProps } from './SettingsTypes';
import { styles } from './styles';

export type { SettingsModalProps } from './SettingsTypes';

type SettingsTabKey = 'appearance' | 'cloud' | 'rules' | 'security' | 'general';

export function SettingsModal({
  visible,
  onClose,
  colors,
  themeMode,
  onToggleThemeMode,
  paletteKey,
  onSelectPalette,
  layoutPreset,
  onSelectLayoutPreset,
  supabaseConfig,
  onSaveSupabase,
  session,
  syncing = false,
  onSignInGoogle,
  onSyncNow,
  onPushOnly,
  onPullOnly,
  onSignOut,
  cloudConfig = null,
  cloudConnected = false,
  cloudConnecting = false,
  cloudPin = '',
  onSelectCloudDestination,
  onConnectCloud,
  onDisconnectCloud,
  onToggleCloudEncrypt,
  onSaveCloudPin,
  autoDomains = [],
  onAddAutoDomain,
  onRemoveAutoDomain,
  siteRules = {},
  onRemoveSiteRule,
  onSaveSiteRule,
  onUnlockSiteRule,
  onImportMalXml,
  onImportAniList,
  autoBackups = [],
  onCreateBackup,
  onRestoreBackup,
  onRefreshBackups,
  onFindDuplicates,
  onMergeDuplicateGroup,
  globalMarinateRule,
  onSaveGlobalMarinateRule,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabKey>('appearance');
  const [sbUrl, setSbUrl] = useState(supabaseConfig.url || '');
  const [sbKey, setSbKey] = useState(supabaseConfig.anonKey || '');
  const [savedMsg, setSavedMsg] = useState('');
  const [logsText, setLogsText] = useState('');
  const [newDomainInput, setNewDomainInput] = useState('');
  const [showMalPaste, setShowMalPaste] = useState(false);
  const [malXmlText, setMalXmlText] = useState('');
  const [aniListUser, setAniListUser] = useState('');
  const [importingMal, setImportingMal] = useState(false);
  const [importingAniList, setImportingAniList] = useState(false);
  const [importFeedback, setImportFeedback] = useState('');
  const [importError, setImportError] = useState('');
  const [duplicateGroups, setDuplicateGroups] = useState<Reading[][]>([]);
  const [dupChecked, setDupChecked] = useState(false);
  const [mergingDupIdx, setMergingDupIdx] = useState<number | null>(null);

  // File-cloud provider form states
  const activeDestination: CloudDestination = cloudConfig?.destination || 'supabase';
  const [oauthClientId, setOauthClientId] = useState('');
  const [oauthClientSecret, setOauthClientSecret] = useState('');
  const [showAdvancedCloud, setShowAdvancedCloud] = useState(false);
  const [davUrl, setDavUrl] = useState('');
  const [davUser, setDavUser] = useState('');
  const [davPass, setDavPass] = useState('');
  const [pinInput, setPinInput] = useState(cloudPin || '');
  const [cloudMsg, setCloudMsg] = useState('');
  const [cloudErr, setCloudErr] = useState('');

  const activeCloudAccountLabel = useMemo(() => {
    if (!cloudConfig || activeDestination === 'supabase') return '';
    if (activeDestination === 'webdav') {
      const w = cloudConfig.providers.webdav;
      return w?.connected ? w.username || w.url || '' : '';
    }
    const t = (cloudConfig.providers as any)[activeDestination]?.token;
    if (!t || !t.accessToken) return '';
    return t.accountEmail || t.accountName || '';
  }, [cloudConfig, activeDestination]);

  const refreshLogs = async () => {
    await loadAppLogs();
    setLogsText(getAppLogsText());
  };

  useEffect(() => {
    if (visible) {
      setSbUrl(supabaseConfig.url || '');
      setSbKey(supabaseConfig.anonKey || '');
      setSavedMsg('');
      setCloudMsg('');
      setCloudErr('');
      setPinInput(cloudPin || '');
      setImportFeedback('');
      setImportError('');
      setDuplicateGroups([]);
      setDupChecked(false);
      void refreshLogs();
      void onRefreshBackups?.();
    }
  }, [visible, supabaseConfig, cloudPin]);

  useEffect(() => {
    if (!visible || !cloudConfig) return;
    if (
      activeDestination === 'google' ||
      activeDestination === 'onedrive' ||
      activeDestination === 'dropbox'
    ) {
      const p = (cloudConfig.providers as any)[activeDestination];
      setOauthClientId(p?.clientId || '');
      setOauthClientSecret(p?.clientSecret || '');
    } else if (activeDestination === 'webdav') {
      const w = cloudConfig.providers.webdav;
      setDavUrl(w?.url || '');
      setDavUser(w?.username || '');
      setDavPass(w?.password || '');
    }
    setShowAdvancedCloud(false);
    setCloudMsg('');
    setCloudErr('');
  }, [visible, activeDestination, cloudConfig]);

  const handleSaveSupabase = () => {
    onSaveSupabase(sbUrl.trim(), sbKey.trim());
    setSavedMsg('Configuração Supabase salva.');
  };

  const handleConnectActiveProvider = async (switchAccount = false) => {
    if (!onConnectCloud || activeDestination === 'supabase') return;
    setCloudErr('');
    setCloudMsg('');
    if (activeDestination === 'webdav') {
      if (!davUrl.trim() || !davUser.trim() || !davPass.trim()) {
        setCloudErr('Preencha URL, usuário e senha de aplicativo do WebDAV.');
        return;
      }
      await onConnectCloud('webdav', {
        url: davUrl.trim(),
        username: davUser.trim(),
        password: davPass,
      });
      return;
    }
    const effectiveId = resolveEffectiveClientId(activeDestination, oauthClientId);
    if (!effectiveId) {
      setShowAdvancedCloud(true);
      setCloudErr(
        `Client ID padrão do ${PROVIDER_LABELS[activeDestination]} não configurado. Informe um Client ID em Configuração avançada.`
      );
      return;
    }
    const loginHint =
      !switchAccount && (activeDestination === 'google' || activeDestination === 'onedrive')
        ? session?.user?.email || ''
        : '';
    await onConnectCloud(activeDestination, {
      clientId: oauthClientId.trim(),
      clientSecret: oauthClientSecret.trim(),
      loginHint,
      switchAccount,
    });
  };

  const handleToggleEncrypt = async (nextVal: boolean) => {
    setCloudErr('');
    setCloudMsg('');
    const cleanPin = pinInput.trim();
    if (nextVal && !cleanPin) {
      setCloudErr('Defina um PIN abaixo antes de ativar a criptografia AES-GCM.');
      return;
    }
    if (onToggleCloudEncrypt) {
      const ok = await onToggleCloudEncrypt(nextVal, cleanPin);
      if (ok) {
        setCloudMsg(
          nextVal
            ? 'Criptografia AES-GCM ativada para o arquivo na nuvem.'
            : 'Criptografia desativada (arquivo apenas compactado em gzip).'
        );
      }
    }
  };

  const handleSavePinPress = async () => {
    setCloudErr('');
    setCloudMsg('');
    if (onSaveCloudPin) {
      await onSaveCloudPin(pinInput.trim());
      setCloudMsg(pinInput.trim() ? 'PIN salvo neste dispositivo.' : 'PIN removido.');
    }
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      color: colors.text,
    },
  ];

  const rulesCount = Object.keys(siteRules).length;
  const tabs: Array<{ key: SettingsTabKey; label: string }> = [
    { key: 'appearance', label: 'Aparência' },
    { key: 'cloud', label: 'Cloud' },
    { key: 'rules', label: rulesCount > 0 ? `Regras de URL (${rulesCount})` : 'Regras de URL' },
    { key: 'security', label: 'Segurança' },
    { key: 'general', label: 'Geral' },
  ];

  return (
    <ModalShell visible={visible} onClose={onClose} title="Configurações" colors={colors}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{
          flexGrow: 0,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          backgroundColor: colors.surface,
        }}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingVertical: 10,
          gap: 8,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              accessibilityLabel={`Aba ${tab.label}`}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.accent : colors.surfaceAlt,
                  borderColor: active ? colors.accent : colors.border,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? colors.accentText : colors.text }]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
      {activeTab === 'appearance' &&
        renderSettingsAppearanceSection({
          colors, layoutPreset, onSelectLayoutPreset, themeMode, onToggleThemeMode, paletteKey, onSelectPalette,
        })}
      {activeTab === 'cloud' &&
        renderSettingsCloudSection({
          colors, inputStyle, activeDestination, onSelectCloudDestination, cloudConfig,
          session, onSignInGoogle, onSignOut, showAdvancedCloud, setShowAdvancedCloud,
          sbUrl, setSbUrl, sbKey, setSbKey, savedMsg, handleSaveSupabase,
          oauthClientId, setOauthClientId, oauthClientSecret, setOauthClientSecret,
          davUrl, setDavUrl, davUser, setDavUser, davPass, setDavPass,
          pinInput, setPinInput, handleToggleEncrypt, handleSavePinPress,
          cloudErr, cloudMsg, activeCloudAccountLabel, handleConnectActiveProvider,
          cloudConnecting, cloudConnected, onDisconnectCloud, onSyncNow, syncing, onPushOnly, onPullOnly,
        })}
      {activeTab === 'rules' && (
        <SettingsSiteRulesTab
          colors={colors}
          inputStyle={inputStyle}
          siteRules={siteRules}
          onSaveSiteRule={onSaveSiteRule}
          onUnlockSiteRule={onUnlockSiteRule}
          onRemoveSiteRule={onRemoveSiteRule}
        />
      )}
      {activeTab === 'security' &&
        renderSettingsSecuritySection({
          colors, inputStyle, autoDomains, newDomainInput, setNewDomainInput, onAddAutoDomain, onRemoveAutoDomain,
          showMalPaste, setShowMalPaste, malXmlText, setMalXmlText, importingMal, setImportingMal,
          onImportMalXml, aniListUser, setAniListUser, importingAniList, setImportingAniList,
          onImportAniList, importFeedback, setImportFeedback, importError, setImportError,
        })}
      {activeTab === 'general' &&
        renderSettingsRulesImportSection({
          colors, autoBackups, onRefreshBackups, setSavedMsg, onCreateBackup, onRestoreBackup,
          duplicateGroups, setDuplicateGroups, dupChecked, setDupChecked,
          mergingDupIdx, setMergingDupIdx, onFindDuplicates, onMergeDuplicateGroup,
          globalMarinateRule, onSaveGlobalMarinateRule,
          cloudConfig, logsText, refreshLogs, clearAppLogs, setLogsText, Share, getAppLogsText,
        })}
      </ScrollView>
    </ModalShell>
  );
}
