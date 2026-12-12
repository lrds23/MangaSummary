  const positionNotificationsPopover = () => {
    if (!notificationsModal || !notificationsBtn || notificationsModal.classList.contains('hidden')) return;
    const margin = 10;
    const gap = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const btnRect = notificationsBtn.getBoundingClientRect();
    const popRect = notificationsModal.getBoundingClientRect();
    const popW = popRect.width || Math.min(360, vw - margin * 2);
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
