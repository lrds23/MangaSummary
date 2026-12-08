import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { PROVIDER_LABELS, type CloudDestination } from '../../cloudSync';
import { styles } from './styles';

export function renderSettingsCloudActions(ctx: any) {
  const {
    colors, activeDestination, handleConnectActiveProvider, cloudConnecting,
    cloudConnected, onDisconnectCloud, onSyncNow, syncing, onPushOnly, onPullOnly,
  } = ctx;
  return (
    <>
              <View style={[styles.syncBtnsRow, { marginTop: 6 }]}>
                <TouchableOpacity
                  onPress={() => void handleConnectActiveProvider(false)}
                  disabled={cloudConnecting}
                  accessibilityLabel={`Conectar ${PROVIDER_LABELS[activeDestination as CloudDestination]}`}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: colors.accent, opacity: cloudConnecting ? 0.6 : 1 },
                  ]}
                >
                  {cloudConnecting ? (
                    <ActivityIndicator size="small" color={colors.accentText} />
                  ) : (
                    <Text style={[styles.btnText, { color: colors.accentText }]}>
                      {cloudConnected ? 'Reconectar' : 'Conectar'}
                    </Text>
                  )}
                </TouchableOpacity>
                {cloudConnected && activeDestination !== 'webdav' && (
                  <TouchableOpacity
                    onPress={() => void handleConnectActiveProvider(true)}
                    disabled={cloudConnecting}
                    accessibilityLabel={`Trocar conta ${PROVIDER_LABELS[activeDestination as CloudDestination]}`}
                    style={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        opacity: cloudConnecting ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.btnText, { color: colors.text }]}>Trocar conta</Text>
                  </TouchableOpacity>
                )}
                {cloudConnected && (
                  <TouchableOpacity
                    onPress={() => void onDisconnectCloud?.(activeDestination)}
                    disabled={cloudConnecting}
                    accessibilityLabel={`Desconectar ${PROVIDER_LABELS[activeDestination as CloudDestination]}`}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: colors.surface, borderColor: colors.danger },
                    ]}
                  >
                    <Text style={[styles.btnText, { color: colors.danger }]}>Desconectar</Text>
                  </TouchableOpacity>
                )}
              </View>

              {cloudConnected && (
                <View style={[styles.syncBtnsRow, { marginTop: 4 }]}>
                  <TouchableOpacity
                    onPress={onSyncNow}
                    disabled={syncing}
                    accessibilityLabel="Sincronizar agora"
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: colors.accent, opacity: syncing ? 0.6 : 1 },
                    ]}
                  >
                    {syncing ? (
                      <ActivityIndicator size="small" color={colors.accentText} />
                    ) : (
                      <Text style={[styles.btnText, { color: colors.accentText }]}>
                        Sincronizar Agora
                      </Text>
                    )}
                  </TouchableOpacity>
                  {onPushOnly && (
                    <TouchableOpacity
                      onPress={onPushOnly}
                      disabled={syncing}
                      accessibilityLabel="Enviar dados para nuvem"
                      style={[
                        styles.secondaryBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border, opacity: syncing ? 0.6 : 1 },
                      ]}
                    >
                      <Text style={[styles.btnText, { color: colors.text }]}>Enviar ↑</Text>
                    </TouchableOpacity>
                  )}
                  {onPullOnly && (
                    <TouchableOpacity
                      onPress={onPullOnly}
                      disabled={syncing}
                      accessibilityLabel="Receber dados da nuvem"
                      style={[
                        styles.secondaryBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border, opacity: syncing ? 0.6 : 1 },
                      ]}
                    >
                      <Text style={[styles.btnText, { color: colors.text }]}>Receber ↓</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
    </>
  );
}
