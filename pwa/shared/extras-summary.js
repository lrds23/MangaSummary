(() => {
  const X = (globalThis.__CT_PwaExtras = globalThis.__CT_PwaExtras || {});
  const { computeStats } = X;
  const drawRoundedRect = (ctx, x, y, w, h, r) => {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  };

  const truncateCanvasText = (ctx, text, maxWidth) => {
    const str = String(text || '');
    if (ctx.measureText(str).width <= maxWidth) return str;
    let lo = 0;
    let hi = str.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(str.slice(0, mid) + '…').width <= maxWidth) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    return str.slice(0, lo) + '…';
  };

  const generateSummaryCardDataUrl = (readings, options = {}) => {
    const list = Array.isArray(readings) ? readings : [];
    const stats = computeStats(list);
    const width = 1080;
    const height = 600;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const isLight = options.theme === 'light';
    const accent = options.accentColor || (isLight ? '#6d28d9' : '#7c5cff');
    const accent2 = isLight ? '#0d9488' : '#2dd4bf';

    const palette = isLight
      ? {
          bg1: '#f8fafc',
          bg2: '#eef2ff',
          title: '#0f172a',
          subtitle: '#475569',
          boxBg: 'rgba(255, 255, 255, 0.88)',
          boxBorder: 'rgba(15, 23, 42, 0.09)',
          panelBg: 'rgba(255, 255, 255, 0.85)',
          panelBorder: 'rgba(15, 23, 42, 0.08)',
          panelTitle: '#0f172a',
          muted: '#64748b',
          text: '#1e293b',
          barTrack: 'rgba(15, 23, 42, 0.08)',
          rowBg: 'rgba(15, 23, 42, 0.035)',
          favText: '#b45309',
          itemText: '#0f172a',
          footerText: '#64748b',
          brandText: '#475569',
          pillBg: 'rgba(109, 40, 217, 0.08)',
          pillBorder: 'rgba(109, 40, 217, 0.22)',
          pillText: '#4c1d95',
          boxColors: ['#6d28d9', '#0d9488', '#2563eb', '#d97706']
        }
      : {
          bg1: '#0d1017',
          bg2: '#161b28',
          title: '#f8fafc',
          subtitle: '#94a3b8',
          boxBg: 'rgba(255, 255, 255, 0.04)',
          boxBorder: 'rgba(255, 255, 255, 0.09)',
          panelBg: 'rgba(255, 255, 255, 0.03)',
          panelBorder: 'rgba(255, 255, 255, 0.08)',
          panelTitle: '#f1f5f9',
          muted: '#64748b',
          text: '#e2e8f0',
          barTrack: 'rgba(255, 255, 255, 0.08)',
          rowBg: 'rgba(255, 255, 255, 0.035)',
          favText: '#fde68a',
          itemText: '#f8fafc',
          footerText: '#64748b',
          brandText: '#94a3b8',
          pillBg: 'rgba(124, 92, 255, 0.14)',
          pillBorder: 'rgba(167, 139, 250, 0.3)',
          pillText: '#e9d5ff',
          boxColors: ['#a78bfa', '#2dd4bf', '#60a5fa', '#fbbf24']
        };

    // Background
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, palette.bg1);
    bgGrad.addColorStop(1, palette.bg2);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle top accent bar
    const topGrad = ctx.createLinearGradient(0, 0, width, 0);
    topGrad.addColorStop(0, accent);
    topGrad.addColorStop(1, accent2);
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, 6);

    // Header
    ctx.fillStyle = palette.title;
    ctx.font = '700 28px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText('ChapTrack — Resumo da Biblioteca', 48, 56);

    ctx.fillStyle = palette.subtitle;
    ctx.font = '500 15px system-ui, -apple-system, Segoe UI, sans-serif';
    const subtitle = options.subtitle || `${stats.total} ${stats.total === 1 ? 'obra catalogada' : 'obras catalogadas'}`;
    ctx.fillText(subtitle, 48, 82);

    // Activity pill (streak / chapters this week)
    const activityParts = [];
    if (stats.streakDays > 0) {
      activityParts.push(`🔥 ${stats.streakDays} ${stats.streakDays === 1 ? 'dia seguido' : 'dias seguidos'}`);
    }
    if (stats.chaptersThisWeek > 0) {
      activityParts.push(`📖 ${stats.chaptersThisWeek} cap. na semana`);
    }
    if (activityParts.length) {
      const pillText = activityParts.join('  •  ');
      ctx.font = '600 13px system-ui, -apple-system, Segoe UI, sans-serif';
      const pillTextW = ctx.measureText(pillText).width;
      const pillW = pillTextW + 28;
      const pillX = width - 48 - pillW;
      const pillY = 38;
      drawRoundedRect(ctx, pillX, pillY, pillW, 34, 17);
      ctx.fillStyle = palette.pillBg;
      ctx.fill();
      ctx.strokeStyle = palette.pillBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = palette.pillText;
      ctx.fillText(pillText, pillX + 14, pillY + 22);
    }

    // 4 Stat Boxes
    const statBoxes = [
      { label: 'Total de Obras', value: String(stats.total), color: palette.boxColors[0] },
      { label: 'Capítulos Lidos', value: stats.totalChapters.toLocaleString('pt-BR'), color: palette.boxColors[1] },
      { label: 'Em Andamento', value: String(stats.byStatus['Lendo'] || 0), color: palette.boxColors[2] },
      { label: 'Concluídas + Fav.', value: `${stats.byStatus['Completo'] || 0} + ${stats.favorites}`, color: palette.boxColors[3] }
    ];

    const boxGap = 20;
    const boxW = (width - 96 - boxGap * 3) / 4;
    const boxY = 108;
    const boxH = 104;

    statBoxes.forEach((box, idx) => {
      const bx = 48 + idx * (boxW + boxGap);
      drawRoundedRect(ctx, bx, boxY, boxW, boxH, 14);
      ctx.fillStyle = palette.boxBg;
      ctx.fill();
      ctx.strokeStyle = palette.boxBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = box.color;
      ctx.font = '700 32px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText(truncateCanvasText(ctx, box.value, boxW - 32), bx + 18, boxY + 52);

      ctx.fillStyle = palette.subtitle;
      ctx.font = '500 14px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText(box.label, bx + 18, boxY + 82);
    });

    // Lower Panels
    const panelY = 236;
    const panelH = 296;
    const leftW = 368;
    const rightX = 48 + leftW + 24;
    const rightW = width - 48 - rightX;

    // Left Panel: Top 3 Gêneros
    drawRoundedRect(ctx, 48, panelY, leftW, panelH, 16);
    ctx.fillStyle = palette.panelBg;
    ctx.fill();
    ctx.strokeStyle = palette.panelBorder;
    ctx.stroke();

    ctx.fillStyle = palette.panelTitle;
    ctx.font = '700 17px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText('Top 3 Gêneros', 70, panelY + 34);

    const genreCounts = {};
    for (const item of list) {
      const parts = String(item?.genres || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const g of parts) {
        genreCounts[g] = (genreCounts[g] || 0) + 1;
      }
    }
    const topGenres = Object.entries(genreCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    if (!topGenres.length) {
      ctx.fillStyle = palette.muted;
      ctx.font = '400 14px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText('Nenhum gênero informado.', 70, panelY + 80);
    } else {
      const maxCount = topGenres[0][1] || 1;
      topGenres.forEach(([genre, count], idx) => {
        const gy = panelY + 66 + idx * 72;
        ctx.fillStyle = palette.text;
        ctx.font = '600 15px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.fillText(truncateCanvasText(ctx, genre, leftW - 110), 70, gy + 16);

        ctx.fillStyle = palette.subtitle;
        ctx.font = '600 14px system-ui, -apple-system, Segoe UI, sans-serif';
        const countLabel = `${count}`;
        const cw = ctx.measureText(countLabel).width;
        ctx.fillText(countLabel, 48 + leftW - 22 - cw, gy + 16);

        const barW = leftW - 44;
        drawRoundedRect(ctx, 70, gy + 28, barW, 10, 5);
        ctx.fillStyle = palette.barTrack;
        ctx.fill();

        const fillW = Math.max(12, Math.round((count / maxCount) * barW));
        drawRoundedRect(ctx, 70, gy + 28, fillW, 10, 5);
        ctx.fillStyle = idx === 0 ? accent : idx === 1 ? (isLight ? '#0284c7' : '#38bdf8') : accent2;
        ctx.fill();
      });
    }

    // Right Panel: Top 4 Destaques
    drawRoundedRect(ctx, rightX, panelY, rightW, panelH, 16);
    ctx.fillStyle = palette.panelBg;
    ctx.fill();
    ctx.strokeStyle = palette.panelBorder;
    ctx.stroke();

    ctx.fillStyle = palette.panelTitle;
    ctx.font = '700 17px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText('Top 4 Destaques', rightX + 22, panelY + 34);

    const highlights = [...list]
      .sort((a, b) => {
        const favDiff = (b?.isFavorite ? 1 : 0) - (a?.isFavorite ? 1 : 0);
        if (favDiff !== 0) return favDiff;
        const ratDiff = (Number(b?.rating) || 0) - (Number(a?.rating) || 0);
        if (ratDiff !== 0) return ratDiff;
        const chA = parseFloat(String(a?.chapter || '0').replace(',', '.')) || 0;
        const chB = parseFloat(String(b?.chapter || '0').replace(',', '.')) || 0;
        if (chB !== chA) return chB - chA;
        return (Number(b?.updatedAt) || 0) - (Number(a?.updatedAt) || 0);
      })
      .slice(0, 4);

    if (!highlights.length) {
      ctx.fillStyle = palette.muted;
      ctx.font = '400 14px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText('Nenhuma obra cadastrada ainda.', rightX + 22, panelY + 80);
    } else {
      highlights.forEach((item, idx) => {
        const hy = panelY + 56 + idx * 56;
        drawRoundedRect(ctx, rightX + 18, hy, rightW - 36, 46, 10);
        ctx.fillStyle = palette.rowBg;
        ctx.fill();

        const badge = item.isFavorite ? '★ ' : '';
        const ratingNum = Math.max(0, Math.min(5, Math.floor(Number(item.rating) || 0)));
        const ratingText = ratingNum > 0 ? `${ratingNum}/5` : '';
        const chapText = item.chapter ? `Cap. ${item.chapter}` : 'Sem cap.';
        const statusText = item.status || 'Lendo';
        const metaText = [chapText, statusText, ratingText].filter(Boolean).join(' • ');

        ctx.fillStyle = palette.subtitle;
        ctx.font = '500 13px system-ui, -apple-system, Segoe UI, sans-serif';
        const metaW = ctx.measureText(metaText).width;
        ctx.fillText(metaText, rightX + rightW - 32 - metaW, hy + 28);

        ctx.fillStyle = item.isFavorite ? palette.favText : palette.itemText;
        ctx.font = '600 15px system-ui, -apple-system, Segoe UI, sans-serif';
        const maxTitleW = Math.max(80, rightW - 64 - metaW);
        ctx.fillText(truncateCanvasText(ctx, `${badge}${item.title || 'Sem título'}`, maxTitleW), rightX + 32, hy + 28);
      });
    }

    // Footer
    const dateStr = new Date().toLocaleDateString('pt-BR');
    ctx.fillStyle = palette.footerText;
    ctx.font = '500 14px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(`Atualizado em ${dateStr}`, 48, 566);

    const brand = 'chaptrack';
    const bw = ctx.measureText(brand).width;
    ctx.fillStyle = palette.brandText;
    ctx.font = '600 14px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(brand, width - 48 - bw, 566);

    return canvas.toDataURL('image/png');
  };

  X.generateSummaryCardDataUrl = generateSummaryCardDataUrl;
})();
