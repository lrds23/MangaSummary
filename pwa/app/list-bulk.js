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
      if (typeof recordCloudTombstones === 'function') recordCloudTombstones(idsToDelete);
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

  if (quickNewChaptersBtn) {
    quickNewChaptersBtn.addEventListener('click', () => {
      filterNewChaptersOnly = !filterNewChaptersOnly;
      syncNewChaptersFilterUI();
      renderList();
    });
  }

  if (filterChaptersToRead) {
    filterChaptersToRead.addEventListener('change', () => {
      filterNewChaptersOnly = filterChaptersToRead.value === 'new';
      syncNewChaptersFilterUI();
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

  if (toggleCompletedBtn) {
    toggleCompletedBtn.addEventListener('click', () => {
      showCompletedOnly = !showCompletedOnly;
      toggleCompletedBtn.classList.toggle('active', showCompletedOnly);
      renderList();
    });
  }

  if (refreshAllMetaBtn) {
    refreshAllMetaBtn.addEventListener('click', async () => {
      if (refreshAllMetaBtn.disabled) return;
      if (!globalThis.ReadingExtras?.fetchMetadataByTitle) return;
      if (!readings.length) {
        showToast('Nenhuma obra na biblioteca para atualizar.');
        return;
      }
      const prevHtml = refreshAllMetaBtn.innerHTML;
      const total = readings.length;
      refreshAllMetaBtn.disabled = true;
      refreshAllMetaBtn.innerHTML = `${heroIcon('sparkles', 13)} Atualizando... (0/${total})`;
      try {
        const updatedItems = [];
        for (let i = 0; i < total; i++) {
          const item = readings[i];
          try {
            if (!item?.title) continue;
            const meta = await globalThis.ReadingExtras.fetchMetadataByTitle(item.title, item.url || '');
            if (!meta) continue;
            let changed = false;
            const nextCover = normalizeCoverUrl(meta.coverUrl);
            if (!item.coverUrl && nextCover) { item.coverUrl = nextCover; changed = true; }
            if (!item.author && meta.author) { item.author = String(meta.author).trim(); changed = true; }
            if (!item.genres && meta.genres) { item.genres = String(meta.genres).trim(); changed = true; }
            if (!item.type && meta.type) { item.type = String(meta.type).trim(); changed = true; }
            if (meta.siteStatus && String(meta.siteStatus).trim() && meta.siteStatus !== item.siteStatus) {
              item.siteStatus = String(meta.siteStatus).trim();
              changed = true;
            }
            const rawRating = Number(meta.siteRating);
            if (Number.isFinite(rawRating) && rawRating > 0 && !item.siteRating) {
              item.siteRating = Math.max(0, Math.min(10, Math.round(rawRating * 10) / 10));
              changed = true;
            }
            const nextLatest = String(meta.latestChapter || '').trim();
            if (nextLatest && nextLatest !== '0' && nextLatest !== item.latestChapter) {
              const curNum = parseFloat(String(item.latestChapter || '0').replace(',', '.'));
              const nextNum = parseFloat(nextLatest.replace(',', '.'));
              if (!item.latestChapter || (!Number.isNaN(nextNum) && (Number.isNaN(curNum) || nextNum > curNum))) {
                item.latestChapter = nextLatest;
                changed = true;
              }
            }
            if (globalThis.ReadingExtras?.applyAutoCompleteReadingStatus?.(item)) {
              changed = true;
            }
            if (changed) {
              item.updatedAt = Date.now();
              updatedItems.push(item);
            }
          } catch {
            // Skip failed item and continue updating remaining works
          } finally {
            refreshAllMetaBtn.innerHTML = `${heroIcon('sparkles', 13)} Atualizando... (${i + 1}/${total})`;
          }
        }
        if (updatedItems.length > 0) {
          saveReadings();
          renderList();
          for (const item of updatedItems) {
            syncCloudAction(
              () => window.SupabaseSync.upsertReading(item),
              'pwa:refreshAllMeta',
              'readings',
              { type: 'upsert', id: item.id, item }
            );
          }
          showToast(`${updatedItems.length} obra(s) atualizada(s)!`);
        } else {
          showToast('Nenhuma alteração encontrada.');
        }
      } catch (err) {
        showToast('Erro ao atualizar dados das obras.');
        addSystemNotification({
          type: 'error',
          title: 'Erro ao atualizar dados',
          message: err?.message || 'Não foi possível atualizar os metadados das obras.'
        });
      } finally {
        refreshAllMetaBtn.disabled = false;
        refreshAllMetaBtn.innerHTML = prevHtml;
      }
    });
  }

