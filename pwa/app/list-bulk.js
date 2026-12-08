  if (selectModeBtn) {
    selectModeBtn.addEventListener('click', () => {
      selectMode = !selectMode;
      if (!selectMode) selectedIds.clear();
      selectModeBtn.classList.toggle('active', selectMode);
      renderList();
    });
  }

  if (bulkStatusSelect) {
    bulkStatusSelect.addEventListener('change', () => {
      const nextStatus = bulkStatusSelect.value;
      bulkStatusSelect.value = '';
      if (!nextStatus || selectedIds.size === 0) return;
      const now = Date.now();
      const updatedItems = [];
      readings = readings.map((r) => {
        if (!selectedIds.has(r.id)) return r;
        const updated = { ...r, status: nextStatus, updatedAt: now };
        updatedItems.push(updated);
        return updated;
      });
      saveReadings();
      renderList();
      for (const item of updatedItems) {
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'pwa:bulkStatus',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
      }
      showToast(`Status alterado para "${nextStatus}" em ${updatedItems.length} obra(s).`);
      addSystemNotification({
        type: 'bulk',
        title: 'Alteração em massa',
        message: `Status alterado para "${nextStatus}" em ${updatedItems.length} obra(s).`
      });
    });
  }

  if (bulkAddTagBtn) {
    bulkAddTagBtn.addEventListener('click', () => {
      if (selectedIds.size === 0) {
        showToast('Selecione ao menos uma obra.');
        return;
      }
      const rawTag = window.prompt('Digite a tag para adicionar às obras selecionadas:');
      const newTag = String(rawTag || '').trim();
      if (!newTag) return;
      const now = Date.now();
      const updatedItems = [];
      readings = readings.map((r) => {
        if (!selectedIds.has(r.id)) return r;
        const existingTags = parseTags(r.tags);
        if (!existingTags.some((t) => t.toLowerCase() === newTag.toLowerCase())) {
          existingTags.push(newTag);
        }
        const updated = { ...r, tags: existingTags.join(', '), updatedAt: now };
        updatedItems.push(updated);
        return updated;
      });
      saveReadings();
      renderList();
      for (const item of updatedItems) {
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'pwa:bulkTag',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
      }
      showToast(`Tag "${newTag}" adicionada a ${updatedItems.length} obra(s).`);
      addSystemNotification({
        type: 'bulk',
        title: 'Tag adicionada em massa',
        message: `Tag "${newTag}" adicionada a ${updatedItems.length} obra(s).`
      });
    });
  }

  if (bulkDeleteBtn) {
    bulkDeleteBtn.addEventListener('click', () => {
      if (selectedIds.size === 0) {
        showToast('Selecione ao menos uma obra.');
        return;
      }
      const count = selectedIds.size;
      if (!window.confirm(`Excluir ${count} obra(s) selecionada(s)?`)) return;
      const idsToDelete = Array.from(selectedIds);
      readings = readings.filter((r) => !selectedIds.has(r.id));
      if (globalThis.SecuritySync?.removeRelatedReference) {
        for (const id of idsToDelete) {
          readings = globalThis.SecuritySync.removeRelatedReference(readings, id);
        }
      }
      selectedIds.clear();
      saveReadings();
      renderList();
      for (const id of idsToDelete) {
        syncCloudAction(
          () => window.SupabaseSync.deleteReading(id),
          'pwa:bulkDelete',
          'readings',
          { type: 'delete', id }
        );
      }
      showToast(`${count} obra(s) excluída(s).`);
      addSystemNotification({
        type: 'bulk',
        title: 'Exclusão em massa',
        message: `${count} obra(s) excluída(s) da biblioteca.`
      });
    });
  }

  statusChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      filterStatus.value = chip.dataset.status;
      statusChips.forEach((c) => c.classList.toggle('active', c === chip));
      renderList();
    });
  });

  if (filterFavChip) {
    filterFavChip.addEventListener('click', () => {
      filterFavOnly = !filterFavOnly;
      filterFavChip.classList.toggle('active', filterFavOnly);
      renderList();
    });
  }

  if (filterTodayChip) {
    filterTodayChip.addEventListener('click', () => {
      filterTodayOnly = !filterTodayOnly;
      filterTodayChip.classList.toggle('active', filterTodayOnly);
      renderList();
    });
  }

  if (filterStalledChip) {
    filterStalledChip.addEventListener('click', () => {
      filterStalledOnly = !filterStalledOnly;
      filterStalledChip.classList.toggle('active', filterStalledOnly);
      renderList();
    });
  }

  if (toggleStatsBtn && statsPanel) {
    toggleStatsBtn.addEventListener('click', () => {
      const isHidden = statsPanel.classList.toggle('hidden');
      toggleStatsBtn.classList.toggle('active', !isHidden);
      if (!isHidden) renderStats();
    });
  }

