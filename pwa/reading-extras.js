(() => {
  const MAX_HISTORY = 500;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const ALLOWED_ALT_TITLE_SOURCES = new Set([
    'site',
    'anilist',
    'mangadex',
    'jikan',
    'mangaupdates',
    'kitsu',
    'metron',
    'manual'
  ]);

  const normalizeSearchText = (str) =>
    String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();

  const normalizeAltTitles = (list, fallbackSource = 'manual') => {
    if (!Array.isArray(list)) return [];
    const safeFallback = ALLOWED_ALT_TITLE_SOURCES.has(fallbackSource) ? fallbackSource : 'manual';
    const seen = new Map();
    const result = [];

    for (const item of list) {
      if (!item) continue;
      const rawTitle = typeof item === 'string' ? item : item.title;
      const title = String(rawTitle || '').trim();
      if (!title) continue;

      const rawSource =
        typeof item === 'object' && item.source != null
          ? String(item.source).trim().toLowerCase()
          : '';
      const source = ALLOWED_ALT_TITLE_SOURCES.has(rawSource) ? rawSource : safeFallback;
      const rawLang =
        typeof item === 'object' && item.lang != null ? String(item.lang).trim() : '';

      const key = title.toLowerCase();
      if (!seen.has(key)) {
        const entry = rawLang ? { title, source, lang: rawLang } : { title, source };
        seen.set(key, result.length);
        result.push(entry);
      } else if (rawLang) {
        const existing = result[seen.get(key)];
        if (existing && !existing.lang) {
          existing.lang = rawLang;
        }
      }
    }

    return result;
  };

  const mergeAltTitles = (...lists) => {
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) {
        for (const item of list) {
          if (item) combined.push(item);
        }
      }
    }
    return normalizeAltTitles(combined);
  };

  const normRelationTitle = (str) =>
    String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const normalizeRelations = (raw) => {
    if (!Array.isArray(raw)) return [];
    const seen = new Map();
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const rawType = String(entry.relation_type || entry.relationType || entry.type || '')
        .trim()
        .toLowerCase();
      if (rawType !== 'sequel' && rawType !== 'prequel') continue;
      const title = String(entry.title || '').trim();
      if (!title) continue;
      const key = `${rawType}|${normRelationTitle(title) || title.toLowerCase()}`;
      const source = entry.source ? String(entry.source).trim().toLowerCase() : '';
      const externalId =
        entry.external_id !== undefined && entry.external_id !== null && String(entry.external_id).trim()
          ? String(entry.external_id).trim()
          : '';
      const url = entry.url ? String(entry.url).trim() : '';
      const existing = seen.get(key);
      if (!existing) {
        const clean = { relation_type: rawType, title };
        if (source) clean.source = source;
        if (externalId) clean.external_id = externalId;
        if (url) clean.url = url;
        seen.set(key, clean);
      } else {
        if (!existing.url && url) existing.url = url;
        if (!existing.external_id && externalId) existing.external_id = externalId;
        if (!existing.source && source) existing.source = source;
      }
    }
    return Array.from(seen.values());
  };

  const mergeRelations = (...lists) => {
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeRelations(combined);
  };

  const clampSiteRating = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.max(0, Math.min(10, Math.round(num * 10) / 10));
  };

  const toLocalDateKey = (ts) => {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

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

  const computeStats = (readings, filters = {}) => {
    const rawList = Array.isArray(readings) ? readings : [];
    const fSite = String(filters?.site || '').trim().toLowerCase();
    const fType = String(filters?.type || '').trim().toLowerCase();
    const fGenre = String(filters?.genre || '').trim().toLowerCase();

    const list = rawList.filter((item) => {
      if (fSite && String(item?.publisher || '').trim().toLowerCase() !== fSite) return false;
      if (fType && String(item?.type || 'Mangá').trim().toLowerCase() !== fType) return false;
      if (fGenre) {
        const genres = String(item?.genres || '')
          .split(',')
          .map((g) => g.trim().toLowerCase())
          .filter(Boolean);
        if (!genres.includes(fGenre)) return false;
      }
      return true;
    });

    const byStatus = {};
    const byType = {};
    const byGenre = {};
    let totalChapters = 0;
    let favorites = 0;
    const now = Date.now();
    const weekCutoff = now - 7 * DAY_MS;
    const monthCutoff = now - 30 * DAY_MS;
    let chaptersThisWeek = 0;
    let chaptersThisMonth = 0;
    const dayCounts = {};

    for (const item of list) {
      const st = item.status || 'Lendo';
      const tp = item.type || 'Mangá';
      byStatus[st] = (byStatus[st] || 0) + 1;
      byType[tp] = (byType[tp] || 0) + 1;

      const itemGenres = Array.from(
        new Set(
          String(item.genres || '')
            .split(',')
            .map((g) => g.trim())
            .filter(Boolean)
        )
      );
      for (const g of itemGenres) {
        byGenre[g] = (byGenre[g] || 0) + 1;
      }

      if (item.isFavorite) favorites++;
      const chapNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
      if (!Number.isNaN(chapNum) && chapNum > 0) {
        totalChapters += Math.ceil(chapNum);
      }

      const history = Array.isArray(item.history) ? item.history : [];
      for (const h of history) {
        const readAt = Number(h?.readAt);
        if (!Number.isFinite(readAt) || readAt <= 0) continue;
        if (readAt >= weekCutoff) chaptersThisWeek++;
        if (readAt >= monthCutoff) chaptersThisMonth++;
        const key = toLocalDateKey(readAt);
        dayCounts[key] = (dayCounts[key] || 0) + 1;
      }
    }

    const today = new Date(now);
    const dailyActivity = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const date = toLocalDateKey(d.getTime());
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      dailyActivity.push({ date, label, count: dayCounts[date] || 0 });
    }

    const todayKey = toLocalDateKey(today.getTime());
    const yesterdayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const yesterdayKey = toLocalDateKey(yesterdayDate.getTime());
    let streakDays = 0;
    let offset = dayCounts[todayKey] > 0 ? 0 : (dayCounts[yesterdayKey] > 0 ? 1 : -1);
    if (offset >= 0) {
      while (true) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
        const key = toLocalDateKey(d.getTime());
        if (!(dayCounts[key] > 0)) break;
        streakDays++;
        offset++;
      }
    }

    return {
      total: list.length,
      totalChapters,
      favorites,
      byStatus,
      byType,
      byGenre,
      streakDays,
      chaptersThisWeek,
      chaptersThisMonth,
      dailyActivity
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
      const rawScore = Number(getVal('my_score'));
      const rating = Number.isFinite(rawScore) && rawScore >= 1 && rawScore <= 10
        ? Math.max(0, Math.min(5, Math.round(rawScore / 2)))
        : 0;
      items.push({
        title,
        chapter: chap && chap !== '0' ? chap : '',
        type: 'Mangá',
        status: mapMalStatus(getVal('my_status')),
        publisher: 'MyAnimeList',
        url: id ? `https://myanimelist.net/manga/${id}` : 'https://myanimelist.net',
        notes: getVal('my_comments'),
        rating,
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

  const extractAniListAuthor = (media) => {
    const edges = media?.staff?.edges;
    if (!Array.isArray(edges) || !edges.length) return '';
    const preferred = edges.find((e) => {
      const r = String(e?.role || '').toLowerCase();
      return (r.includes('story') || r.includes('art')) && e?.node?.name?.full;
    });
    const fallback = edges.find((e) => e?.node?.name?.full);
    return (preferred?.node?.name?.full || fallback?.node?.name?.full || '').trim();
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
              score(format: POINT_10_DECIMAL)
              notes
              media {
                siteUrl
                format
                countryOfOrigin
                genres
                synonyms
                title { english romaji native }
                coverImage { large medium }
                staff(perPage: 3, sort: RELEVANCE) {
                  edges {
                    role
                    node {
                      name { full }
                    }
                  }
                }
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
        const rawScore = Number(entry.score);
        const rating = Number.isFinite(rawScore) && rawScore > 0
          ? Math.max(0, Math.min(5, Math.round(rawScore / 2)))
          : 0;
        const rawAltTitles = [
          m.title?.english ? { title: m.title.english, source: 'anilist', lang: 'en' } : null,
          m.title?.romaji ? { title: m.title.romaji, source: 'anilist' } : null,
          m.title?.native ? { title: m.title.native, source: 'anilist' } : null,
          ...(Array.isArray(m.synonyms) ? m.synonyms.map((s) => ({ title: s, source: 'anilist' })) : [])
        ].filter(Boolean);
        items.push({
          title,
          chapter: chap,
          type: mapAniListType(m),
          status: mapAniListStatus(list.status),
          publisher: 'AniList',
          url: m.siteUrl || 'https://anilist.co',
          author: extractAniListAuthor(m),
          genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
          coverUrl: m.coverImage?.large || m.coverImage?.medium || '',
          altTitles: normalizeAltTitles(rawAltTitles, 'anilist'),
          notes: entry.notes || '',
          rating,
          isFavorite: false,
          history: chap ? [{ chapter: chap, url: m.siteUrl || '', readAt: Date.now() }] : []
        });
      }
    }

    return items;
  };

  const isCatalogUrl = (url) => {
    const s = String(url || '').trim().toLowerCase();
    if (!s) return true;
    return /(?:^|\/\/|\.)(?:myanimelist\.net|anilist\.co)(?:\/|$)/i.test(s);
  };

  const parseChapNum = (chap) => {
    const s = String(chap ?? '').trim().replace(',', '.');
    if (!s) return NaN;
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : NaN;
  };

  const mergeImportedReading = (existing, incoming) => {
    if (!existing) return incoming;
    if (!incoming) return existing;

    const existingUrl = String(existing.url || '').trim();
    const incomingUrl = String(incoming.url || '').trim();
    const url = (!existingUrl || isCatalogUrl(existingUrl)) && incomingUrl ? incomingUrl : existingUrl;

    const existingChap = String(existing.chapter || '').trim();
    const incomingChap = String(incoming.chapter || '').trim();
    let chapter = existingChap;
    if (!existingChap && incomingChap) {
      chapter = incomingChap;
    } else if (incomingChap) {
      const exNum = parseChapNum(existingChap);
      const inNum = parseChapNum(incomingChap);
      if (Number.isFinite(inNum) && (!Number.isFinite(exNum) || inNum > exNum)) {
        chapter = incomingChap;
      }
    }

    const existingType = existing.type || 'Mangá';
    const type = (!existing.type || existingType === 'Mangá') && incoming.type && incoming.type !== 'Mangá'
      ? incoming.type
      : existingType;

    const histMap = new Map();
    for (const h of Array.isArray(existing.history) ? existing.history : []) {
      if (h?.chapter) histMap.set(String(h.chapter), h);
    }
    for (const h of Array.isArray(incoming.history) ? incoming.history : []) {
      if (h?.chapter && !histMap.has(String(h.chapter))) histMap.set(String(h.chapter), h);
    }
    const history = Array.from(histMap.values())
      .sort((a, b) => (b.readAt || 0) - (a.readAt || 0))
      .slice(0, MAX_HISTORY);

    const existingRating = Number(existing.rating) || 0;
    const incomingRating = Number(incoming.rating) || 0;
    const existingSiteRating = Number(existing.siteRating) || 0;
    const incomingSiteRating = Number(incoming.siteRating) || 0;

    return {
      ...existing,
      url,
      chapter,
      type,
      status: existing.status || incoming.status || 'Lendo',
      siteStatus: existing.siteStatus || incoming.siteStatus || '',
      publisher: existing.publisher || incoming.publisher || '',
      author: existing.author || incoming.author || '',
      genres: existing.genres || incoming.genres || '',
      coverUrl: existing.coverUrl || incoming.coverUrl || '',
      notes: existing.notes || incoming.notes || '',
      rating: existingRating > 0 ? existingRating : incomingRating,
      siteRating: existingSiteRating > 0 ? existingSiteRating : incomingSiteRating,
      altTitles: mergeAltTitles(existing.altTitles, incoming.altTitles),
      relations: mergeRelations(existing.relations, incoming.relations),
      history,
      updatedAt: Date.now()
    };
  };

  const normalizeSiteStatus = (raw) => {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    if (/^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?|not_yet_released)$/i.test(clean)) return '';
    const norm = clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (/\b(?:ongoing|on[- ]?going|releasing|publishing|current|em andamento|em lancamento|publicando|ativo)\b/.test(norm)) {
      return 'On Going';
    }
    if (/\b(?:hiatus|em hiato|on hiatus)\b/.test(norm)) {
      return 'Hiatus';
    }
    if (/\b(?:completed?|finished|finalizado|finalizada|concluido|concluida|completo|completa)\b/.test(norm)) {
      return 'Completa';
    }
    if (/\b(?:dropped|abandonado|abandonada)\b/.test(norm)) {
      return 'Dropped';
    }
    if (/\b(?:stalled|parado|parada|pausado|pausada)\b/.test(norm)) {
      return 'Parada';
    }
    if (/\b(?:axed)\b/i.test(norm)) {
      return 'Axed';
    }
    if (/\b(?:cancell?ed|discontinued|cancelado|cancelada)\b/.test(norm)) {
      return 'Cancelada';
    }
    return clean.length <= 32 ? clean : '';
  };

  const getWorkStatusCategory = (siteStatus) => {
    const normalized = normalizeSiteStatus(siteStatus) || String(siteStatus || '').trim();
    if (!normalized) return '';
    const norm = normalized
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (/\b(?:axed)\b/.test(norm)) return 'axed';
    if (/\b(?:hiatus|parada|parado|stalled|pausad[oa])\b/.test(norm)) return 'hiatus';
    if (/\b(?:on[- ]?going|releasing|publishing|current|em andamento|em lancamento|publicando|ativo)\b/.test(norm)) {
      return 'ongoing';
    }
    if (/\b(?:complet[oa]|completed?|finished|finalizad[oa]|concluid[oa])\b/.test(norm)) return 'completed';
    if (/\b(?:dropped|abandonad[oa]|cancelad[oa]|cancell?ed|discontinued)\b/.test(norm)) return 'dropped';
    return '';
  };

  const fetchAniListMetadata = async (cleanTitle) => {
    try {
      const query = `
        query ($search: String) {
          Media(search: $search, type: MANGA) {
            siteUrl
            format
            status
            chapters
            averageScore
            meanScore
            countryOfOrigin
            genres
            synonyms
            title { english romaji native }
            coverImage { large medium }
            staff(perPage: 3, sort: RELEVANCE) {
              edges {
                role
                node {
                  name { full }
                }
              }
            }
            relations {
              edges {
                relationType
                node {
                  id
                  type
                  siteUrl
                  title { english romaji native }
                }
              }
            }
          }
        }
      `;
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { search: cleanTitle } })
      });
      if (!res.ok) return null;
      const json = await res.json();
      const m = json?.data?.Media;
      if (!m) return null;
      const rawScore = Number(m.averageScore) || Number(m.meanScore) || 0;
      const siteRating = rawScore > 0 ? clampSiteRating(rawScore / 10) : 0;
      const rawAltTitles = [
        m.title?.english ? { title: m.title.english, source: 'anilist', lang: 'en' } : null,
        m.title?.romaji ? { title: m.title.romaji, source: 'anilist' } : null,
        m.title?.native ? { title: m.title.native, source: 'anilist' } : null,
        ...(Array.isArray(m.synonyms) ? m.synonyms.map((s) => ({ title: s, source: 'anilist' })) : [])
      ].filter(Boolean);
      const rawRelations = (Array.isArray(m.relations?.edges) ? m.relations.edges : [])
        .filter((edge) => {
          const rt = String(edge?.relationType || '').toUpperCase();
          const nt = String(edge?.node?.type || 'MANGA').toUpperCase();
          return (rt === 'SEQUEL' || rt === 'PREQUEL') && nt === 'MANGA';
        })
        .map((edge) => {
          const n = edge.node || {};
          const relTitle = n.title?.english || n.title?.romaji || n.title?.native || '';
          return relTitle
            ? {
                relation_type: edge.relationType.toLowerCase(),
                title: relTitle,
                source: 'anilist',
                external_id: n.id ? String(n.id) : '',
                url: n.siteUrl || ''
              }
            : null;
        })
        .filter(Boolean);
      return {
        title: m.title?.english || m.title?.romaji || m.title?.native || cleanTitle,
        type: mapAniListType(m),
        author: extractAniListAuthor(m),
        genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
        coverUrl: m.coverImage?.large || m.coverImage?.medium || '',
        publisher: 'AniList',
        sourceUrl: m.siteUrl || '',
        siteStatus: normalizeSiteStatus(m.status),
        siteRating,
        latestChapter: m.chapters ? String(m.chapters) : '',
        altTitles: normalizeAltTitles(rawAltTitles, 'anilist'),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const mapMangaDexType = (origLang) => {
    if (origLang === 'ko') return 'Manhwa';
    if (origLang === 'zh' || origLang === 'zh-hk') return 'Manhua';
    return 'Mangá';
  };

  const fetchMangaDexMetadata = async (cleanTitle) => {
    try {
      const url = `https://api.mangadex.org/manga?title=${encodeURIComponent(cleanTitle)}&limit=3&includes[]=author&includes[]=artist&includes[]=cover_art&includes[]=manga`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json?.data) ? json.data : [];
      if (!list.length) return null;

      const targetNorm = normForDup(cleanTitle);
      const best =
        list.find((item) => {
          if (!targetNorm) return false;
          const titleVals = Object.values(item?.attributes?.title || {});
          const altVals = (Array.isArray(item?.attributes?.altTitles) ? item.attributes.altTitles : [])
            .flatMap((a) => Object.values(a || {}));
          return [...titleVals, ...altVals].some((t) => normForDup(t) === targetNorm);
        }) || list[0];

      const attrs = best.attributes || {};
      const titleObj = attrs.title || {};
      const resolvedTitle = titleObj.en || titleObj['pt-br'] || Object.values(titleObj)[0] || cleanTitle;
      const rels = Array.isArray(best.relationships) ? best.relationships : [];
      const authorRel = rels.find((r) => (r.type === 'author' || r.type === 'artist') && r.attributes?.name);
      const coverRel = rels.find((r) => r.type === 'cover_art' && r.attributes?.fileName);
      const tags = Array.isArray(attrs.tags) ? attrs.tags : [];
      const genres = tags
        .filter((t) => t?.attributes?.group === 'genre' || t?.attributes?.group === 'theme')
        .map((t) => t?.attributes?.name?.en)
        .filter(Boolean)
        .slice(0, 6)
        .join(', ');

      const rawAltTitles = [];
      for (const [lang, t] of Object.entries(titleObj)) {
        if (t) rawAltTitles.push({ title: t, source: 'mangadex', lang });
      }
      if (Array.isArray(attrs.altTitles)) {
        for (const altObj of attrs.altTitles) {
          if (!altObj || typeof altObj !== 'object') continue;
          for (const [lang, t] of Object.entries(altObj)) {
            if (t) rawAltTitles.push({ title: t, source: 'mangadex', lang });
          }
        }
      }

      const rawRelations = [];
      const missingRelManga = [];
      for (const r of rels) {
        if (r?.type === 'manga' && (r.related === 'sequel' || r.related === 'prequel')) {
          const rTitleObj = r.attributes?.title || {};
          const rTitle = rTitleObj.en || rTitleObj['pt-br'] || Object.values(rTitleObj)[0] || '';
          if (rTitle) {
            rawRelations.push({
              relation_type: r.related,
              title: rTitle,
              source: 'mangadex',
              external_id: r.id || '',
              url: r.id ? `https://mangadex.org/title/${r.id}` : ''
            });
          } else if (r.id) {
            missingRelManga.push({ id: r.id, related: r.related });
          }
        }
      }
      if (missingRelManga.length > 0) {
        try {
          const idsQs = missingRelManga
            .slice(0, 6)
            .map((m) => `ids[]=${encodeURIComponent(m.id)}`)
            .join('&');
          const relRes = await fetch(`https://api.mangadex.org/manga?${idsQs}`, {
            headers: { Accept: 'application/json' }
          });
          if (relRes.ok) {
            const relJson = await relRes.json();
            const relData = Array.isArray(relJson?.data) ? relJson.data : [];
            const byId = new Map(relData.map((m) => [m.id, m]));
            for (const mRef of missingRelManga) {
              const mObj = byId.get(mRef.id);
              const tObj = mObj?.attributes?.title || {};
              const rTitle = tObj.en || tObj['pt-br'] || Object.values(tObj)[0] || '';
              if (rTitle) {
                rawRelations.push({
                  relation_type: mRef.related,
                  title: rTitle,
                  source: 'mangadex',
                  external_id: mRef.id,
                  url: `https://mangadex.org/title/${mRef.id}`
                });
              }
            }
          }
        } catch {
          // Ignore relation lookup errors
        }
      }

      return {
        title: resolvedTitle,
        type: mapMangaDexType(attrs.originalLanguage),
        author: authorRel?.attributes?.name || '',
        genres,
        coverUrl: coverRel ? `https://uploads.mangadex.org/covers/${best.id}/${coverRel.attributes.fileName}.256.jpg` : '',
        publisher: 'MangaDex',
        sourceUrl: `https://mangadex.org/title/${best.id}`,
        siteStatus: normalizeSiteStatus(attrs.status),
        siteRating: 0,
        latestChapter: attrs.lastChapter ? String(attrs.lastChapter) : '',
        altTitles: normalizeAltTitles(rawAltTitles, 'mangadex'),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const fetchJikanMetadata = async (cleanTitle) => {
    try {
      const url = `https://api.jikan.moe/v4/manga?q=${encodeURIComponent(cleanTitle)}&limit=3`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json?.data) ? json.data : [];
      if (!list.length) return null;

      const targetNorm = normForDup(cleanTitle);
      const best =
        list.find((item) => {
          if (!targetNorm) return false;
          const candidates = [
            item.title,
            item.title_english,
            item.title_japanese,
            ...(item.title_synonyms || []),
            ...(Array.isArray(item.titles) ? item.titles.map((t) => t?.title) : [])
          ].filter(Boolean);
          return candidates.some((t) => normForDup(t) === targetNorm);
        }) || list[0];

      const authors = (best.authors || []).map((a) => a?.name).filter(Boolean);
      const genres = [...(best.genres || []), ...(best.themes || [])]
        .map((g) => g?.name)
        .filter(Boolean)
        .slice(0, 6)
        .join(', ');
      const rawType = String(best.type || '').toLowerCase();
      const mappedType =
        rawType === 'manhwa'
          ? 'Manhwa'
          : rawType === 'manhua'
          ? 'Manhua'
          : rawType === 'novel' || rawType === 'light novel'
          ? 'Novel'
          : 'Mangá';

      const rawAltTitles = [
        best.title_english ? { title: best.title_english, source: 'jikan', lang: 'en' } : null,
        best.title ? { title: best.title, source: 'jikan' } : null,
        best.title_japanese ? { title: best.title_japanese, source: 'jikan', lang: 'ja' } : null,
        ...(Array.isArray(best.title_synonyms)
          ? best.title_synonyms.map((s) => ({ title: s, source: 'jikan' }))
          : []),
        ...(Array.isArray(best.titles)
          ? best.titles.map((t) => (t?.title ? { title: t.title, source: 'jikan' } : null))
          : [])
      ].filter(Boolean);

      const rawRelations = [];
      if (best.mal_id) {
        try {
          const relRes = await fetch(`https://api.jikan.moe/v4/manga/${best.mal_id}/relations`, {
            headers: { Accept: 'application/json' }
          });
          if (relRes.ok) {
            const relJson = await relRes.json();
            const relGroups = Array.isArray(relJson?.data) ? relJson.data : [];
            for (const grp of relGroups) {
              const rt = String(grp?.relation || '').trim().toLowerCase();
              if (rt !== 'sequel' && rt !== 'prequel') continue;
              for (const entry of Array.isArray(grp?.entry) ? grp.entry : []) {
                if (entry?.type && String(entry.type).toLowerCase() !== 'manga') continue;
                const relTitle = String(entry?.name || '').trim();
                if (!relTitle) continue;
                rawRelations.push({
                  relation_type: rt,
                  title: relTitle,
                  source: 'jikan',
                  external_id: entry.mal_id ? String(entry.mal_id) : '',
                  url: entry.url || (entry.mal_id ? `https://myanimelist.net/manga/${entry.mal_id}` : '')
                });
              }
            }
          }
        } catch {
          // Ignore Jikan relations errors
        }
      }

      return {
        title: best.title_english || best.title || cleanTitle,
        type: mappedType,
        author: Array.from(new Set(authors)).slice(0, 3).join(', '),
        genres,
        coverUrl: best.images?.jpg?.large_image_url || best.images?.jpg?.image_url || '',
        publisher: 'MyAnimeList',
        siteStatus: normalizeSiteStatus(best.status),
        siteRating: best.score ? clampSiteRating(best.score) : 0,
        latestChapter: best.chapters ? String(best.chapters) : '',
        sourceUrl: best.url || '',
        altTitles: normalizeAltTitles(rawAltTitles, 'jikan'),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const fetchKitsuMetadata = async (cleanTitle) => {
    try {
      const url = `https://kitsu.io/api/edge/manga?filter[text]=${encodeURIComponent(cleanTitle)}&page[limit]=3&include=mediaRelationships.destination`;
      const res = await fetch(url, { headers: { Accept: 'application/vnd.api+json' } });
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json?.data) ? json.data : [];
      if (!list.length) return null;

      const targetNorm = normForDup(cleanTitle);
      const best =
        list.find((item) => {
          if (!targetNorm) return false;
          const attrs = item?.attributes || {};
          const candidates = [
            attrs.canonicalTitle,
            ...Object.values(attrs.titles || {}),
            ...(attrs.abbreviatedTitles || [])
          ].filter(Boolean);
          return candidates.some((t) => normForDup(t) === targetNorm);
        }) || list[0];

      const attrs = best.attributes || {};
      const subtype = String(attrs.subtype || '').toLowerCase();
      const mappedType =
        subtype === 'manhwa'
          ? 'Manhwa'
          : subtype === 'manhua'
          ? 'Manhua'
          : subtype === 'novel'
          ? 'Novel'
          : 'Mangá';

      const rawAltTitles = [
        attrs.canonicalTitle ? { title: attrs.canonicalTitle, source: 'kitsu' } : null,
        ...Object.entries(attrs.titles || {}).map(([lang, t]) =>
          t ? { title: t, source: 'kitsu', lang } : null
        ),
        ...(Array.isArray(attrs.abbreviatedTitles)
          ? attrs.abbreviatedTitles.map((t) => ({ title: t, source: 'kitsu' }))
          : [])
      ].filter(Boolean);

      const included = Array.isArray(json?.included) ? json.included : [];
      const mediaRelMap = new Map();
      const destMangaMap = new Map();
      for (const inc of included) {
        if (!inc?.id) continue;
        if (inc.type === 'mediaRelationships') mediaRelMap.set(String(inc.id), inc);
        else if (inc.type === 'manga') destMangaMap.set(String(inc.id), inc);
      }
      const rawRelations = [];
      const relRefs = best.relationships?.mediaRelationships?.data || [];
      for (const ref of Array.isArray(relRefs) ? relRefs : []) {
        const relObj = mediaRelMap.get(String(ref?.id || ''));
        if (!relObj) continue;
        const role = String(relObj.attributes?.role || '').trim().toLowerCase();
        if (role !== 'sequel' && role !== 'prequel') continue;
        const destRef = relObj.relationships?.destination?.data;
        if (!destRef || destRef.type !== 'manga') continue;
        const dest = destMangaMap.get(String(destRef.id || ''));
        const dAttrs = dest?.attributes || {};
        const relTitle = dAttrs.canonicalTitle || dAttrs.titles?.en || Object.values(dAttrs.titles || {})[0] || '';
        if (!relTitle) continue;
        rawRelations.push({
          relation_type: role,
          title: relTitle,
          source: 'kitsu',
          external_id: dest?.id ? String(dest.id) : '',
          url: dest?.id ? `https://kitsu.io/manga/${dest.id}` : ''
        });
      }

      return {
        title: attrs.canonicalTitle || attrs.titles?.en || cleanTitle,
        type: mappedType,
        author: '',
        genres: '',
        coverUrl:
          attrs.posterImage?.large ||
          attrs.posterImage?.medium ||
          attrs.posterImage?.original ||
          attrs.posterImage?.small ||
          '',
        publisher: 'Kitsu',
        siteStatus: normalizeSiteStatus(attrs.status),
        siteRating: attrs.averageRating ? clampSiteRating(Number(attrs.averageRating) / 10) : 0,
        latestChapter: attrs.chapterCount ? String(attrs.chapterCount) : '',
        sourceUrl: best.id ? `https://kitsu.io/manga/${best.id}` : '',
        altTitles: normalizeAltTitles(rawAltTitles, 'kitsu'),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const fetchMangaUpdatesMetadata = async (cleanTitle) => {
    try {
      const res = await fetch('https://api.mangaupdates.com/v1/series/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ search: cleanTitle, perpage: 3 })
      });
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json?.results) ? json.results : [];
      if (!list.length) return null;

      const targetNorm = normForDup(cleanTitle);
      const hit =
        list.find((r) => targetNorm && normForDup(r?.record?.title || r?.hit_title || '') === targetNorm) || list[0];
      const rec = hit?.record || {};
      const seriesId = rec.series_id;

      let detail = null;
      if (seriesId) {
        try {
          const dRes = await fetch(`https://api.mangaupdates.com/v1/series/${seriesId}`, {
            headers: { Accept: 'application/json' }
          });
          if (dRes.ok) detail = await dRes.json();
        } catch {
          // Ignore detail fetch errors
        }
      }

      const src = detail || rec;
      const authors = Array.isArray(src.authors) ? src.authors.map((a) => a?.name).filter(Boolean) : [];
      const genres = Array.isArray(src.genres)
        ? src.genres.map((g) => g?.genre).filter(Boolean).slice(0, 8).join(', ')
        : '';
      const rawType = String(src.type || '').toLowerCase();
      const mappedType =
        rawType.includes('manhwa')
          ? 'Manhwa'
          : rawType.includes('manhua')
          ? 'Manhua'
          : rawType.includes('novel')
          ? 'Novel'
          : 'Mangá';

      const rawAltTitles = [
        src.title ? { title: src.title, source: 'mangaupdates' } : null,
        hit?.hit_title ? { title: hit.hit_title, source: 'mangaupdates' } : null,
        ...(Array.isArray(src.associated)
          ? src.associated.map((a) => (a?.title ? { title: a.title, source: 'mangaupdates' } : null))
          : [])
      ].filter(Boolean);

      const rawRelations = [];
      if (Array.isArray(src.related_series)) {
        for (const rel of src.related_series) {
          const rt = String(rel?.relation_type || rel?.relation || '').trim().toLowerCase();
          if (rt !== 'sequel' && rt !== 'prequel') continue;
          const relTitle = String(rel?.related_series_name || rel?.title || rel?.name || '').trim();
          if (!relTitle) continue;
          const relId = rel?.related_series_id ?? rel?.series_id ?? '';
          rawRelations.push({
            relation_type: rt,
            title: relTitle,
            source: 'mangaupdates',
            external_id: relId !== '' && relId !== null ? String(relId) : '',
            url: rel?.url || (relId ? `https://www.mangaupdates.com/series.html?id=${relId}` : '')
          });
        }
      }

      return {
        title: src.title || cleanTitle,
        type: mappedType,
        author: Array.from(new Set(authors)).slice(0, 3).join(', '),
        genres,
        coverUrl: src.image?.url?.original || src.image?.url?.thumb || '',
        publisher: 'MangaUpdates',
        siteStatus: normalizeSiteStatus(src.status),
        siteRating: src.bayesian_rating ? clampSiteRating(src.bayesian_rating) : 0,
        latestChapter: src.latest_chapter ? String(src.latest_chapter) : '',
        sourceUrl: src.url || '',
        altTitles: normalizeAltTitles(rawAltTitles, 'mangaupdates'),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const fetchMetronMetadata = async (cleanTitle) => {
    try {
      if (typeof localStorage === 'undefined') return null;
      const rawCreds = localStorage.getItem('metron_creds');
      if (!rawCreds || !String(rawCreds).trim()) return null;

      let authHeader = '';
      try {
        const parsed = JSON.parse(rawCreds);
        if (parsed && typeof parsed === 'object') {
          const user = String(parsed.username || parsed.user || '').trim();
          const pass = String(parsed.password || parsed.pass || '').trim();
          if (user && pass) {
            authHeader = 'Basic ' + btoa(`${user}:${pass}`);
          } else if (parsed.token) {
            const tok = String(parsed.token).trim();
            if (tok) authHeader = tok.startsWith('Basic ') ? tok : `Basic ${tok}`;
          }
        }
      } catch {
        const trimmed = String(rawCreds).trim();
        if (trimmed.startsWith('Basic ')) {
          authHeader = trimmed;
        } else if (trimmed.includes(':')) {
          authHeader = 'Basic ' + btoa(trimmed);
        }
      }
      if (!authHeader) return null;

      const url = `https://metron.cloud/api/series/?name=${encodeURIComponent(cleanTitle)}`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          Authorization: authHeader
        }
      });
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json?.results) ? json.results : [];
      if (!list.length) return null;

      const targetNorm = normForDup(cleanTitle);
      const best =
        list.find((item) => targetNorm && normForDup(item?.series || item?.name || '') === targetNorm) || list[0];

      let detail = null;
      if (best?.id) {
        try {
          const dRes = await fetch(`https://metron.cloud/api/series/${best.id}/`, {
            headers: {
              Accept: 'application/json',
              Authorization: authHeader
            }
          });
          if (dRes.ok) detail = await dRes.json();
        } catch {
          // Ignore detail fetch errors
        }
      }

      const src = detail || best;
      const resolvedTitle = src?.name || src?.series || cleanTitle;
      const genres = Array.isArray(src?.genres)
        ? src.genres.map((g) => g?.name || g).filter(Boolean).slice(0, 6).join(', ')
        : '';
      const rawAltTitles = [
        resolvedTitle ? { title: resolvedTitle, source: 'metron' } : null,
        src?.sort_name ? { title: src.sort_name, source: 'metron' } : null,
        best?.series ? { title: best.series, source: 'metron' } : null,
        ...(Array.isArray(src?.associated)
          ? src.associated.map((a) => {
              const t = typeof a === 'string' ? a : a?.series || a?.name || a?.title;
              return t ? { title: t, source: 'metron' } : null;
            })
          : [])
      ].filter(Boolean);

      const rawRelations = [];
      if (Array.isArray(src?.relations)) {
        for (const rel of src.relations) {
          const rt = String(rel?.relation_type || rel?.relationType || rel?.type || '').trim().toLowerCase();
          if (rt !== 'sequel' && rt !== 'prequel') continue;
          const relTitle = String(rel?.title || rel?.name || rel?.series || '').trim();
          if (!relTitle) continue;
          rawRelations.push({
            relation_type: rt,
            title: relTitle,
            source: 'metron',
            external_id: rel?.id ? String(rel.id) : '',
            url: rel?.url || (rel?.id ? `https://metron.cloud/series/${rel.id}/` : '')
          });
        }
      }

      return {
        title: resolvedTitle,
        type: 'HQ / Comic',
        author: '',
        genres,
        coverUrl: src?.image || '',
        publisher: src?.publisher?.name || 'Metron',
        siteStatus: '',
        siteRating: 0,
        latestChapter: src?.issue_count ? String(src.issue_count) : '',
        sourceUrl: best?.id ? `https://metron.cloud/series/${best.id}/` : '',
        altTitles: normalizeAltTitles(rawAltTitles, 'metron'),
        relations: normalizeRelations(rawRelations)
      };
    } catch {
      return null;
    }
  };

  const inferAltTitleSource = (publisher) => {
    const p = String(publisher || '').trim().toLowerCase();
    if (p.includes('anilist')) return 'anilist';
    if (p.includes('mangadex')) return 'mangadex';
    if (p.includes('myanimelist') || p.includes('jikan')) return 'jikan';
    if (p.includes('mangaupdates')) return 'mangaupdates';
    if (p.includes('kitsu')) return 'kitsu';
    if (p.includes('metron')) return 'metron';
    return 'site';
  };

  const mergeMetaResult = (base, extra) => {
    if (!base) return extra;
    if (!extra) return base;
    return {
      title: base.title || extra.title || '',
      type: base.type || extra.type || '',
      author: base.author || extra.author || '',
      genres: base.genres || extra.genres || '',
      coverUrl: base.coverUrl || extra.coverUrl || '',
      publisher: base.publisher || extra.publisher || '',
      siteStatus: base.siteStatus || extra.siteStatus || '',
      siteRating: Number(base.siteRating) > 0 ? clampSiteRating(base.siteRating) : clampSiteRating(extra.siteRating),
      latestChapter: base.latestChapter || extra.latestChapter || '',
      sourceUrl: base.sourceUrl || extra.sourceUrl || '',
      altTitles: mergeAltTitles(
        base.altTitles,
        base.title ? [{ title: base.title, source: inferAltTitleSource(base.publisher) }] : [],
        extra.altTitles,
        extra.title ? [{ title: extra.title, source: inferAltTitleSource(extra.publisher) }] : []
      ),
      relations: mergeRelations(base.relations, extra.relations)
    };
  };

  const fetchMetadataByTitle = async (title, currentUrl = '') => {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return null;
    const preferMangaDex = /mangadex\.org/i.test(String(currentUrl || ''));
    const providers = preferMangaDex
      ? [
          fetchMangaDexMetadata,
          fetchAniListMetadata,
          fetchJikanMetadata,
          fetchMangaUpdatesMetadata,
          fetchKitsuMetadata,
          fetchMetronMetadata
        ]
      : [
          fetchAniListMetadata,
          fetchMangaDexMetadata,
          fetchJikanMetadata,
          fetchMangaUpdatesMetadata,
          fetchKitsuMetadata,
          fetchMetronMetadata
        ];

    const settled = await Promise.allSettled(providers.map((fn) => fn(cleanTitle)));
    let combined = null;
    for (const res of settled) {
      if (res.status === 'fulfilled' && res.value) {
        combined = mergeMetaResult(combined, res.value);
      }
    }
    return combined;
  };

  const fetchCoversByTitle = async (title) => {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return [];
    const providers = [
      { source: 'AniList', fn: fetchAniListMetadata },
      { source: 'MangaDex', fn: fetchMangaDexMetadata },
      { source: 'MyAnimeList', fn: fetchJikanMetadata },
      { source: 'Kitsu', fn: fetchKitsuMetadata },
      { source: 'MangaUpdates', fn: fetchMangaUpdatesMetadata },
      { source: 'Metron', fn: fetchMetronMetadata }
    ];
    const settled = await Promise.allSettled(providers.map((p) => p.fn(cleanTitle)));
    const seen = new Set();
    const covers = [];
    settled.forEach((res, idx) => {
      if (res.status !== 'fulfilled' || !res.value?.coverUrl) return;
      const url = String(res.value.coverUrl).trim();
      if (!url || seen.has(url)) return;
      seen.add(url);
      covers.push({
        source: providers[idx].source,
        title: res.value.title || cleanTitle,
        coverUrl: url
      });
    });
    return covers;
  };

  const checkMangaDexChapter = async (reading) => {
    try {
      const urls = [
        reading?.url,
        ...(Array.isArray(reading?.altUrls) ? reading.altUrls.map((a) => a?.url) : [])
      ].filter(Boolean);

      let mangaId = '';
      let chapterId = '';
      for (const u of urls) {
        const titleMatch = String(u).match(/mangadex\.org\/title\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
        if (titleMatch) {
          mangaId = titleMatch[1];
          break;
        }
        const chapMatch = String(u).match(/mangadex\.org\/chapter\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
        if (chapMatch && !chapterId) {
          chapterId = chapMatch[1];
        }
      }

      if (!mangaId && chapterId) {
        const chRes = await fetch(`https://api.mangadex.org/chapter/${chapterId}`, {
          headers: { Accept: 'application/json' }
        });
        if (chRes.ok) {
          const chJson = await chRes.json();
          const rels = Array.isArray(chJson?.data?.relationships) ? chJson.data.relationships : [];
          const mangaRel = rels.find((r) => r.type === 'manga' && r.id);
          if (mangaRel) mangaId = mangaRel.id;
        }
      }

      if (!mangaId) return null;

      const currentNum = parseChapNum(reading?.chapter);
      const minNum = Number.isFinite(currentNum) ? currentNum : 0;

      const fetchFeedPage = async (offset = 0) => {
        const feedUrl = `https://api.mangadex.org/manga/${mangaId}/feed?translatedLanguage[]=pt-br&translatedLanguage[]=en&order[chapter]=asc&limit=100&offset=${offset}`;
        const res = await fetch(feedUrl, { headers: { Accept: 'application/json' } });
        if (!res.ok) return null;
        return res.json();
      };

      const pickNext = (entries) => {
        let next = null;
        let nextNum = Infinity;
        for (const ch of entries) {
          const num = parseChapNum(ch?.attributes?.chapter);
          if (!Number.isFinite(num) || num <= minNum) continue;
          if (
            num < nextNum ||
            (num === nextNum &&
              ch?.attributes?.translatedLanguage === 'pt-br' &&
              next?.attributes?.translatedLanguage !== 'pt-br')
          ) {
            nextNum = num;
            next = ch;
          }
        }
        return next;
      };

      const firstPage = await fetchFeedPage(0);
      if (!firstPage) return null;
      const total = Number(firstPage.total) || 0;
      let candidate = pickNext(Array.isArray(firstPage.data) ? firstPage.data : []);

      if (!candidate && total > 100) {
        let lo = 100;
        let hi = Math.max(100, total - 1);
        for (let step = 0; step < 6 && lo <= hi; step++) {
          const mid = Math.floor((lo + hi) / 200) * 100 || lo;
          const page = await fetchFeedPage(mid);
          if (!page) break;
          const entries = Array.isArray(page.data) ? page.data : [];
          const nums = entries.map((e) => parseChapNum(e?.attributes?.chapter)).filter(Number.isFinite);
          const minOnPage = nums.length ? Math.min(...nums) : Infinity;
          const maxOnPage = nums.length ? Math.max(...nums) : -Infinity;

          const found = pickNext(entries);
          if (found) {
            candidate = found;
            if (minOnPage <= minNum || mid <= 100) break;
            hi = mid - 100;
          } else if (maxOnPage <= minNum) {
            lo = mid + 100;
          } else {
            break;
          }
        }
      }

      if (!candidate) return null;

      return {
        latestChapter: String(candidate.attributes.chapter),
        latestChapterUrl: `https://mangadex.org/chapter/${candidate.id}`
      };
    } catch {
      return null;
    }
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
        const altStr = Array.isArray(it.altTitles)
          ? it.altTitles.map((a) => a?.title).filter(Boolean).join(' | ')
          : '';
        lines.push(
          `- ${fav}[**${it.title}**](${it.url}) — ${chap}${stars}${meta ? ` _(${meta})_` : ''}${altStr ? ` — Títulos alternativos: ${altStr}` : ''}`
        );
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

  const RELEASE_PERIODICITIES = {
    quinzenal: 'Quinzenal',
    mensal: 'Mensal',
    bimonthly: 'Bimestral',
    hiato: 'Hiato',
    sem_periodicidade: 'Sem periodicidade'
  };

  const normalizePeriodicity = (val) => {
    const s = String(val || '').trim().toLowerCase();
    if (!s) return '';
    if (s === 'quinzenal') return 'quinzenal';
    if (s === 'mensal') return 'mensal';
    if (s === 'bimonthly' || s === 'bimestral') return 'bimonthly';
    if (s === 'hiato') return 'hiato';
    if (s === 'sem_periodicidade' || s === 'sem periodicidade' || s === 'irregular') return 'sem_periodicidade';
    return '';
  };

  const parseReleaseSchedule = (raw) => {
    if (raw === null || raw === undefined || raw === '') {
      return { days: [], periodicity: '' };
    }
    if (typeof raw === 'object' && !Array.isArray(raw)) {
      const days = Array.from(
        new Set(
          (Array.isArray(raw.days) ? raw.days : [])
            .map((d) => String(d).trim())
            .filter((d) => /^[0-6]$/.test(d))
        )
      ).sort((a, b) => Number(a) - Number(b));
      return { days, periodicity: normalizePeriodicity(raw.periodicity) };
    }
    const str = String(raw).trim();
    if (!str) return { days: [], periodicity: '' };
    if (str.startsWith('{')) {
      try {
        return parseReleaseSchedule(JSON.parse(str));
      } catch {}
    }
    if (str.includes('|')) {
      const [daysPart, periodPart] = str.split('|');
      const days = Array.from(
        new Set(
          String(daysPart || '')
            .split(/[\s,;]+/)
            .map((d) => d.trim())
            .filter((d) => /^[0-6]$/.test(d))
        )
      ).sort((a, b) => Number(a) - Number(b));
      return { days, periodicity: normalizePeriodicity(periodPart) };
    }
    const directPeriod = normalizePeriodicity(str);
    if (directPeriod) {
      return { days: [], periodicity: directPeriod };
    }
    const days = Array.from(
      new Set(
        str
          .split(/[\s,;]+/)
          .map((d) => d.trim())
          .filter((d) => /^[0-6]$/.test(d))
      )
    ).sort((a, b) => Number(a) - Number(b));
    return { days, periodicity: '' };
  };

  const serializeReleaseSchedule = (days, periodicity = '') => {
    const cleanDays = Array.from(
      new Set(
        (Array.isArray(days) ? days : [])
          .map((d) => String(d).trim())
          .filter((d) => /^[0-6]$/.test(d))
      )
    ).sort((a, b) => Number(a) - Number(b));
    const cleanPeriod = normalizePeriodicity(periodicity);
    if (!cleanDays.length && !cleanPeriod) return '';
    if (!cleanPeriod) return cleanDays.join(',');
    return `${cleanDays.join(',')}|${cleanPeriod}`;
  };

  const formatReleaseSchedule = (raw, { short = false } = {}) => {
    const { days, periodicity } = parseReleaseSchedule(raw);
    const dayLabels = days
      .map((d) => {
        const found = RELEASE_DAYS.find((x) => x.value === d);
        if (!found) return '';
        return short || days.length > 1 ? found.short : found.label;
      })
      .filter(Boolean);
    const periodLabel = periodicity ? RELEASE_PERIODICITIES[periodicity] || '' : '';
    const parts = [];
    if (dayLabels.length) parts.push(dayLabels.join(', '));
    if (periodLabel) parts.push(periodLabel);
    return parts.join(' • ');
  };

  const isReleaseToday = (raw, date = new Date()) => {
    const { days, periodicity } = parseReleaseSchedule(raw);
    if (periodicity === 'hiato') return false;
    const todayStr = String(date.getDay());
    return days.includes(todayStr);
  };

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
    let siteStatus = primary.siteStatus || '';
    let author = primary.author || '';
    let genres = primary.genres || '';
    let coverUrl = primary.coverUrl || '';
    const notesParts = primary.notes ? [primary.notes] : [];
    const altTitleChunks = [primary.altTitles];
    const relationChunks = [primary.relations];
    const primaryTitleKey = String(primary.title || '').trim().toLowerCase();

    for (const o of others) {
      addAlt(o.publisher, o.url);
      for (const a of Array.isArray(o.altUrls) ? o.altUrls : []) {
        addAlt(a.label, a.url);
      }
      altTitleChunks.push(o.altTitles);
      relationChunks.push(o.relations);
      if (o.title && String(o.title).trim().toLowerCase() !== primaryTitleKey) {
        altTitleChunks.push([{ title: String(o.title).trim(), source: 'site' }]);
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
      if (!siteStatus && o.siteStatus) siteStatus = o.siteStatus;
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
        siteStatus,
        altUrls: Array.from(altMap.values()),
        altTitles: mergeAltTitles(...altTitleChunks),
        relations: mergeRelations(...relationChunks),
        history: mergedHistory,
        updatedAt: Date.now()
      },
      removedIds: others.map((o) => o.id)
    };
  };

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

  globalThis.ReadingExtras = {
    RELEASE_DAYS,
    RELEASE_PERIODICITIES,
    parseReleaseSchedule,
    serializeReleaseSchedule,
    formatReleaseSchedule,
    isReleaseToday,
    recordHistory,
    computeStats,
    parseMalXml,
    fetchAniListMangaList,
    mergeImportedReading,
    fetchMetadataByTitle,
    fetchCoversByTitle,
    normalizeSiteStatus,
    getWorkStatusCategory,
    normalizeAltTitles,
    mergeAltTitles,
    normalizeRelations,
    mergeRelations,
    normalizeSearchText,
    checkMangaDexChapter,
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
