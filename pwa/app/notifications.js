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
  };

  const saveNotifications = () => {
    try {
      localStorage.setItem(NOTIFS_STORAGE_KEY, JSON.stringify(notifications));
    } catch {}
    updateNotificationsBadge();
  };

  const loadNotifications = () => {
    try {
      const raw = localStorage.getItem(NOTIFS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      notifications = Array.isArray(parsed) ? parsed : [];
    } catch {
      notifications = [];
    }
    updateNotificationsBadge();
  };

  const syncSingleNotification = (notif) => {
    if (!notif || typeof window.SupabaseSync?.upsertNotification !== 'function') return;
    syncCloudAction(() => window.SupabaseSync.upsertNotification(notif), 'pwa:notifUpsert', 'notifications');
  };

  const deleteSingleNotification = (id) => {
    notifications = notifications.filter((n) => n.id !== id);
    if (typeof recordCloudTombstone === 'function') recordCloudTombstone(id, 'notifications');
    saveNotifications();
    renderNotificationsModal();
    if (typeof window.SupabaseSync?.deleteNotification === 'function') {
      syncCloudAction(() => window.SupabaseSync.deleteNotification(id), 'pwa:notifDelete', 'notifications');
    }
  };

  const addNotification = (payload) => {
    if (!payload?.id) return null;
    const existing = notifications.find((n) => n.id === payload.id);
    if (existing) return existing;
    const now = Date.now();
    const notif = {
      id: payload.id,
      type: payload.type || 'info',
      title: payload.title || 'Notificação',
      message: payload.message || '',
      url: payload.url || '',
      isRead: Boolean(payload.isRead),
      createdAt: payload.createdAt || now,
      updatedAt: payload.updatedAt || now
    };
    notifications.unshift(notif);
    if (notifications.length > 200) {
      notifications = notifications.slice(0, 200);
    }
    saveNotifications();
    if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
      renderNotificationsModal();
    }
    return notif;
  };

  const addSystemNotification = ({ type = 'info', title = 'Sistema', message = '', url = '' } = {}) => {
    const id = `sys_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const notif = addNotification({ id, type, title, message, url });
    if (notif) syncSingleNotification(notif);
    return notif;
  };

  const NOTIF_KIND_META = {
    chapter: { kind: 'chapter', label: 'Novo Cap.', icon: 'sparkles', colorName: 'Verde' },
    warn: { kind: 'warn', label: 'Aviso', icon: 'info', colorName: 'Amarelo' },
    error: { kind: 'error', label: 'Erro', icon: 'alert', colorName: 'Vermelho' }
  };
  const NOTIF_KIND_ORDER = ['chapter', 'warn', 'error'];

  const resolveNotifKind = (n) => {
    const t = String(n?.type || '').toLowerCase();
    if (t === 'error') return NOTIF_KIND_META.error;
    if (t === 'chapter' || t === 'new_chapter') return NOTIF_KIND_META.chapter;
    return NOTIF_KIND_META.warn;
  };

  const getFilteredNotifications = (list = notifications) => {
    if (!activeNotifKinds.size) return list;
    return list.filter((n) => activeNotifKinds.has(resolveNotifKind(n).kind));
  };

  const getNotifActionScope = () => {
    if (notifSelectMode && selectedNotifIds.size > 0) return 'selected';
    if (activeNotifKinds.size > 0) return 'filtered';
    return 'all';
  };

  const getNotifActionTargets = () => {
    const scope = getNotifActionScope();
    if (scope === 'selected') return notifications.filter((n) => selectedNotifIds.has(n.id));
    if (scope === 'filtered') return getFilteredNotifications();
    return notifications;
  };

  const updateNotifActionTooltips = () => {
    const scope = getNotifActionScope();
    if (markAllNotifsReadBtn) {
      markAllNotifsReadBtn.title = scope === 'selected'
        ? 'Marcar selecionadas como lidas'
        : scope === 'filtered' ? 'Marcar filtradas como lidas' : 'Marcar todas como lidas';
    }
    if (clearAllNotifsBtn) {
      clearAllNotifsBtn.title = scope === 'selected'
        ? 'Apagar selecionadas'
        : scope === 'filtered' ? 'Apagar filtradas' : 'Apagar todas';
    }
  };

  const resetNotifSelectionMode = () => {
    notifSelectMode = false;
    selectedNotifIds.clear();
    if (selectNotifsBtn) selectNotifsBtn.classList.remove('active');
  };

  const renderNotifColorFilters = (sorted) => {
    if (!notifColorFilters) return;
    notifColorFilters.innerHTML = '';
    if (!sorted.length) {
      activeNotifKinds.clear();
      notifColorFilters.classList.add('hidden');
      notifColorFilters.classList.remove('has-active-filters');
      if (notifFiltersBar) notifFiltersBar.classList.add('hidden');
      if (clearNotifFiltersBtn) clearNotifFiltersBtn.classList.add('hidden');
      return;
    }
    const presentKinds = new Set(sorted.map((n) => resolveNotifKind(n).kind));
    for (const kind of [...activeNotifKinds]) {
      if (!presentKinds.has(kind)) activeNotifKinds.delete(kind);
    }
    const frag = document.createDocumentFragment();
    for (const kind of NOTIF_KIND_ORDER.filter((k) => presentKinds.has(k))) {
      const meta = NOTIF_KIND_META[kind];
      const isActive = activeNotifKinds.has(kind);
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `notif-color-dot kind-${kind}${isActive ? ' active' : ''}`;
      dot.dataset.kind = kind;
      dot.setAttribute('aria-pressed', String(isActive));
      dot.title = `${meta.label} (${meta.colorName}) — clique para filtrar (seleção múltipla)`;
      dot.setAttribute('aria-label', `Filtrar por ${meta.label} (${meta.colorName}), seleção múltipla`);
      dot.addEventListener('click', () => {
        if (activeNotifKinds.has(kind)) activeNotifKinds.delete(kind);
        else activeNotifKinds.add(kind);
        resetNotifSelectionMode();
        renderNotificationsModal();
      });
      frag.appendChild(dot);
    }
    notifColorFilters.appendChild(frag);
    notifColorFilters.classList.toggle('has-active-filters', activeNotifKinds.size > 0);
    notifColorFilters.classList.remove('hidden');
    if (notifFiltersBar) notifFiltersBar.classList.remove('hidden');
    if (clearNotifFiltersBtn) clearNotifFiltersBtn.classList.toggle('hidden', activeNotifKinds.size === 0);
  };

  const closeNotificationsModal = () => {
    resetNotifSelectionMode();
    activeNotifKinds.clear();
    updateNotifActionTooltips();
    if (notificationsModal) notificationsModal.classList.add('hidden');
    if (notificationsBtn) notificationsBtn.setAttribute('aria-expanded', 'false');
  };

  const renderNotificationsModal = () => {
    if (!notificationsList) return;
    notificationsList.innerHTML = '';
    const sorted = [...notifications].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderNotifColorFilters(sorted);
    if (!sorted.length) {
      updateNotifActionTooltips();
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhuma notificação por enquanto.';
      notificationsList.appendChild(empty);
      return;
    }

    const visible = getFilteredNotifications(sorted);
    const frag = document.createDocumentFragment();
    for (const notif of visible) {
      const { kind, label, icon } = resolveNotifKind(notif);
      const isSelected = notifSelectMode && selectedNotifIds.has(notif.id);
      const card = document.createElement('div');
      const safeNotifUrl = getSafeHttpUrl(notif.url);
      card.className = `notif-card notif-kind-${kind}${notif.isRead ? '' : ' unread'}${isSelected ? ' selected' : ''}${safeNotifUrl || notifSelectMode ? ' clickable' : ''}`;

      const topRow = document.createElement('div');
      topRow.className = 'notif-card-top';

      const topLeft = document.createElement('div');
      topLeft.className = 'notif-card-top-left';

      if (notifSelectMode) {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'notif-select-cb';
        cb.checked = isSelected;
        cb.setAttribute('aria-label', `Selecionar notificação ${notif.title || ''}`);
        cb.addEventListener('click', (e) => e.stopPropagation());
        cb.addEventListener('change', () => {
          if (cb.checked) selectedNotifIds.add(notif.id);
          else selectedNotifIds.delete(notif.id);
          card.classList.toggle('selected', cb.checked);
          updateNotifActionTooltips();
        });
        topLeft.appendChild(cb);
      }

      const badge = document.createElement('span');
      badge.className = `notif-type-badge kind-${kind}`;
      badge.innerHTML = heroIcon(icon, 11);
      const badgeLabel = document.createElement('span');
      badgeLabel.textContent = label;
      badge.appendChild(badgeLabel);
      topLeft.appendChild(badge);

      const meta = document.createElement('div');
      meta.className = 'notif-card-meta';
      const ts = Number(notif.createdAt || notif.updatedAt || Date.now());
      meta.textContent = new Date(ts).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      topLeft.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'notif-card-actions';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'notif-action-btn';
      toggleBtn.textContent = notif.isRead ? 'Não lida' : 'Lida';
      toggleBtn.title = notif.isRead ? 'Marcar como não lida' : 'Marcar como lida';
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        notif.isRead = !notif.isRead;
        notif.updatedAt = Date.now();
        saveNotifications();
        renderNotificationsModal();
        syncSingleNotification(notif);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'notif-action-btn notif-delete-btn';
      delBtn.innerHTML = heroIcon('close', 14);
      delBtn.title = 'Excluir notificação';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectedNotifIds.delete(notif.id);
        deleteSingleNotification(notif.id);
      });

      actions.append(toggleBtn, delBtn);
      topRow.append(topLeft, actions);

      const body = document.createElement('div');
      body.className = 'notif-card-body';

      const title = document.createElement('div');
      title.className = 'notif-card-title';
      title.textContent = notif.title || 'Notificação';
      body.appendChild(title);

      if (notif.message) {
        const msg = document.createElement('div');
        msg.className = 'notif-card-msg';
        msg.textContent = notif.message;
        body.appendChild(msg);
      }

      card.append(topRow, body);

      if (notifSelectMode) {
        card.addEventListener('click', (e) => {
          if (e.target.closest('button, input')) return;
          if (selectedNotifIds.has(notif.id)) selectedNotifIds.delete(notif.id);
          else selectedNotifIds.add(notif.id);
          const cb = card.querySelector('.notif-select-cb');
          const nextChecked = selectedNotifIds.has(notif.id);
          if (cb) cb.checked = nextChecked;
          card.classList.toggle('selected', nextChecked);
          updateNotifActionTooltips();
        });
      } else if (safeNotifUrl) {
        card.addEventListener('click', () => {
          safeOpenUrl(safeNotifUrl);
          if (!notif.isRead) {
            notif.isRead = true;
            notif.updatedAt = Date.now();
            saveNotifications();
            renderNotificationsModal();
            syncSingleNotification(notif);
          }
        });
      }

      frag.appendChild(card);
    }
    notificationsList.appendChild(frag);
    updateNotifActionTooltips();
    positionNotificationsPopover();
  };

  const openNotificationsModal = () => {
    if (!notificationsModal) return;
    renderNotificationsModal();
    notificationsModal.classList.remove('hidden');
    if (notificationsBtn) notificationsBtn.setAttribute('aria-expanded', 'true');
    positionNotificationsPopover();
  };

  if (notificationsBtn) {
    notificationsBtn.addEventListener('click', () => {
      if (notificationsModal && !notificationsModal.classList.contains('hidden')) closeNotificationsModal();
      else openNotificationsModal();
    });
  }
  if (closeNotificationsBtn) closeNotificationsBtn.addEventListener('click', closeNotificationsModal);
  bindNotificationsPopoverDismiss(closeNotificationsModal);
  if (selectNotifsBtn) {
    selectNotifsBtn.addEventListener('click', () => {
      notifSelectMode = !notifSelectMode;
      if (!notifSelectMode) selectedNotifIds.clear();
      selectNotifsBtn.classList.toggle('active', notifSelectMode);
      renderNotificationsModal();
    });
  }
  if (clearNotifFiltersBtn) {
    clearNotifFiltersBtn.addEventListener('click', () => {
      activeNotifKinds.clear();
      resetNotifSelectionMode();
      renderNotificationsModal();
    });
  }
  if (markAllNotifsReadBtn) {
    markAllNotifsReadBtn.addEventListener('click', () => {
      const scope = getNotifActionScope();
      const targets = getNotifActionTargets();
      const now = Date.now();
      const updated = [];
      for (const n of targets) {
        if (!n.isRead) {
          n.isRead = true;
          n.updatedAt = now;
          updated.push(n);
        }
      }
      if (!updated.length) return;
      if (scope === 'selected') {
        for (const n of targets) selectedNotifIds.delete(n.id);
      }
      saveNotifications();
      renderNotificationsModal();
      for (const n of updated) {
        syncSingleNotification(n);
      }
    });
  }
  if (clearAllNotifsBtn) {
    clearAllNotifsBtn.addEventListener('click', () => {
      const targets = getNotifActionTargets();
      const targetIds = targets.map((n) => n.id).filter(Boolean);
      if (!targetIds.length) return;
      const removeSet = new Set(targetIds);
      notifications = notifications.filter((n) => !removeSet.has(n.id));
      if (typeof recordCloudTombstones === 'function') recordCloudTombstones(targetIds, 'notifications');
      for (const id of targetIds) selectedNotifIds.delete(id);
      saveNotifications();
      renderNotificationsModal();
      if (typeof window.SupabaseSync?.deleteNotification === 'function') {
        for (const id of targetIds) {
          syncCloudAction(() => window.SupabaseSync.deleteNotification(id), 'pwa:notifDelete', 'notifications');
        }
      }
    });
  }

