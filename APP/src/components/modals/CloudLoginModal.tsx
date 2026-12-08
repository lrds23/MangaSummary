import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { CLOUD_DESTINATIONS, PROVIDER_LABELS, type CloudDestination } from '../../cloudSync';
import type { ThemeColors } from '../../types';
import { AppIcon, type AppIconName } from '../AppIcon';
import { ModalShell } from './ModalShell';
import { styles } from './styles';

export interface CloudLoginModalProps {
  visible: boolean;
  onClose: () => void;
  colors: ThemeColors;
  activeDestination: CloudDestination;
  connecting: boolean;
  onSelectCloudProvider: (provider: 'google' | 'onedrive' | 'dropbox') => void | Promise<void>;
  onSelectSupabase: () => void | Promise<void>;
  onOpenSettings: () => void;
}

const CLOUD_LOGIN_PROVIDERS: Array<{
  key: 'google' | 'onedrive' | 'dropbox';
  title: string;
  subtitle: string;
}> = [
  {
    key: 'google',
    title: 'Google Drive',
    subtitle: 'Sincronize usando sua conta Google',
  },
  {
    key: 'onedrive',
    title: 'OneDrive',
    subtitle: 'Sincronize usando sua conta Microsoft',
  },
  {
    key: 'dropbox',
    title: 'Dropbox',
    subtitle: 'Sincronize usando sua conta Dropbox',
  },
];

export function CloudLoginModal({
  visible,
  onClose,
  colors,
  activeDestination,
  connecting,
  onSelectCloudProvider,
  onSelectSupabase,
  onOpenSettings,
}: CloudLoginModalProps) {
  const [selectedProvider, setSelectedProvider] = useState<'google' | 'onedrive' | 'dropbox' | null>(null);

  useEffect(() => {
    if (!visible || !connecting) {
      setSelectedProvider(null);
    }
  }, [visible, connecting]);

  return (
    <ModalShell visible={visible} onClose={onClose} title="Entrar e Sincronizar" colors={colors}>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0, marginBottom: 6 }]}>
          Escolha o serviço de nuvem para fazer login e sincronizar sua biblioteca:
        </Text>

        <View style={styles.cloudLoginList}>
          {CLOUD_LOGIN_PROVIDERS.map((provider) => {
            const isActive = activeDestination === provider.key;
            const isThisConnecting = connecting && selectedProvider === provider.key;
            return (
              <TouchableOpacity
                key={provider.key}
                disabled={connecting}
                activeOpacity={0.85}
                accessibilityLabel={`Entrar com ${provider.title}`}
                onPress={() => {
                  setSelectedProvider(provider.key);
                  void onSelectCloudProvider(provider.key);
                }}
                style={[
                  styles.cloudLoginCard,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: isActive ? colors.accent : colors.border,
                    opacity: connecting && !isThisConnecting ? 0.55 : 1,
                  },
                ]}
              >
                <View style={styles.cloudLoginCardBody}>
                  <View style={styles.cloudLoginTitleRow}>
                    <Text style={[styles.cloudLoginTitle, { color: colors.text }]}>
                      {provider.title}
                    </Text>
                    {isActive && (
                      <View
                        style={[
                          styles.cloudLoginActiveBadge,
                          { backgroundColor: colors.accent },
                        ]}
                      >
                        <Text
                          style={[
                            styles.cloudLoginActiveBadgeText,
                            { color: colors.accentText },
                          ]}
                        >
                          Ativo
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.cloudLoginSub, { color: colors.textMuted }]}>
                    {provider.subtitle}
                  </Text>
                </View>

                {isThisConnecting ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <AppIcon
                    name="chevronRight"
                    size={16}
                    color={isActive ? colors.accent : colors.textMuted}
                  />
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {connecting && (
          <View style={styles.cloudLoginLoadingRow}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
              Conectando...
            </Text>
          </View>
        )}

        <View style={[styles.cloudLoginFooter, { borderTopColor: colors.border }]}>
          <TouchableOpacity
            disabled={connecting}
            onPress={() => void onSelectSupabase()}
            accessibilityLabel="Entrar com Supabase"
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                opacity: connecting ? 0.55 : 1,
              },
            ]}
          >
            <Text style={[styles.cloudLoginFooterBtnText, { color: colors.text }]}>
              Entrar com Supabase
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            disabled={connecting}
            onPress={onOpenSettings}
            accessibilityLabel="Abrir Configurações"
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                opacity: connecting ? 0.55 : 1,
              },
            ]}
          >
            <Text style={[styles.cloudLoginFooterBtnText, { color: colors.textMuted }]}>
              Configurações
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// Styles
// ============================================================================

