  const switchTab = (tabName) => {
    if (tabName !== 'settings') {
      lastActiveTab = tabName;
    }
    tabBtns.forEach((btn) => {
      const isTarget = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isTarget);
      btn.setAttribute('aria-selected', String(isTarget));
    });
    tabPanels.forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });
    if (tabName === 'list' && typeof renderList === 'function') renderList();
    if (tabName === 'sites') renderEngines();
  };

  tabBtns.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  // Search Engines & Modal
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
      cb.addEventListener('change', async () => {
        await globalThis.SearchEngines.toggleEngine(eng.id, cb.checked);
        syncCloudAction(
          () => window.SupabaseSync.upsertSearchEngine({ ...eng, enabled: cb.checked, updatedAt: Date.now() }),
          'pwa:engineToggleSync',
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
      info.appendChild(nameEl);
      info.appendChild(urlEl);
      card.appendChild(info);

      const actions = document.createElement('div');
      actions.className = 'engine-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'small-icon-btn';
      setCustomOrHeroIcon(editBtn, appIcons.edit, '✏️', 'pencil', 15);
      editBtn.addEventListener('click', () => openEngineModal(eng));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-icon-btn';
      setCustomOrHeroIcon(delBtn, appIcons.delete, '🗑️', 'trash', 15);
      delBtn.addEventListener('click', async () => {
        await globalThis.SearchEngines.removeEngine(eng.id);
        if (typeof recordCloudTombstone === 'function') recordCloudTombstone(eng.id, 'searchEngines');
        syncCloudAction(() => window.SupabaseSync.deleteSearchEngine(eng.id), 'pwa:engineDeleteSync', 'engines');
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

  const renderSearchResults = async (term) => {
    const cleanTerm = (term || '').trim();
    searchResultsList.innerHTML = '';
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
      return showToast('Marque ou cadastre ao menos um site.');
    }

    searchPromptEmpty.classList.add('hidden');
    searchResultsHeader.classList.remove('hidden');
    searchResultsCount.textContent = `${active.length} site(s) para "${cleanTerm}"`;

    const frag = document.createDocumentFragment();
    for (const eng of active) {
      const targetUrl = globalThis.SearchEngines.buildSearchUrl(eng.template, cleanTerm);
      if (!targetUrl) continue;
      lastGeneratedUrls.push(targetUrl);

      const card = document.createElement('article');
      card.className = 'g-card';
      card.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        window.open(targetUrl, '_blank', 'noopener');
      });

      const siteLine = document.createElement('div');
      siteLine.className = 'g-card-site';
      const siteName = document.createElement('span');
      siteName.textContent = eng.name || eng.host;
      const dot = document.createElement('span');
      dot.textContent = '•';
      const hostEl = document.createElement('span');
      hostEl.className = 'g-card-host';
      hostEl.textContent = eng.host || '';
      siteLine.appendChild(siteName);
      siteLine.appendChild(dot);
      siteLine.appendChild(hostEl);
      card.appendChild(siteLine);

      const link = document.createElement('a');
      link.className = 'g-card-title';
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `Buscar "${cleanTerm}" em ${eng.name || eng.host}`;
      card.appendChild(link);

      const urlLine = document.createElement('div');
      urlLine.className = 'g-card-url';
      urlLine.textContent = targetUrl;
      card.appendChild(urlLine);

      const snippet = document.createElement('div');
      snippet.className = 'g-card-snippet';
      snippet.textContent = `Pesquisa direta no catálogo de ${eng.name || eng.host}.`;
      card.appendChild(snippet);

      frag.appendChild(card);
    }
    searchResultsList.appendChild(frag);
  };

  openAllResultsBtn.addEventListener('click', () => {
    let blocked = false;
    for (const u of lastGeneratedUrls) {
      const win = window.open(u, '_blank', 'noopener');
      if (!win) blocked = true;
    }
    if (blocked) {
      showToast('Navegador bloqueou múltiplas abas — libere pop-ups para este site.');
    }
  });

  insertPlaceholderBtn.addEventListener('click', () => {
    const ph = globalThis.SearchEngines.PLACEHOLDER;
    if (!engineTemplateInput.value.includes(ph)) {
      engineTemplateInput.value += ph;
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
    if (typeof removeCloudTombstone === 'function' && savedEng?.id) removeCloudTombstone(savedEng.id, 'searchEngines');
    syncCloudAction(() => window.SupabaseSync.upsertSearchEngine(savedEng), 'pwa:engineUpsertSync', 'engines');
    closeEngineModal();
    await renderEngines();
    if (multiSearchInput.value.trim()) {
      await renderSearchResults(multiSearchInput.value.trim());
    }
    showToast('Site de busca salvo!');
  });

