  const setRatingPicker = (val) => {
    currentEditRating = Math.max(0, Math.min(10, Number(val) || 0));
    if (!ratingPicker) return;
    ratingPicker.querySelectorAll('.star-btn').forEach((btn) => {
      const starVal = Number(btn.dataset.value);
      btn.classList.toggle('active', starVal <= currentEditRating);
    });
  };

  if (ratingPicker) {
    ratingPicker.querySelectorAll('.star-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.value);
        setRatingPicker(val === currentEditRating ? 0 : val);
      });
    });
  }

  const renderAltUrlRow = (label = '', url = '') => {
    if (!altUrlsList) return;
    const row = document.createElement('div');
    row.className = 'alt-url-row';

    const labelInp = document.createElement('input');
    labelInp.type = 'text';
    labelInp.className = 'alt-url-label';
    labelInp.placeholder = 'Site (ex: MangaDex)';
    labelInp.value = label || '';

    const urlInp = document.createElement('input');
    urlInp.type = 'url';
    urlInp.className = 'alt-url-href';
    urlInp.placeholder = 'https://...';
    urlInp.value = url || '';

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'small-icon-btn alt-url-remove';
    removeBtn.innerHTML = heroIcon('close', 14);
    removeBtn.title = 'Remover fonte';
    removeBtn.setAttribute('aria-label', 'Remover fonte');
    removeBtn.addEventListener('click', () => row.remove());

    row.append(labelInp, urlInp, removeBtn);
    altUrlsList.appendChild(row);
  };

  const getAltUrlsFromForm = () => {
    if (!altUrlsList) return [];
    const rows = altUrlsList.querySelectorAll('.alt-url-row');
    const result = [];
    rows.forEach((row) => {
      const label = row.querySelector('.alt-url-label')?.value.trim() || '';
      const url = row.querySelector('.alt-url-href')?.value.trim() || '';
      if (!url) return;
      let resolvedLabel = label;
      if (!resolvedLabel) {
        try {
          resolvedLabel = new URL(url).hostname.replace(/^www\./i, '');
        } catch {
          resolvedLabel = 'Alternativo';
        }
      }
      result.push({ label: resolvedLabel, url });
    });
    return result;
  };

  if (addAltUrlBtn) {
    addAltUrlBtn.addEventListener('click', () => renderAltUrlRow('', ''));
  }

  const isTitleComboboxOpen = () =>
    Boolean(titleComboboxDropdown && !titleComboboxDropdown.classList.contains('hidden'));

  const openTitleCombobox = () => {
    if (!titleComboboxDropdown) return;
    titleComboboxDropdown.classList.remove('hidden');
    if (titleCombobox) titleCombobox.classList.add('open');
    if (titleInput) titleInput.setAttribute('aria-expanded', 'true');
    if (titleComboboxToggleBtn) titleComboboxToggleBtn.setAttribute('aria-expanded', 'true');
    renderEditAltTitles();
  };

  const closeTitleCombobox = () => {
    if (!titleComboboxDropdown) return;
    titleComboboxDropdown.classList.add('hidden');
    if (titleCombobox) titleCombobox.classList.remove('open');
    if (titleInput) titleInput.setAttribute('aria-expanded', 'false');
    if (titleComboboxToggleBtn) titleComboboxToggleBtn.setAttribute('aria-expanded', 'false');
    if (titleComboboxAddRow) titleComboboxAddRow.classList.add('hidden');
    if (titleComboboxAddTrigger) titleComboboxAddTrigger.classList.remove('hidden');
  };

  const renderEditAltTitles = () => {
    if (!editAltTitlesList) return;
    editAltTitlesList.innerHTML = '';

    const activePrimary = String(titleInput?.value || '').trim();
    const activePrimaryKey = activePrimary.toLowerCase();
    const typedNorm = normalizeSearch(activePrimary);
    const committedNorm = normalizeSearch(committedPrimaryTitle);
    const shouldFilter = Boolean(typedNorm && typedNorm !== committedNorm);

    const available = currentEditAltTitles.filter((entry) => {
      const key = String(entry?.title || '').trim().toLowerCase();
      if (!key || key === activePrimaryKey) return false;
      if (!shouldFilter) return true;
      return normalizeSearch(entry.title).includes(typedNorm);
    });

    if (!available.length) {
      const empty = document.createElement('span');
      empty.className = 'alt-titles-empty';
      empty.textContent = shouldFilter
        ? 'Nenhum título alternativo correspondente.'
        : 'Nenhum título alternativo cadastrado.';
      editAltTitlesList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const entry of available) {
      const row = document.createElement('div');
      row.className = 'title-combobox-item';
      row.setAttribute('role', 'option');
      row.tabIndex = 0;
      row.title = `Selecionar "${entry.title}" como título principal`;

      const main = document.createElement('div');
      main.className = 'title-combobox-item-main';

      const textSpan = document.createElement('span');
      textSpan.className = 'alt-title-text';
      textSpan.textContent = entry.title;
      main.appendChild(textSpan);

      if (entry.source) {
        const srcBadge = document.createElement('span');
        srcBadge.className = 'alt-title-source';
        srcBadge.textContent = entry.source;
        main.appendChild(srcBadge);
      }

      if (entry.lang) {
        const langBadge = document.createElement('span');
        langBadge.className = 'alt-title-lang';
        langBadge.textContent = entry.lang;
        main.appendChild(langBadge);
      }

      const promoteThisAlt = () => {
        const oldPrimary = (committedPrimaryTitle || '').trim() || activePrimary;
        const promotedKey = String(entry.title || '').trim().toLowerCase();
        currentEditAltTitles = currentEditAltTitles.filter(
          (t) => String(t.title || '').trim().toLowerCase() !== promotedKey
        );
        if (oldPrimary && oldPrimary.toLowerCase() !== promotedKey) {
          currentEditAltTitles = mergeAltTitlesList(currentEditAltTitles, [
            { title: oldPrimary, source: 'site' }
          ]);
        }
        titleInput.value = entry.title;
        committedPrimaryTitle = entry.title.trim();
        closeTitleCombobox();
        renderEditAltTitles();
      };

      row.addEventListener('click', promoteThisAlt);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          promoteThisAlt();
        }
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'alt-title-remove-btn';
      removeBtn.textContent = '×';
      removeBtn.title = 'Remover título alternativo';
      removeBtn.setAttribute('aria-label', `Remover ${entry.title}`);
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = String(entry.title || '').trim().toLowerCase();
        currentEditAltTitles = currentEditAltTitles.filter(
          (t) => String(t.title || '').trim().toLowerCase() !== key
        );
        renderEditAltTitles();
      });

      row.append(main, removeBtn);
      frag.appendChild(row);
    }
    editAltTitlesList.appendChild(frag);
  };

  const addEditAltTitle = () => {
    if (!editAltTitleInput) return;
    const raw = editAltTitleInput.value.trim();
    if (!raw) return;
    const activeKey = String(titleInput?.value || '').trim().toLowerCase();
    if (raw.toLowerCase() === activeKey) {
      editAltTitleInput.value = '';
      return;
    }
    currentEditAltTitles = mergeAltTitlesList(currentEditAltTitles, [{ title: raw, source: 'manual' }]);
    editAltTitleInput.value = '';
    renderEditAltTitles();
    editAltTitleInput.focus();
  };

  if (titleComboboxToggleBtn) {
    titleComboboxToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isTitleComboboxOpen()) closeTitleCombobox();
      else openTitleCombobox();
    });
  }

  if (titleInput) {
    titleInput.addEventListener('input', () => {
      if (!isTitleComboboxOpen()) {
        openTitleCombobox();
      } else {
        renderEditAltTitles();
      }
    });
    titleInput.addEventListener('change', () => {
      committedPrimaryTitle = titleInput.value.trim();
    });
  }

  if (titleComboboxAddTrigger && titleComboboxAddRow) {
    titleComboboxAddTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      titleComboboxAddTrigger.classList.add('hidden');
      titleComboboxAddRow.classList.remove('hidden');
      if (editAltTitleInput) editAltTitleInput.focus();
    });
  }

  if (addEditAltTitleBtn) {
    addEditAltTitleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      addEditAltTitle();
    });
  }
  if (editAltTitleInput) {
    editAltTitleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addEditAltTitle();
      }
    });
  }

  document.addEventListener('click', (e) => {
    if (isTitleComboboxOpen() && titleCombobox && !titleCombobox.contains(e.target)) {
      closeTitleCombobox();
    }
  });

  const renderEditRelations = () => {
    if (!editRelationsList) return;
    editRelationsList.innerHTML = '';
    if (!currentEditRelations.length) {
      const empty = document.createElement('span');
      empty.className = 'alt-titles-empty';
      empty.textContent = 'Nenhuma sequência ou prequel cadastrada.';
      editRelationsList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    currentEditRelations.forEach((rel, index) => {
      const row = document.createElement('div');
      row.className = 'edit-relation-item';

      const main = document.createElement('div');
      main.className = 'edit-relation-main';

      const badge = document.createElement('span');
      badge.className = `edit-relation-badge ${rel.relation_type === 'prequel' ? 'prequel' : 'sequel'}`;
      badge.textContent = rel.relation_type === 'prequel' ? '⏮ Prequel' : '⏭ Sequência';
      main.appendChild(badge);

      const titleEl = document.createElement('span');
      titleEl.className = 'edit-relation-title';
      titleEl.textContent = rel.title;
      titleEl.title = rel.title;
      main.appendChild(titleEl);

      if (rel.url) {
        const urlEl = document.createElement('span');
        urlEl.className = 'edit-relation-url';
        urlEl.textContent = rel.url;
        urlEl.title = rel.url;
        main.appendChild(urlEl);
      }

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'alt-title-remove-btn';
      removeBtn.textContent = '×';
      removeBtn.title = 'Remover relação';
      removeBtn.setAttribute('aria-label', `Remover ${rel.title}`);
      removeBtn.addEventListener('click', () => {
        currentEditRelations = currentEditRelations.filter((_, idx) => idx !== index);
        renderEditRelations();
      });

      row.append(main, removeBtn);
      frag.appendChild(row);
    });
    editRelationsList.appendChild(frag);
  };

  const addEditRelation = () => {
    if (!editRelationTitle) return;
    const title = editRelationTitle.value.trim();
    if (!title) {
      showToast('Informe o título da sequência ou prequel.');
      editRelationTitle.focus();
      return;
    }
    const relationType = editRelationType?.value === 'prequel' ? 'prequel' : 'sequel';
    const rawUrl = editRelationUrl ? editRelationUrl.value.trim() : '';
    const cleanUrl = rawUrl && /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
    if (rawUrl && !cleanUrl) {
      showToast('URL da relação deve começar com http:// ou https://');
      editRelationUrl.focus();
      return;
    }
    currentEditRelations = mergeRelationsList(currentEditRelations, [
      {
        relation_type: relationType,
        title,
        source: 'manual',
        ...(cleanUrl ? { url: cleanUrl } : {})
      }
    ]);
    editRelationTitle.value = '';
    if (editRelationUrl) editRelationUrl.value = '';
    renderEditRelations();
  };

  if (addEditRelationBtn) {
    addEditRelationBtn.addEventListener('click', addEditRelation);
  }
  [editRelationTitle, editRelationUrl].filter(Boolean).forEach((inp) => {
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addEditRelation();
      }
    });
  });

