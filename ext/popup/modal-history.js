const closeHistoryModal = () => {
  if (historyModal) historyModal.classList.add('hidden');
};

const renderGlobalHistory = (query = '') => {
  if (!historyList) return;
  historyList.innerHTML = '';

  const allEntries = [];
  for (const item of readings) {
    const list = Array.isArray(item.history) ? item.history : [];
    for (const h of list) {
      allEntries.push({
        title: item.title || 'Sem título',
        seriesUrl: item.url || '',
        chapter: h.chapter || '',
        url: h.url || '',
        readAt: Number(h.readAt) || 0
      });
    }
  }

  allEntries.sort((a, b) => b.readAt - a.readAt);

  const q = normalizeText(query);
  const filtered = allEntries.filter((e) => {
    if (!q) return true;
    const dateStr = e.readAt
      ? new Date(e.readAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
      : '';
    return normalizeText(`${e.title} cap ${e.chapter} ${e.chapter} ${dateStr}`).includes(q);
  });

  if (!filtered.length) {
    const empty = document.createElement('p');
    empty.className = 'sync-text';
    empty.textContent = allEntries.length
      ? 'Nenhum registro encontrado para essa busca.'
      : 'Nenhum capítulo registrado no histórico ainda.';
    historyList.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const h of filtered.slice(0, 200)) {
    const row = document.createElement('div');
    row.className = 'history-item';

    const main = document.createElement('div');
    main.className = 'history-item-main';

    const chapEl = document.createElement('span');
    chapEl.className = 'history-item-chap';
    chapEl.textContent = `${h.title} — Cap. ${h.chapter}`;

    const dateEl = document.createElement('span');
    dateEl.className = 'history-item-date';
    dateEl.textContent = h.readAt
      ? new Date(h.readAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
      : '';

    main.append(chapEl, dateEl);
    row.appendChild(main);

    const host = (() => {
      try {
        return new URL(h.seriesUrl).hostname.replace(/^www\./i, '').toLowerCase();
      } catch {
        return '';
      }
    })();
    const rule = host ? siteRulesCache[host] : null;
    const targetUrl =
      h.url ||
      (globalThis.SiteRules && h.seriesUrl
        ? globalThis.SiteRules.ensureChapterUrl(h.seriesUrl, h.chapter, rule)
        : h.seriesUrl);

    if (isSafeHttpUrl(targetUrl)) {
      const link = document.createElement('a');
      link.className = 'history-item-link';
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.innerHTML = `Abrir ${heroIcon('external', 12)}`;
      row.appendChild(link);
    }

    frag.appendChild(row);
  }
  historyList.appendChild(frag);
};

const openGlobalHistoryModal = (initialQuery = '') => {
  if (!historyModal || !historyList) return;
  const query = typeof initialQuery === 'string' ? initialQuery.trim() : '';
  if (historyModalTitle) {
    historyModalTitle.textContent = query ? `Histórico: ${query}` : 'Histórico Geral de Leituras';
  }
  const historySearchInput = $('historySearchInput');
  if (historySearchInput) {
    historySearchInput.value = query;
    historySearchInput.oninput = () => renderGlobalHistory(historySearchInput.value);
  }
  renderGlobalHistory(query);
  historyModal.classList.remove('hidden');
  if (historySearchInput) historySearchInput.focus();
};

if (globalHistoryBtn) {
  globalHistoryBtn.addEventListener('click', () => openGlobalHistoryModal(''));
}

if (closeHistoryModalBtn) {
  closeHistoryModalBtn.addEventListener('click', closeHistoryModal);
}
if (historyModal) {
  historyModal.addEventListener('click', (e) => {
    if (e.target === historyModal) closeHistoryModal();
  });
}

