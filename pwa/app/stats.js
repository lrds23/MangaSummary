  const renderStats = () => {
    if (!statsPanel || !globalThis.ReadingExtras) return;
    statsPanel.innerHTML = '';

    // Stats Filters (Site, Tipo, Gênero)
    const siteMap = new Map();
    const typeMap = new Map();
    const genreMap = new Map();
    for (const item of readings) {
      const pub = String(item.publisher || '').trim();
      if (pub && !siteMap.has(pub.toLowerCase())) siteMap.set(pub.toLowerCase(), pub);
      const tp = String(item.type || 'Mangá').trim();
      if (tp && !typeMap.has(tp.toLowerCase())) typeMap.set(tp.toLowerCase(), tp);
      for (const g of String(item.genres || '').split(',').map((s) => s.trim()).filter(Boolean)) {
        if (!genreMap.has(g.toLowerCase())) genreMap.set(g.toLowerCase(), g);
      }
    }

    const filtersBar = document.createElement('div');
    filtersBar.className = 'stats-filters-bar';

    const buildFilterSelect = (label, map, stateKey, emptyLabel) => {
      const select = document.createElement('select');
      select.className = 'stats-filter-select';
      select.setAttribute('aria-label', label);
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = emptyLabel;
      select.appendChild(emptyOpt);
      const sorted = Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
      for (const val of sorted) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = val;
        select.appendChild(opt);
      }
      const prev = statsFilterState[stateKey] || '';
      const matched = sorted.find((v) => v.toLowerCase() === prev.toLowerCase());
      select.value = matched || '';
      statsFilterState[stateKey] = select.value;
      select.addEventListener('change', () => {
        statsFilterState[stateKey] = select.value;
        renderStats();
      });
      return select;
    };

    filtersBar.append(
      buildFilterSelect('Filtrar resumo por site', siteMap, 'site', 'Todos os sites'),
      buildFilterSelect('Filtrar resumo por tipo', typeMap, 'type', 'Todos os tipos'),
      buildFilterSelect('Filtrar resumo por gênero', genreMap, 'genre', 'Todos os gêneros')
    );
    statsPanel.appendChild(filtersBar);

    const stats = globalThis.ReadingExtras.computeStats(readings, statsFilterState);

    const grid = document.createElement('div');
    grid.className = 'stats-grid';
    const boxes = [
      { value: stats.total, label: 'Obras' },
      { value: stats.totalChapters, label: 'Capítulos lidos' },
      { value: stats.favorites, label: 'Favoritos' },
      { value: `${stats.streakDays || 0}d`, label: '🔥 Sequência' },
      { value: stats.chaptersThisWeek || 0, label: '📅 Cap. (7d)' },
      { value: stats.chaptersThisMonth || 0, label: '🗓️ Cap. (30d)' }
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

    const genreEntries = Object.entries(stats.byGenre || {}).sort((a, b) => b[1] - a[1]);
    if (genreEntries.length) {
      const bars = document.createElement('div');
      bars.className = 'stat-bars';
      const genreHeading = document.createElement('div');
      genreHeading.className = 'stat-bar-section-title';
      genreHeading.textContent = 'Por Gênero';
      const genreChart = document.createElement('div');
      genreChart.className = 'genre-bar-chart';
      const maxGenre = Math.max(1, ...genreEntries.map(([, c]) => c || 0));
      for (const [gn, count] of genreEntries) {
        const col = document.createElement('div');
        col.className = 'genre-bar-col';
        col.title = `${gn}: ${count}`;
        const bar = document.createElement('div');
        bar.className = 'genre-bar';
        const pct = count > 0 ? Math.max(12, Math.round((count / maxGenre) * 100)) : 6;
        bar.style.height = `${pct}%`;
        const lbl = document.createElement('span');
        lbl.className = 'genre-bar-lbl';
        lbl.textContent = gn.slice(0, 3);
        col.append(bar, lbl);
        genreChart.appendChild(col);
      }
      enableHorizontalDragScroll(genreChart);
      bars.append(genreHeading, genreChart);
      statsPanel.appendChild(bars);
    }

    const buildPieCard = (title, rawEntries, colorResolver) => {
      const card = document.createElement('div');
      card.className = 'stats-pie-card';
      const heading = document.createElement('div');
      heading.className = 'stats-pie-title';
      heading.textContent = title;
      card.appendChild(heading);

      const entries = rawEntries.filter(([, v]) => v > 0);
      const total = entries.reduce((sum, [, v]) => sum + v, 0);
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 100 100');
      svg.setAttribute('width', '190');
      svg.setAttribute('height', '190');
      svg.setAttribute('class', 'stats-pie-svg');
      svg.setAttribute('aria-label', title);

      if (!total) {
        const emptyCircle = document.createElementNS(svgNS, 'circle');
        emptyCircle.setAttribute('cx', '50');
        emptyCircle.setAttribute('cy', '50');
        emptyCircle.setAttribute('r', '42');
        emptyCircle.setAttribute('fill', 'var(--border)');
        svg.appendChild(emptyCircle);
        card.appendChild(svg);
        return card;
      }

      const tooltip = document.createElement('div');
      tooltip.className = 'stats-pie-tooltip hidden';

      const showSliceTooltip = (e, label, pct, count) => {
        tooltip.textContent = `${label}: ${pct}% (${count})`;
        tooltip.classList.remove('hidden');
        const rect = card.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const relY = e.clientY - rect.top;
        const maxLeft = Math.max(4, card.clientWidth - tooltip.offsetWidth - 4);
        const left = Math.min(Math.max(4, relX + 8), maxLeft);
        const top = Math.max(4, relY - 28);
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
      };

      const hideSliceTooltip = () => {
        tooltip.classList.add('hidden');
      };

      svg.addEventListener('mouseleave', hideSliceTooltip);

      let startAngle = -Math.PI / 2;
      const cx = 50;
      const cy = 50;
      const r = 42;

      entries.forEach(([label, val], idx) => {
        const color = colorResolver(label, idx);
        const ratio = val / total;
        const pct = Math.round(ratio * 100);
        let shape;
        if (entries.length === 1 || ratio >= 0.9999) {
          shape = document.createElementNS(svgNS, 'circle');
          shape.setAttribute('cx', String(cx));
          shape.setAttribute('cy', String(cy));
          shape.setAttribute('r', String(r));
          shape.setAttribute('fill', color);
        } else {
          const angle = ratio * Math.PI * 2;
          const endAngle = startAngle + angle;
          const x1 = cx + r * Math.cos(startAngle);
          const y1 = cy + r * Math.sin(startAngle);
          const x2 = cx + r * Math.cos(endAngle);
          const y2 = cy + r * Math.sin(endAngle);
          const largeArc = angle > Math.PI ? 1 : 0;
          shape = document.createElementNS(svgNS, 'path');
          shape.setAttribute(
            'd',
            `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`
          );
          shape.setAttribute('fill', color);
          shape.setAttribute('stroke', 'var(--surface)');
          shape.setAttribute('stroke-width', '1.5');
          startAngle = endAngle;
        }
        shape.addEventListener('mouseenter', (e) => showSliceTooltip(e, label, pct, val));
        shape.addEventListener('mousemove', (e) => showSliceTooltip(e, label, pct, val));
        shape.addEventListener('mouseleave', hideSliceTooltip);
        svg.appendChild(shape);
      });

      card.append(svg, tooltip);
      return card;
    };

    const statusColors = {
      Lendo: '#7c5cff',
      Completo: '#22c55e',
      Planejando: '#38bdf8',
      'Em Pausa': '#f59e0b',
      Dropado: '#ef4444'
    };
    const piePalette = ['#7c5cff', '#38bdf8', '#22c55e', '#f59e0b', '#ec4899', '#a855f7', '#64748b'];
    const statusPieEntries = Object.entries(stats.byStatus || {});
    const typePieEntries = Object.entries(stats.byType || {}).sort((a, b) => b[1] - a[1]);

    const piesRow = document.createElement('div');
    piesRow.className = 'stats-pies-row';
    piesRow.append(
      buildPieCard('Por Status', statusPieEntries, (lbl, idx) => statusColors[lbl] || piePalette[idx % piePalette.length]),
      buildPieCard('Por Tipo', typePieEntries, (_lbl, idx) => piePalette[idx % piePalette.length])
    );
    statsPanel.appendChild(piesRow);

    const activity = Array.isArray(stats.dailyActivity) ? stats.dailyActivity : [];
    if (activity.length) {
      const actTitle = document.createElement('div');
      actTitle.className = 'stat-bar-section-title';
      actTitle.textContent = 'Atividade (últimos 14 dias)';
      const chart = document.createElement('div');
      chart.className = 'activity-chart';
      const maxDay = Math.max(1, ...activity.map((d) => d.count || 0));
      activity.forEach((d, idx) => {
        const col = document.createElement('div');
        col.className = 'activity-bar-col';
        col.title = `${d.label}: ${d.count} cap.`;
        const bar = document.createElement('div');
        bar.className = `activity-bar${d.count > 0 ? '' : ' empty'}`;
        const pct = d.count > 0 ? Math.max(12, Math.round((d.count / maxDay) * 100)) : 6;
        bar.style.height = `${pct}%`;
        const lbl = document.createElement('span');
        lbl.className = 'activity-bar-lbl';
        lbl.textContent = idx % 3 === 0 || idx === activity.length - 1 ? d.label.slice(0, 2) : '';
        col.append(bar, lbl);
        chart.appendChild(col);
      });
      statsPanel.append(actTitle, chart);
    }

    if (globalThis.ReadingExtras?.generateSummaryCardDataUrl) {
      const cardActions = document.createElement('div');
      cardActions.className = 'stats-card-actions';

      const genBtn = document.createElement('button');
      genBtn.type = 'button';
      genBtn.className = 'btn btn-secondary btn-sm';
      genBtn.innerHTML = `${heroIcon('sparkles', 14)} Gerar Card PNG`;

      const previewWrap = document.createElement('div');
      previewWrap.className = 'summary-card-preview hidden';

      const previewImg = document.createElement('img');
      previewImg.className = 'summary-card-img';
      previewImg.alt = 'Resumo da Biblioteca';

      const downloadLink = document.createElement('a');
      downloadLink.className = 'btn btn-primary btn-sm summary-card-download';
      downloadLink.download = 'chaptrack-resumo.png';
      downloadLink.innerHTML = `${heroIcon('download', 14)} Baixar PNG`;

      genBtn.addEventListener('click', () => {
        const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#7c5cff';
        const theme = document.documentElement.dataset.mode === 'light' ? 'light' : 'dark';
        const dataUrl = globalThis.ReadingExtras.generateSummaryCardDataUrl(readings, { accentColor: accent, theme });
        if (!dataUrl) {
          showToast('Não foi possível gerar a imagem.');
          return;
        }
        previewImg.src = dataUrl;
        downloadLink.href = dataUrl;
        previewWrap.classList.remove('hidden');
        showToast('Card resumo gerado!');
      });

      previewWrap.append(previewImg, downloadLink);
      cardActions.append(genBtn, previewWrap);
      statsPanel.appendChild(cardActions);
    }
  };

