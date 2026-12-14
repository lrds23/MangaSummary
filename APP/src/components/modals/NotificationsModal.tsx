import React, { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type { AppNotification, ThemeColors } from '../../types';
import { AppIcon } from '../AppIcon';
import { formatDateTime, openExternalUrl } from './ModalShell';
import { MangaBubblePopover } from './MangaBubblePopover';
import type { NotifAnchorRect } from './notifPopoverPosition';
import {
  filterNotificationsByKeys,
  getNotifMeta,
  getPresentNotifFilters,
  resolveNotifBulkActionScope,
  type NotifFilterKey,
} from './notificationFilterHelpers';
import { NotifColorFilterBar } from './NotifColorFilterBar';
import { styles } from './styles';

export interface NotificationsModalProps {
  visible: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onMarkSelectedRead: (ids: string[]) => void;
  onDeleteSelected: (ids: string[]) => void;
  onToggleRead: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenUrl?: (url: string) => void;
  colors: ThemeColors;
  anchorRect?: NotifAnchorRect | null;
  anchorRef?: React.RefObject<any>;
  newChaptersCount?: number;
  onFilterNewChapters?: () => void;
}

export function NotificationsModal({
  visible,
  onClose,
  notifications,
  onMarkSelectedRead,
  onDeleteSelected,
  onToggleRead,
  onDelete,
  onOpenUrl,
  colors,
  anchorRect = null,
  anchorRef,
  newChaptersCount = 0,
  onFilterNewChapters,
}: NotificationsModalProps) {
  const alertNotifications = useMemo(
    () =>
      notifications.filter((n) => {
        const t = String(n.type || '').toLowerCase();
        return t !== 'chapter' && t !== 'new_chapter';
      }),
    [notifications]
  );
  const unreadCount = alertNotifications.filter((n) => !n.isRead).length;
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [activeFilters, setActiveFilters] = useState<Set<NotifFilterKey>>(() => new Set());

  const presentFilters = useMemo(
    () => getPresentNotifFilters(alertNotifications, colors),
    [alertNotifications, colors]
  );

  const visibleNotifications = useMemo(
    () => filterNotificationsByKeys(alertNotifications, activeFilters, colors),
    [alertNotifications, activeFilters, colors]
  );

  useEffect(() => {
    if (!visible) {
      setSelectMode(false);
      setSelectedIds(new Set());
      setActiveFilters(new Set());
    }
  }, [visible]);

  useEffect(() => {
    setActiveFilters((prev) => {
      if (prev.size === 0) return prev;
      const presentKeys = new Set(presentFilters.map((f) => f.key));
      const next = new Set<NotifFilterKey>();
      for (const key of prev) {
        if (presentKeys.has(key)) next.add(key);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [presentFilters]);

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validIds = new Set(visibleNotifications.map((n) => n.id));
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [visibleNotifications]);

  const toggleFilterKey = (key: NotifFilterKey) => {
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const clearFilters = () => {
    setActiveFilters(new Set());
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bulkScope = useMemo(
    () =>
      resolveNotifBulkActionScope({
        selectMode,
        selectedIds,
        activeFilters,
        visibleNotifications,
        notifications: alertNotifications,
      }),
    [selectMode, selectedIds, activeFilters, visibleNotifications, alertNotifications]
  );

  const handleBulkMarkRead = () => {
    if (bulkScope.targetIds.length === 0) return;
    onMarkSelectedRead(bulkScope.targetIds);
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  const handleBulkDelete = () => {
    if (bulkScope.targetIds.length === 0) return;
    onDeleteSelected(bulkScope.targetIds);
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  const { markReadHint, deleteHint } = bulkScope;

  return (
    <MangaBubblePopover
      visible={visible}
      onClose={onClose}
      title={`Notificações${unreadCount > 0 ? ` (${unreadCount})` : ''}`}
      colors={colors}
      anchorRect={anchorRect}
      anchorRef={anchorRef}
    >
      {alertNotifications.length > 0 ? (
        <View
          style={[
            styles.notifToolbar,
            { borderBottomColor: colors.border, backgroundColor: colors.surfaceAlt },
          ]}
        >
          <TouchableOpacity
            onPress={() => {
              setSelectMode((prev) => !prev);
              setSelectedIds(new Set());
            }}
            accessibilityLabel={selectMode ? 'Cancelar seleção' : 'Selecionar notificações'}
            style={[
              styles.notifToolbarBtn,
              {
                backgroundColor: selectMode ? colors.accent : colors.surface,
                borderColor: selectMode ? colors.accent : colors.border,
              },
            ]}
          >
            <AppIcon
              name={selectMode ? 'close' : 'check'}
              size={13}
              color={selectMode ? colors.accentText : colors.text}
            />
            <Text
              style={[
                styles.notifToolbarBtnText,
                { color: selectMode ? colors.accentText : colors.text },
              ]}
            >
              {selectMode
                ? `Cancelar${selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}`
                : 'Selecionar'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleBulkMarkRead}
            accessibilityLabel={markReadHint}
            accessibilityHint={markReadHint}
            {...(Platform.OS === 'web'
              ? ({ title: markReadHint, 'data-tooltip': markReadHint } as Record<string, unknown>)
              : {})}
            style={[
              styles.notifToolbarBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <AppIcon name="check" size={13} color={colors.accent} />
            <Text style={[styles.notifToolbarBtnText, { color: colors.accent }]}>
              Marcar como lidas
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleBulkDelete}
            accessibilityLabel={deleteHint}
            accessibilityHint={deleteHint}
            {...(Platform.OS === 'web'
              ? ({ title: deleteHint, 'data-tooltip': deleteHint } as Record<string, unknown>)
              : {})}
            style={[
              styles.notifToolbarBtn,
              { backgroundColor: colors.surface, borderColor: colors.danger + '66' },
            ]}
          >
            <AppIcon name="trash" size={13} color={colors.danger} />
            <Text style={[styles.notifToolbarBtnText, { color: colors.danger }]}>
              Apagar
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {alertNotifications.length > 0 ? (
        <NotifColorFilterBar
          options={presentFilters}
          activeFilters={activeFilters}
          totalCount={alertNotifications.length}
          visibleCount={visibleNotifications.length}
          onToggleFilter={toggleFilterKey}
          onClearFilters={clearFilters}
          colors={colors}
        />
      ) : null}

      <ScrollView style={[styles.body, { flexShrink: 1 }]} contentContainerStyle={styles.bodyContent}>
        {newChaptersCount > 0 ? (
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={() => onFilterNewChapters?.()}
            accessibilityLabel={`${newChaptersCount} ${newChaptersCount === 1 ? 'obra com capítulos novos' : 'obras com capítulos novos'} — clique para filtrar`}
            style={[
              styles.notifCardBlock,
              {
                backgroundColor: colors.success + '22',
                borderColor: colors.success + '88',
                borderLeftWidth: 4,
                borderLeftColor: colors.success,
              },
            ]}
          >
            <View style={styles.notifTopRow}>
              <View style={[styles.notifMetaBadge, { backgroundColor: colors.success + '24', borderColor: colors.success + '55' }]}>
                <AppIcon name="sparkles" size={11} color={colors.success} />
                <Text style={{ fontSize: 10, fontWeight: '700', color: colors.success }}>CAPÍTULOS</Text>
              </View>
              <AppIcon name="funnel" size={13} color={colors.success} />
            </View>
            <View style={styles.notifTextBlock}>
              <Text style={[styles.cardTitle, { color: colors.text, fontWeight: '700' }]}>
                {`${newChaptersCount} ${newChaptersCount === 1 ? 'obra com capítulos novos' : 'obras com capítulos novos'} — clique para filtrar`}
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}
        {alertNotifications.length === 0 && newChaptersCount === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Nenhuma notificação no momento.
            </Text>
          </View>
        ) : (
          visibleNotifications.map((notif) => {
            const hasUrl = Boolean(notif.url && notif.url.trim());
            const isSelected = selectedIds.has(notif.id);
            const notifMeta = getNotifMeta(notif, colors);
            const cardStyle = [
              styles.notifCardBlock,
              {
                backgroundColor: notif.isRead
                  ? notifMeta.color + '0F'
                  : notifMeta.color + '22',
                borderColor: isSelected
                  ? colors.accent
                  : notif.isRead
                    ? colors.border
                    : notifMeta.color + '88',
                borderLeftWidth: 4,
                borderLeftColor: isSelected ? colors.accent : notifMeta.color,
              },
            ];
  const cardInner = (
    <>
      <View style={styles.notifTopRow}>
        <View style={styles.notifTopLeft}>
          {selectMode ? (
            <TouchableOpacity
              onPress={() => toggleSelectId(notif.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected }}
              accessibilityLabel={isSelected ? 'Desmarcar notificação' : 'Selecionar notificação'}
              style={[
                styles.notifCheckbox,
                { borderColor: isSelected ? colors.accent : colors.border, backgroundColor: isSelected ? colors.accent : colors.surface },
              ]}
            >
              {isSelected ? <AppIcon name="check" size={12} color={colors.accentText} /> : null}
            </TouchableOpacity>
          ) : null}
          <View style={[styles.notifMetaBadge, { backgroundColor: notifMeta.color + '24', borderColor: notifMeta.color + '55' }]}>
            <AppIcon name={notifMeta.icon} size={11} color={notifMeta.color} />
            <Text style={{ fontSize: 10, fontWeight: '700', color: notifMeta.color }}>{notifMeta.label}</Text>
          </View>
        </View>
        <View style={styles.notifActions}>
          <TouchableOpacity
            onPress={() => onToggleRead(notif.id)}
            style={[styles.smallActionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel={notif.isRead ? 'Marcar como não lida' : 'Marcar como lida'}
          >
            {notif.isRead ? <Text style={{ fontSize: 12, color: colors.textMuted }}>○</Text> : <AppIcon name="check" size={14} color={colors.success} />}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onDelete(notif.id)}
            style={[styles.smallActionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel="Excluir notificação"
          >
            <AppIcon name="close" size={14} color={colors.danger} />
          </TouchableOpacity>
        </View>
      </View>
      <View style={styles.notifTextBlock}>
        <Text style={[styles.cardTitle, { color: colors.text, fontWeight: notif.isRead ? '600' : '700' }]} numberOfLines={2}>
          {!notif.isRead ? '● ' : ''}{notif.title}
        </Text>
        {notif.message ? <Text style={[styles.cardSub, { color: colors.textMuted }]}>{notif.message}</Text> : null}
        <Text style={[styles.cardMeta, { color: colors.textMuted }]}>
          {formatDateTime(notif.createdAt)}{!selectMode && hasUrl ? ' · Toque para abrir' : ''}
        </Text>
      </View>
    </>
  );

            if (selectMode || hasUrl) {
              return (
                <TouchableOpacity
                  key={notif.id}
                  activeOpacity={0.75}
                  accessibilityLabel={
                    selectMode
                      ? `Selecionar notificação: ${notif.title}`
                      : `Abrir notificação: ${notif.title}`
                  }
                  onPress={() => {
                    if (selectMode) {
                      toggleSelectId(notif.id);
                      return;
                    }
                    if (!notif.isRead) onToggleRead(notif.id);
                    openExternalUrl(notif.url, onOpenUrl);
                  }}
                  style={cardStyle}
                >
                  {cardInner}
                </TouchableOpacity>
              );
            }

            return (
              <View key={notif.id} style={cardStyle}>
                {cardInner}
              </View>
            );
          })
        )}
      </ScrollView>
    </MangaBubblePopover>
  );
}

