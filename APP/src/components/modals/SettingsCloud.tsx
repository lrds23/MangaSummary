import React from 'react';
import { ActivityIndicator, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { CLOUD_DESTINATIONS, PROVIDER_LABELS, getCloudRedirectUri, resolveEffectiveClientId, type CloudDestination } from '../../cloudSync';
import { getOAuthRedirectUri } from '../../supabase';
import { renderSettingsCloudActions } from './SettingsCloudActions';
import { styles } from './styles';

export function renderSettingsCloudSection(ctx: any) {
  const {
    colors, inputStyle, activeDestination, onSelectCloudDestination, cloudConfig,
    session, onSignInGoogle, onSignOut, showAdvancedCloud, setShowAdvancedCloud,
    sbUrl, setSbUrl, sbKey, setSbKey, savedMsg, handleSaveSupabase,
    oauthClientId, setOauthClientId, oauthClientSecret, setOauthClientSecret,
    davUrl, setDavUrl, davUser, setDavUser, davPass, setDavPass,
    pinInput, setPinInput, handleToggleEncrypt, handleSavePinPress,
    cloudErr, cloudMsg, activeCloudAccountLabel, onSyncNow, syncing, onPushOnly, onPullOnly, cloudConnected,
  } = ctx;
  return (
        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Conta e Sincronização</Text>

          <Text style={[styles.label, { color: colors.textMuted, marginTop: 2 }]}>
            Destino da Nuvem
          </Text>
          <View style={[styles.chipsWrap, { marginBottom: 10 }]}>
            {CLOUD_DESTINATIONS.map((dest) => {
              const active = activeDestination === dest;
              return (
                <TouchableOpacity
                  key={dest}
                  onPress={() => onSelectCloudDestination?.(dest)}
                  accessibilityLabel={`Selecionar destino: ${PROVIDER_LABELS[dest]}`}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.accent : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.accentText : colors.text },
                    ]}
                  >
                    {PROVIDER_LABELS[dest]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeDestination === 'supabase' ? (
            session ? (
              <>
                <Text style={[styles.helperText, { color: colors.textMuted, marginBottom: 10 }]}>
                  Conectado como: {session.user?.email || session.user?.id || 'Usuário'}
                </Text>
                <View style={styles.syncBtnsRow}>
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
                  <TouchableOpacity
                    onPress={onSignOut}
                    accessibilityLabel="Sair da conta"
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: colors.surface, borderColor: colors.danger },
                    ]}
                  >
                    <Text style={[styles.btnText, { color: colors.danger }]}>Sair</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <TouchableOpacity
                onPress={onSignInGoogle}
                accessibilityLabel="Entrar com Google"
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.btnText, { color: colors.accentText }]}>
                  Entrar com Google
                </Text>
              </TouchableOpacity>
            )
          ) : (
            <View style={{ gap: 8 }}>
              <Text
                style={[
                  styles.helperText,
                  { color: cloudConnected ? colors.success : colors.textMuted, marginTop: 0 },
                ]}
              >
                Status ({PROVIDER_LABELS[activeDestination as CloudDestination]}):{' '}
                {cloudConnected
                  ? activeCloudAccountLabel
                    ? `Conectado • ${activeCloudAccountLabel}`
                    : 'Conectado'
                  : 'Desconectado'}
              </Text>

              {activeDestination === 'webdav' ? (
                <>
                  <Text style={[styles.label, { color: colors.textMuted }]}>URL WebDAV</Text>
                  <TextInput
                    value={davUrl}
                    onChangeText={setDavUrl}
                    placeholder="https://cloud.exemplo.com/remote.php/dav/files/usuario"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    keyboardType="url"
                    style={inputStyle}
                  />

                  <Text style={[styles.label, { color: colors.textMuted }]}>Usuário</Text>
                  <TextInput
                    value={davUser}
                    onChangeText={setDavUser}
                    placeholder="usuario"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    style={inputStyle}
                  />

                  <Text style={[styles.label, { color: colors.textMuted }]}>
                    Senha de aplicativo
                  </Text>
                  <TextInput
                    value={davPass}
                    onChangeText={setDavPass}
                    placeholder="••••••••••••"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    secureTextEntry
                    style={inputStyle}
                  />
                </>
              ) : (
                <>
                  <TouchableOpacity
                    onPress={() => setShowAdvancedCloud((prev: boolean) => !prev)}
                    accessibilityLabel="Alternar configuração avançada do provedor"
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.surface,
                    }}
                  >
                    <Text style={[styles.labelInline, { color: colors.textMuted, fontSize: 12 }]}>
                      Configuração avançada (Client Secret)
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700' }}>
                      {showAdvancedCloud ? '▲' : '▼'}
                    </Text>
                  </TouchableOpacity>

                  {showAdvancedCloud && (
                    <View style={{ gap: 6, paddingTop: 4 }}>
                      <Text style={[styles.label, { color: colors.textMuted }]}>
                        Client Secret (opcional)
                      </Text>
                      <TextInput
                        value={oauthClientSecret}
                        onChangeText={setOauthClientSecret}
                        placeholder="Opcional (PKCE não exige)"
                        placeholderTextColor={colors.textMuted}
                        autoCapitalize="none"
                        secureTextEntry
                        style={inputStyle}
                      />

                      <Text style={[styles.label, { color: colors.textMuted }]}>
                        Redirect URI deste dispositivo
                      </Text>
                      <Text
                        selectable
                        style={[
                          styles.helperText,
                          {
                            color: colors.text,
                            backgroundColor: colors.surface,
                            padding: 8,
                            borderRadius: 6,
                            marginTop: 0,
                          },
                        ]}
                      >
                        {getCloudRedirectUri()}
                      </Text>
                    </View>
                  )}
                </>
              )}

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 8,
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                  gap: 10,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.labelInline, { color: colors.text, fontSize: 13 }]}>
                    Criptografar arquivo com PIN (AES-GCM)
                  </Text>
                  <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 2 }]}>
                    Opcional. Protege o arquivo library.ctpack com seu PIN.
                  </Text>
                </View>
                <Switch
                  value={Boolean(cloudConfig?.encryptWithPin)}
                  onValueChange={(v) => void handleToggleEncrypt(v)}
                  trackColor={{ false: colors.border, true: colors.accent }}
                />
              </View>

              <Text style={[styles.label, { color: colors.textMuted, marginTop: 8 }]}>
                Segurança (PIN)
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  value={pinInput}
                  onChangeText={setPinInput}
                  placeholder="PIN para criptografia (AES-GCM)"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  secureTextEntry
                  style={[...inputStyle, styles.flex1]}
                />
                <TouchableOpacity
                  onPress={() => void handleSavePinPress()}
                  accessibilityLabel="Salvar PIN"
                  style={[
                    styles.secondaryBtn,
                    {
                      flex: 0,
                      paddingHorizontal: 14,
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.btnText, { color: colors.text, fontSize: 12 }]}>
                    Salvar PIN
                  </Text>
                </TouchableOpacity>
              </View>

              {cloudErr ? (
                <Text style={[styles.helperText, { color: colors.danger, marginTop: 2 }]}>
                  {cloudErr}
                </Text>
              ) : null}
              {cloudMsg ? (
                <Text style={[styles.helperText, { color: colors.success, marginTop: 2 }]}>
                  {cloudMsg}
                </Text>
              ) : null}

      {renderSettingsCloudActions(ctx)}
            </View>
          )}
        </View>
  );
}
