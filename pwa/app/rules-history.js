  const SEARCH_HISTORY_KEY = 'search_history';
  const AUTO_DOMAINS_KEY = 'auto_track_domains';
  const SITE_RULES_KEY = 'site_url_rules';
  const GLOBAL_MARINATE_KEY = 'chaptrack_global_marinate_rule_v1';
  const RULES_TS_KEY = 'rules_updated_at';
  const MAX_SEARCH_HISTORY = 15;

  const readJsonLocal = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const normalizeGlobalMarinateRule = (raw) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    const marinateDays = Math.max(0, Math.floor(Number(src.marinateDays) || 0));
    return {
      notificationsEnabled: src.notificationsEnabled !== false,
      marinateDays,
      marinateUntil: marinateDays > 0 ? Math.max(0, Number(src.marinateUntil) || 0) : 0,
      marinateMinChapters: Math.max(0, Math.floor(Number(src.marinateMinChapters) || 0)),
      updatedAt: Math.max(0, Number(src.updatedAt) || 0)
    };
  };

  const getGlobalMarinateRule = () => normalizeGlobalMarinateRule(readJsonLocal(GLOBAL_MARINATE_KEY, null));

  const saveGlobalMarinateRule = (next) => {
    const now = Date.now();
    const prev = getGlobalMarinateRule();
    const norm = normalizeGlobalMarinateRule(next);
    const marinateUntil =
      norm.marinateDays <= 0
        ? 0
        : norm.marinateDays !== prev.marinateDays || prev.marinateUntil <= now
          ? now + norm.marinateDays * 86400000
          : prev.marinateUntil;
    const saved = { ...norm, marinateUntil, updatedAt: now };
    localStorage.setItem(GLOBAL_MARINATE_KEY, JSON.stringify(saved));
    localStorage.setItem(RULES_TS_KEY, String(now));
    pushRulesIfEnabled();
    return saved;
  };

  const getSearchHistory = () => {
    const list = readJsonLocal(SEARCH_HISTORY_KEY, []);
    return Array.isArray(list) ? list : [];
  };

  const getRulesSnapshot = () => ({
    autoDomains: readJsonLocal(AUTO_DOMAINS_KEY, []),
    siteRules: readJsonLocal(SITE_RULES_KEY, {}),
    searchHistory: getSearchHistory(),
    globalMarinate: getGlobalMarinateRule(),
    updatedAt: Number(localStorage.getItem(RULES_TS_KEY) || 0)
  });

  const applyRulesSnapshot = (snap) => {
    if (!snap || typeof snap !== 'object') return;
    if (Array.isArray(snap.autoDomains)) {
      localStorage.setItem(AUTO_DOMAINS_KEY, JSON.stringify(snap.autoDomains));
    }
    if (snap.siteRules && typeof snap.siteRules === 'object') {
      localStorage.setItem(SITE_RULES_KEY, JSON.stringify(snap.siteRules));
    }
    if (Array.isArray(snap.searchHistory)) {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(snap.searchHistory.slice(0, MAX_SEARCH_HISTORY)));
    }
    if (snap.globalMarinate && typeof snap.globalMarinate === 'object') {
      localStorage.setItem(GLOBAL_MARINATE_KEY, JSON.stringify(normalizeGlobalMarinateRule(snap.globalMarinate)));
    }
    if (snap.updatedAt) {
      localStorage.setItem(RULES_TS_KEY, String(snap.updatedAt));
    }
  };

  const pushRulesMetadataIfEnabled = () => {
    if (!window.SupabaseSync?.pushRulesMetadata) return;
    syncCloudAction(
      () => window.SupabaseSync.pushRulesMetadata(getRulesSnapshot()),
      'pwa:pushRules',
      'rules'
    );
  };

  const pushRulesIfEnabled = () => pushRulesMetadataIfEnabled();

  const normalizeAutoDomain = (raw) => {
    let val = String(raw || '').trim().toLowerCase();
    if (!val) return '';
    if (/^https?:\/\//i.test(val)) {
      try {
        val = new URL(val).hostname.toLowerCase();
      } catch {
        return '';
      }
    } else {
      val = val.split(/[/?#]/)[0].split(':')[0];
    }
    val = val.replace(/^www\./i, '').trim();
    if (!val || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(val)) return '';
    return val;
  };

  async function refreshAutoDomainsUI() {
    if (!autoDomainsList || !autoDomainsCount) return;
    const rawList = readJsonLocal(AUTO_DOMAINS_KEY, []);
    const domains = Array.isArray(rawList) ? rawList.filter(Boolean) : [];
    autoDomainsCount.textContent = String(domains.length);
    autoDomainsList.innerHTML = '';

    if (!domains.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhum domínio ativado.';
      autoDomainsList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const domain of domains) {
      const row = document.createElement('div');
      row.className = 'auto-domain-item';
      const label = document.createElement('span');
      label.textContent = domain;
      label.title = domain;
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'small-icon-btn';
      rmBtn.innerHTML = heroIcon('close', 13);
      rmBtn.title = 'Remover domínio';
      rmBtn.setAttribute('aria-label', `Remover ${domain}`);
      rmBtn.addEventListener('click', async () => {
        const next = domains.filter((d) => d !== domain);
        localStorage.setItem(AUTO_DOMAINS_KEY, JSON.stringify(next));
        localStorage.setItem(RULES_TS_KEY, String(Date.now()));
        pushRulesIfEnabled();
        await refreshAutoDomainsUI();
        showToast(`${domain} removido.`);
      });
      row.append(label, rmBtn);
      frag.appendChild(row);
    }
    autoDomainsList.appendChild(frag);
  }

  const addAutoDomain = async () => {
    if (!newAutoDomainInput) return;
    const host = normalizeAutoDomain(newAutoDomainInput.value);
    if (!host) {
      showToast('Informe um domínio válido (ex: mangadex.org).');
      newAutoDomainInput.focus();
      return;
    }
    const rawList = readJsonLocal(AUTO_DOMAINS_KEY, []);
    const domains = Array.isArray(rawList) ? [...rawList] : [];
    if (!domains.some((d) => String(d).toLowerCase() === host)) {
      domains.push(host);
      localStorage.setItem(AUTO_DOMAINS_KEY, JSON.stringify(domains));
      localStorage.setItem(RULES_TS_KEY, String(Date.now()));
      pushRulesIfEnabled();
      showToast(`${host} adicionado!`);
    } else {
      showToast(`${host} já está cadastrado.`);
    }
    newAutoDomainInput.value = '';
    await refreshAutoDomainsUI();
  };

  if (addAutoDomainBtn) {
    addAutoDomainBtn.addEventListener('click', addAutoDomain);
  }
  if (newAutoDomainInput) {
    newAutoDomainInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addAutoDomain();
      }
    });
  }


  const renderSearchHistory = () => {
    if (!searchHistoryBar || !searchHistoryChips) return;
    const history = getSearchHistory();
    searchHistoryChips.innerHTML = '';
    if (!history.length) {
      searchHistoryBar.classList.add('hidden');
      return;
    }
    searchHistoryBar.classList.remove('hidden');
    const frag = document.createDocumentFragment();
    for (const term of history) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'search-history-chip';
      chip.textContent = term;
      chip.title = term;
      chip.addEventListener('click', async () => {
        multiSearchInput.value = term;
        await renderSearchResults(term);
      });
      frag.appendChild(chip);
    }
    searchHistoryChips.appendChild(frag);
  };

  const addSearchHistoryTerm = (term) => {
    const clean = (term || '').trim();
    if (!clean) return;
    const prev = getSearchHistory().filter((t) => t.toLowerCase() !== clean.toLowerCase());
    const next = [clean, ...prev].slice(0, MAX_SEARCH_HISTORY);
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
    localStorage.setItem(RULES_TS_KEY, String(Date.now()));
    renderSearchHistory();
    pushRulesMetadataIfEnabled();
  };

  if (clearSearchHistoryBtn) {
    clearSearchHistoryBtn.addEventListener('click', () => {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify([]));
      localStorage.setItem(RULES_TS_KEY, String(Date.now()));
      renderSearchHistory();
      pushRulesMetadataIfEnabled();
    });
  }

  multiSearchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    addSearchHistoryTerm(multiSearchInput.value);
    await renderSearchResults(multiSearchInput.value);
  });

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Handle Android Web Share Target (?share_title=...&share_text=...&share_url=...)
