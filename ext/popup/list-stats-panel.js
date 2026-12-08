const renderStatsPanel = () => {
  if (!statsPanel || !globalThis.ReadingExtras?.computeStats) return;

  const siteOptions = Array.from(
    new Set(readings.map((r) => getReadingSiteLabel(r)).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const typeOptions = Array.from(
    new Set(readings.map((r) => String(r.type || 'Mangá').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const genreOptions = Array.from(
    new Set(readings.flatMap((r) => parseTags(r.genres)))
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  if (statsFilterSite && !siteOptions.includes(statsFilterSite)) statsFilterSite = '';
  if (statsFilterType && !typeOptions.includes(statsFilterType)) statsFilterType = '';
  if (statsFilterGenre && !genreOptions.some((g) => g.toLowerCase() === statsFilterGenre.toLowerCase())) {
    statsFilterGenre = '';
  }

  const filteredReadings = readings.filter((item) => {
    if (statsFilterSite && getReadingSiteLabel(item) !== statsFilterSite) return false;
    if (statsFilterType && (item.type || 'Mangá') !== statsFilterType) return false;
    if (statsFilterGenre) {
      const itemGenres = parseTags(item.genres).map((g) => g.toLowerCase());
      if (!itemGenres.includes(statsFilterGenre.toLowerCase())) return false;
    }
    return true;
  });

  const stats = globalThis.ReadingExtras.computeStats(filteredReadings);
  statsPanel.innerHTML = '';

  const filtersRow = document.createElement('div');
  filtersRow.className = 'stats-filters';

  const buildStatsSelect = (id, ariaLabel, allLabel, options, currentVal, onChange) => {
    const sel = document.createElement('select');
    sel.id = id;
    sel.setAttribute('aria-label', ariaLabel);
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = allLabel;
    sel.appendChild(defOpt);
    for (const optVal of options) {
      const opt = document.createElement('option');
      opt.value = optVal;
      opt.textContent = optVal;
      sel.appendChild(opt);
    }
    sel.value = currentVal;
    sel.addEventListener('change', () => {
      onChange(sel.value);
      renderStatsPanel();
    });
    return sel;
  };

  filtersRow.append(
    buildStatsSelect('statsSiteFilter', 'Filtrar resumo por site', 'Todos os sites', siteOptions, statsFilterSite, (v) => {
      statsFilterSite = v;
    }),
    buildStatsSelect('statsTypeFilter', 'Filtrar resumo por tipo', 'Todos os tipos', typeOptions, statsFilterType, (v) => {
      statsFilterType = v;
    }),
    buildStatsSelect('statsGenreFilter', 'Filtrar resumo por gênero', 'Todos os gêneros', genreOptions, statsFilterGenre, (v) => {
      statsFilterGenre = v;
    })
  );
  statsPanel.appendChild(filtersRow);

  const grid = document.createElement('div');
  grid.className = 'stats-grid';
  const boxes = [
    { label: 'Obras', value: stats.total },
    { label: 'Capítulos', value: stats.totalChapters },
    { label: 'Favoritos', value: stats.favorites }
  ];
  for (const b of boxes) {
    const box = document.createElement('div');
    box.className = 'stat-box';
    const val = document.createElement('span');
    val.className = 'stat-value';
    val.textContent = String(b.value);
    const lbl = document.createElement('span');
    lbl.className = 'stat-label';
    lbl.textContent = b.label;
    box.append(val, lbl);
    grid.appendChild(box);
  }
  statsPanel.appendChild(grid);

  const activityRow = document.createElement('div');
  activityRow.className = 'stats-activity-row';
  const streakCount = Number(stats.streakDays) || 0;
  const activityBoxes = [
    { label: streakCount === 1 ? 'dia seguido' : 'dias seguidos', value: `🔥 ${streakCount}` },
    { label: 'Cap. semana', value: String(stats.chaptersThisWeek || 0) },
    { label: 'Cap. mês', value: String(stats.chaptersThisMonth || 0) }
  ];
  for (const b of activityBoxes) {
    const box = document.createElement('div');
    box.className = 'stat-box';
    const val = document.createElement('span');
    val.className = 'stat-value';
    val.textContent = b.value;
    const lbl = document.createElement('span');
    lbl.className = 'stat-label';
    lbl.textContent = b.label;
    box.append(val, lbl);
    activityRow.appendChild(box);
  }
  statsPanel.appendChild(activityRow);

  if (Array.isArray(stats.dailyActivity) && stats.dailyActivity.length) {
    const chart = document.createElement('div');
    chart.className = 'activity-chart';

    const chartTitle = document.createElement('div');
    chartTitle.className = 'activity-chart-title';
    chartTitle.textContent = 'Atividade (últimos 14 dias)';
    chart.appendChild(chartTitle);

    const barsWrap = document.createElement('div');
    barsWrap.className = 'activity-bars';
    const maxCount = Math.max(1, ...stats.dailyActivity.map((d) => Number(d.count) || 0));

    for (const day of stats.dailyActivity) {
      const count = Number(day.count) || 0;
      const col = document.createElement('div');
      col.className = 'activity-bar-col';
      col.title = `${day.label}: ${count} ${count === 1 ? 'capítulo' : 'capítulos'}`;

      const track = document.createElement('div');
      track.className = 'activity-bar-track';

      const bar = document.createElement('div');
      bar.className = `activity-bar${count === 0 ? ' is-zero' : ''}`;
      bar.style.height = count > 0 ? `${Math.max(10, Math.round((count / maxCount) * 100))}%` : '4%';

      const lbl = document.createElement('span');
      lbl.className = 'activity-bar-label';
      lbl.textContent = String(day.label || '').slice(0, 2);

      track.appendChild(bar);
      col.append(track, lbl);
      barsWrap.appendChild(col);
    }

    chart.appendChild(barsWrap);
    statsPanel.appendChild(chart);
  }
  renderStatsCharts(stats, filteredReadings);
};
