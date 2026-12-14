const populateTagFilter = () => {
  if (!filterTag) return;
  const prev = filterTag.value;
  const tagMap = new Map();
  for (const item of readings) {
    for (const tag of parseTags(item.tags)) {
      const key = tag.toLowerCase();
      if (!tagMap.has(key)) tagMap.set(key, tag);
    }
  }
  const sorted = Array.from(tagMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  filterTag.innerHTML = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = 'Todas as tags';
  filterTag.appendChild(allOpt);
  for (const tag of sorted) {
    const opt = document.createElement('option');
    opt.value = tag;
    opt.textContent = tag;
    filterTag.appendChild(opt);
  }
  if (prev && sorted.some((t) => t.toLowerCase() === prev.toLowerCase())) {
    const match = sorted.find((t) => t.toLowerCase() === prev.toLowerCase());
    filterTag.value = match;
  } else {
    filterTag.value = '';
  }
};

const populateGenreFilter = () => {
  if (!genreFilter) return;
  const prev = genreFilter.value;
  const genreMap = new Map();
  for (const item of readings) {
    for (const g of parseTags(item.genres)) {
      const key = g.toLowerCase();
      if (!genreMap.has(key)) genreMap.set(key, g);
    }
  }
  const sorted = Array.from(genreMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  genreFilter.innerHTML = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = 'Todos os gêneros';
  genreFilter.appendChild(allOpt);
  for (const g of sorted) {
    const opt = document.createElement('option');
    opt.value = g;
    opt.textContent = g;
    genreFilter.appendChild(opt);
  }
  if (prev && sorted.some((g) => g.toLowerCase() === prev.toLowerCase())) {
    const match = sorted.find((g) => g.toLowerCase() === prev.toLowerCase());
    genreFilter.value = match;
  } else {
    genreFilter.value = '';
  }
  if (genreSearchInput && document.activeElement !== genreSearchInput) {
    genreSearchInput.value = genreFilter.value || '';
  }
};

const populateAuthorFilter = () => {
  if (!filterAuthorSelect) return;
  const authorMap = new Map();
  for (const item of readings) {
    const a = String(item.author || '').trim();
    if (!a) continue;
    const key = a.toLowerCase();
    if (!authorMap.has(key)) authorMap.set(key, a);
  }
  const sorted = Array.from(authorMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  filterAuthorSelect.innerHTML = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = 'Autor (todos)';
  filterAuthorSelect.appendChild(allOpt);
  for (const a of sorted) {
    const opt = document.createElement('option');
    opt.value = a;
    opt.textContent = a;
    filterAuthorSelect.appendChild(opt);
  }
  if (filterAuthor && sorted.some((a) => a.toLowerCase() === filterAuthor.toLowerCase())) {
    const match = sorted.find((a) => a.toLowerCase() === filterAuthor.toLowerCase());
    filterAuthorSelect.value = match;
  } else {
    filterAuthorSelect.value = '';
  }
  if (authorSearchInput && document.activeElement !== authorSearchInput) {
    authorSearchInput.value = filterAuthorSelect.value || '';
  }
};


const focusReadingCard = (targetId) => {
  if (!targetId) return;
  if (searchInput) searchInput.value = '';
  if (filterType) filterType.value = '';
  if (filterStatus) filterStatus.value = '';
  if (filterSiteStatus) filterSiteStatus.value = '';
  if (filterTag) filterTag.value = '';
  filterFavoritesOnly = false;
  filterTodayOnly = false;
  filterStalledOnly = false;
  if (filterFavoriteBtn) {
    filterFavoriteBtn.classList.remove('active');
    filterFavoriteBtn.setAttribute('aria-pressed', 'false');
  }
  if (filterTodayBtn) {
    filterTodayBtn.classList.remove('active');
    filterTodayBtn.setAttribute('aria-pressed', 'false');
  }
  if (filterStalledBtn) {
    filterStalledBtn.classList.remove('active');
    filterStalledBtn.setAttribute('aria-pressed', 'false');
  }
  filterLetter = '';
  const targetItem = readings.find((r) => r.id === targetId);
  if (targetItem) {
    const targetComp100 = isCompletedAndFullyRead(targetItem);
    if (targetComp100 !== showCompleted100Only) {
      showCompleted100Only = targetComp100;
      if (toggleCompleted100Btn) {
        toggleCompleted100Btn.classList.toggle('active', showCompleted100Only);
        toggleCompleted100Btn.setAttribute('aria-pressed', String(showCompleted100Only));
      }
    }
  }
  updateLetterFilterBar();
  renderList();
  if (typeof ensureReadingCardRendered === 'function') {
    ensureReadingCardRendered(targetId);
  }

  const targetCard = listContainer?.querySelector(`.card[data-reading-id="${targetId}"]`);
  if (targetCard) {
    targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    targetCard.classList.add('card-highlight');
    setTimeout(() => targetCard.classList.remove('card-highlight'), 1800);
  } else {
    showToast('Obra vinculada não encontrada na lista.');
  }
};

const updateBulkBar = () => {
  if (!bulkActionsBar) return;
  bulkActionsBar.classList.toggle('hidden', !bulkSelectMode);
  const n = selectedReadingIds.size;
  if (bulkSelectedCount) {
    bulkSelectedCount.textContent = `${n} ${n === 1 ? 'selecionada' : 'selecionadas'}`;
  }
  const noneSelected = n === 0;
  if (bulkStatusBtn) bulkStatusBtn.disabled = noneSelected;
  if (bulkTagBtn) bulkTagBtn.disabled = noneSelected;
  if (bulkDeleteBtn) bulkDeleteBtn.disabled = noneSelected;
};

const updateLetterFilterBar = () => {
  if (!letterFilterBar) return;
  const buttons = letterFilterBar.querySelectorAll('.letter-chip');
  buttons.forEach((btn) => {
    const val = btn.dataset.letter ?? '';
    const isActive = val === filterLetter;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
};

const initLetterFilterBar = () => {
  if (!letterFilterBar) return;
  const letters = ['', '#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];
  const frag = document.createDocumentFragment();
  for (const letter of letters) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'letter-chip';
    btn.dataset.letter = letter;
    btn.textContent = letter === '' ? 'Todos' : letter;
    btn.setAttribute('aria-pressed', String(letter === filterLetter));
    if (letter === filterLetter) btn.classList.add('active');
    btn.addEventListener('click', () => {
      filterLetter = letter;
      updateLetterFilterBar();
      renderList();
    });
    frag.appendChild(btn);
  }
  letterFilterBar.innerHTML = '';
  letterFilterBar.appendChild(frag);
};

if (letterScrollRightBtn && letterFilterBar) {
  letterScrollRightBtn.addEventListener('click', () => {
    letterFilterBar.scrollBy({ left: 140, behavior: 'smooth' });
  });
}

if (letterFilterBar) {
  letterFilterBar.addEventListener(
    'wheel',
    (e) => {
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (delta !== 0) {
        e.preventDefault();
        letterFilterBar.scrollLeft += delta;
      }
    },
    { passive: false }
  );

  let isDraggingLetters = false;
  let dragStartX = 0;
  let dragStartScrollLeft = 0;
  let didDragLetters = false;

  letterFilterBar.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    isDraggingLetters = true;
    didDragLetters = false;
    dragStartX = e.clientX;
    dragStartScrollLeft = letterFilterBar.scrollLeft;
    letterFilterBar.classList.add('dragging');
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDraggingLetters) return;
    const dx = e.clientX - dragStartX;
    if (Math.abs(dx) > 4) didDragLetters = true;
    letterFilterBar.scrollLeft = dragStartScrollLeft - dx;
  });

  const stopDraggingLetters = () => {
    if (!isDraggingLetters) return;
    isDraggingLetters = false;
    letterFilterBar.classList.remove('dragging');
  };

  window.addEventListener('mouseup', stopDraggingLetters);
  letterFilterBar.addEventListener(
    'click',
    (e) => {
      if (didDragLetters) {
        e.preventDefault();
        e.stopPropagation();
        didDragLetters = false;
      }
    },
    true
  );
}

initLetterFilterBar();

const updateActiveFiltersBadge = () => {
  const badge = $('activeFiltersBadge');
  if (!badge) return;
  let count = 0;
  if (filterType && filterType.value) count++;
  if (filterStatus && filterStatus.value) count++;
  if (filterSiteStatus && filterSiteStatus.value) count++;
  if (filterTag && filterTag.value) count++;
  if (genreFilter && genreFilter.value) count++;
  if (filterFavoritesOnly) count++;
  if (filterTodayOnly) count++;
  if (filterStalledOnly) count++;
  if (filterUnreadChaptersOnly) count++;
  if (filterLetter) count++;
  if (filterAuthor) count++;
  badge.textContent = String(count);
  badge.classList.toggle('hidden', count === 0);
};

const toggleFiltersBtn = $('toggleFiltersBtn');
const filtersAccordion = $('filtersAccordion');
if (toggleFiltersBtn && filtersAccordion) {
  toggleFiltersBtn.addEventListener('click', () => {
    const isOpen = filtersAccordion.classList.toggle('open');
    toggleFiltersBtn.setAttribute('aria-expanded', String(isOpen));
  });
}

const toggleUnreadChaptersFilter = (forceState) => {
  filterUnreadChaptersOnly = typeof forceState === 'boolean' ? forceState : !filterUnreadChaptersOnly;
  if (filterUnreadChaptersBtn) {
    filterUnreadChaptersBtn.classList.toggle('active', filterUnreadChaptersOnly);
    filterUnreadChaptersBtn.setAttribute('aria-pressed', String(filterUnreadChaptersOnly));
  }
  if (quickNewChaptersBtn) {
    quickNewChaptersBtn.classList.toggle('active', filterUnreadChaptersOnly);
    quickNewChaptersBtn.setAttribute('aria-pressed', String(filterUnreadChaptersOnly));
  }
  renderList();
};

if (filterUnreadChaptersBtn) {
  filterUnreadChaptersBtn.addEventListener('click', () => toggleUnreadChaptersFilter());
}

if (quickNewChaptersBtn) {
  quickNewChaptersBtn.addEventListener('click', () => toggleUnreadChaptersFilter());
}


