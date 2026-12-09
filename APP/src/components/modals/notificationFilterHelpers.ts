import type { AppNotification, ThemeColors } from '../../types';

export type NotifFilterKey = 'chapter' | 'warning' | 'error';

export interface NotifMeta {
  key: NotifFilterKey;
  label: string;
  color: string;
  icon: 'alert' | 'sparkles' | 'info';
}

export interface NotifColorFilterOption extends NotifMeta {
  count: number;
}

const FILTER_ORDER: NotifFilterKey[] = ['chapter', 'warning', 'error'];

export function getNotifMeta(notif: AppNotification, colors: ThemeColors): NotifMeta {
  const rawType = String(notif.type || '').toLowerCase();
  if (rawType === 'error') {
    return { key: 'error', label: 'ERRO', color: colors.danger, icon: 'alert' };
  }
  if (rawType === 'chapter' || rawType === 'new_chapter') {
    return { key: 'chapter', label: 'NOVO CAP.', color: colors.success, icon: 'sparkles' };
  }
  return { key: 'warning', label: 'AVISO', color: colors.warning, icon: 'info' };
}

export function getPresentNotifFilters(
  notifications: AppNotification[],
  colors: ThemeColors
): NotifColorFilterOption[] {
  const map = new Map<NotifFilterKey, NotifColorFilterOption>();
  for (const notif of notifications) {
    const meta = getNotifMeta(notif, colors);
    const existing = map.get(meta.key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(meta.key, { ...meta, count: 1 });
    }
  }
  return FILTER_ORDER.map((key) => map.get(key)).filter(
    (item): item is NotifColorFilterOption => Boolean(item)
  );
}

export function filterNotificationsByKeys(
  notifications: AppNotification[],
  activeKeys: Set<NotifFilterKey>,
  colors: ThemeColors
): AppNotification[] {
  if (activeKeys.size === 0) return notifications;
  return notifications.filter((notif) => activeKeys.has(getNotifMeta(notif, colors).key));
}

export function getNotifFilterTooltip(
  option: NotifColorFilterOption,
  isActive: boolean
): string {
  const action = isActive ? 'remover filtro' : 'filtrar';
  return `${option.label} (${option.count}) — clique para ${action} (seleção múltipla)`;
}

export type NotifBulkScope = 'selected' | 'filtered' | 'all';

export interface NotifBulkScopeResult {
  scope: NotifBulkScope;
  targetIds: string[];
  markReadHint: string;
  deleteHint: string;
}

export function resolveNotifBulkActionScope(params: {
  selectMode: boolean;
  selectedIds: Set<string>;
  activeFilters: Set<NotifFilterKey>;
  visibleNotifications: AppNotification[];
  notifications: AppNotification[];
}): NotifBulkScopeResult {
  const { selectMode, selectedIds, activeFilters, visibleNotifications, notifications } = params;

  if (selectMode && selectedIds.size > 0) {
    return {
      scope: 'selected',
      targetIds: Array.from(selectedIds),
      markReadHint: 'Marcar notificações selecionadas como lidas',
      deleteHint: 'Apagar notificações selecionadas',
    };
  }

  if (activeFilters.size > 0) {
    return {
      scope: 'filtered',
      targetIds: visibleNotifications.map((n) => n.id),
      markReadHint: 'Marcar notificações filtradas como lidas',
      deleteHint: 'Apagar notificações filtradas',
    };
  }

  return {
    scope: 'all',
    targetIds: notifications.map((n) => n.id),
    markReadHint: 'Marcar todas as notificações como lidas',
    deleteHint: 'Apagar todas as notificações',
  };
}
