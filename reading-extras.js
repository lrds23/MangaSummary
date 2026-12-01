(() => {
  const MAX_HISTORY = 500;

  const recordHistory = (existingHistory, chapter, url) => {
    const list = Array.isArray(existingHistory) ? [...existingHistory] : [];
    const cleanChap = String(chapter || '').trim();
    if (!cleanChap) return list.slice(0, MAX_HISTORY);

    const latest = list[0];
    if (latest && String(latest.chapter) === cleanChap) {
      return list.slice(0, MAX_HISTORY);
    }

    list.unshift({
      chapter: cleanChap,
      url: url || '',
      readAt: Date.now()
    });
    return list.slice(0, MAX_HISTORY);
  };

  const computeStats = (readings) => {
    const list = Array.isArray(readings) ? readings : [];
    const byStatus = {};
    const byType = {};
    let totalChapters = 0;
    let favorites = 0;

    for (const item of list) {
      const st = item.status || 'Lendo';
      const tp = item.type || 'Mangá';
      byStatus[st] = (byStatus[st] || 0) + 1;
      byType[tp] = (byType[tp] || 0) + 1;
      if (item.isFavorite) favorites++;
      const chapNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
      if (!Number.isNaN(chapNum) && chapNum > 0) {
        totalChapters += chapNum;
      }
    }

    return {
      total: list.length,
      totalChapters: Math.round(totalChapters * 100) / 100,
      favorites,
      byStatus,
      byType
    };
  };

  const mapMalStatus = (raw) => {
    const s = String(raw || '').toLowerCase();
    if (s.includes('completed')) return 'Completo';
    if (s.includes('plan')) return 'Planejando';
    if (s.includes('hold')) return 'Em Pausa';
    if (s.includes('drop')) return 'Dropado';
    return 'Lendo';
  };

  const parseMalXml = (xmlText) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'text/xml');
    const nodes = doc.querySelectorAll('manga');
    const items = [];

    nodes.forEach((node) => {
      const getVal = (tag) => (node.querySelector(tag)?.textContent || '').trim();
      const title = getVal('manga_title');
      const id = getVal('manga_mangadb_id');
      if (!title) return;

      const chap = getVal('my_read_chapters');
      items.push({
        title,
        chapter: chap && chap !== '0' ? chap : '',
        type: 'Mangá',
        status: mapMalStatus(getVal('my_status')),
        publisher: 'MyAnimeList',
        url: id ? `https://myanimelist.net/manga/${id}` : 'https://myanimelist.net',
        notes: getVal('my_comments'),
        isFavorite: false,
        history: chap && chap !== '0' ? [{ chapter: chap, url: '', readAt: Date.now() }] : []
      });
    });

    return items;
  };

  const mapAniListStatus = (status) => {
    switch (status) {
      case 'COMPLETED':
        return 'Completo';
      case 'PLANNING':
        return 'Planejando';
      case 'PAUSED':
        return 'Em Pausa';
      case 'DROPPED':
        return 'Dropado';
      default:
        return 'Lendo';
    }
  };

  const mapAniListType = (media) => {
    if (media?.format === 'NOVEL') return 'Novel';
    const country = media?.countryOfOrigin;
    if (country === 'KR') return 'Manhwa';
    if (country === 'CN' || country === 'TW') return 'Manhua';
    return 'Mangá';
  };

  const fetchAniListMangaList = async (username) => {
    const cleanUser = (username || '').trim();
    if (!cleanUser) throw new Error('Informe o nome de usuário do AniList.');

    const query = `
      query ($userName: String) {
        MediaListCollection(userName: $userName, type: MANGA) {
          lists {
            status
            entries {
              progress
              notes
              media {
                siteUrl
                format
                countryOfOrigin
                genres
                title { english romaji native }
                coverImage { medium }
              }
            }
          }
        }
      }
    `;

    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { userName: cleanUser } })
    });

    if (!res.ok) {
      throw new Error(`AniList retornou HTTP ${res.status}`);
    }

    const json = await res.json();
    if (json.errors && json.errors.length) {
      throw new Error(json.errors[0].message || 'Usuário não encontrado no AniList.');
    }

    const lists = json?.data?.MediaListCollection?.lists || [];
    const items = [];

    for (const list of lists) {
      for (const entry of list.entries || []) {
        const m = entry.media;
        if (!m) continue;
        const title = m.title?.english || m.title?.romaji || m.title?.native || '';
        if (!title) continue;
        const chap = entry.progress ? String(entry.progress) : '';
        items.push({
          title,
          chapter: chap,
          type: mapAniListType(m),
          status: mapAniListStatus(list.status),
          publisher: 'AniList',
          url: m.siteUrl || 'https://anilist.co',
          genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
          coverUrl: m.coverImage?.medium || '',
          notes: entry.notes || '',
          isFavorite: false,
          history: chap ? [{ chapter: chap, url: m.siteUrl || '', readAt: Date.now() }] : []
        });
      }
    }

    return items;
  };

  const BACKUPS_KEY = 'auto_backups';
  const MAX_BACKUPS = 5;
  const isExt =
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined';

  const getAutoBackups = async () => {
    if (isExt) {
      const res = await chrome.storage.local.get(BACKUPS_KEY);
      return Array.isArray(res[BACKUPS_KEY]) ? res[BACKUPS_KEY] : [];
    }
    try {
      const raw = localStorage.getItem(BACKUPS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveAutoBackup = async (readings, reason = 'Automático') => {
    if (!Array.isArray(readings) || !readings.length) return;
    const list = await getAutoBackups();
    list.unshift({
      id: 'bkp_' + Date.now(),
      createdAt: Date.now(),
      reason,
      count: readings.length,
      readings
    });
    const trimmed = list.slice(0, MAX_BACKUPS);
    if (isExt) {
      await chrome.storage.local.set({ [BACKUPS_KEY]: trimmed });
    } else {
      try {
        localStorage.setItem(BACKUPS_KEY, JSON.stringify(trimmed));
      } catch {
        // Ignore quota errors
      }
    }
  };

  const maybeDailyBackup = async (readings) => {
    if (!Array.isArray(readings) || !readings.length) return;
    const list = await getAutoBackups();
    const latest = list[0];
    const oneDayMs = 24 * 60 * 60 * 1000;
    if (!latest || Date.now() - Number(latest.createdAt || 0) >= oneDayMs) {
      await saveAutoBackup(readings, 'Diário');
    }
  };

  const generateMarkdownExport = (readings) => {
    const list = Array.isArray(readings) ? readings : [];
    const date = new Date().toLocaleDateString('pt-BR');
    const lines = [`# Minhas Leituras — Manga Summary (${date})`, ''];
    const groups = {};
    for (const r of list) {
      const st = r.status || 'Lendo';
      if (!groups[st]) groups[st] = [];
      groups[st].push(r);
    }
    for (const [status, items] of Object.entries(groups)) {
      lines.push(`## ${status} (${items.length})`, '');
      for (const it of items) {
        const fav = it.isFavorite ? '⭐ ' : '';
        const ratingNum = Math.max(0, Math.min(5, Math.floor(Number(it.rating) || 0)));
        const stars = ratingNum > 0 ? ` — ${'★'.repeat(ratingNum)}` : '';
        const chap = it.chapter ? `Cap. ${it.chapter}` : 'Sem cap.';
        const meta = [it.type, it.publisher, it.tags].filter(Boolean).join(' • ');
        lines.push(`- ${fav}[**${it.title}**](${it.url}) — ${chap}${stars}${meta ? ` _(${meta})_` : ''}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  };

  const RELEASE_DAYS = [
    { value: '0', label: 'Domingo', short: 'Dom' },
    { value: '1', label: 'Segunda-feira', short: 'Seg' },
    { value: '2', label: 'Terça-feira', short: 'Ter' },
    { value: '3', label: 'Quarta-feira', short: 'Qua' },
    { value: '4', label: 'Quinta-feira', short: 'Qui' },
    { value: '5', label: 'Sexta-feira', short: 'Sex' },
    { value: '6', label: 'Sábado', short: 'Sáb' }
  ];

  const normForDup = (str) =>
    String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\b(?:manhwa|manga|manhua|webtoon|comic|official|colored)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const areTitlesSimilar = (a, b) => {
    const na = normForDup(a);
    const nb = normForDup(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    const wa = na.split(' ').filter((w) => w.length >= 2);
    const wb = nb.split(' ').filter((w) => w.length >= 2);
    if (wa.length < 2 || wb.length < 2) return false;
    const setA = new Set(wa);
    const setB = new Set(wb);
    let inter = 0;
    for (const w of setA) if (setB.has(w)) inter++;
    const union = new Set([...setA, ...setB]).size;
    return union > 0 && inter / union >= 0.8;
  };

  const findDuplicateGroups = (readings) => {
    const list = Array.isArray(readings) ? readings : [];
    const visited = new Set();
    const groups = [];

    for (let i = 0; i < list.length; i++) {
      if (visited.has(list[i].id)) continue;
      const group = [list[i]];
      for (let j = i + 1; j < list.length; j++) {
        if (visited.has(list[j].id)) continue;
        if (areTitlesSimilar(list[i].title, list[j].title)) {
          group.push(list[j]);
          visited.add(list[j].id);
        }
      }
      if (group.length > 1) {
        visited.add(list[i].id);
        groups.push(group);
      }
    }
    return groups;
  };

  const mergeDuplicateGroup = (group) => {
    const sorted = [...group].sort((a, b) => {
      const ca = parseFloat(String(a.chapter || '0').replace(',', '.')) || 0;
      const cb = parseFloat(String(b.chapter || '0').replace(',', '.')) || 0;
      if (cb !== ca) return cb - ca;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

    const primary = sorted[0];
    const others = sorted.slice(1);
    const altMap = new Map();

    const addAlt = (label, url) => {
      if (!url || url === primary.url) return;
      if (!altMap.has(url)) {
        let hostLabel = label;
        if (!hostLabel) {
          try {
            hostLabel = new URL(url).hostname.replace(/^www\./i, '');
          } catch {
            hostLabel = 'Alternativo';
          }
        }
        altMap.set(url, { label: hostLabel, url });
      }
    };

    for (const a of Array.isArray(primary.altUrls) ? primary.altUrls : []) {
      addAlt(a.label, a.url);
    }

    const tagSet = new Set(
      String(primary.tags || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    const histMap = new Map();
    for (const h of Array.isArray(primary.history) ? primary.history : []) {
      if (h?.chapter) histMap.set(String(h.chapter), h);
    }

    let maxRating = Number(primary.rating) || 0;
    let isFav = Boolean(primary.isFavorite);
    let releaseDay = primary.releaseDay || '';
    let author = primary.author || '';
    let genres = primary.genres || '';
    let coverUrl = primary.coverUrl || '';
    const notesParts = primary.notes ? [primary.notes] : [];

    for (const o of others) {
      addAlt(o.publisher, o.url);
      for (const a of Array.isArray(o.altUrls) ? o.altUrls : []) {
        addAlt(a.label, a.url);
      }
      for (const t of String(o.tags || '').split(',').map((s) => s.trim()).filter(Boolean)) {
        tagSet.add(t);
      }
      for (const h of Array.isArray(o.history) ? o.history : []) {
        if (h?.chapter && !histMap.has(String(h.chapter))) histMap.set(String(h.chapter), h);
      }
      maxRating = Math.max(maxRating, Number(o.rating) || 0);
      if (o.isFavorite) isFav = true;
      if (!releaseDay && o.releaseDay) releaseDay = o.releaseDay;
      if (!author && o.author) author = o.author;
      if (!genres && o.genres) genres = o.genres;
      if (!coverUrl && o.coverUrl) coverUrl = o.coverUrl;
      if (o.notes && !notesParts.includes(o.notes)) notesParts.push(o.notes);
    }

    const mergedHistory = Array.from(histMap.values())
      .sort((a, b) => (b.readAt || 0) - (a.readAt || 0))
      .slice(0, MAX_HISTORY);

    return {
      mergedItem: {
        ...primary,
        author,
        genres,
        coverUrl,
        tags: Array.from(tagSet).join(', '),
        notes: notesParts.join('\n'),
        rating: maxRating,
        isFavorite: isFav,
        releaseDay,
        altUrls: Array.from(altMap.values()),
        history: mergedHistory,
        updatedAt: Date.now()
      },
      removedIds: others.map((o) => o.id)
    };
  };

  const DAY_MS = 24 * 60 * 60 * 1000;

  const getDaysSinceUpdate = (item, now = Date.now()) => {
    if (!item) return 0;
    const rawTs = item.updatedAt || item.createdAt;
    if (!rawTs) return 0;
    const ts = Number(rawTs);
    const refNow = Number(now);
    if (!Number.isFinite(ts) || !Number.isFinite(refNow)) return 0;
    return Math.floor(Math.max(0, refNow - ts) / DAY_MS);
  };

  const isStalledReading = (item, thresholdDays = 30, now = Date.now()) => {
    if (!item) return false;
    return (item.status || 'Lendo') === 'Lendo' && getDaysSinceUpdate(item, now) >= thresholdDays;
  };

  const incrementChapterString = (chapter) => {
    const raw = String(chapter ?? '').trim().replace(',', '.');
    if (!raw) return '1';
    let num = parseFloat(raw);
    if (!Number.isFinite(num)) {
      const match = raw.match(/\d+(?:\.\d+)?/);
      if (!match) return '1';
      num = parseFloat(match[0]);
    }
    if (!Number.isFinite(num) || num < 0) return '1';
    return String(Math.floor(num) + 1);
  };

  const getRelatedReadings = (readings, item) => {
    const list = Array.isArray(readings) ? readings : [];
    const ids = Array.isArray(item?.relatedIds) ? item.relatedIds : [];
    if (!ids.length) return [];
    const idSet = new Set(ids.filter((id) => id && id !== item?.id));
    if (!idSet.size) return [];
    return list.filter((r) => r && r.id && idSet.has(r.id));
  };

  const linkRelatedReadings = (readings, sourceId, targetId) => {
    const list = Array.isArray(readings) ? readings : [];
    if (!sourceId || !targetId || sourceId === targetId) return list;
    const hasSource = list.some((r) => r && r.id === sourceId);
    const hasTarget = list.some((r) => r && r.id === targetId);
    if (!hasSource || !hasTarget) return list;
    const now = Date.now();
    return list.map((r) => {
      if (!r) return r;
      if (r.id === sourceId) {
        const nextIds = Array.from(new Set([...(Array.isArray(r.relatedIds) ? r.relatedIds : []), targetId]));
        return { ...r, relatedIds: nextIds, updatedAt: now };
      }
      if (r.id === targetId) {
        const nextIds = Array.from(new Set([...(Array.isArray(r.relatedIds) ? r.relatedIds : []), sourceId]));
        return { ...r, relatedIds: nextIds, updatedAt: now };
      }
      return r;
    });
  };

  const unlinkRelatedReadings = (readings, sourceId, targetId) => {
    const list = Array.isArray(readings) ? readings : [];
    if (!sourceId || !targetId || sourceId === targetId) return list;
    const now = Date.now();
    return list.map((r) => {
      if (!r) return r;
      if (r.id === sourceId) {
        const nextIds = (Array.isArray(r.relatedIds) ? r.relatedIds : []).filter((id) => id !== targetId);
        return { ...r, relatedIds: nextIds, updatedAt: now };
      }
      if (r.id === targetId) {
        const nextIds = (Array.isArray(r.relatedIds) ? r.relatedIds : []).filter((id) => id !== sourceId);
        return { ...r, relatedIds: nextIds, updatedAt: now };
      }
      return r;
    });
  };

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

    const accent = options.accentColor || '#7c5cff';
    const accent2 = '#2dd4bf';

    // Background
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#0d1017');
    bgGrad.addColorStop(1, '#161b28');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle top accent bar
    const topGrad = ctx.createLinearGradient(0, 0, width, 0);
    topGrad.addColorStop(0, accent);
    topGrad.addColorStop(1, accent2);
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, 6);

    // Header
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 28px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText('Leituras HQ — Resumo da Biblioteca', 48, 56);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 15px system-ui, -apple-system, Segoe UI, sans-serif';
    const subtitle = options.subtitle || `${stats.total} ${stats.total === 1 ? 'obra catalogada' : 'obras catalogadas'}`;
    ctx.fillText(subtitle, 48, 82);

    // 4 Stat Boxes
    const statBoxes = [
      { label: 'Total de Obras', value: String(stats.total), color: '#a78bfa' },
      { label: 'Capítulos Lidos', value: stats.totalChapters.toLocaleString('pt-BR'), color: '#2dd4bf' },
      { label: 'Em Andamento', value: String(stats.byStatus['Lendo'] || 0), color: '#60a5fa' },
      { label: 'Concluídas + Fav.', value: `${stats.byStatus['Completo'] || 0} + ${stats.favorites}`, color: '#fbbf24' }
    ];

    const boxGap = 20;
    const boxW = (width - 96 - boxGap * 3) / 4;
    const boxY = 108;
    const boxH = 104;

    statBoxes.forEach((box, idx) => {
      const bx = 48 + idx * (boxW + boxGap);
      drawRoundedRect(ctx, bx, boxY, boxW, boxH, 14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = box.color;
      ctx.font = '700 32px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText(truncateCanvasText(ctx, box.value, boxW - 32), bx + 18, boxY + 52);

      ctx.fillStyle = '#94a3b8';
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
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.stroke();

    ctx.fillStyle = '#f1f5f9';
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
      ctx.fillStyle = '#64748b';
      ctx.font = '400 14px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText('Nenhum gênero informado.', 70, panelY + 80);
    } else {
      const maxCount = topGenres[0][1] || 1;
      topGenres.forEach(([genre, count], idx) => {
        const gy = panelY + 66 + idx * 72;
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 15px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.fillText(truncateCanvasText(ctx, genre, leftW - 110), 70, gy + 16);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 14px system-ui, -apple-system, Segoe UI, sans-serif';
        const countLabel = `${count}`;
        const cw = ctx.measureText(countLabel).width;
        ctx.fillText(countLabel, 48 + leftW - 22 - cw, gy + 16);

        const barW = leftW - 44;
        drawRoundedRect(ctx, 70, gy + 28, barW, 10, 5);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fill();

        const fillW = Math.max(12, Math.round((count / maxCount) * barW));
        drawRoundedRect(ctx, 70, gy + 28, fillW, 10, 5);
        ctx.fillStyle = idx === 0 ? accent : idx === 1 ? '#38bdf8' : accent2;
        ctx.fill();
      });
    }

    // Right Panel: Top 4 Destaques
    drawRoundedRect(ctx, rightX, panelY, rightW, panelH, 16);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.stroke();

    ctx.fillStyle = '#f1f5f9';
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
      ctx.fillStyle = '#64748b';
      ctx.font = '400 14px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText('Nenhuma obra cadastrada ainda.', rightX + 22, panelY + 80);
    } else {
      highlights.forEach((item, idx) => {
        const hy = panelY + 56 + idx * 56;
        drawRoundedRect(ctx, rightX + 18, hy, rightW - 36, 46, 10);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.fill();

        const badge = item.isFavorite ? '★ ' : '';
        const ratingNum = Math.max(0, Math.min(5, Math.floor(Number(item.rating) || 0)));
        const ratingText = ratingNum > 0 ? `${ratingNum}/5` : '';
        const chapText = item.chapter ? `Cap. ${item.chapter}` : 'Sem cap.';
        const statusText = item.status || 'Lendo';
        const metaText = [chapText, statusText, ratingText].filter(Boolean).join(' • ');

        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 13px system-ui, -apple-system, Segoe UI, sans-serif';
        const metaW = ctx.measureText(metaText).width;
        ctx.fillText(metaText, rightX + rightW - 32 - metaW, hy + 28);

        ctx.fillStyle = item.isFavorite ? '#fde68a' : '#f8fafc';
        ctx.font = '600 15px system-ui, -apple-system, Segoe UI, sans-serif';
        const maxTitleW = Math.max(80, rightW - 64 - metaW);
        ctx.fillText(truncateCanvasText(ctx, `${badge}${item.title || 'Sem título'}`, maxTitleW), rightX + 32, hy + 28);
      });
    }

    // Footer
    const dateStr = new Date().toLocaleDateString('pt-BR');
    ctx.fillStyle = '#64748b';
    ctx.font = '500 14px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(`Atualizado em ${dateStr}`, 48, 566);

    const brand = 'leituras-hq';
    const bw = ctx.measureText(brand).width;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(brand, width - 48 - bw, 566);

    return canvas.toDataURL('image/png');
  };

  globalThis.ReadingExtras = {
    RELEASE_DAYS,
    recordHistory,
    computeStats,
    parseMalXml,
    fetchAniListMangaList,
    getAutoBackups,
    saveAutoBackup,
    maybeDailyBackup,
    generateMarkdownExport,
    findDuplicateGroups,
    mergeDuplicateGroup,
    getDaysSinceUpdate,
    isStalledReading,
    incrementChapterString,
    getRelatedReadings,
    linkRelatedReadings,
    unlinkRelatedReadings,
    generateSummaryCardDataUrl
  };
})();
