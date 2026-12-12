// Search Engines Tab & Modal Logic
const openEngineModal = (eng = null) => {
  if (eng) {
    engineModalTitle.textContent = 'Editar Site de Busca';
    engineIdInput.value = eng.id || '';
    engineNameInput.value = eng.name || '';
    engineTemplateInput.value = eng.template || '';
    saveEngineBtn.textContent = 'Atualizar Site';
  } else {
    engineModalTitle.textContent = 'Cadastrar Site de Busca';
    engineIdInput.value = '';
    engineNameInput.value = '';
    engineTemplateInput.value = '';
    saveEngineBtn.textContent = 'Salvar Site';
  }
  engineModal.classList.remove('hidden');
  engineNameInput.focus();
};

const closeEngineModal = () => {
  engineModal.classList.add('hidden');
};

addEngineBtn.addEventListener('click', () => openEngineModal(null));
closeEngineModalBtn.addEventListener('click', closeEngineModal);
cancelEngineBtn.addEventListener('click', closeEngineModal);
if (engineModal) {
  engineModal.addEventListener('click', (e) => {
    if (e.target === engineModal) closeEngineModal();
  });
}

const renderEngines = async () => {
  if (!globalThis.SearchEngines) return;
  const engines = await globalThis.SearchEngines.getEngines();
  enginesCountBadge.textContent = String(engines.length);
  enginesList.innerHTML = '';

  if (!engines.length) {
    enginesEmptyState.classList.remove('hidden');
    return;
  }
  enginesEmptyState.classList.add('hidden');

  const frag = document.createDocumentFragment();
  for (const eng of engines) {
    const card = document.createElement('div');
    card.className = 'engine-card';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'engine-check';
    cb.checked = eng.enabled !== false;
    cb.title = 'Incluir nos resultados da busca';
    cb.addEventListener('change', async () => {
      await globalThis.SearchEngines.toggleEngine(eng.id, cb.checked);
      syncCloudAction(
        () => window.SupabaseSync.upsertSearchEngine({ ...eng, enabled: cb.checked, updatedAt: Date.now() }),
        'popup:engineToggleSync',
        'engines'
      );
      if (multiSearchInput.value.trim()) {
        await renderSearchResults(multiSearchInput.value.trim());
      }
    });
    card.appendChild(cb);

    const info = document.createElement('div');
    info.className = 'engine-info';
    const nameEl = document.createElement('span');
    nameEl.className = 'engine-name';
    nameEl.textContent = eng.name || eng.host;
    const urlEl = document.createElement('span');
    urlEl.className = 'engine-url';
    urlEl.textContent = eng.template;
    urlEl.title = eng.template;
    info.appendChild(nameEl);
    info.appendChild(urlEl);
    card.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'engine-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'small-icon-btn';
    editBtn.title = 'Editar site de busca';
    setAppIconContent(editBtn, 'edit', 'pencil', 14);
    editBtn.addEventListener('click', () => openEngineModal(eng));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'small-icon-btn delete';
    delBtn.title = 'Remover site de busca';
    setAppIconContent(delBtn, 'delete', 'trash', 14);
    delBtn.addEventListener('click', async () => {
      await globalThis.SearchEngines.removeEngine(eng.id);
      if (typeof recordCloudTombstone === 'function') {
        await recordCloudTombstone('searchEngines', eng.id);
      }
      syncCloudAction(() => window.SupabaseSync.deleteSearchEngine(eng.id), 'popup:engineDeleteSync', 'engines');
      await renderEngines();
      if (multiSearchInput.value.trim()) {
        await renderSearchResults(multiSearchInput.value.trim());
      }
      showToast('Site removido.');
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    card.appendChild(actions);
    frag.appendChild(card);
  }

  enginesList.appendChild(frag);
};

const drawSearchCards = (items, cleanTerm, notFoundNames = []) => {
  searchResultsList.innerHTML = '';
  lastGeneratedUrls = [];

  if (!items.length) {
    searchResultsHeader.classList.add('hidden');
    notFoundSummary.classList.remove('hidden');
    notFoundSummary.textContent = notFoundNames.length
      ? `Sem resultados em: ${notFoundNames.join(', ')}.`
      : 'Nenhum resultado encontrado.';
    return;
  }

  searchResultsHeader.classList.remove('hidden');
  searchResultsCount.textContent = `${items.length} site(s) para "${cleanTerm}"`;

  const frag = document.createDocumentFragment();
  for (const item of items) {
    lastGeneratedUrls.push(item.targetUrl);

    const card = document.createElement('article');
    card.className = 'g-card';

    const siteLine = document.createElement('div');
    siteLine.className = 'g-card-site';
    const siteName = document.createElement('span');
    siteName.textContent = item.eng.name || item.eng.host;
    const dot = document.createElement('span');
    dot.textContent = '•';
    const hostEl = document.createElement('span');
    hostEl.className = 'g-card-host';
    hostEl.textContent = item.eng.host || '';
    siteLine.appendChild(siteName);
    siteLine.appendChild(dot);
    siteLine.appendChild(hostEl);

    const statusBadge = document.createElement('span');
    statusBadge.className = 'g-badge';
    if (item.status === 'checking') {
      statusBadge.innerHTML = `${heroIcon('clock', 12)} Verificando...`;
    } else if (item.status === 'found') {
      statusBadge.classList.add('g-badge-found');
      statusBadge.innerHTML = heroIcon('check', 12);
      const countText = item.count ? ` Encontrado (${Number(item.count) || item.count})` : ' Encontrado';
      statusBadge.appendChild(document.createTextNode(countText));
    } else {
      statusBadge.classList.add('g-badge-unknown');
      statusBadge.textContent = item.reason ? `? ${item.reason}` : '? Verificar no site';
    }
    siteLine.appendChild(statusBadge);
    card.appendChild(siteLine);

    const hasSafeTarget = isSafeHttpUrl(item.targetUrl);
    const link = document.createElement(hasSafeTarget ? 'a' : 'span');
    link.className = 'g-card-title';
    if (hasSafeTarget) {
      link.href = item.targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.textContent = `Buscar "${cleanTerm}" em ${item.eng.name || item.eng.host}`;
    card.appendChild(link);

    const urlLine = document.createElement('div');
    urlLine.className = 'g-card-url';
    urlLine.textContent = item.targetUrl;
    card.appendChild(urlLine);

    const snippet = document.createElement('div');
    snippet.className = 'g-card-snippet';
    snippet.textContent = `Pesquisa direta no catálogo de ${item.eng.name || item.eng.host}.`;
    card.appendChild(snippet);

    frag.appendChild(card);
  }

  searchResultsList.appendChild(frag);

  if (notFoundNames.length > 0) {
    notFoundSummary.classList.remove('hidden');
    notFoundSummary.textContent = `Ocultado (sem resultados): ${notFoundNames.join(', ')}`;
  } else {
    notFoundSummary.classList.add('hidden');
  }
};

const renderSearchResults = async (term) => {
  const cleanTerm = (term || '').trim();
  searchResultsList.innerHTML = '';
  notFoundSummary.classList.add('hidden');
  lastGeneratedUrls = [];

  if (!cleanTerm) {
    searchResultsHeader.classList.add('hidden');
    searchPromptEmpty.classList.remove('hidden');
    return;
  }

  const engines = await globalThis.SearchEngines.getEngines();
  const active = engines.filter((eng) => eng.enabled !== false && eng.template);

  if (!active.length) {
    searchResultsHeader.classList.add('hidden');
    searchPromptEmpty.classList.remove('hidden');
    showToast('Marque ou cadastre ao menos um site na aba "Sites".');
    return;
  }

  searchPromptEmpty.classList.add('hidden');

  const initialItems = active
    .map((eng) => ({
      eng,
      targetUrl: globalThis.SearchEngines.buildSearchUrl(eng.template, cleanTerm),
      status: 'checking'
    }))
    .filter((x) => Boolean(x.targetUrl));

  drawSearchCards(initialItems, cleanTerm);

  // Verify in background via service worker
  try {
    const payload = initialItems.map((it) => ({
      id: it.eng.id,
      name: it.eng.name,
      host: it.eng.host,
      template: it.eng.template,
      targetUrl: it.targetUrl
    }));

    const res = await new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { type: 'VERIFY_SEARCH_RESULTS', term: cleanTerm, engines: payload },
        (response) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(response);
        }
      );
    });

    if (!res || !res.ok || !Array.isArray(res.results)) return;
    if (multiSearchInput.value.trim() !== cleanTerm) return;

    const statusMap = new Map(res.results.map((r) => [r.id, r]));
    const visibleItems = [];
    const notFoundNames = [];

    for (const item of initialItems) {
      const check = statusMap.get(item.eng.id);
      if (check && check.status === 'not_found') {
        notFoundNames.push(item.eng.name || item.eng.host);
      } else {
        visibleItems.push({
          ...item,
          status: check ? check.status : 'unknown',
          count: check?.count,
          reason: check?.reason
        });
      }
    }

    // Sort confirmed matches ('found') first
    visibleItems.sort((a, b) => (a.status === 'found' ? -1 : b.status === 'found' ? 1 : 0));
    drawSearchCards(visibleItems, cleanTerm, notFoundNames);
  } catch {
    // Keep cards visible if verification fails
  }
};

openAllResultsBtn.addEventListener('click', () => {
  for (const u of lastGeneratedUrls) {
    if (isSafeHttpUrl(u)) {
      chrome.tabs.create({ url: u, active: false });
    }
  }
});

insertPlaceholderBtn.addEventListener('click', () => {
  const ph = globalThis.SearchEngines.PLACEHOLDER;
  const val = engineTemplateInput.value;
  if (!val.includes(ph)) {
    engineTemplateInput.value = val + ph;
  }
  engineTemplateInput.focus();
});

engineForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = engineNameInput.value.trim();
  const template = engineTemplateInput.value.trim();
  if (!name || !template) return;

  const savedEng = await globalThis.SearchEngines.upsertEngine({
    id: engineIdInput.value.trim() || undefined,
    name,
    template
  });
  syncCloudAction(() => window.SupabaseSync.upsertSearchEngine(savedEng), 'popup:engineUpsertSync', 'engines');
  closeEngineModal();
  await renderEngines();
  if (multiSearchInput.value.trim()) {
    await renderSearchResults(multiSearchInput.value.trim());
  }
  showToast('Site de busca salvo!');
});

const getSearchHistory = async () => {
  const res = await chrome.storage.local.get(SEARCH_HISTORY_KEY);
  return Array.isArray(res[SEARCH_HISTORY_KEY]) ? res[SEARCH_HISTORY_KEY] : [];
};

const renderSearchHistory = async () => {
  if (!searchHistoryBar || !searchHistoryChips) return;
  const list = await getSearchHistory();
  searchHistoryChips.innerHTML = '';
  if (!list.length) {
    searchHistoryBar.classList.add('hidden');
    return;
  }
  searchHistoryBar.classList.remove('hidden');
  for (const term of list) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'search-history-chip';
    chip.textContent = term;
    chip.title = term;
    chip.addEventListener('click', () => {
      multiSearchInput.value = term;
      renderSearchResults(term);
    });
    searchHistoryChips.appendChild(chip);
  }
};

const saveSearchHistory = async (term) => {
  const clean = (term || '').trim();
  if (!clean) return;
  const list = await getSearchHistory();
  const next = [clean, ...list.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 15);
  await chrome.storage.local.set({ [SEARCH_HISTORY_KEY]: next });
  await renderSearchHistory();
  await pushRulesIfEnabled();
};

if (clearSearchHistoryBtn) {
  clearSearchHistoryBtn.addEventListener('click', async () => {
    await chrome.storage.local.set({ [SEARCH_HISTORY_KEY]: [] });
    await renderSearchHistory();
    await pushRulesIfEnabled();
    showToast('Histórico de buscas limpo.');
  });
}

multiSearchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const term = multiSearchInput.value;
  await saveSearchHistory(term);
  await renderSearchResults(term);
});

