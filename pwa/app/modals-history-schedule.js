  const renderGlobalHistory = (query = '') => {
    if (!historyList) return;
    historyList.innerHTML = '';

    const allEntries = [];
    for (const item of readings) {
      const hist = Array.isArray(item.history) ? item.history : [];
      for (const h of hist) {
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
      const dateStr = e.readAt ? new Date(e.readAt).toLocaleString('pt-BR') : '';
      return normalizeText(`${e.title} cap ${e.chapter} ${e.chapter} ${dateStr}`).includes(q);
    });

    if (!filtered.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = allEntries.length
        ? 'Nenhum registro encontrado para essa busca.'
        : 'Nenhum capítulo registrado ainda.';
      historyList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const h of filtered.slice(0, 200)) {
      const row = document.createElement('div');
      row.className = 'history-item';

      const left = document.createElement('span');
      left.className = 'history-chap';
      left.textContent = `${h.title} — Cap. ${h.chapter}`;

      const right = document.createElement('span');
      right.className = 'history-date';
      right.textContent = h.readAt ? new Date(h.readAt).toLocaleString('pt-BR') : '';
      row.append(left, right);

      const rawTargetUrl =
        h.url ||
        (globalThis.SiteRules && h.seriesUrl
          ? globalThis.SiteRules.ensureChapterUrl(h.seriesUrl, h.chapter, null)
          : h.seriesUrl);
      const targetUrl = getSafeHttpUrl(rawTargetUrl);
      if (targetUrl) {
        const link = document.createElement('a');
        link.className = 'history-item-link';
        link.href = targetUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.innerHTML = `Abrir ${heroIcon('external', 13)}`;
        row.appendChild(link);
      }
      frag.appendChild(row);
    }
    historyList.appendChild(frag);
  };

  const openGlobalHistoryModal = (initialQuery = '') => {
    if (!historyModal || !historyList) return;
    const query = typeof initialQuery === 'string' ? initialQuery : '';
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
  };

  if (globalHistoryBtn) {
    globalHistoryBtn.addEventListener('click', () => openGlobalHistoryModal(''));
  }

  const closeHistoryModal = () => {
    if (historyModal) historyModal.classList.add('hidden');
  };

  if (closeHistoryModalBtn) closeHistoryModalBtn.addEventListener('click', closeHistoryModal);
  if (historyModal) {
    historyModal.addEventListener('click', (e) => {
      if (e.target === historyModal) closeHistoryModal();
    });
  }

  const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

  const closeScheduleModal = () => {
    if (scheduleModal) scheduleModal.classList.add('hidden');
  };

  const renderScheduleModal = () => {
    if (!scheduleList) return;
    scheduleList.innerHTML = '';
    const periodLabels = {
      quinzenal: 'Quinzenal',
      mensal: 'Mensal',
      bimonthly: 'Bimestral',
      hiato: 'Hiato',
      sem_periodicidade: 'Sem periodicidade',
      ...(globalThis.ReadingExtras?.RELEASE_PERIODICITIES || {})
    };
    const todayIdx = new Date().getDay();
    const groups = new Map();
    for (let d = 0; d < 7; d++) groups.set(d, []);
    const otherPeriodItems = [];

    for (const item of readings) {
      const parsed = globalThis.ReadingExtras?.parseReleaseSchedule
        ? globalThis.ReadingExtras.parseReleaseSchedule(item.releaseDay)
        : { days: item.releaseDay !== '' && item.releaseDay != null ? [String(item.releaseDay)] : [], periodicity: '' };
      if (parsed.days.length > 0) {
        for (const dStr of parsed.days) {
          const day = Number(dStr);
          if (Number.isInteger(day) && day >= 0 && day <= 6) {
            groups.get(day).push({ item, periodicity: parsed.periodicity });
          }
        }
      } else if (parsed.periodicity) {
        otherPeriodItems.push({ item, periodicity: parsed.periodicity });
      }
    }

    let totalScheduled = 0;
    const frag = document.createDocumentFragment();
    for (let d = 0; d < 7; d++) {
      const entries = groups.get(d);
      if (!entries.length) continue;
      totalScheduled += entries.length;
      entries.sort((a, b) => (a.item.title || '').localeCompare(b.item.title || '', 'pt-BR'));

      const dayBox = document.createElement('div');
      dayBox.className = `schedule-day${d === todayIdx ? ' today' : ''}`;

      const header = document.createElement('div');
      header.className = 'schedule-day-header';
      const dayName = document.createElement('span');
      dayName.textContent = `${WEEKDAYS[d]} (${entries.length})`;
      header.appendChild(dayName);
      if (d === todayIdx) {
        const badge = document.createElement('span');
        badge.className = 'schedule-today-badge';
        badge.textContent = 'Hoje';
        header.appendChild(badge);
      }
      dayBox.appendChild(header);

      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'schedule-items';
      for (const { item, periodicity } of entries) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'schedule-item-btn';
        const titleSpan = document.createElement('span');
        const periodLabel = periodicity && periodLabels[periodicity];
        titleSpan.textContent = periodLabel ? `${item.title || 'Sem título'} (${periodLabel})` : (item.title || 'Sem título');
        const chapSpan = document.createElement('span');
        chapSpan.className = 'schedule-item-chap';
        chapSpan.textContent = item.chapter ? `Cap. ${item.chapter}` : (item.status || 'Lendo');
        btn.append(titleSpan, chapSpan);
        btn.addEventListener('click', () => {
          closeScheduleModal();
          openEditModal(item);
        });
        itemsWrap.appendChild(btn);
      }
      dayBox.appendChild(itemsWrap);
      frag.appendChild(dayBox);
    }

    if (otherPeriodItems.length > 0) {
      totalScheduled += otherPeriodItems.length;
      otherPeriodItems.sort((a, b) => (a.item.title || '').localeCompare(b.item.title || '', 'pt-BR'));
      const otherBox = document.createElement('div');
      otherBox.className = 'schedule-day';
      const header = document.createElement('div');
      header.className = 'schedule-day-header';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = `Outras periodicidades (${otherPeriodItems.length})`;
      header.appendChild(titleSpan);
      otherBox.appendChild(header);

      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'schedule-items';
      for (const { item, periodicity } of otherPeriodItems) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'schedule-item-btn';
        const tSpan = document.createElement('span');
        const periodLabel = periodLabels[periodicity] || periodicity;
        tSpan.textContent = `${item.title || 'Sem título'} (${periodLabel})`;
        const chapSpan = document.createElement('span');
        chapSpan.className = 'schedule-item-chap';
        chapSpan.textContent = item.chapter ? `Cap. ${item.chapter}` : (item.status || 'Lendo');
        btn.append(tSpan, chapSpan);
        btn.addEventListener('click', () => {
          closeScheduleModal();
          openEditModal(item);
        });
        itemsWrap.appendChild(btn);
      }
      otherBox.appendChild(itemsWrap);
      frag.appendChild(otherBox);
    }

    if (!totalScheduled) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhuma obra com agenda de lançamento definida.';
      scheduleList.appendChild(empty);
      return;
    }
    scheduleList.appendChild(frag);
  };

  const openScheduleModal = () => {
    if (!scheduleModal) return;
    renderScheduleModal();
    scheduleModal.classList.remove('hidden');
  };

  if (openScheduleBtn) openScheduleBtn.addEventListener('click', openScheduleModal);
  if (closeScheduleModalBtn) closeScheduleModalBtn.addEventListener('click', closeScheduleModal);
  if (scheduleModal) {
    scheduleModal.addEventListener('click', (e) => {
      if (e.target === scheduleModal) closeScheduleModal();
    });
  }

  // Notifications State & Modal
