// Form Population & Reset
const setRatingUI = (val) => {
  currentRating = Math.max(0, Math.min(10, Number(val) || 0));
  starBtns.forEach((btn) => {
    const v = Number(btn.dataset.value);
    btn.classList.toggle('active', v <= currentRating);
  });
};

starBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const val = Number(btn.dataset.value);
    setRatingUI(val === currentRating ? 0 : val);
  });
});

const addAltUrlRow = (label = '', url = '') => {
  if (!altUrlsList) return;
  const row = document.createElement('div');
  row.className = 'alt-url-row';

  const labelInp = document.createElement('input');
  labelInp.type = 'text';
  labelInp.className = 'alt-url-label';
  labelInp.placeholder = 'Site (ex: MangaDex)';
  labelInp.value = label;

  const urlInp = document.createElement('input');
  urlInp.type = 'url';
  urlInp.className = 'alt-url-href';
  urlInp.placeholder = 'https://...';
  urlInp.value = url;

  const rmBtn = document.createElement('button');
  rmBtn.type = 'button';
  rmBtn.className = 'small-icon-btn delete';
  rmBtn.title = 'Remover fonte';
  rmBtn.innerHTML = heroIcon('close', 13);
  rmBtn.addEventListener('click', () => row.remove());

  row.append(labelInp, urlInp, rmBtn);
  altUrlsList.appendChild(row);
};

const renderAltUrlsEditor = (altUrls = []) => {
  if (!altUrlsList) return;
  altUrlsList.innerHTML = '';
  for (const alt of Array.isArray(altUrls) ? altUrls : []) {
    if (!alt) continue;
    addAltUrlRow(alt.label || '', alt.url || '');
  }
};

const getAltUrlsFromEditor = () => {
  if (!altUrlsList) return [];
  const rows = altUrlsList.querySelectorAll('.alt-url-row');
  const result = [];
  rows.forEach((row) => {
    const url = row.querySelector('.alt-url-href')?.value.trim() || '';
    if (!url) return;
    let label = row.querySelector('.alt-url-label')?.value.trim() || '';
    if (!label) {
      try {
        label = new URL(url).hostname.replace(/^www\./i, '');
      } catch {
        label = 'Alternativo';
      }
    }
    result.push({ label, url });
  });
  return result;
};

if (addAltUrlBtn) {
  addAltUrlBtn.addEventListener('click', () => addAltUrlRow('', ''));
}

const updateTitleComboboxToggle = () => {
  if (!titleComboboxToggleBtn) return;
  const primaryKey = (titleInput?.value || '').trim().toLowerCase();
  const count = currentAltTitles.filter(
    (entry) => entry.title.trim().toLowerCase() !== primaryKey
  ).length;
  titleComboboxToggleBtn.textContent = count > 0 ? `▾ ${count}` : '▾';
  titleComboboxToggleBtn.title = `Ver e gerenciar títulos alternativos (${count})`;
};

const resetInlineAddAltTitle = () => {
  if (addAltTitleInlineRow) addAltTitleInlineRow.classList.add('hidden');
  if (openAddAltTitleBtn) openAddAltTitleBtn.classList.remove('hidden');
  if (newAltTitleInput) newAltTitleInput.value = '';
};

const closeTitleCombobox = () => {
  isTitleDropdownOpen = false;
  if (titleComboboxDropdown) titleComboboxDropdown.classList.add('hidden');
  if (titleComboboxToggleBtn) titleComboboxToggleBtn.setAttribute('aria-expanded', 'false');
  resetInlineAddAltTitle();
};

const renderTitleComboboxList = () => {
  if (!titleComboboxList) return;
  titleComboboxList.innerHTML = '';

  const rawInput = (titleInput?.value || '').trim();
  const inputKey = rawInput.toLowerCase();
  const committedKey = committedPrimaryTitle.trim().toLowerCase();

  const remaining = currentAltTitles.filter(
    (entry) => entry.title.trim().toLowerCase() !== inputKey
  );

  const shouldFilter = Boolean(rawInput) && inputKey !== committedKey;
  const queryNorm = shouldFilter ? normalizeSearch(rawInput) : '';
  const visible = shouldFilter
    ? remaining.filter((entry) => normalizeSearch(entry.title).includes(queryNorm))
    : remaining;

  if (visible.length === 0) {
    const emptyEl = document.createElement('div');
    emptyEl.className = 'title-combobox-empty';
    emptyEl.textContent = shouldFilter
      ? 'Nenhum título alternativo corresponde à busca.'
      : 'Nenhum título alternativo cadastrado.';
    titleComboboxList.appendChild(emptyEl);
    return;
  }

  for (const entry of visible) {
    const opt = document.createElement('div');
    opt.className = 'title-combobox-option';
    opt.setAttribute('role', 'option');
    opt.tabIndex = 0;
    opt.title = `Definir "${entry.title}" como título principal`;

    const textEl = document.createElement('span');
    textEl.className = 'title-combobox-option-text';
    textEl.textContent = entry.title;

    const sourceBadge = document.createElement('span');
    sourceBadge.className = 'alt-title-badge';
    sourceBadge.textContent = entry.source || 'manual';

    opt.append(textEl, sourceBadge);

    if (entry.lang) {
      const langBadge = document.createElement('span');
      langBadge.className = 'alt-title-lang';
      langBadge.textContent = entry.lang;
      opt.appendChild(langBadge);
    }

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'small-icon-btn delete alt-title-rm-btn';
    rmBtn.title = 'Remover título alternativo';
    rmBtn.textContent = '×';
    rmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = entry.title.trim().toLowerCase();
      renderAltTitlesEditor(
        currentAltTitles.filter((item) => item.title.trim().toLowerCase() !== key)
      );
    });

    const promoteEntry = () => {
      const prevPrimary = committedPrimaryTitle.trim();
      if (titleInput) {
        titleInput.value = entry.title;
        syncTitleTooltip();
      }
      const promotedKey = entry.title.trim().toLowerCase();
      const withoutPromoted = currentAltTitles.filter(
        (item) => item.title.trim().toLowerCase() !== promotedKey
      );
      const nextList =
        prevPrimary && prevPrimary.toLowerCase() !== promotedKey
          ? mergeAltTitles(withoutPromoted, [{ title: prevPrimary, source: 'site' }])
          : withoutPromoted;
      committedPrimaryTitle = entry.title;
      renderAltTitlesEditor(nextList);
      closeTitleCombobox();
    };

    opt.addEventListener('click', promoteEntry);
    opt.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        promoteEntry();
      }
    });

    opt.appendChild(rmBtn);
    titleComboboxList.appendChild(opt);
  }
};

const openTitleCombobox = () => {
  if (!titleComboboxDropdown) return;
  isTitleDropdownOpen = true;
  renderTitleComboboxList();
  titleComboboxDropdown.classList.remove('hidden');
  if (titleComboboxToggleBtn) titleComboboxToggleBtn.setAttribute('aria-expanded', 'true');
};

const renderAltTitlesEditor = (altTitles = []) => {
  currentAltTitles = normalizeAltTitles(altTitles);
  updateTitleComboboxToggle();
  if (isTitleDropdownOpen) {
    renderTitleComboboxList();
  }
};

const addManualAltTitle = () => {
  if (!newAltTitleInput) return;
  const raw = newAltTitleInput.value.trim();
  if (!raw) return;
  renderAltTitlesEditor(mergeAltTitles(currentAltTitles, [{ title: raw, source: 'manual' }]));
  newAltTitleInput.value = '';
  newAltTitleInput.focus();
};

if (openAddAltTitleBtn) {
  openAddAltTitleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openAddAltTitleBtn.classList.add('hidden');
    if (addAltTitleInlineRow) addAltTitleInlineRow.classList.remove('hidden');
    if (newAltTitleInput) newAltTitleInput.focus();
  });
}
if (addAltTitleBtn) {
  addAltTitleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    addManualAltTitle();
  });
}
if (newAltTitleInput) {
  newAltTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addManualAltTitle();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeTitleCombobox();
    }
  });
}
if (titleComboboxToggleBtn) {
  titleComboboxToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isTitleDropdownOpen) {
      closeTitleCombobox();
    } else {
      openTitleCombobox();
      if (titleInput) titleInput.focus();
    }
  });
}
document.addEventListener('click', (e) => {
  if (isTitleDropdownOpen && titleCombobox && !titleCombobox.contains(e.target)) {
    closeTitleCombobox();
  }
});

const setMarinateFieldsInForm = (item) => {
  if (notificationsEnabledInput) {
    notificationsEnabledInput.checked = item ? item.notificationsEnabled !== false : true;
  }
  const days = item ? Math.max(0, Math.floor(Number(item.marinateDays) || 0)) : 0;
  if (marinateDaysInput) {
    marinateDaysInput.value = String(days);
  }
  const minCh = item ? Math.max(0, Math.floor(Number(item.marinateMinChapters) || 0)) : 0;
  if (marinateMinChaptersInput) {
    marinateMinChaptersInput.value = String(minCh);
  }
  if (marinateStatusHint) {
    const until = Number(item?.marinateUntil) || 0;
    if (until > Date.now()) {
      marinateStatusHint.textContent = `Notificações pausadas até ${new Date(until).toLocaleDateString('pt-BR')}.`;
      marinateStatusHint.classList.remove('hidden');
    } else {
      marinateStatusHint.textContent = '';
      marinateStatusHint.classList.add('hidden');
    }
  }
};

const getMarinateFieldsFromForm = (matchedExisting, now) => {
  const notificationsEnabled = notificationsEnabledInput
    ? Boolean(notificationsEnabledInput.checked)
    : matchedExisting?.notificationsEnabled !== false;
  const marinateDays = Math.max(0, Math.floor(Number(marinateDaysInput?.value) || 0));
  const marinateMinChapters = Math.max(0, Math.floor(Number(marinateMinChaptersInput?.value) || 0));
  let marinateUntil = 0;
  if (marinateDays > 0) {
    const prevDays = Math.max(0, Math.floor(Number(matchedExisting?.marinateDays) || 0));
    const prevUntil = Number(matchedExisting?.marinateUntil) || 0;
    marinateUntil = prevDays === marinateDays && prevUntil > now ? prevUntil : now + marinateDays * 86400000;
  }
  const hasCustomMarinate =
    notificationsEnabled === false ||
    marinateDays > 0 ||
    marinateUntil > 0 ||
    marinateMinChapters > 0;
  return { notificationsEnabled, marinateDays, marinateUntil, marinateMinChapters, hasCustomMarinate };
};

