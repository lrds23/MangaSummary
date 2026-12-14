// Consolidated chapter summary & cleanup helpers for notifications popover
const getUnreadChapterWorksCount = () => {
  if (!Array.isArray(readings)) return 0;
  let count = 0;
  for (const r of readings) {
    if (!r) continue;
    if (typeof isCompletedAndFullyRead === 'function' && isCompletedAndFullyRead(r)) continue;
    const toRead = globalThis.ReadingExtras?.computeChaptersToRead
      ? globalThis.ReadingExtras.computeChaptersToRead(r)
      : 0;
    if (toRead > 0) count++;
  }
  return count;
};

const runPopupChapterNotifsCleanup = async () => {
  if (!globalThis.ReadingExtras?.cleanupChapterNotifications) return false;
  const res = globalThis.ReadingExtras.cleanupChapterNotifications(notifications, readings, Date.now());
  if (!res || !res.changed) return false;
  notifications = res.notifications;
  await saveNotifications();
  updateNotificationsBadge();
  if (Array.isArray(res.removedIds) && res.removedIds.length > 0) {
    for (const id of res.removedIds) {
      await syncNotificationDelete(id);
    }
  }
  return true;
};

const renderChapterSummaryCard = (container, closePopoverFn) => {
  const count = getUnreadChapterWorksCount();
  if (!container || count <= 0) return 0;

  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'notif-summary-card';
  card.title = 'Filtrar obras com capítulos disponíveis para ler';

  const iconWrap = document.createElement('span');
  iconWrap.className = 'notif-summary-icon';
  iconWrap.innerHTML = heroIcon('sparkles', 15);

  const textEl = document.createElement('span');
  textEl.className = 'notif-summary-text';
  textEl.textContent = `${count} ${
    count === 1 ? 'obra com capítulos novos' : 'obras com capítulos novos'
  } — clique para filtrar`;

  card.append(iconWrap, textEl);
  card.addEventListener('click', () => {
    if (typeof switchTab === 'function') switchTab('list');
    if (typeof toggleUnreadChaptersFilter === 'function') {
      toggleUnreadChaptersFilter(true);
    } else {
      filterUnreadChaptersOnly = true;
      if (typeof renderList === 'function') renderList();
    }
    if (typeof closePopoverFn === 'function') closePopoverFn();
  });

  container.appendChild(card);
  return count;
};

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
