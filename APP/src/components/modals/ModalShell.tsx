import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, Text, TouchableOpacity, View } from 'react-native';
import { sanitizeExternalUrl } from '../../helpers';
import type { ThemeColors } from '../../types';
import { AppIcon } from '../AppIcon';
import { styles } from './styles';

export function openExternalUrl(url?: string, onOpenUrl?: (url: string) => void) {
  const safeUrl = sanitizeExternalUrl(url);
  if (!safeUrl) return;
  if (onOpenUrl) {
    onOpenUrl(safeUrl);
    return;
  }
  Linking.openURL(safeUrl).catch(() => {});
}

export function formatDateTime(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${min}`;
}

export interface ModalShellProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  colors: ThemeColors;
  headerRight?: ReactNode;
  inline?: boolean;
  children: ReactNode;
}

function ModalShell({
  visible,
  onClose,
  title,
  colors,
  headerRight,
  inline = false,
  children,
}: ModalShellProps) {
  const inner = (
    <KeyboardAvoidingView
      style={styles.overlay}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
            {title}
          </Text>
          <View style={styles.headerActions}>
            {headerRight}
            <TouchableOpacity
              onPress={onClose}
              style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt }]}
              accessibilityLabel="Fechar"
            >
              <AppIcon name="close" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        </View>
        {children}
      </View>
    </KeyboardAvoidingView>
  );

  if (inline) {
    if (!visible) return null;
    return <View style={styles.inlineModalRoot}>{inner}</View>;
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      {inner}
    </Modal>
  );
}

// ============================================================================
// 1. ReadingFormModal
// ============================================================================


export { ModalShell };
