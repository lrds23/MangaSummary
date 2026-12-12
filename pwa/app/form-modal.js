  const syncRelatedPair = (idA, idB) => {
    const itemA = readings.find((r) => r.id === idA);
    const itemB = readings.find((r) => r.id === idB);
    const queueOps = [];
    if (itemA) queueOps.push({ type: 'upsert', id: itemA.id, item: itemA });
    if (itemB) queueOps.push({ type: 'upsert', id: itemB.id, item: itemB });
    syncCloudAction(
      async () => {
        if (itemA) await window.SupabaseSync.upsertReading(itemA);
        if (itemB) await window.SupabaseSync.upsertReading(itemB);
      },
      'pwa:relatedSync',
      'readings',
      queueOps
    );
  };

  const renderRelatedModalSection = (currentId) => {
    if (!relatedSection || !relatedChipsList || !relatedSelect || !linkRelatedBtn) return;
    const currentItem = readings.find((r) => r.id === currentId);
    if (!currentId || !currentItem || !globalThis.ReadingExtras) {
      relatedSection.classList.add('hidden');
      return;
    }

    relatedSection.classList.remove('hidden');
    relatedChipsList.innerHTML = '';

    const linked = globalThis.ReadingExtras.getRelatedReadings(readings, currentItem);
    const linkedIds = new Set(linked.map((r) => r.id));

    for (const rel of linked) {
      const chip = document.createElement('span');
      chip.className = 'related-chip';
      const label = document.createElement('span');
      label.innerHTML = `${heroIcon('book', 13)} `;
      label.appendChild(document.createTextNode(rel.title));
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'related-chip-remove';
      removeBtn.innerHTML = heroIcon('close', 12);
      removeBtn.title = `Desvincular ${rel.title}`;
      removeBtn.setAttribute('aria-label', `Desvincular ${rel.title}`);
      removeBtn.addEventListener('click', () => {
        readings = globalThis.ReadingExtras.unlinkRelatedReadings(readings, currentId, rel.id);
        saveReadings();
        renderList();
        renderRelatedModalSection(currentId);
        syncRelatedPair(currentId, rel.id);
        showToast(`"${rel.title}" desvinculada.`);
      });
      chip.append(label, removeBtn);
      relatedChipsList.appendChild(chip);
    }

    const candidates = readings
      .filter((r) => r.id && r.id !== currentId && !linkedIds.has(r.id))
      .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'));

    relatedSelect.innerHTML = '';
    if (!candidates.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Nenhuma outra obra disponível';
      relatedSelect.appendChild(opt);
      relatedSelect.disabled = true;
      linkRelatedBtn.disabled = true;
    } else {
      relatedSelect.disabled = false;
      linkRelatedBtn.disabled = false;
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = 'Selecionar obra...';
      relatedSelect.appendChild(placeholder);
      for (const c of candidates) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.title || 'Sem título';
        relatedSelect.appendChild(opt);
      }
    }
  };

  if (linkRelatedBtn) {
    linkRelatedBtn.addEventListener('click', () => {
      const currentId = entryIdInput.value.trim();
      const targetId = relatedSelect?.value || '';
      if (!currentId || !targetId || !globalThis.ReadingExtras) return;
      readings = globalThis.ReadingExtras.linkRelatedReadings(readings, currentId, targetId);
      saveReadings();
      renderList();
      renderRelatedModalSection(currentId);
      syncRelatedPair(currentId, targetId);
      showToast('Obra vinculada!');
    });
  }

  // Release Schedule Picker Helpers
  const setReleaseSchedulePicker = (raw) => {
    const parsed = globalThis.ReadingExtras?.parseReleaseSchedule
      ? globalThis.ReadingExtras.parseReleaseSchedule(raw)
      : { days: raw ? [String(raw)] : [], periodicity: '' };
    if (releaseDaysChips) {
      releaseDaysChips.querySelectorAll('.release-day-chip').forEach((btn) => {
        btn.classList.toggle('active', parsed.days.includes(btn.dataset.day));
      });
    }
    if (releasePeriodicityInput) {
      releasePeriodicityInput.value = parsed.periodicity || '';
    }
  };

  const getReleaseScheduleFromPicker = () => {
    const days = [];
    if (releaseDaysChips) {
      releaseDaysChips.querySelectorAll('.release-day-chip.active').forEach((btn) => {
        if (btn.dataset.day) days.push(btn.dataset.day);
      });
    }
    const periodicity = releasePeriodicityInput ? releasePeriodicityInput.value : '';
    if (globalThis.ReadingExtras?.serializeReleaseSchedule) {
      return globalThis.ReadingExtras.serializeReleaseSchedule(days, periodicity);
    }
    return days.join(',');
  };

  if (releaseDaysChips) {
    releaseDaysChips.querySelectorAll('.release-day-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.classList.toggle('active');
      });
    });
  }

  const applyAutoHiatusIfNeeded = () => {
    if (!editSiteStatusInput) return;
    const val = editSiteStatusInput.value.trim().toLowerCase();
    if (val === 'hiatus' || val === 'hiato') {
      if (releasePeriodicityInput) releasePeriodicityInput.value = 'hiato';
      if (releaseDaysChips) {
        releaseDaysChips.querySelectorAll('.release-day-chip.active').forEach((btn) => {
          btn.classList.remove('active');
        });
      }
    }
  };

  if (editSiteStatusInput) {
    editSiteStatusInput.addEventListener('input', applyAutoHiatusIfNeeded);
    editSiteStatusInput.addEventListener('change', applyAutoHiatusIfNeeded);
  }

  // Edit Modal
  const openEditModal = (item = null) => {
    if (altUrlsList) altUrlsList.innerHTML = '';
    if (editAltTitleInput) editAltTitleInput.value = '';
    if (editRelationTitle) editRelationTitle.value = '';
    if (editRelationUrl) editRelationUrl.value = '';
    if (editRelationType) editRelationType.value = 'sequel';
    closeTitleCombobox();
    if (item) {
      editModalTitle.textContent = 'Editar Leitura';
      entryIdInput.value = item.id || '';
      titleInput.value = item.title || '';
      committedPrimaryTitle = String(item.title || '').trim();
      currentEditAltTitles = normalizeAltTitlesList(item.altTitles);
      currentEditRelations = normalizeRelationsList(item.relations);
      chapterInput.value = item.chapter || '';
      if (editLatestChapter) editLatestChapter.value = item?.latestChapter || '';
      typeInput.value = item.type || 'Mangá';
      urlInput.value = item.url || '';
      publisherInput.value = item.publisher || '';
      statusInput.value = item.status || 'Lendo';
      if (editSiteStatusInput) {
        const rawSiteStatus = item.siteStatus || '';
        const normSiteStatus = globalThis.ReadingExtras?.normalizeSiteStatus
          ? globalThis.ReadingExtras.normalizeSiteStatus(rawSiteStatus)
          : rawSiteStatus;
        editSiteStatusInput.value = normSiteStatus || '';
      }
      authorInput.value = item.author || '';
      genresInput.value = item.genres || '';
      if (tagsInput) tagsInput.value = item.tags || '';
      setReleaseSchedulePicker(item.releaseDay != null ? String(item.releaseDay) : '');
      if (Array.isArray(item.altUrls)) {
        for (const alt of item.altUrls) {
          if (alt?.url) renderAltUrlRow(alt.label || '', alt.url);
        }
      }
      coverUrlInput.value = item.coverUrl || '';
      updateEditCoverPreview(item.coverUrl || '');
      setRatingPicker(item.rating || 0);
      if (editSiteRatingInput) {
        editSiteRatingInput.value = Number(item.siteRating) > 0 ? String(item.siteRating) : '';
      }
      notesInput.value = item.notes || '';
      if (editNotificationsEnabledInput) {
        editNotificationsEnabledInput.checked = item.notificationsEnabled !== false;
      }
      if (editMarinateDaysInput) {
        editMarinateDaysInput.value = String(Math.max(0, Number(item.marinateDays) || 0));
      }
      if (editMarinateHoldInfo) {
        const mUntil = Number(item.marinateUntil) || 0;
        if (mUntil > Date.now()) {
          const remDays = Math.ceil((mUntil - Date.now()) / 86400000);
          const dateStr = new Date(mUntil).toLocaleDateString('pt-BR');
          editMarinateHoldInfo.textContent = `Pausa ativa até ${dateStr} (${remDays} dia(s) restante(s)).`;
          editMarinateHoldInfo.classList.remove('hidden');
        } else {
          editMarinateHoldInfo.textContent = '';
          editMarinateHoldInfo.classList.add('hidden');
        }
      }
      if (editMarinateMinChaptersInput) {
        editMarinateMinChaptersInput.value = String(Math.max(0, Number(item.marinateMinChapters) || 0));
      }
      renderRelatedModalSection(item.id);
    } else {
      editModalTitle.textContent = 'Nova Leitura';
      readingForm.reset();
      entryIdInput.value = '';
      committedPrimaryTitle = '';
      currentEditAltTitles = [];
      currentEditRelations = [];
      if (editLatestChapter) editLatestChapter.value = '';
      typeInput.value = 'Mangá';
      statusInput.value = 'Lendo';
      if (editSiteStatusInput) editSiteStatusInput.value = '';
      setReleaseSchedulePicker('');
      coverUrlInput.value = '';
      updateEditCoverPreview('');
      setRatingPicker(0);
      if (editSiteRatingInput) editSiteRatingInput.value = '';
      if (editNotificationsEnabledInput) editNotificationsEnabledInput.checked = true;
      if (editMarinateDaysInput) editMarinateDaysInput.value = '0';
      if (editMarinateHoldInfo) {
        editMarinateHoldInfo.textContent = '';
        editMarinateHoldInfo.classList.add('hidden');
      }
      if (editMarinateMinChaptersInput) editMarinateMinChaptersInput.value = '0';
      if (relatedSection) relatedSection.classList.add('hidden');
    }
    renderEditAltTitles();
    renderEditRelations();
    const editBody = editModal.querySelector('.edit-modal-body');
    if (editBody) editBody.scrollTop = 0;
    editModal.classList.remove('hidden');
  };

  const closeEditModal = () => {
    closeTitleCombobox();
    committedPrimaryTitle = '';
    currentEditAltTitles = [];
    currentEditRelations = [];
    if (editAltTitleInput) editAltTitleInput.value = '';
    if (editAltTitlesList) editAltTitlesList.innerHTML = '';
    if (editRelationTitle) editRelationTitle.value = '';
    if (editRelationUrl) editRelationUrl.value = '';
    if (editRelationsList) editRelationsList.innerHTML = '';
    editModal.classList.add('hidden');
  };

  addNewBtn.addEventListener('click', () => openEditModal(null));
  closeEditModalBtn.addEventListener('click', closeEditModal);
  cancelEditBtn.addEventListener('click', closeEditModal);

  if (refreshAllCoversBtn) {
    refreshAllCoversBtn.addEventListener('click', async () => {
      closeHeaderMenu();
      const now = Date.now();
      const tasks = [];
      for (const item of readings) {
        if (item.coverUrl) {
          tasks.push(invalidatePwaCoverCache(item.coverUrl));
          coverRetryNonces.set(item.id, now);
        }
      }
      await Promise.all(tasks);
      renderList();
      showToast('Capas atualizadas!');
    });
  }

  if (refreshEditCoverBtn) {
    refreshEditCoverBtn.addEventListener('click', async () => {
      const url = normalizeCoverUrl(coverUrlInput.value);
      if (!url) {
        showToast('Nenhuma URL de capa informada.');
        return;
      }
      await invalidatePwaCoverCache(url);
      if (entryIdInput.value.trim()) {
        coverRetryNonces.set(entryIdInput.value.trim(), Date.now());
      }
      updateEditCoverPreview(url, { bust: true });
      showToast('Capa atualizada!');
    });
  }

  // Cover Recovery & Picker Modal
