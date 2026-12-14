  const positionNotificationsPopover = () => {
    if (!notificationsModal || !notificationsBtn || notificationsModal.classList.contains('hidden')) return;
    const margin = 10;
    const gap = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const btnRect = notificationsBtn.getBoundingClientRect();
    const popRect = notificationsModal.getBoundingClientRect();
    const popW = popRect.width || Math.min(395, vw - 24);
    const popH = popRect.height || Math.min(460, vh - margin * 2);
    const left = Math.max(margin, Math.min(btnRect.left - popW - gap, vw - popW - margin));
    const top = Math.max(margin, Math.min(btnRect.top - 8, vh - popH - margin));
    const tailTop = Math.max(16, Math.min((btnRect.top + btnRect.height / 2) - top, Math.max(16, popH - 22)));
    notificationsModal.style.left = `${Math.round(left)}px`;
    notificationsModal.style.top = `${Math.round(top)}px`;
    notificationsModal.style.setProperty('--tail-top', `${Math.round(tailTop)}px`);
  };

  let popoverDismissBound = false;

  const bindNotificationsPopoverDismiss = (onClose) => {
    if (popoverDismissBound) return;
    popoverDismissBound = true;
    document.addEventListener('click', (e) => {
      if (!notificationsModal || notificationsModal.classList.contains('hidden')) return;
      if (!e.target?.isConnected) return;
      if (!notificationsModal.contains(e.target) && !notificationsBtn?.contains(e.target)) {
        onClose();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && notificationsModal && !notificationsModal.classList.contains('hidden')) {
        onClose();
      }
    });
    window.addEventListener('resize', positionNotificationsPopover);
  };

  const runChapterNotificationsCleanup = ({ render = false } = {}) => {
    if (!globalThis.ReadingExtras?.cleanupChapterNotifications) return [];
    const { notifications: next, removedIds } = globalThis.ReadingExtras.cleanupChapterNotifications(
      notifications,
      readings
    );
    if (!removedIds.length) return [];
    notifications = next;
    if (typeof recordCloudTombstones === 'function') {
      recordCloudTombstones(removedIds, 'notifications');
    }
    saveNotifications();
    if (typeof window.SupabaseSync?.deleteNotification === 'function') {
      for (const id of removedIds) {
        syncCloudAction(() => window.SupabaseSync.deleteNotification(id), 'pwa:notifCleanup', 'notifications');
      }
    }
    if (render && notificationsModal && !notificationsModal.classList.contains('hidden')) {
      renderNotificationsModal();
    }
    return removedIds;
  };

  const buildChapterSummaryNotifCard = (count, onClick) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'notif-card notif-kind-chapter notif-chapter-summary unread clickable';
    const top = document.createElement('div');
    top.className = 'notif-card-top';
    const badge = document.createElement('span');
    badge.className = 'notif-type-badge kind-chapter';
    badge.innerHTML = `${heroIcon('sparkles', 11)}<span>Novos capítulos</span>`;
    top.appendChild(badge);
    const body = document.createElement('div');
    body.className = 'notif-card-body';
    const title = document.createElement('div');
    title.className = 'notif-card-title';
    title.textContent = `${count} ${count === 1 ? 'obra com capítulos novos' : 'obras com capítulos novos'} — clique para filtrar`;
    body.appendChild(title);
    card.append(top, body);
    card.addEventListener('click', onClick);
    return card;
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

  const setNotifReadState = (notif, isRead, ts = Date.now()) => {
    notif.isRead = Boolean(isRead);
    notif.read = notif.isRead;
    notif.readAt = notif.isRead ? ts : 0;
    notif.updatedAt = ts;
  };
