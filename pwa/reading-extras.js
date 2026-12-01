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
    mergeDuplicateGroup
  };
})();
