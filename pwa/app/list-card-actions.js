const buildPwaCardActions = (item) => {
      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'card-actions';

      const chapGroup = document.createElement('div');
      chapGroup.className = 'chap-group';

      const chapBadge = document.createElement('span');
      chapBadge.className = 'chap-badge';
      chapBadge.textContent = `Cap. ${item.chapter || '0'} / ${item.latestChapter || '???'}`;
      chapGroup.appendChild(chapBadge);
      actionsDiv.appendChild(chapGroup);

      const btnsDiv = document.createElement('div');
      btnsDiv.className = 'card-btns';

      const historyBtn = document.createElement('button');
      historyBtn.type = 'button';
      historyBtn.className = 'small-icon-btn';
      historyBtn.innerHTML = heroIcon('clock', 15);
      historyBtn.title = 'Histórico desta obra';
      historyBtn.setAttribute('aria-label', 'Histórico desta obra');
      historyBtn.addEventListener('click', () => openGlobalHistoryModal(item.title || ''));

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'small-icon-btn';
      setCustomOrHeroIcon(editBtn, appIcons.edit, '✏️', 'pencil', 15);
      editBtn.addEventListener('click', () => openEditModal(item));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-icon-btn';
      setCustomOrHeroIcon(delBtn, appIcons.delete, '🗑️', 'trash', 15);
      delBtn.addEventListener('click', () => {
        const prevSnapshot = [...readings];
        const deletedItem = item;
        readings = readings.filter((r) => r.id !== item.id);
        if (globalThis.SecuritySync?.removeRelatedReference) {
          readings = globalThis.SecuritySync.removeRelatedReference(readings, item.id);
        }
        selectedIds.delete(item.id);
        if (typeof recordCloudTombstone === 'function') recordCloudTombstone(item.id);
        saveReadings();
        renderList();

        if (pendingUndoDelete) {
          clearTimeout(pendingUndoDelete.timer);
          const pendingId = pendingUndoDelete.id;
          syncCloudAction(
            () => window.SupabaseSync.deleteReading(pendingId),
            'pwa:deleteSync',
            'readings',
            { type: 'delete', id: pendingId }
          );
        }

        const timer = setTimeout(() => {
          pendingUndoDelete = null;
          syncCloudAction(
            () => window.SupabaseSync.deleteReading(deletedItem.id),
            'pwa:deleteSync',
            'readings',
            { type: 'delete', id: deletedItem.id }
          );
        }, 4500);

        pendingUndoDelete = { id: deletedItem.id, timer };

        showToast(`"${deletedItem.title}" removida.`, () => {
          clearTimeout(timer);
          pendingUndoDelete = null;
          if (typeof removeCloudTombstone === 'function') removeCloudTombstone(deletedItem.id);
          readings = prevSnapshot;
          saveReadings();
          renderList();
          showToast('Exclusão desfeita!');
        });
      });

      btnsDiv.appendChild(historyBtn);
      btnsDiv.appendChild(editBtn);
      btnsDiv.appendChild(delBtn);
      actionsDiv.appendChild(btnsDiv);

  return actionsDiv;
};
