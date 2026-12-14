  let coverRecoveryTargetId = null;
  let coverRecoveryFormMode = false;
  let coverRecoverySearchTitle = '';

  const updateCoverRecoveryPreview = (rawUrl) => {
    if (!coverRecoveryPreview) return;
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean) {
      coverRecoveryPreview.classList.add('hidden');
      coverRecoveryPreview.removeAttribute('src');
      if (coverRecoveryPreviewEmpty) coverRecoveryPreviewEmpty.classList.remove('hidden');
      return;
    }
    coverRecoveryPreview.classList.remove('hidden');
    if (coverRecoveryPreviewEmpty) coverRecoveryPreviewEmpty.classList.add('hidden');
    attachCoverWithFallback(coverRecoveryPreview, clean, {
      onSuccess: () => {
        if (coverRecoveryPreviewEmpty) coverRecoveryPreviewEmpty.classList.add('hidden');
      },
      onExhausted: () => {
        coverRecoveryPreview.classList.add('hidden');
        if (coverRecoveryPreviewEmpty) coverRecoveryPreviewEmpty.classList.remove('hidden');
      }
    });
  };

  const openCoverRecoveryModal = (item, { formMode = false } = {}) => {
    if (!coverRecoveryModal) return;
    coverRecoveryFormMode = Boolean(formMode);
    coverRecoveryTargetId = coverRecoveryFormMode ? null : (item?.id || null);
    coverRecoverySearchTitle = String(item?.title || '').trim();

    if (coverRecoveryModalTitle) {
      coverRecoveryModalTitle.textContent = coverRecoveryFormMode ? 'Editar Capa da Obra' : 'Recuperar Capa';
    }
    if (coverRecoveryTitle) {
      coverRecoveryTitle.textContent = coverRecoverySearchTitle || 'Obra sem título';
    }
    if (coverRecoveryRetryBtn) {
      coverRecoveryRetryBtn.classList.toggle('hidden', coverRecoveryFormMode);
    }
    if (coverRecoverySaveBtn) {
      coverRecoverySaveBtn.textContent = coverRecoveryFormMode ? 'Aplicar capa' : 'Salvar nova capa';
    }
    if (coverRecoveryResults) {
      coverRecoveryResults.innerHTML = '';
      coverRecoveryResults.classList.add('hidden');
    }
    if (coverRecoveryUrlInput) {
      coverRecoveryUrlInput.value = item?.coverUrl || '';
    }
    updateCoverRecoveryPreview(item?.coverUrl || '');
    coverRecoveryModal.classList.remove('hidden');
  };

  const closeCoverRecoveryModal = () => {
    coverRecoveryTargetId = null;
    coverRecoveryFormMode = false;
    coverRecoverySearchTitle = '';
    if (coverRecoveryResults) {
      coverRecoveryResults.innerHTML = '';
      coverRecoveryResults.classList.add('hidden');
    }
    if (coverRecoveryModal) coverRecoveryModal.classList.add('hidden');
  };

  if (pickEditCoverBtn) {
    pickEditCoverBtn.addEventListener('click', () => {
      openCoverRecoveryModal(
        {
          title: titleInput.value.trim(),
          coverUrl: coverUrlInput.value.trim()
        },
        { formMode: true }
      );
    });
  }

  if (coverRecoveryUrlInput) {
    coverRecoveryUrlInput.addEventListener('input', () => {
      updateCoverRecoveryPreview(coverRecoveryUrlInput.value);
    });
  }

  if (coverRecoveryApiBtn) {
    coverRecoveryApiBtn.addEventListener('click', async () => {
      const searchTitle = coverRecoverySearchTitle || coverRecoveryTitle?.textContent?.trim() || '';
      if (!searchTitle || searchTitle === 'Obra sem título') {
        showToast('Informe o nome da obra para buscar capas.');
        return;
      }
      if (!globalThis.ReadingExtras?.fetchCoversByTitle) return;
      const prevHtml = coverRecoveryApiBtn.innerHTML;
      coverRecoveryApiBtn.disabled = true;
      coverRecoveryApiBtn.innerHTML = `${heroIcon('clock', 14)} Buscando...`;
      try {
        const covers = await globalThis.ReadingExtras.fetchCoversByTitle(searchTitle);
        if (!coverRecoveryResults) return;
        coverRecoveryResults.innerHTML = '';
        if (!covers.length) {
          coverRecoveryResults.classList.remove('hidden');
          const empty = document.createElement('p');
          empty.className = 'search-hint';
          empty.textContent = 'Nenhuma capa alternativa encontrada.';
          coverRecoveryResults.appendChild(empty);
          return;
        }
        const frag = document.createDocumentFragment();
        const currentUrl = normalizeCoverUrl(coverRecoveryUrlInput?.value || '');
        for (const c of covers) {
          const optBtn = document.createElement('button');
          optBtn.type = 'button';
          optBtn.className = `cover-recovery-option${c.coverUrl === currentUrl ? ' active' : ''}`;
          optBtn.title = `${c.source}: ${c.title || searchTitle}`;

          const thumb = document.createElement('img');
          thumb.referrerPolicy = 'no-referrer';
          thumb.loading = 'eager';
          thumb.alt = c.source;
          attachCoverWithFallback(thumb, c.coverUrl);

          const badge = document.createElement('span');
          badge.className = 'cover-recovery-source';
          badge.textContent = c.source;

          optBtn.append(thumb, badge);
          optBtn.addEventListener('click', () => {
            if (coverRecoveryUrlInput) coverRecoveryUrlInput.value = c.coverUrl;
            coverRecoveryResults.querySelectorAll('.cover-recovery-option.active').forEach((el) => {
              el.classList.remove('active');
            });
            optBtn.classList.add('active');
            updateCoverRecoveryPreview(c.coverUrl);
          });
          frag.appendChild(optBtn);
        }
        coverRecoveryResults.appendChild(frag);
        coverRecoveryResults.classList.remove('hidden');
      } catch {
        showToast('Erro ao buscar capas alternativas.');
      } finally {
        coverRecoveryApiBtn.disabled = false;
        coverRecoveryApiBtn.innerHTML = prevHtml;
      }
    });
  }

  if (closeCoverRecoveryModalBtn) closeCoverRecoveryModalBtn.addEventListener('click', closeCoverRecoveryModal);
  if (cancelCoverRecoveryBtn) cancelCoverRecoveryBtn.addEventListener('click', closeCoverRecoveryModal);
  if (coverRecoveryModal) {
    coverRecoveryModal.addEventListener('click', (e) => {
      if (e.target === coverRecoveryModal) closeCoverRecoveryModal();
    });
  }

  if (coverRecoveryRetryBtn) {
    coverRecoveryRetryBtn.addEventListener('click', async () => {
      if (!coverRecoveryTargetId) return;
      const item = readings.find((r) => r.id === coverRecoveryTargetId);
      if (item?.coverUrl) {
        await invalidatePwaCoverCache(item.coverUrl);
      }
      coverRetryNonces.set(coverRecoveryTargetId, Date.now());
      closeCoverRecoveryModal();
      renderList();
      showToast('Tentando recarregar capa...');
    });
  }

  if (coverRecoverySaveBtn) {
    coverRecoverySaveBtn.addEventListener('click', async () => {
      const rawInputVal = coverRecoveryUrlInput ? coverRecoveryUrlInput.value.trim() : '';
      const newUrl = normalizeCoverUrl(rawInputVal);

      if (coverRecoveryFormMode) {
        if (rawInputVal && !newUrl) {
          showToast('Informe uma URL de imagem válida.');
          coverRecoveryUrlInput?.focus();
          return;
        }
        if (coverUrlInput.value) await invalidatePwaCoverCache(coverUrlInput.value);
        if (newUrl) await invalidatePwaCoverCache(newUrl);
        coverUrlInput.value = newUrl;
        updateEditCoverPreview(newUrl, { bust: Boolean(newUrl) });
        closeCoverRecoveryModal();
        showToast(newUrl ? 'Capa aplicada!' : 'Capa removida.');
        return;
      }

      if (!coverRecoveryTargetId) return;
      if (!newUrl) {
        showToast('Informe uma URL de imagem válida.');
        coverRecoveryUrlInput?.focus();
        return;
      }
      const idx = readings.findIndex((r) => r.id === coverRecoveryTargetId);
      if (idx < 0) return;

      const oldUrl = readings[idx].coverUrl;
      if (oldUrl) await invalidatePwaCoverCache(oldUrl);
      await invalidatePwaCoverCache(newUrl);

      const now = Date.now();
      const updated = { ...readings[idx], coverUrl: newUrl, updatedAt: now };
      readings[idx] = updated;
      coverRetryNonces.set(updated.id, now);
      saveReadings();
      renderList();
      closeCoverRecoveryModal();
      showToast('Nova capa salva!');
      syncCloudAction(
        () => window.SupabaseSync.upsertReading(updated),
        'pwa:coverRecover',
        'readings',
        { type: 'upsert', id: updated.id, item: updated }
      );
    });
  }

  if (editEnrichBtn) {
    editEnrichBtn.addEventListener('click', async () => {
      const title = titleInput.value.trim();
      if (!title) {
        showToast('Digite o nome da obra primeiro.');
        titleInput.focus();
        return;
      }
      if (!globalThis.ReadingExtras?.fetchMetadataByTitle) return;
      const prevHtml = editEnrichBtn.innerHTML;
      editEnrichBtn.disabled = true;
      editEnrichBtn.innerHTML = `${heroIcon('clock', 14)} Buscando...`;
      try {
        const meta = await globalThis.ReadingExtras.fetchMetadataByTitle(title, urlInput.value.trim());
        if (!meta) {
          showToast('Nenhum dado encontrado para esta obra.');
          return;
        }
        committedPrimaryTitle = title;
        const nextCover = normalizeCoverUrl(meta.coverUrl);
        if (nextCover) {
          coverUrlInput.value = nextCover;
          updateEditCoverPreview(nextCover);
        }
        const nextAuthor = String(meta.author || '').trim();
        if (nextAuthor) authorInput.value = nextAuthor;
        const nextGenres = String(meta.genres || '').trim();
        if (nextGenres) genresInput.value = nextGenres;
        const nextType = String(meta.type || '').trim();
        if (nextType) typeInput.value = nextType;
        const nextSiteStatus = String(meta.siteStatus || '').trim();
        if (editSiteStatusInput && nextSiteStatus) {
          editSiteStatusInput.value = nextSiteStatus;
          applyAutoHiatusIfNeeded();
        }
        const rawSiteRating = Number(meta.siteRating);
        if (editSiteRatingInput && Number.isFinite(rawSiteRating) && rawSiteRating > 0) {
          const clampedRating = Math.max(0, Math.min(10, Math.round(rawSiteRating * 10) / 10));
          editSiteRatingInput.value = String(clampedRating);
        }
        const nextLatest = String(meta.latestChapter || '').trim();
        if (editLatestChapter && nextLatest && nextLatest !== '0') {
          editLatestChapter.value = nextLatest;
        }
        currentEditAltTitles = mergeAltTitlesList(
          currentEditAltTitles,
          title ? [{ title, source: 'site' }] : [],
          meta.altTitles
        );
        currentEditRelations = mergeRelationsList(currentEditRelations, meta.relations);
        renderEditAltTitles();
        renderEditRelations();
        showToast('Dados preenchidos!');
      } catch (err) {
        showToast('Erro ao buscar dados da obra.');
        addSystemNotification({
          type: 'error',
          title: 'Erro ao buscar metadados',
          message: err?.message || `Não foi possível buscar dados automáticos para "${title}".`
        });
      } finally {
        editEnrichBtn.disabled = false;
        editEnrichBtn.innerHTML = prevHtml;
      }
    });
  }

  readingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const url = urlInput.value.trim();
    if (!title || !url) return;

    applyAutoHiatusIfNeeded();

    const now = Date.now();
    const existingId = entryIdInput.value.trim();
    const entry = {
      id: existingId || generateId(),
      title,
      chapter: chapterInput.value.trim(),
      type: typeInput.value,
      url,
      publisher: publisherInput.value.trim(),
      status: statusInput.value,
      siteStatus: editSiteStatusInput ? editSiteStatusInput.value.trim() : '',
      author: authorInput.value.trim(),
      genres: genresInput.value.trim(),
      tags: tagsInput ? tagsInput.value.trim() : '',
      releaseDay: getReleaseScheduleFromPicker(),
      altUrls: getAltUrlsFromForm(),
      altTitles: normalizeAltTitlesList(currentEditAltTitles),
      relations: normalizeRelationsList(currentEditRelations),
      coverUrl: coverUrlInput.value.trim(),
      rating: currentEditRating,
      siteRating: editSiteRatingInput
        ? Math.max(0, Math.min(10, Math.round((Number(editSiteRatingInput.value) || 0) * 10) / 10))
        : 0,
      notes: notesInput.value.trim(),
      updatedAt: now
    };

    const idx = readings.findIndex((r) => r.id === entry.id);
    const prevItem = idx >= 0 ? readings[idx] : null;
    const marinateDays = Math.max(0, Math.floor(Number(editMarinateDaysInput?.value) || 0));
    const prevMarinateDays = prevItem ? Number(prevItem.marinateDays) || 0 : 0;
    const prevMarinateUntil = prevItem ? Number(prevItem.marinateUntil) || 0 : 0;
    entry.notificationsEnabled = editNotificationsEnabledInput ? editNotificationsEnabledInput.checked : true;
    entry.marinateDays = marinateDays;
    entry.marinateUntil =
      marinateDays <= 0
        ? 0
        : !prevItem || marinateDays !== prevMarinateDays || prevMarinateUntil <= 0
          ? now + marinateDays * 86400000
          : prevMarinateUntil;
    entry.marinateMinChapters = Math.max(0, Math.floor(Number(editMarinateMinChaptersInput?.value) || 0));
    entry.hasCustomMarinate = entry.notificationsEnabled === false || entry.marinateDays > 0 || entry.marinateUntil > 0 || entry.marinateMinChapters > 0;
    const existingHistory = idx >= 0 ? readings[idx].history : [];
    entry.isFavorite = idx >= 0 ? Boolean(readings[idx].isFavorite) : false;
    if (idx >= 0 && Array.isArray(readings[idx].relatedIds)) {
      entry.relatedIds = readings[idx].relatedIds;
    }
    if (idx >= 0 && readings[idx].previousStatus) {
      entry.previousStatus = readings[idx].previousStatus;
    }
    entry.history = globalThis.ReadingExtras
      ? globalThis.ReadingExtras.recordHistory(existingHistory, entry.chapter, entry.url)
      : existingHistory || [];

    const rawLatest = editLatestChapter ? editLatestChapter.value.trim() : '';
    if (rawLatest) {
      const newChapNum = parseFloat(String(entry.chapter || '0').replace(',', '.'));
      const latestNum = parseFloat(String(rawLatest).replace(',', '.'));
      if (!Number.isNaN(newChapNum) && !Number.isNaN(latestNum) && newChapNum > latestNum) {
        entry.latestChapter = entry.chapter;
      } else {
        entry.latestChapter = rawLatest;
      }
    }

    if (globalThis.ReadingExtras?.applyAutoCompleteReadingStatus) {
      globalThis.ReadingExtras.applyAutoCompleteReadingStatus(entry);
    }

    if (idx >= 0) {
      entry.createdAt = readings[idx].createdAt || now;
      readings[idx] = entry;
      showToast('Leitura atualizada!');
    } else {
      entry.createdAt = now;
      readings.unshift(entry);
      showToast('Leitura salva!');
    }

    saveReadings();
    if (typeof runChapterNotificationsCleanup === 'function') runChapterNotificationsCleanup({ render: true });
    renderList();
    closeEditModal();
    if (globalThis.SiteRules?.learnFromUrl && entry.url && entry.chapter) {
      const learned = await globalThis.SiteRules.learnFromUrl(entry.url, entry.chapter);
      if (learned) {
        localStorage.setItem(RULES_TS_KEY, String(Date.now()));
        pushRulesIfEnabled();
        await refreshSiteRulesUI();
      }
    }
    if (globalThis.SearchEngines) {
      await globalThis.SearchEngines.registerFromReadingUrl(entry.url);
      await renderEngines();
    }
    syncCloudAction(
      () => window.SupabaseSync.upsertReading(entry),
      'pwa:autoUpsert',
      'readings',
      { type: 'upsert', id: entry.id, item: entry }
    );
  });

