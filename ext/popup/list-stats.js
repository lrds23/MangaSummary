const renderStatsCharts = (stats, filteredReadings) => {
  const byGenreMap = stats.byGenre && Object.keys(stats.byGenre).length
    ? stats.byGenre
    : (() => {
        const map = {};
        for (const item of filteredReadings) {
          const chapRaw = parseFloat(String(item.chapter || '0').replace(',', '.'));
          const chapCount = !Number.isNaN(chapRaw) && chapRaw > 0 ? Math.ceil(chapRaw) : 0;
          for (const g of parseTags(item.genres)) {
            if (!map[g]) map[g] = { count: 0, chapters: 0 };
            map[g].count += 1;
            map[g].chapters += chapCount;
          }
        }
        return map;
      })();

  const genreEntries = Object.entries(byGenreMap).sort((a, b) => {
    const ca = typeof a[1] === 'object' ? a[1].count : Number(a[1]) || 0;
    const cb = typeof b[1] === 'object' ? b[1].count : Number(b[1]) || 0;
    return cb - ca || a[0].localeCompare(b[0], 'pt-BR');
  });

  const PIE_COLORS = ['#7c5cff', '#22c55e', '#f59e0b', '#ec4899', '#06b6d4', '#ef4444', '#a855f7', '#64748b'];
  const buildPieChartCard = (title, rawItems, maxSlices = 5) => {
    const card = document.createElement('div');
    card.className = 'stats-pie-card';

    const heading = document.createElement('div');
    heading.className = 'activity-chart-title';
    heading.textContent = title;
    card.appendChild(heading);

    const cleaned = rawItems
      .map(([label, val]) => ({ label, value: Number(val) || 0 }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);

    if (!cleaned.length) {
      const empty = document.createElement('span');
      empty.className = 'sync-text';
      empty.textContent = 'Sem dados';
      card.appendChild(empty);
      return card;
    }

    const slices = cleaned.slice(0, maxSlices);
    if (cleaned.length > maxSlices) {
      const restSum = cleaned.slice(maxSlices).reduce((acc, d) => acc + d.value, 0);
      if (restSum > 0) slices.push({ label: 'Outros', value: restSum });
    }

    const total = slices.reduce((acc, d) => acc + d.value, 0);
    const body = document.createElement('div');
    body.className = 'stats-pie-body';

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('class', 'stats-pie-svg');
    svg.setAttribute('aria-label', title);

    const tooltip = document.createElement('div');
    tooltip.className = 'stats-pie-tooltip hidden';

    const attachSliceTooltip = (el, label, pct, count) => {
      const text = `${label}: ${pct}% (${count})`;
      const updatePos = (ev) => {
        const rect = card.getBoundingClientRect();
        const x = Math.max(4, Math.min(rect.width - 8, ev.clientX - rect.left));
        const y = Math.max(4, ev.clientY - rect.top - 26);
        tooltip.style.left = `${x}px`;
        tooltip.style.top = `${y}px`;
      };
      el.addEventListener('mouseenter', (ev) => {
        tooltip.textContent = text;
        tooltip.classList.remove('hidden');
        updatePos(ev);
      });
      el.addEventListener('mousemove', updatePos);
      el.addEventListener('mouseleave', () => {
        tooltip.classList.add('hidden');
      });
    };

    if (slices.length === 1) {
      const circle = document.createElementNS(svgNS, 'circle');
      circle.setAttribute('cx', '50');
      circle.setAttribute('cy', '50');
      circle.setAttribute('r', '46');
      circle.setAttribute('fill', PIE_COLORS[0]);
      circle.classList.add('stats-pie-slice');
      attachSliceTooltip(circle, slices[0].label, 100, slices[0].value);
      svg.appendChild(circle);
    } else {
      let angle = -Math.PI / 2;
      slices.forEach((slice, idx) => {
        const ratio = slice.value / total;
        const pct = Math.round(ratio * 100);
        const nextAngle = angle + ratio * Math.PI * 2;
        const x1 = 50 + 46 * Math.cos(angle);
        const y1 = 50 + 46 * Math.sin(angle);
        const x2 = 50 + 46 * Math.cos(nextAngle);
        const y2 = 50 + 46 * Math.sin(nextAngle);
        const largeArc = ratio > 0.5 ? 1 : 0;
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute(
          'd',
          `M 50 50 L ${x1.toFixed(2)} ${y1.toFixed(2)} A 46 46 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`
        );
        path.setAttribute('fill', PIE_COLORS[idx % PIE_COLORS.length]);
        path.classList.add('stats-pie-slice');
        attachSliceTooltip(path, slice.label, pct, slice.value);
        svg.appendChild(path);
        angle = nextAngle;
      });
    }

    body.appendChild(svg);
    card.append(body, tooltip);
    return card;
  };

  const statusPieItems = Object.entries(stats.byStatus || {});
  const typePieItems = Object.entries(stats.byType || {});

  if (statusPieItems.length || typePieItems.length) {
    const piesRow = document.createElement('div');
    piesRow.className = 'stats-pies-row';
    piesRow.append(
      buildPieChartCard('Por Status', statusPieItems),
      buildPieChartCard('Por Tipo', typePieItems)
    );
    statsPanel.appendChild(piesRow);
  }

  if (genreEntries.length) {
    const genreChart = document.createElement('div');
    genreChart.className = 'activity-chart';

    const chartTitle = document.createElement('div');
    chartTitle.className = 'activity-chart-title';
    chartTitle.textContent = 'Por Gênero';
    genreChart.appendChild(chartTitle);

    const barsWrap = document.createElement('div');
    barsWrap.className = 'genre-bars';
    const maxGenreCount = Math.max(
      1,
      ...genreEntries.map(([, info]) => (typeof info === 'object' ? info.count : Number(info) || 0))
    );

    for (const [genreName, info] of genreEntries) {
      const count = typeof info === 'object' ? info.count : Number(info) || 0;
      const chapters = typeof info === 'object' ? info.chapters : 0;

      const col = document.createElement('div');
      col.className = 'genre-bar-col';
      col.title = `${genreName}: ${count} ${count === 1 ? 'obra' : 'obras'} (${chapters} caps)`;

      const track = document.createElement('div');
      track.className = 'activity-bar-track';

      const bar = document.createElement('div');
      bar.className = `genre-bar${count === 0 ? ' is-zero' : ''}`;
      bar.style.height = count > 0 ? `${Math.max(10, Math.round((count / maxGenreCount) * 100))}%` : '4%';

      const lbl = document.createElement('span');
      lbl.className = 'genre-bar-label';
      lbl.textContent = genreName;

      track.appendChild(bar);
      col.append(track, lbl);
      barsWrap.appendChild(col);
    }

    barsWrap.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          barsWrap.scrollLeft += e.deltaY;
        }
      },
      { passive: false }
    );

    let isDraggingBars = false;
    let dragStartX = 0;
    let dragStartScrollLeft = 0;
    barsWrap.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDraggingBars = true;
      dragStartX = e.clientX;
      dragStartScrollLeft = barsWrap.scrollLeft;
      barsWrap.classList.add('is-dragging');
    });
    barsWrap.addEventListener('mousemove', (e) => {
      if (!isDraggingBars) return;
      e.preventDefault();
      barsWrap.scrollLeft = dragStartScrollLeft - (e.clientX - dragStartX);
    });
    const stopBarsDrag = () => {
      if (!isDraggingBars) return;
      isDraggingBars = false;
      barsWrap.classList.remove('is-dragging');
    };
    barsWrap.addEventListener('mouseup', stopBarsDrag);
    barsWrap.addEventListener('mouseleave', stopBarsDrag);

    genreChart.appendChild(barsWrap);
    statsPanel.appendChild(genreChart);
  }

  if (globalThis.ReadingExtras?.generateSummaryCardDataUrl) {
    const exportWrap = document.createElement('div');
    exportWrap.className = 'stats-card-export';

    const actionsRow = document.createElement('div');
    actionsRow.className = 'stats-png-actions';

    const genBtn = document.createElement('button');
    genBtn.type = 'button';
    genBtn.className = 'btn btn-secondary btn-sm';
    genBtn.innerHTML = `${heroIcon('photo', 14)} Gerar Card PNG`;

    const downloadLink = document.createElement('a');
    downloadLink.className = 'btn btn-primary btn-sm stats-png-download hidden';
    downloadLink.download = 'chaptrack-resumo.png';
    downloadLink.innerHTML = `${heroIcon('download', 14)} Baixar PNG`;

    actionsRow.append(genBtn, downloadLink);

    const previewWrap = document.createElement('div');
    previewWrap.className = 'stats-png-preview-wrap hidden';

    const previewImg = document.createElement('img');
    previewImg.className = 'stats-png-preview';
    previewImg.alt = 'Card resumo da biblioteca em PNG';
    previewWrap.appendChild(previewImg);

    genBtn.addEventListener('click', () => {
      const isLightMode = document.documentElement.getAttribute('data-mode') === 'light';
      const accentColor = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#7c5cff';
      const dataUrl = globalThis.ReadingExtras.generateSummaryCardDataUrl(readings, {
        accentColor,
        theme: isLightMode ? 'light' : 'dark'
      });
      if (!dataUrl) {
        showToast('Não foi possível gerar o card PNG.');
        return;
      }
      previewImg.src = dataUrl;
      downloadLink.href = dataUrl;
      previewWrap.classList.remove('hidden');
      downloadLink.classList.remove('hidden');
    });

    exportWrap.append(actionsRow, previewWrap);
    statsPanel.appendChild(exportWrap);
  }
};
