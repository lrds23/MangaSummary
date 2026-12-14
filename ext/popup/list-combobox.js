const setupSearchableCombobox = ({ inputEl, listEl, selectEl, allLabel, onSelect }) => {
  if (!inputEl || !listEl || !selectEl) return;

  const closeList = () => {
    listEl.classList.add('hidden');
    inputEl.setAttribute('aria-expanded', 'false');
  };

  const renderOptions = (query = '') => {
    const q = normalizeText(query);
    const opts = Array.from(selectEl.options);
    const filtered = opts.filter((opt, idx) => {
      if (idx === 0) return true;
      if (!q) return true;
      return normalizeText(opt.textContent).includes(q);
    });

    listEl.innerHTML = '';
    if (filtered.length <= 1 && q) {
      const allOpt = filtered[0];
      if (allOpt) {
        const li = document.createElement('li');
        li.className = `combobox-option${selectEl.value === '' ? ' is-selected' : ''}`;
        li.setAttribute('role', 'option');
        li.textContent = allOpt.textContent || allLabel;
        li.addEventListener('mousedown', (e) => {
          e.preventDefault();
          selectEl.value = '';
          inputEl.value = '';
          closeList();
          onSelect('');
        });
        listEl.appendChild(li);
      }
      const emptyLi = document.createElement('li');
      emptyLi.className = 'combobox-empty';
      emptyLi.textContent = 'Nenhum resultado';
      listEl.appendChild(emptyLi);
      return;
    }

    for (const opt of filtered) {
      const li = document.createElement('li');
      li.className = `combobox-option${opt.value === selectEl.value ? ' is-selected' : ''}`;
      li.setAttribute('role', 'option');
      li.textContent = opt.textContent;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectEl.value = opt.value;
        inputEl.value = opt.value || '';
        closeList();
        onSelect(opt.value);
      });
      listEl.appendChild(li);
    }
  };

  const openList = (query = '') => {
    renderOptions(query);
    listEl.classList.remove('hidden');
    inputEl.setAttribute('aria-expanded', 'true');
  };

  inputEl.addEventListener('focus', () => {
    openList('');
    if (inputEl.value) inputEl.select();
  });

  inputEl.addEventListener('input', () => {
    const val = inputEl.value;
    if (val === '' && selectEl.value !== '') {
      selectEl.value = '';
      onSelect('');
    }
    openList(val);
  });

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      inputEl.value = selectEl.value || '';
      closeList();
      inputEl.blur();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const firstMatch = listEl.querySelector('.combobox-option');
      if (firstMatch) {
        firstMatch.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      }
    }
  });

  inputEl.addEventListener('blur', () => {
    setTimeout(() => {
      closeList();
      inputEl.value = selectEl.value || '';
    }, 120);
  });
};

setupSearchableCombobox({
  inputEl: genreSearchInput,
  listEl: genreComboboxList,
  selectEl: genreFilter,
  allLabel: 'Todos os gêneros',
  onSelect: () => renderList()
});

setupSearchableCombobox({
  inputEl: authorSearchInput,
  listEl: authorComboboxList,
  selectEl: filterAuthorSelect,
  allLabel: 'Autor (todos)',
  onSelect: (val) => {
    filterAuthor = val;
    renderList();
  }
});

let listSearchDebounceTimer = null;
searchInput.addEventListener('input', () => {
  clearTimeout(listSearchDebounceTimer);
  if (!searchInput.value) {
    renderList();
    return;
  }
  listSearchDebounceTimer = setTimeout(() => {
    listSearchDebounceTimer = null;
    renderList();
  }, 130);
});
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    clearTimeout(listSearchDebounceTimer);
    listSearchDebounceTimer = null;
    renderList();
  }
});
filterType.addEventListener('change', () => renderList());
filterStatus.addEventListener('change', () => renderList());
if (filterSiteStatus) filterSiteStatus.addEventListener('change', () => renderList());
if (filterTag) filterTag.addEventListener('change', () => renderList());
if (genreFilter) genreFilter.addEventListener('change', () => renderList());
if (filterAuthorSelect) {
  filterAuthorSelect.addEventListener('change', () => {
    filterAuthor = filterAuthorSelect.value;
    renderList();
  });
}
sortBy.addEventListener('change', () => renderList());

if (sortDirBtn) {
  sortDirBtn.addEventListener('click', () => {
    sortDirection = sortDirection === 'desc' ? 'asc' : 'desc';
    sortDirBtn.textContent = sortDirection === 'asc' ? '↑' : '↓';
    sortDirBtn.title = sortDirection === 'asc' ? 'Ordem crescente' : 'Ordem decrescente';
    renderList();
  });
}

if (clearFiltersBtn) {
  clearFiltersBtn.addEventListener('click', () => {
    clearTimeout(listSearchDebounceTimer);
    listSearchDebounceTimer = null;
    searchInput.value = '';
    filterType.value = '';
    filterStatus.value = '';
    if (filterSiteStatus) filterSiteStatus.value = '';
    if (filterTag) filterTag.value = '';
    if (genreFilter) genreFilter.value = '';
    sortBy.value = 'updated';
    sortDirection = 'desc';
    if (sortDirBtn) {
      sortDirBtn.textContent = '↓';
      sortDirBtn.title = 'Inverter ordem';
    }
    filterFavoritesOnly = false;
    filterTodayOnly = false;
    filterStalledOnly = false;
    filterUnreadChaptersOnly = false;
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
    if (filterUnreadChaptersBtn) {
      filterUnreadChaptersBtn.classList.remove('active');
      filterUnreadChaptersBtn.setAttribute('aria-pressed', 'false');
    }
    if (quickNewChaptersBtn) {
      quickNewChaptersBtn.classList.remove('active');
      quickNewChaptersBtn.setAttribute('aria-pressed', 'false');
    }
    filterLetter = '';
    filterAuthor = '';
    if (filterAuthorSelect) filterAuthorSelect.value = '';
    if (genreSearchInput) genreSearchInput.value = '';
    if (authorSearchInput) authorSearchInput.value = '';
    updateLetterFilterBar();
    renderList();
  });
}


if (filterFavoriteBtn) {
  filterFavoriteBtn.addEventListener('click', () => {
    filterFavoritesOnly = !filterFavoritesOnly;
    filterFavoriteBtn.classList.toggle('active', filterFavoritesOnly);
    filterFavoriteBtn.setAttribute('aria-pressed', String(filterFavoritesOnly));
    renderList();
  });
}

if (filterTodayBtn) {
  filterTodayBtn.addEventListener('click', () => {
    filterTodayOnly = !filterTodayOnly;
    filterTodayBtn.classList.toggle('active', filterTodayOnly);
    filterTodayBtn.setAttribute('aria-pressed', String(filterTodayOnly));
    renderList();
  });
}

if (filterStalledBtn) {
  filterStalledBtn.addEventListener('click', () => {
    filterStalledOnly = !filterStalledOnly;
    filterStalledBtn.classList.toggle('active', filterStalledOnly);
    filterStalledBtn.setAttribute('aria-pressed', String(filterStalledOnly));
    renderList();
  });
}

if (toggleStatsBtn) {
  toggleStatsBtn.addEventListener('click', () => {
    statsVisible = !statsVisible;
    toggleStatsBtn.classList.toggle('active', statsVisible);
    toggleStatsBtn.setAttribute('aria-expanded', String(statsVisible));
    if (statsPanel) {
      statsPanel.classList.toggle('hidden', !statsVisible);
    }
    if (statsVisible) {
      renderStatsPanel();
    }
  });
}




if (toggleCompleted100Btn) {
  toggleCompleted100Btn.addEventListener('click', () => {
    showCompleted100Only = !showCompleted100Only;
    toggleCompleted100Btn.classList.toggle('active', showCompleted100Only);
    toggleCompleted100Btn.setAttribute('aria-pressed', String(showCompleted100Only));
    if (bulkSelectMode) {
      selectedReadingIds.clear();
    }
    renderList();
  });
}

if (chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'CHECK_CHAPTERS_PROGRESS' && checkChaptersBtn?.disabled) {
      const total = Number(msg.total || 0);
      const current = Number(msg.current || 0);
      checkChaptersBtn.innerHTML =
        total > 0
          ? `${heroIcon('clock', 13)} Verificando... (${current}/${total})`
          : `${heroIcon('clock', 13)} Verificando...`;
    } else if (msg.type === 'REFRESH_META_PROGRESS' && refreshAllMetaBtn?.disabled) {
      const total = Number(msg.total || 0);
      const current = Number(msg.current || 0);
      refreshAllMetaBtn.innerHTML =
        total > 0
          ? `${heroIcon('clock', 13)} Atualizando... (${current}/${total})`
          : `${heroIcon('clock', 13)} Atualizando...`;
    }
  });
}

if (checkChaptersBtn) {
  checkChaptersBtn.addEventListener('click', async () => {
    if (checkChaptersBtn.disabled) return;
    const origHtml = checkChaptersBtn.innerHTML;
    checkChaptersBtn.disabled = true;
    checkChaptersBtn.innerHTML = `${heroIcon('clock', 13)} Verificando...`;
    try {
      const res = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'CHECK_NEW_CHAPTERS' }, (response) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(response);
        });
      });
      await loadReadings();
      await loadNotifications();
      renderList();
      const count = Number(res?.foundCount || 0);
      showToast(
        count > 0
          ? `${count} novo(s) capítulo(s) encontrado(s)!`
          : 'Nenhum capítulo novo encontrado.'
      );
      await addSystemNotification({
        type: 'info',
        title: 'Verificação de capítulos concluída',
        message:
          count > 0
            ? `${count} novo(s) capítulo(s) encontrado(s) durante a verificação.`
            : 'Nenhum capítulo novo encontrado no momento.'
      });
    } catch (err) {
      showToast('Erro ao verificar novos capítulos.');
      await addSystemNotification({
        type: 'error',
        title: 'Erro ao verificar capítulos',
        message: err?.message || 'Não foi possível verificar novos capítulos.'
      });
    } finally {
      checkChaptersBtn.disabled = false;
      checkChaptersBtn.innerHTML = origHtml;
    }
  });
}

if (refreshAllMetaBtn) {
  refreshAllMetaBtn.addEventListener('click', async () => {
    if (refreshAllMetaBtn.disabled) return;
    const origHtml = refreshAllMetaBtn.innerHTML;
    refreshAllMetaBtn.disabled = true;
    refreshAllMetaBtn.innerHTML = `${heroIcon('clock', 13)} Atualizando...`;
    try {
      const res = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'REFRESH_ALL_METADATA' }, (response) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(response);
        });
      });
      await loadReadings();
      renderList();
      const count = Number(res?.updatedCount || 0);
      showToast(
        count > 0
          ? `${count} obra(s) atualizada(s)!`
          : 'Nenhuma alteração encontrada.'
      );
      await addSystemNotification({
        type: 'info',
        title: 'Atualização de dados concluída',
        message:
          count > 0
            ? `${count} obra(s) tiveram metadados atualizados.`
            : 'Nenhuma alteração de metadados encontrada nas obras.'
      });
    } catch (err) {
      showToast('Erro ao atualizar dados das obras.');
      await addSystemNotification({
        type: 'error',
        title: 'Erro ao atualizar dados',
        message: err?.message || 'Não foi possível atualizar os metadados das obras.'
      });
    } finally {
      refreshAllMetaBtn.disabled = false;
      refreshAllMetaBtn.innerHTML = origHtml;
    }
  });
}


