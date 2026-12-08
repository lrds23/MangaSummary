const createReadingCardActions = (item, itemRule, cardHref) => {
    // Actions
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'card-actions';

    const chapGroup = document.createElement('div');
    chapGroup.className = 'chap-group';

    const chapBadge = document.createElement('span');
    chapBadge.className = 'chap-badge';
    chapBadge.textContent = `Cap. ${item.chapter || '0'} / ${item.latestChapter || '???'}`;
    chapGroup.appendChild(chapBadge);
    actionsDiv.appendChild(chapGroup);

    if (item.latestChapter) {
      const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
      const latNum = parseFloat(String(item.latestChapter).replace(',', '.'));
      if (!Number.isNaN(latNum) && (Number.isNaN(curNum) || latNum > curNum)) {
        const nextNum = Number.isNaN(curNum) ? 1 : Math.floor(curNum) + 1;
        const nextChap = nextNum <= latNum ? String(nextNum) : String(item.latestChapter);
        const nextHref =
          nextChap === String(item.latestChapter) && item.latestChapterUrl
            ? item.latestChapterUrl
            : globalThis.SiteRules
              ? globalThis.SiteRules.ensureChapterUrl(
                  item.url,
                  nextChap,
                  itemRule,
                  item.latestChapterUrl || item.history?.[0]?.url || ''
                )
              : cardHref;
        const newChapLink = document.createElement('a');
        newChapLink.className = 'pill pill-new-chap';
        newChapLink.href = nextHref;
        newChapLink.target = '_blank';
        newChapLink.rel = 'noopener noreferrer';
        newChapLink.innerHTML = heroIcon('sparkles', 11);
        newChapLink.appendChild(document.createTextNode(` Cap. ${nextChap}`));
        newChapLink.title = `Abrir novo capítulo (${nextChap})`;
        actionsDiv.appendChild(newChapLink);
      }
    }

    const btnsDiv = document.createElement('div');
    btnsDiv.className = 'card-btns';

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = `fav-btn${item.isFavorite ? ' active' : ''}`;
    favBtn.title = item.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
    favBtn.innerHTML = heroIcon(item.isFavorite ? 'star' : 'starOutline', 15);
    favBtn.addEventListener('click', async () => {
      item.isFavorite = !item.isFavorite;
      item.updatedAt = Date.now();
      await saveReadings();
      syncCloudAction(
        () => window.SupabaseSync.upsertReading(item),
        'popup:favSync',
        'readings',
        { type: 'upsert', id: item.id, item }
      );
      renderList();
    });

    const historyBtn = document.createElement('button');
    historyBtn.type = 'button';
    historyBtn.className = 'small-icon-btn';
    historyBtn.title = 'Histórico desta obra';
    historyBtn.innerHTML = heroIcon('clock', 14);
    historyBtn.addEventListener('click', () => {
      openGlobalHistoryModal(item.title || '');
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'small-icon-btn';
    editBtn.title = 'Editar';
    setAppIconContent(editBtn, 'edit', 'pencil', 14);
    editBtn.addEventListener('click', () => {
      populateForm(item);
      setBanner('update', 'Editando registro salvo.');
      switchTab('save');
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'small-icon-btn delete';
    delBtn.title = 'Excluir';
    setAppIconContent(delBtn, 'delete', 'trash', 14);
    delBtn.addEventListener('click', async () => {
      const deletedItem = item;
      const prevReadings = readings;
      readings = readings.filter((r) => r.id !== item.id);
      if (globalThis.SecuritySync?.removeRelatedReference) {
        readings = globalThis.SecuritySync.removeRelatedReference(readings, item.id);
      }
      selectedReadingIds.delete(item.id);
      await saveReadings();
      renderList();

      if (pendingUndoDelete) {
        clearTimeout(pendingUndoDelete.timer);
        const prevId = pendingUndoDelete.id;
        await recordCloudTombstone('readings', prevId);
        syncCloudAction(
          () => window.SupabaseSync.deleteReading(prevId),
          'popup:deleteSync',
          'readings',
          { type: 'delete', id: prevId }
        );
      }

      const timer = setTimeout(async () => {
        pendingUndoDelete = null;
        await recordCloudTombstone('readings', deletedItem.id);
        syncCloudAction(
          () => window.SupabaseSync.deleteReading(deletedItem.id),
          'popup:deleteSync',
          'readings',
          { type: 'delete', id: deletedItem.id }
        );
      }, 4500);

      pendingUndoDelete = { id: deletedItem.id, timer };

      showToast(`"${deletedItem.title}" removida.`, async () => {
        clearTimeout(timer);
        pendingUndoDelete = null;
        readings = prevReadings;
        await saveReadings();
        renderList();
        showToast('Exclusão desfeita!');
      });
    });

    btnsDiv.appendChild(favBtn);
    btnsDiv.appendChild(historyBtn);
    btnsDiv.appendChild(editBtn);
    btnsDiv.appendChild(delBtn);
    actionsDiv.appendChild(btnsDiv);

  return actionsDiv;
};
