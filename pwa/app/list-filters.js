  const parseTags = (raw) =>
    String(raw || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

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
    filterTag.innerHTML = '<option value="">Todas as tags</option>';
    for (const tag of sorted) {
      const opt = document.createElement('option');
      opt.value = tag;
      opt.textContent = tag;
      filterTag.appendChild(opt);
    }
    const hasPrev = sorted.some((t) => t.toLowerCase() === prev.toLowerCase());
    filterTag.value = hasPrev ? sorted.find((t) => t.toLowerCase() === prev.toLowerCase()) : '';
  };

  const searchableSelectRegistry = new WeakMap();

  const syncSearchableSelect = (selectEl) => {
    const api = searchableSelectRegistry.get(selectEl);
    if (api) api.sync();
  };

  const initSearchableSelect = (selectEl, { searchPlaceholder = 'Buscar...' } = {}) => {
    if (!selectEl || searchableSelectRegistry.has(selectEl)) return;
    const parent = selectEl.parentNode;
    if (!parent) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'searchable-select';
    parent.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);
    selectEl.classList.add('searchable-select-native');
    selectEl.tabIndex = -1;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'searchable-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const labelSpan = document.createElement('span');
    labelSpan.className = 'searchable-select-label';
    const caret = document.createElement('span');
    caret.className = 'searchable-select-caret';
    caret.textContent = '▾';
    trigger.append(labelSpan, caret);

    const menu = document.createElement('div');
    menu.className = 'searchable-select-menu hidden';

    const searchBox = document.createElement('input');
    searchBox.type = 'search';
    searchBox.className = 'searchable-select-search';
    searchBox.placeholder = searchPlaceholder;
    searchBox.setAttribute('aria-label', searchPlaceholder);

    const optionsList = document.createElement('div');
    optionsList.className = 'searchable-select-options';
    optionsList.setAttribute('role', 'listbox');

    menu.append(searchBox, optionsList);
    wrapper.append(trigger, menu);

    const renderOptions = () => {
      const q = searchBox.value.trim().toLowerCase();
      const qNorm = normalizeText(q);
      const opts = Array.from(selectEl.options);
      optionsList.innerHTML = '';

      const allOpt = opts.find((o) => o.value === '');
      const restOpts = opts.filter((o) => o.value !== '');
      const matching = restOpts.filter((o) => {
        if (!q) return true;
        const txt = o.textContent.toLowerCase();
        if (txt.includes(q)) return true;
        return qNorm ? normalizeText(o.textContent).includes(qNorm) : false;
      });

      const toShow = allOpt ? [allOpt, ...matching] : matching;
      if (toShow.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'searchable-select-empty';
        empty.textContent = 'Nenhum resultado';
        optionsList.appendChild(empty);
        return;
      }

      for (const opt of toShow) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `searchable-select-option${opt.value === selectEl.value ? ' selected' : ''}`;
        btn.textContent = opt.textContent;
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', String(opt.value === selectEl.value));
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          selectEl.value = opt.value;
          closeMenu();
          sync();
          selectEl.dispatchEvent(new Event('change', { bubbles: true }));
        });
        optionsList.appendChild(btn);
      }

      if (q && matching.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'searchable-select-empty';
        empty.textContent = 'Nenhum item encontrado';
        optionsList.appendChild(empty);
      }
    };

    const sync = () => {
      const selectedOpt = Array.from(selectEl.options).find((o) => o.value === selectEl.value);
      labelSpan.textContent = selectedOpt ? selectedOpt.textContent : (selectEl.options[0]?.textContent || 'Todos');
      if (!menu.classList.contains('hidden')) {
        renderOptions();
      }
    };

    const closeMenu = () => {
      menu.classList.add('hidden');
      wrapper.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
    };

    const openMenu = () => {
      document.querySelectorAll('.searchable-select.open').forEach((other) => {
        if (other !== wrapper) {
          other.classList.remove('open');
          const m = other.querySelector('.searchable-select-menu');
          if (m) m.classList.add('hidden');
          const t = other.querySelector('.searchable-select-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        }
      });
      searchBox.value = '';
      menu.classList.remove('hidden');
      wrapper.classList.add('open');
      trigger.setAttribute('aria-expanded', 'true');
      renderOptions();
      searchBox.focus();
    };

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (menu.classList.contains('hidden')) openMenu();
      else closeMenu();
    });

    searchBox.addEventListener('input', renderOptions);
    searchBox.addEventListener('click', (e) => e.stopPropagation());
    searchBox.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeMenu();
        trigger.focus();
      }
    });

    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) closeMenu();
    });

    searchableSelectRegistry.set(selectEl, { sync, closeMenu });
    sync();
  };

  initSearchableSelect(genreFilter, { searchPlaceholder: 'Buscar gênero...' });
  initSearchableSelect(filterAuthorSelect, { searchPlaceholder: 'Buscar autor...' });
  initSearchableSelect(siteFilter, { searchPlaceholder: 'Buscar site...' });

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
    genreFilter.innerHTML = '<option value="">Todos os gêneros</option>';
    for (const g of sorted) {
      const opt = document.createElement('option');
      opt.value = g;
      opt.textContent = g;
      genreFilter.appendChild(opt);
    }
    const found = prev ? sorted.find((g) => g.toLowerCase() === prev.toLowerCase()) : '';
    genreFilter.value = found || '';
    syncSearchableSelect(genreFilter);
  };

  const populateAuthorFilter = () => {
    if (!filterAuthorSelect) return;
    const authorMap = new Map();
    for (const item of readings) {
      const a = String(item.author || '').trim();
      if (a && !authorMap.has(a.toLowerCase())) authorMap.set(a.toLowerCase(), a);
    }
    const sorted = Array.from(authorMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    filterAuthorSelect.innerHTML = '<option value="">Autor (todos)</option>';
    for (const a of sorted) {
      const opt = document.createElement('option');
      opt.value = a;
      opt.textContent = a;
      filterAuthorSelect.appendChild(opt);
    }
    let matched = '';
    if (filterAuthor) {
      const normFilter = normalizeText(filterAuthor);
      matched =
        sorted.find((a) =>
          normFilter ? normalizeText(a) === normFilter : a.toLowerCase().trim() === filterAuthor.toLowerCase().trim()
        ) || '';
    }
    filterAuthorSelect.value = matched;
    syncSearchableSelect(filterAuthorSelect);
  };

  const populateSiteFilter = () => {
    if (!siteFilter) return;
    const prev = siteFilter.value;
    const siteMap = new Map();
    for (const item of readings) {
      const s = String(item.publisher || '').trim();
      if (s && !siteMap.has(s.toLowerCase())) siteMap.set(s.toLowerCase(), s);
    }
    const sorted = Array.from(siteMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    siteFilter.innerHTML = '<option value="">Todos os sites</option>';
    for (const s of sorted) {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      siteFilter.appendChild(opt);
    }
    const found = prev ? sorted.find((s) => s.toLowerCase() === prev.toLowerCase()) : '';
    siteFilter.value = found || '';
    syncSearchableSelect(siteFilter);
  };

  const populateSiteStatusFilter = () => {
    if (!filterSiteStatus) return;
    const prev = filterSiteStatus.value;
    const defaults = ['On Going', 'Hiatus', 'Completa', 'Dropped', 'Parada', 'Cancelada', 'Axed'];
    const map = new Map();
    for (const st of defaults) map.set(st.toLowerCase(), st);
    for (const item of readings) {
      const st = String(item.siteStatus || '').trim();
      if (st && !map.has(st.toLowerCase())) map.set(st.toLowerCase(), st);
    }
    filterSiteStatus.innerHTML = '<option value="">Todos (site)</option>';
    for (const st of map.values()) {
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = st;
      filterSiteStatus.appendChild(opt);
    }
    const found = Array.from(map.values()).find((st) => st.toLowerCase() === prev.toLowerCase());
    filterSiteStatus.value = found || '';
  };

  const syncNewChaptersFilterUI = () => {
    if (quickNewChaptersBtn) quickNewChaptersBtn.classList.toggle('active', filterNewChaptersOnly);
    if (filterChaptersToRead) filterChaptersToRead.value = filterNewChaptersOnly ? 'new' : '';
  };

  const updateActiveFiltersBadge = () => {
    const badge = $('activeFiltersBadge');
    if (!badge) return;
    let count = 0;
    if (filterType && filterType.value) count++;
    if (filterStatus && filterStatus.value) count++;
    if (filterSiteStatus && filterSiteStatus.value) count++;
    if (filterTag && filterTag.value) count++;
    if (genreFilter && genreFilter.value) count++;
    if (siteFilter && siteFilter.value) count++;
    if (filterFavOnly) count++;
    if (filterTodayOnly) count++;
    if (filterStalledOnly) count++;
    if (filterNewChaptersOnly) count++;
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

  const updateClearFiltersBtn = () => {
    updateActiveFiltersBadge();
    if (!clearFiltersBtn) return;
    const hasFilters = Boolean(
      searchInput.value.trim() ||
      filterType.value ||
      filterStatus.value ||
      (filterSiteStatus && filterSiteStatus.value) ||
      (filterTag && filterTag.value) ||
      (genreFilter && genreFilter.value) ||
      (siteFilter && siteFilter.value) ||
      filterFavOnly ||
      filterTodayOnly ||
      filterStalledOnly ||
      filterNewChaptersOnly ||
      filterLetter ||
      filterAuthor
    );
    clearFiltersBtn.classList.toggle('hidden', !hasFilters);
  };

  const isCompletedAndFullyRead = (item) => {
    if (!item) return false;
    const wsCat = globalThis.ReadingExtras?.getWorkStatusCategory
      ? globalThis.ReadingExtras.getWorkStatusCategory(item.siteStatus)
      : '';
    if (wsCat !== 'completed') return false;
    const cur = parseFloat(String(item.chapter ?? '').replace(',', '.'));
    const total = parseFloat(String(item.latestChapter ?? '').replace(',', '.'));
    return Number.isFinite(total) && total > 0 && Number.isFinite(cur) && cur >= total;
  };

  const updateBulkBar = () => {
    if (!bulkActionsBar || !bulkSelectedCount) return;
    bulkActionsBar.classList.toggle('hidden', !selectMode);
    bulkSelectedCount.textContent = `${selectedIds.size} selecionada(s)`;
  };

  // Render List
  const jumpToReading = (targetId, targetTitle = '') => {
    if (!targetId) return;
    let targetCard = Array.from(listContainer.children).find((el) => el.dataset?.readingId === targetId);
    if (!targetCard) {
      searchInput.value = '';
      filterType.value = '';
      filterStatus.value = '';
      if (filterSiteStatus) filterSiteStatus.value = '';
      if (filterTag) filterTag.value = '';
      if (genreFilter) genreFilter.value = '';
      if (siteFilter) siteFilter.value = '';
      filterFavOnly = false;
      filterTodayOnly = false;
      filterStalledOnly = false;
      filterNewChaptersOnly = false;
      filterLetter = '';
      filterAuthor = '';
      if (filterAuthorSelect) filterAuthorSelect.value = '';
      statusChips.forEach((c) => c.classList.toggle('active', c.dataset.status === ''));
      if (filterFavChip) filterFavChip.classList.remove('active');
      if (filterTodayChip) filterTodayChip.classList.remove('active');
      if (filterStalledChip) filterStalledChip.classList.remove('active');
      syncNewChaptersFilterUI();
      if (letterFilterBar) {
        letterFilterBar.querySelectorAll('.letter-btn').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.letter === '');
        });
      }
      const targetItem = readings.find((r) => r.id === targetId);
      if (targetItem) {
        showCompletedOnly = isCompletedAndFullyRead(targetItem);
        if (toggleCompletedBtn) toggleCompletedBtn.classList.toggle('active', showCompletedOnly);
      }
      renderList();
      targetCard = Array.from(listContainer.children).find((el) => el.dataset?.readingId === targetId);
    }
    if (!targetCard) {
      showToast(targetTitle ? `Obra "${targetTitle}" não encontrada.` : 'Obra não encontrada.');
      return;
    }
    targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    targetCard.classList.remove('card-highlight');
    void targetCard.offsetWidth;
    targetCard.classList.add('card-highlight');
    setTimeout(() => targetCard.classList.remove('card-highlight'), 1800);
  };

