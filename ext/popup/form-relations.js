const renderRelationsEditor = (relations = []) => {
  currentRelations = normalizeRelations(relations);
  if (!relationsList) return;
  relationsList.innerHTML = '';

  for (const rel of currentRelations) {
    const relType =
      String(rel.relation_type || rel.relationType || rel.type || '').toLowerCase() === 'prequel'
        ? 'prequel'
        : 'sequel';
    const row = document.createElement('div');
    row.className = 'relation-row';

    const typeBadge = document.createElement('span');
    typeBadge.className = `relation-type-badge is-${relType}`;
    typeBadge.textContent = relType === 'prequel' ? 'Prequel' : 'Sequência';

    const titleEl = document.createElement('span');
    titleEl.className = 'relation-title';
    titleEl.textContent = rel.title;
    titleEl.title = rel.title;

    row.append(typeBadge, titleEl);

    if (isSafeHttpUrl(rel.url)) {
      const linkEl = document.createElement('a');
      linkEl.className = 'relation-url-link';
      linkEl.href = rel.url;
      linkEl.target = '_blank';
      linkEl.rel = 'noopener noreferrer';
      linkEl.title = rel.url;
      linkEl.innerHTML = heroIcon('external', 12);
      row.appendChild(linkEl);
    }

    if (rel.source) {
      const sourceBadge = document.createElement('span');
      sourceBadge.className = 'alt-title-badge';
      sourceBadge.textContent = rel.source;
      row.appendChild(sourceBadge);
    }

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'small-icon-btn delete alt-title-rm-btn';
    rmBtn.title = 'Remover relação';
    rmBtn.textContent = '×';
    rmBtn.addEventListener('click', () => {
      const targetTitleKey = rel.title.trim().toLowerCase();
      renderRelationsEditor(
        currentRelations.filter((item) => {
          const itemType =
            String(item.relation_type || item.relationType || item.type || '').toLowerCase() === 'prequel'
              ? 'prequel'
              : 'sequel';
          return !(itemType === relType && item.title.trim().toLowerCase() === targetTitleKey);
        })
      );
    });

    row.appendChild(rmBtn);
    relationsList.appendChild(row);
  }
};

const addManualRelation = () => {
  if (!relationTitleInput) return;
  const relationType = relationTypeInput?.value === 'prequel' ? 'prequel' : 'sequel';
  const title = relationTitleInput.value.trim();
  const url = relationUrlInput ? relationUrlInput.value.trim() : '';
  if (!title) {
    showToast('Informe o título da sequência ou prequel.');
    relationTitleInput.focus();
    return;
  }
  if (url && !/^https?:\/\//i.test(url)) {
    showToast('URL inválida (use http:// ou https://).');
    if (relationUrlInput) relationUrlInput.focus();
    return;
  }
  const entry = url
    ? { relation_type: relationType, title, url, source: 'manual' }
    : { relation_type: relationType, title, source: 'manual' };
  renderRelationsEditor(mergeRelations(currentRelations, [entry]));
  relationTitleInput.value = '';
  if (relationUrlInput) relationUrlInput.value = '';
};

if (addRelationBtn) {
  addRelationBtn.addEventListener('click', addManualRelation);
}
if (relationTitleInput) {
  relationTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addManualRelation();
    }
  });
}
if (relationUrlInput) {
  relationUrlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addManualRelation();
    }
  });
}

const syncRelatedPairToCloud = (idA, idB) => {
  const itemA = readings.find((r) => r.id === idA);
  const itemB = readings.find((r) => r.id === idB);
  const queueOps = [
    itemA ? { type: 'upsert', id: itemA.id, item: itemA } : null,
    itemB ? { type: 'upsert', id: itemB.id, item: itemB } : null
  ].filter(Boolean);
  syncCloudAction(
    async () => {
      if (itemA) await window.SupabaseSync.upsertReading(itemA);
      if (itemB) await window.SupabaseSync.upsertReading(itemB);
    },
    'popup:relatedSync',
    'readings',
    queueOps
  );
};

const renderRelatedEditor = (currentId) => {
  if (!relatedReadingsSection || !relatedSelectInput || !relatedChipsList) return;
  const cleanId = String(currentId || '').trim();
  const currentItem = cleanId ? readings.find((r) => r.id === cleanId) : null;
  if (!currentItem) {
    relatedReadingsSection.classList.add('hidden');
    relatedChipsList.innerHTML = '';
    relatedSelectInput.innerHTML = '<option value="">Selecionar obra...</option>';
    return;
  }

  relatedReadingsSection.classList.remove('hidden');
  const related = globalThis.ReadingExtras?.getRelatedReadings
    ? globalThis.ReadingExtras.getRelatedReadings(readings, currentItem)
    : [];
  const relatedIdSet = new Set(related.map((r) => r.id));

  relatedChipsList.innerHTML = '';
  for (const rel of related) {
    const chip = document.createElement('span');
    chip.className = 'related-chip';

    const lbl = document.createElement('span');
    lbl.innerHTML = heroIcon('book', 13);
    lbl.appendChild(document.createTextNode(` ${rel.title}`));

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'related-chip-rm';
    rmBtn.title = `Desvincular ${rel.title}`;
    rmBtn.innerHTML = heroIcon('close', 12);
    rmBtn.addEventListener('click', async () => {
      if (!globalThis.ReadingExtras?.unlinkRelatedReadings) return;
      readings = globalThis.ReadingExtras.unlinkRelatedReadings(readings, cleanId, rel.id);
      await saveReadings();
      syncRelatedPairToCloud(cleanId, rel.id);
      renderRelatedEditor(cleanId);
      renderList();
      showToast(`"${rel.title}" desvinculada.`);
    });

    chip.append(lbl, rmBtn);
    relatedChipsList.appendChild(chip);
  }

  const candidates = readings
    .filter((r) => r && r.id && r.id !== cleanId && !relatedIdSet.has(r.id))
    .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'));

  relatedSelectInput.innerHTML = '<option value="">Selecionar obra...</option>';
  for (const c of candidates) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.title || 'Sem título';
    relatedSelectInput.appendChild(opt);
  }
};

if (linkRelatedBtn) {
  linkRelatedBtn.addEventListener('click', async () => {
    const currentId = entryIdInput.value.trim();
    const targetId = relatedSelectInput ? relatedSelectInput.value : '';
    if (!currentId || !targetId) {
      showToast('Selecione uma obra para vincular.');
      return;
    }
    if (!globalThis.ReadingExtras?.linkRelatedReadings) return;
    readings = globalThis.ReadingExtras.linkRelatedReadings(readings, currentId, targetId);
    await saveReadings();
    syncRelatedPairToCloud(currentId, targetId);
    renderRelatedEditor(currentId);
    renderList();
    showToast('Obra vinculada!');
  });
}

const syncTitleTooltip = () => {
  if (titleInput) titleInput.title = titleInput.value.trim();
};

if (titleInput) {
  titleInput.addEventListener('focus', () => {
    openTitleCombobox();
  });
  titleInput.addEventListener('input', () => {
    syncTitleTooltip();
    updateTitleComboboxToggle();
    openTitleCombobox();
  });
  titleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isTitleDropdownOpen) {
      e.preventDefault();
      e.stopPropagation();
      closeTitleCombobox();
    }
  });
}

const clearForm = () => {
  entryIdInput.value = '';
  committedPrimaryTitle = '';
  titleInput.value = '';
  syncTitleTooltip();
  closeTitleCombobox();
  chapterInput.value = '';
  if (latestChapterInput) latestChapterInput.value = '';
  typeInput.value = 'Mangá';
  urlInput.value = '';
  publisherInput.value = '';
  statusInput.value = 'Lendo';
  if (siteStatusInput) siteStatusInput.value = '';
  authorInput.value = '';
  genresInput.value = '';
  if (tagsInput) tagsInput.value = '';
  coverUrlInput.value = '';
  notesInput.value = '';
  setReleaseDaysInForm([], '');
  if (releasePeriodicityInput) releasePeriodicityInput.value = '';
  if (siteRatingInput) siteRatingInput.value = '';
  setMarinateFieldsInForm(null);
  renderAltUrlsEditor([]);
  renderAltTitlesEditor([]);
  renderRelationsEditor([]);
  if (relationTitleInput) relationTitleInput.value = '';
  if (relationUrlInput) relationUrlInput.value = '';
  if (newAltTitleInput) newAltTitleInput.value = '';
  renderRelatedEditor('');
  setRatingUI(0);
  saveBtn.textContent = 'Salvar Leitura';
  updateCoverPreview('');
  setBanner('', '');
};

const populateForm = (item) => {
  const nextTitle = String(item.title || '').trim();
  entryIdInput.value = item.id || '';
  committedPrimaryTitle = nextTitle;
  titleInput.value = item.title || '';
  syncTitleTooltip();
  closeTitleCombobox();
  chapterInput.value = item.chapter || '';
  if (latestChapterInput) latestChapterInput.value = item.latestChapter || '';
  typeInput.value = item.type || 'Mangá';
  urlInput.value = item.url || '';
  publisherInput.value = item.publisher || '';
  statusInput.value = item.status || 'Lendo';
  if (siteStatusInput) {
    const ss = item.siteStatus ? String(item.siteStatus) : '';
    if (ss && !Array.from(siteStatusInput.options).some((o) => o.value === ss)) {
      const opt = document.createElement('option');
      opt.value = ss;
      opt.textContent = ss;
      siteStatusInput.appendChild(opt);
    }
    siteStatusInput.value = ss;
  }
  authorInput.value = item.author || '';
  genresInput.value = item.genres || '';
  if (tagsInput) tagsInput.value = item.tags || '';
  coverUrlInput.value = item.coverUrl || '';
  notesInput.value = item.notes || '';
  setReleaseDaysInForm(item.releaseDays, item.releaseDay);
  if (releasePeriodicityInput) {
    releasePeriodicityInput.value = item.releasePeriodicity ? String(item.releasePeriodicity) : '';
  }
  applyAutoHiatusIfNeeded();
  if (siteRatingInput) {
    siteRatingInput.value = Number(item.siteRating) > 0 ? String(item.siteRating) : '';
  }
  setMarinateFieldsInForm(item);
  renderAltUrlsEditor(Array.isArray(item.altUrls) ? item.altUrls : []);
  renderAltTitlesEditor(Array.isArray(item.altTitles) ? item.altTitles : []);
  renderRelationsEditor(Array.isArray(item.relations) ? item.relations : []);
  if (relationTitleInput) relationTitleInput.value = '';
  if (relationUrlInput) relationUrlInput.value = '';
  if (newAltTitleInput) newAltTitleInput.value = '';
  renderRelatedEditor(item.id || '');
  setRatingUI(item.rating || 0);
  saveBtn.textContent = item.id ? 'Atualizar Leitura' : 'Salvar Leitura';
  updateCoverPreview(item.coverUrl || '');
};

