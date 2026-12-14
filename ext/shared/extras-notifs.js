(() => {
  const X = (globalThis.__CT_Extras = globalThis.__CT_Extras || {});
  const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

  const parseNotifChapterFloat = (val) => {
    const n = parseFloat(String(val ?? '').replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const upsertGroupedChapterNotification = (notifications, item, latestChapter, now = Date.now()) => {
    const list = Array.isArray(notifications) ? notifications : [];
    if (!item || !item.id) {
      return { notifications: [...list], notification: null, changed: false, removedIds: [] };
    }

    const readingId = String(item.id);
    const targetId = `chap_${readingId}`;
    const latestStr = String(latestChapter ?? item.latestChapter ?? item.total_chapters ?? '').trim();
    const curNum = parseNotifChapterFloat(item.chapter ?? item.current_chapter);
    const latNum = parseNotifChapterFloat(latestStr);
    const delta = latNum > 0 ? Math.max(0, Math.round((latNum - curNum) * 100) / 100) : 0;

    if (delta <= 0) {
      return { notifications: [...list], notification: null, changed: false, removedIds: [] };
    }

    let existingPrimary = null;
    const remaining = [];
    const removedIds = [];

    for (const n of list) {
      if (!n) continue;
      const isSameWorkChapter =
        n.id === targetId ||
        (n.type === 'chapter' && String(n.readingId || '') === readingId);
      if (isSameWorkChapter) {
        if (!existingPrimary || n.id === targetId) {
          existingPrimary = n;
        }
        if (n.id && n.id !== targetId) {
          removedIds.push(n.id);
        }
      } else {
        remaining.push(n);
      }
    }

    const title = String(item.title || existingPrimary?.title || 'Obra').trim() || 'Obra';
    const deltaLabel = delta === 1 ? 'novo capítulo' : 'novos capítulos';
    const capLabel = latestStr || String(latNum);
    const message = `${title} • +${delta} ${deltaLabel} (até Cap. ${capLabel})`;

    const notif = {
      ...(existingPrimary || {}),
      id: targetId,
      type: 'chapter',
      readingId,
      title,
      chapter: capLabel,
      latestChapter: capLabel,
      delta,
      message,
      url: item.latestChapterUrl || item.url || existingPrimary?.url || '',
      isRead: false,
      read: false,
      readAt: 0,
      createdAt: now,
      updatedAt: now
    };

    return {
      notifications: [notif, ...remaining],
      notification: notif,
      changed: true,
      removedIds
    };
  };

  const cleanupChapterNotifications = (
    notifications,
    readings,
    now = Date.now(),
    retentionMs = THREE_DAYS_MS
  ) => {
    const list = Array.isArray(notifications) ? notifications : [];
    const readingMap = new Map();
    if (Array.isArray(readings)) {
      for (const r of readings) {
        if (r && r.id) readingMap.set(String(r.id), r);
      }
    }

    const nextList = [];
    const removedIds = [];
    const resolvedIds = [];

    for (const n of list) {
      if (!n) continue;
      if (n.type !== 'chapter') {
        nextList.push(n);
        continue;
      }

      const reading = n.readingId ? readingMap.get(String(n.readingId)) : null;
      const isRead = Boolean(n.isRead || n.read);

      if (reading) {
        const curNum = parseNotifChapterFloat(reading.chapter ?? reading.current_chapter);
        const latNum = parseNotifChapterFloat(
          n.latestChapter ?? n.chapter ?? reading.latestChapter ?? reading.total_chapters
        );
        if (latNum > 0 && curNum >= latNum) {
          if (n.id) {
            resolvedIds.push(n.id);
            removedIds.push(n.id);
          }
          continue;
        }
      }

      if (isRead) {
        const refTs = Number(n.readAt || n.updatedAt || n.createdAt) || 0;
        if (refTs > 0 && now - refTs >= retentionMs) {
          if (n.id) removedIds.push(n.id);
          continue;
        }
      }

      nextList.push(n);
    }

    return {
      notifications: nextList,
      removedIds,
      resolvedIds,
      changed: removedIds.length > 0 || resolvedIds.length > 0
    };
  };

  Object.assign(X, {
    upsertGroupedChapterNotification,
    cleanupChapterNotifications
  });
})();
