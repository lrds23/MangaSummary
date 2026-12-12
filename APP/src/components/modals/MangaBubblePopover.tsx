import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import type { ThemeColors } from '../../types';
import { AppIcon } from '../AppIcon';
import {
  computeNotifPopoverLayout,
  measureAnchorRect,
  type NotifAnchorRect,
} from './notifPopoverPosition';

export interface MangaBubblePopoverProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  colors: ThemeColors;
  anchorRect?: NotifAnchorRect | null;
  anchorRef?: React.RefObject<any>;
  children: React.ReactNode;
}

export function MangaBubblePopover({
  visible,
  onClose,
  title,
  colors,
  anchorRect = null,
  anchorRef,
  children,
}: MangaBubblePopoverProps) {
  const { width: winW, height: winH } = useWindowDimensions();
  const [measuredAnchor, setMeasuredAnchor] = useState<NotifAnchorRect | null>(anchorRect);

  useEffect(() => {
    setMeasuredAnchor(anchorRect);
  }, [anchorRect]);

  useEffect(() => {
    if (!visible || !anchorRef?.current) return;
    measureAnchorRect(anchorRef.current, (rect) => {
      if (rect) setMeasuredAnchor(rect);
    });
  }, [visible, anchorRef, winW, winH]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const layout = useMemo(
    () => computeNotifPopoverLayout(measuredAnchor, winW, winH),
    [measuredAnchor, winW, winH]
  );

  const inkColor = colors.text;
  const shadowStyle =
    Platform.OS === 'web'
      ? ({ boxShadow: '4px 4px 0px rgba(15, 23, 42, 0.35)' } as Record<string, unknown>)
      : {
          shadowColor: '#000000',
          shadowOffset: { width: 4, height: 4 },
          shadowOpacity: 0.32,
          shadowRadius: 0,
          elevation: 8,
        };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={popoverStyles.root} pointerEvents="box-none">
        <Pressable
          style={popoverStyles.backdrop}
          onPress={onClose}
          accessibilityLabel="Fechar notificações"
        />
        <View
          testID="notif-speech-bubble"
          style={[
            popoverStyles.bubbleWrap,
            {
              left: layout.left,
              top: layout.top,
              width: layout.width,
              maxHeight: layout.maxHeight,
            },
          ]}
        >
          <View
            style={[
              popoverStyles.bubbleCard,
              shadowStyle,
              {
                backgroundColor: colors.surface,
                borderColor: inkColor,
                maxHeight: layout.maxHeight,
              },
            ]}
          >
            <View style={[popoverStyles.header, { borderBottomColor: colors.border }]}>
              <Text style={[popoverStyles.headerTitle, { color: colors.text }]} numberOfLines={1}>
                {title}
              </Text>
              <TouchableOpacity
                onPress={onClose}
                style={[popoverStyles.closeBtn, { backgroundColor: colors.surfaceAlt }]}
                accessibilityLabel="Fechar"
              >
                <AppIcon name="close" size={14} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            {children}
          </View>

          {layout.tailSide === 'right' ? (
            <View pointerEvents="none" style={[popoverStyles.tailRightWrap, { top: layout.tailOffset }]}>
              <View style={[popoverStyles.tailRightOuter, { borderLeftColor: inkColor }]} />
              <View style={[popoverStyles.tailRightInner, { borderLeftColor: colors.surface }]} />
            </View>
          ) : (
            <View pointerEvents="none" style={[popoverStyles.tailTopWrap, { left: layout.tailOffset }]}>
              <View style={[popoverStyles.tailTopOuter, { borderBottomColor: inkColor }]} />
              <View style={[popoverStyles.tailTopInner, { borderBottomColor: colors.surface }]} />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const popoverStyles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.14)',
  },
  bubbleWrap: {
    position: 'absolute',
  },
  bubbleCard: {
    borderWidth: 2,
    borderRadius: 14,
    overflow: 'hidden',
    flexShrink: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '800',
    flex: 1,
    marginRight: 8,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tailRightWrap: {
    position: 'absolute',
    right: -11,
    width: 12,
    height: 18,
  },
  tailRightOuter: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    borderTopWidth: 9,
    borderBottomWidth: 9,
    borderLeftWidth: 12,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  tailRightInner: {
    position: 'absolute',
    top: 1.5,
    left: 0,
    width: 0,
    height: 0,
    borderTopWidth: 7.5,
    borderBottomWidth: 7.5,
    borderLeftWidth: 9.5,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  tailTopWrap: {
    position: 'absolute',
    top: -11,
    width: 18,
    height: 12,
  },
  tailTopOuter: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    borderLeftWidth: 9,
    borderRightWidth: 9,
    borderBottomWidth: 12,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  tailTopInner: {
    position: 'absolute',
    top: 2.5,
    left: 1.5,
    width: 0,
    height: 0,
    borderLeftWidth: 7.5,
    borderRightWidth: 7.5,
    borderBottomWidth: 9.5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
});
