// Weekly Release Schedule Modal
const closeScheduleModal = () => {
  if (scheduleModal) scheduleModal.classList.add('hidden');
};

const renderScheduleModal = () => {
  if (!scheduleList) return;
  scheduleList.innerHTML = '';

  const days = Array.isArray(globalThis.ReadingExtras?.RELEASE_DAYS)
    ? globalThis.ReadingExtras.RELEASE_DAYS
    : [
        { value: '0', label: 'Domingo' },
        { value: '1', label: 'Segunda-feira' },
        { value: '2', label: 'Terça-feira' },
        { value: '3', label: 'Quarta-feira' },
        { value: '4', label: 'Quinta-feira' },
        { value: '5', label: 'Sexta-feira' },
        { value: '6', label: 'Sábado' }
      ];

  const grouped = new Map(days.map((d) => [String(d.value), []]));
  const periodicGroups = new Map([
    ['bimonthly', []],
    ['monthly', []],
    ['biweekly', []],
    ['hiatus', []]
  ]);
  for (const item of readings) {
    const itemDays = Array.isArray(item.releaseDays) && item.releaseDays.length
      ? item.releaseDays.map((d) => String(d).trim())
      : item.releaseDay !== undefined && item.releaseDay !== null && String(item.releaseDay).trim() !== ''
      ? [String(item.releaseDay).trim()]
      : [];
    let placed = false;
    for (const dayKey of itemDays) {
      if (grouped.has(dayKey)) {
        grouped.get(dayKey).push(item);
        placed = true;
      }
    }
    if (!placed && item.releasePeriodicity && periodicGroups.has(item.releasePeriodicity)) {
      periodicGroups.get(item.releasePeriodicity).push(item);
    }
  }

  const totalScheduled =
    Array.from(grouped.values()).reduce((sum, list) => sum + list.length, 0) +
    Array.from(periodicGroups.values()).reduce((sum, list) => sum + list.length, 0);
  if (!totalScheduled) {
    const empty = document.createElement('p');
    empty.className = 'sync-text';
    empty.textContent = 'Nenhuma obra com dia de lançamento definido ainda.';
    scheduleList.appendChild(empty);
    return;
  }

  const todayStr = String(new Date().getDay());
  const frag = document.createDocumentFragment();

  for (const day of days) {
    const dayItems = (grouped.get(String(day.value)) || []).sort((a, b) =>
      (a.title || '').localeCompare(b.title || '', 'pt-BR')
    );
    const isToday = String(day.value) === todayStr;
    if (!dayItems.length && !isToday) continue;

    const dayBox = document.createElement('div');
    dayBox.className = `schedule-day${isToday ? ' is-today' : ''}`;

    const header = document.createElement('div');
    header.className = 'schedule-day-header';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = `${day.label} (${dayItems.length})`;
    header.appendChild(titleSpan);
    if (isToday) {
      const todayBadge = document.createElement('span');
      todayBadge.className = 'schedule-today-badge';
      todayBadge.textContent = 'Hoje';
      header.appendChild(todayBadge);
    }
    dayBox.appendChild(header);

    if (!dayItems.length) {
      const emptyDay = document.createElement('span');
      emptyDay.className = 'sync-text';
      emptyDay.textContent = 'Nenhuma obra agendada para hoje.';
      dayBox.appendChild(emptyDay);
    } else {
      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'schedule-items';
      for (const item of dayItems) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'schedule-item';

        const itemTitle = document.createElement('span');
        itemTitle.className = 'schedule-item-title';
        itemTitle.textContent = item.title || 'Sem título';

        const meta = document.createElement('span');
        meta.className = 'schedule-item-meta';
        const chapText = item.chapter ? `Cap. ${item.chapter}` : 'Cap. —';
        const schedExtra = formatReleaseScheduleSafe(item);
        meta.textContent = [chapText, item.status || 'Lendo', schedExtra].filter(Boolean).join(' • ');

        if (item.latestChapter) {
          const newBadge = document.createElement('span');
          newBadge.className = 'schedule-new-badge';
          newBadge.innerHTML = heroIcon('sparkles', 11);
          newBadge.appendChild(document.createTextNode(` Cap. ${item.latestChapter}`));
          meta.appendChild(newBadge);
        }

        btn.append(itemTitle, meta);
        btn.addEventListener('click', () => {
          closeScheduleModal();
          populateForm(item);
          setBanner('update', 'Editando registro salvo.');
          switchTab('save');
        });
        itemsWrap.appendChild(btn);
      }
      dayBox.appendChild(itemsWrap);
    }

    frag.appendChild(dayBox);
  }

  const PERIODIC_SECTIONS = [
    { key: 'biweekly', label: 'Quinzenal' },
    { key: 'monthly', label: 'Mensal' },
    { key: 'bimonthly', label: 'Bimestral' },
    { key: 'hiatus', label: 'Hiato' }
  ];
  for (const sec of PERIODIC_SECTIONS) {
    const secItems = (periodicGroups.get(sec.key) || []).sort((a, b) =>
      (a.title || '').localeCompare(b.title || '', 'pt-BR')
    );
    if (!secItems.length) continue;

    const secBox = document.createElement('div');
    secBox.className = 'schedule-day';

    const header = document.createElement('div');
    header.className = 'schedule-day-header';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = `${sec.label} (${secItems.length})`;
    header.appendChild(titleSpan);
    secBox.appendChild(header);

    const itemsWrap = document.createElement('div');
    itemsWrap.className = 'schedule-items';
    for (const item of secItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'schedule-item';

      const itemTitle = document.createElement('span');
      itemTitle.className = 'schedule-item-title';
      itemTitle.textContent = item.title || 'Sem título';

      const meta = document.createElement('span');
      meta.className = 'schedule-item-meta';
      const chapText = item.chapter ? `Cap. ${item.chapter}` : 'Cap. —';
      const schedExtra = formatReleaseScheduleSafe(item);
      meta.textContent = [chapText, item.status || 'Lendo', schedExtra].filter(Boolean).join(' • ');

      if (item.latestChapter) {
        const newBadge = document.createElement('span');
        newBadge.className = 'schedule-new-badge';
        newBadge.innerHTML = heroIcon('sparkles', 11);
        newBadge.appendChild(document.createTextNode(` Cap. ${item.latestChapter}`));
        meta.appendChild(newBadge);
      }

      btn.append(itemTitle, meta);
      btn.addEventListener('click', () => {
        closeScheduleModal();
        populateForm(item);
        setBanner('update', 'Editando registro salvo.');
        switchTab('save');
      });
      itemsWrap.appendChild(btn);
    }
    secBox.appendChild(itemsWrap);
    frag.appendChild(secBox);
  }

  scheduleList.appendChild(frag);
};

const openScheduleModal = () => {
  if (!scheduleModal) return;
  renderScheduleModal();
  scheduleModal.classList.remove('hidden');
};

if (openScheduleBtn) {
  openScheduleBtn.addEventListener('click', openScheduleModal);
}
if (closeScheduleModalBtn) {
  closeScheduleModalBtn.addEventListener('click', closeScheduleModal);
}
if (scheduleModal) {
  scheduleModal.addEventListener('click', (e) => {
    if (e.target === scheduleModal) closeScheduleModal();
  });
}


