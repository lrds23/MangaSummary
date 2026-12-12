// Notifications Bell & Modal
const updateNotificationsBadge = () => {
  if (!notificationsBadge) return;
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  if (unreadCount > 0) {
    notificationsBadge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
    notificationsBadge.classList.remove('hidden');
  } else {
    notificationsBadge.textContent = '0';
    notificationsBadge.classList.add('hidden');
  }
  if (markAllNotifsReadBtn) markAllNotifsReadBtn.disabled = unreadCount === 0;
  if (clearAllNotifsBtn) clearAllNotifsBtn.disabled = notifications.length === 0;
};

const loadNotifications = async () => {
  try {
    const data = await chrome.storage.local.get(NOTIFICATIONS_KEY);
    notifications = Array.isArray(data[NOTIFICATIONS_KEY]) ? data[NOTIFICATIONS_KEY] : [];
  } catch {
    notifications = [];
  }
  updateNotificationsBadge();
};

const saveNotifications = () => chrome.storage.local.set({ [NOTIFICATIONS_KEY]: notifications });

const syncNotificationUpsert = async (notif) => {
  if (!window.SupabaseSync?.upsertNotification) return;
  await syncCloudAction(() => window.SupabaseSync.upsertNotification(notif), 'popup:upsertNotification', 'notifications');
};

const addSystemNotification = async ({ type = 'info', title, message = '', url = '' } = {}) => {
  const now = Date.now();
  const notif = {
    id: generateId(),
    type,
    title: title || 'Notificação',
    message: message || '',
    url: url || '',
    isRead: false,
    createdAt: now,
    updatedAt: now
  };
  notifications = [notif, ...notifications];
  await saveNotifications();
  updateNotificationsBadge();
  if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
    renderNotifications();
  }
  await syncNotificationUpsert(notif);
  return notif;
};

const syncNotificationDelete = async (id) => {
  await recordCloudTombstone('notifications', id);
  if (!window.SupabaseSync?.deleteNotification) return;
  await syncCloudAction(
    () => window.SupabaseSync.deleteNotification(id),
    'popup:deleteNotification',
    'notifications'
  );
};

const updateSelectNotifsBtnUI = () => {
  if (!selectNotifsBtn) return;
  selectNotifsBtn.textContent = notifSelectMode ? 'Cancelar' : 'Selecionar';
  selectNotifsBtn.classList.toggle('active', notifSelectMode);
  selectNotifsBtn.setAttribute('aria-pressed', String(notifSelectMode));
};

const closeNotificationsModal = () => {
  notifSelectMode = false;
  selectedNotifIds.clear();
  activeNotifKindFilters.clear();
  updateSelectNotifsBtnUI();
  if (notificationsModal) notificationsModal.classList.add('hidden');
  if (notificationsBtn) notificationsBtn.setAttribute('aria-expanded', 'false');
};

const NOTIF_KIND_ORDER = ['chapter', 'warn', 'error'];

const NOTIF_KIND_META = {
  chapter: { kind: 'chapter', label: 'Novo Cap.', filterLabel: 'Novo capítulo', icon: 'sparkles' },
  warn: { kind: 'warn', label: 'Aviso', filterLabel: 'Aviso', icon: 'info' },
  error: { kind: 'error', label: 'Erro', filterLabel: 'Erro', icon: 'alert' }
};

const resolveNotifKind = (n) => {
  const t = String(n?.type || '').toLowerCase();
  if (t === 'error') return NOTIF_KIND_META.error;
  if (t === 'chapter' || t === 'new_chapter') return NOTIF_KIND_META.chapter;
  return NOTIF_KIND_META.warn;
};

const getFilteredNotifications = () => {
  if (activeNotifKindFilters.size === 0) return notifications;
  return notifications.filter((n) => activeNotifKindFilters.has(resolveNotifKind(n).kind));
};

const updateNotifActionButtonsUI = (visibleNotifications = getFilteredNotifications()) => {
  const hasSelected = notifSelectMode && selectedNotifIds.size > 0;
  const hasFilter = activeNotifKindFilters.size > 0;
  const targetList = hasSelected
    ? visibleNotifications.filter((n) => selectedNotifIds.has(n.id))
    : visibleNotifications;

  if (markAllNotifsReadBtn) {
    markAllNotifsReadBtn.disabled = targetList.filter((n) => !n.isRead).length === 0;
    markAllNotifsReadBtn.title = hasSelected
      ? 'Marcar notificações selecionadas como lidas'
      : hasFilter
      ? 'Marcar notificações filtradas como lidas'
      : 'Marcar todas as notificações como lidas';
  }
  if (clearAllNotifsBtn) {
    clearAllNotifsBtn.disabled = targetList.length === 0;
    clearAllNotifsBtn.title = hasSelected
      ? 'Apagar notificações selecionadas'
      : hasFilter
      ? 'Apagar notificações filtradas'
      : 'Apagar todas as notificações';
  }
};

const renderNotifColorFilterBar = (presentKinds) => {
  if (!notifColorFilterBar) return;
  for (const activeKind of Array.from(activeNotifKindFilters)) {
    if (!presentKinds.has(activeKind)) activeNotifKindFilters.delete(activeKind);
  }

  const orderedKinds = NOTIF_KIND_ORDER.filter((k) => presentKinds.has(k));
  if (orderedKinds.length === 0) {
    notifColorFilterBar.innerHTML = '';
    notifColorFilterBar.classList.add('hidden');
    notifColorFilterBar.classList.remove('has-active');
    return;
  }

  notifColorFilterBar.innerHTML = '';
  notifColorFilterBar.classList.remove('hidden');
  notifColorFilterBar.classList.toggle('has-active', activeNotifKindFilters.size > 0);

  for (const kind of orderedKinds) {
    const meta = NOTIF_KIND_META[kind];
    const isActive = activeNotifKindFilters.has(kind);
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `notif-color-dot kind-${kind}`;
    if (isActive) dot.classList.add('active');
    const tooltip = `Filtrar: ${meta.filterLabel} (clique para ativar/desativar — seleção múltipla)`;
    dot.title = tooltip;
    dot.setAttribute('aria-label', tooltip);
    dot.setAttribute('aria-pressed', String(isActive));
    dot.addEventListener('click', () => {
      if (activeNotifKindFilters.has(kind)) activeNotifKindFilters.delete(kind);
      else activeNotifKindFilters.add(kind);
      notifSelectMode = false;
      selectedNotifIds.clear();
      updateSelectNotifsBtnUI();
      renderNotifications();
    });
    notifColorFilterBar.appendChild(dot);
  }

  if (activeNotifKindFilters.size > 0) {
    const clearFilterBtn = document.createElement('button');
    clearFilterBtn.type = 'button';
    clearFilterBtn.className = 'mini-btn notif-clear-filters-btn';
    clearFilterBtn.textContent = 'Limpar filtros';
    clearFilterBtn.title = 'Limpar filtros de tipo de notificação';
    clearFilterBtn.addEventListener('click', () => {
      activeNotifKindFilters.clear();
      notifSelectMode = false;
      selectedNotifIds.clear();
      updateSelectNotifsBtnUI();
      renderNotifications();
    });
    notifColorFilterBar.appendChild(clearFilterBtn);
  }
};

const setNotificationReadState = async (id, isRead) => {
  const idx = notifications.findIndex((n) => n.id === id);
  if (idx < 0) return;
  const updated = { ...notifications[idx], isRead, updatedAt: Date.now() };
  notifications[idx] = updated;
  await saveNotifications();
  updateNotificationsBadge();
  renderNotifications();
  syncNotificationUpsert(updated);
};

const renderNotifications = () => {
  if (!notificationsList) return;
  notificationsList.innerHTML = '';

  const presentKinds = new Set(notifications.map((n) => resolveNotifKind(n).kind));
  renderNotifColorFilterBar(presentKinds);

  const visibleNotifications = getFilteredNotifications();
  const visibleIds = new Set(visibleNotifications.map((n) => n.id));
  for (const sid of Array.from(selectedNotifIds)) {
    if (!visibleIds.has(sid)) selectedNotifIds.delete(sid);
  }

  updateNotifActionButtonsUI(visibleNotifications);

  const sorted = [...visibleNotifications].sort(
    (a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)
  );

  if (sorted.length === 0) {
    if (notificationsEmpty) notificationsEmpty.classList.remove('hidden');
    if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
      positionNotificationsPopover();
    }
    return;
  }
  if (notificationsEmpty) notificationsEmpty.classList.add('hidden');

  const frag = document.createDocumentFragment();

  for (const notif of sorted) {
    const { kind, label, icon } = resolveNotifKind(notif);
    const card = document.createElement('div');
    card.className = `notif-card notif-kind-${kind}`;
    if (!notif.isRead) card.classList.add('unread');
    if (notif.url || notifSelectMode) card.classList.add('clickable');

    const topBar = document.createElement('div');
    topBar.className = 'notif-card-top';

    const topLeft = document.createElement('div');
    topLeft.className = 'notif-card-top-left';

    if (notifSelectMode) {
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'notif-select-cb';
      cb.checked = selectedNotifIds.has(notif.id);
      cb.setAttribute('aria-label', `Selecionar ${notif.title || 'notificação'}`);
      cb.addEventListener('click', (e) => e.stopPropagation());
      cb.addEventListener('change', () => {
        if (cb.checked) selectedNotifIds.add(notif.id);
        else selectedNotifIds.delete(notif.id);
        updateNotifActionButtonsUI(visibleNotifications);
      });
      topLeft.appendChild(cb);
    }

    const badgeEl = document.createElement('span');
    badgeEl.className = `notif-type-badge kind-${kind}`;
    badgeEl.innerHTML = heroIcon(icon, 11);
    const badgeLabelEl = document.createElement('span');
    badgeLabelEl.textContent = label;
    badgeEl.appendChild(badgeLabelEl);
    topLeft.appendChild(badgeEl);

    const actions = document.createElement('div');
    actions.className = 'notif-card-actions';

    const toggleReadBtn = document.createElement('button');
    toggleReadBtn.type = 'button';
    toggleReadBtn.className = 'mini-btn';
    toggleReadBtn.textContent = notif.isRead ? 'Marcar não lida' : 'Marcar como lida';
    toggleReadBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await setNotificationReadState(notif.id, !notif.isRead);
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'mini-btn mini-btn-danger';
    deleteBtn.title = 'Excluir notificação';
    deleteBtn.innerHTML = heroIcon('close', 13);
    deleteBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      notifications = notifications.filter((n) => n.id !== notif.id);
      selectedNotifIds.delete(notif.id);
      await saveNotifications();
      updateNotificationsBadge();
      renderNotifications();
      syncNotificationDelete(notif.id);
    });

    actions.appendChild(toggleReadBtn);
    actions.appendChild(deleteBtn);
    topBar.append(topLeft, actions);

    const main = document.createElement('div');
    main.className = 'notif-card-main';

    const titleEl = document.createElement('div');
    titleEl.className = 'notif-card-title';
    titleEl.textContent = notif.title || 'Notificação';
    main.appendChild(titleEl);

    if (notif.message) {
      const msgEl = document.createElement('div');
      msgEl.className = 'notif-card-msg';
      msgEl.textContent = notif.message;
      main.appendChild(msgEl);
    }

    const metaEl = document.createElement('div');
    metaEl.className = 'notif-card-meta';
    const dateStr = notif.createdAt
      ? new Date(notif.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
      : '';
    const hasSafeUrl = isSafeHttpUrl(notif.url);
    metaEl.textContent = hasSafeUrl ? `${dateStr ? `${dateStr} • ` : ''}Clique para abrir` : dateStr;
    main.appendChild(metaEl);

    if (notifSelectMode) {
      card.addEventListener('click', () => {
        if (selectedNotifIds.has(notif.id)) selectedNotifIds.delete(notif.id);
        else selectedNotifIds.add(notif.id);
        renderNotifications();
      });
    } else if (hasSafeUrl) {
      card.addEventListener('click', async () => {
        chrome.tabs.create({ url: notif.url });
        if (!notif.isRead) await setNotificationReadState(notif.id, true);
      });
    }

    card.append(topBar, main);
    frag.appendChild(card);
  }

  notificationsList.appendChild(frag);
  if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
    positionNotificationsPopover();
  }
};

if (selectNotifsBtn) {
  selectNotifsBtn.addEventListener('click', () => {
    notifSelectMode = !notifSelectMode;
    if (!notifSelectMode) selectedNotifIds.clear();
    updateSelectNotifsBtnUI();
    renderNotifications();
  });
}

const positionNotificationsPopover = () => {
  const popover = $('notificationsPopover');
  if (!notificationsBtn || !popover) return;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = document.documentElement.clientHeight || window.innerHeight;
  const margin = 8;
  const gap = 12;
  popover.style.maxWidth = '';
  const btnRect = notificationsBtn.getBoundingClientRect();
  const availableLeft = btnRect.left - margin - gap;
  if (availableLeft >= 240) {
    popover.style.maxWidth = `${Math.min(332, Math.floor(availableLeft))}px`;
  }
  const popRect = popover.getBoundingClientRect();
  const left = Math.max(margin, Math.min(btnRect.left - popRect.width - gap, vw - popRect.width - margin));
  const btnCenterY = btnRect.top + btnRect.height / 2;
  const top = Math.max(margin, Math.min(btnCenterY - 26, vh - popRect.height - margin));
  const tailTop = Math.max(18, Math.min(btnCenterY - top, Math.max(18, popRect.height - 20)));
  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
  popover.style.setProperty('--notif-tail-top', `${Math.round(tailTop)}px`);
};

const openNotificationsModal = () => {
  if (!notificationsModal) return;
  if (!notificationsModal.classList.contains('hidden')) {
    closeNotificationsModal();
    return;
  }
  renderNotifications();
  notificationsModal.classList.remove('hidden');
  positionNotificationsPopover();
  if (notificationsBtn) notificationsBtn.setAttribute('aria-expanded', 'true');
};

window.addEventListener('resize', () => {
  if (notificationsModal && !notificationsModal.classList.contains('hidden')) positionNotificationsPopover();
});

if (notificationsBtn) notificationsBtn.addEventListener('click', openNotificationsModal);
if (closeNotificationsBtn) closeNotificationsBtn.addEventListener('click', closeNotificationsModal);
if (notificationsModal) {
  notificationsModal.addEventListener('click', (e) => {
    if (e.target === notificationsModal) closeNotificationsModal();
  });
}

