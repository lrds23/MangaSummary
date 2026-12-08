(() => {
  const X = (globalThis.__CT_Extras = globalThis.__CT_Extras || {});
  const { MAX_HISTORY, normalizeAltTitles, mergeRelations, mergeAltTitles } = X;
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
        const altTitles = normalizeAltTitles([
          m.title?.english ? { title: m.title.english, source: 'anilist', lang: 'en' } : null,
          m.title?.romaji ? { title: m.title.romaji, source: 'anilist', lang: 'ja-ro' } : null,
          m.title?.native ? { title: m.title.native, source: 'anilist', lang: 'orig' } : null
        ]);
        items.push({
          title,
          altTitles,
          chapter: chap,
          type: mapAniListType(m),
          status: mapAniListStatus(list.status),
          publisher: 'AniList',
          url: m.siteUrl || 'https://anilist.co',
          author: extractAniListAuthor(m),
          genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
          coverUrl: m.coverImage?.large || m.coverImage?.medium || '',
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

  const normalizeSiteStatus = (raw) => {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    if (/^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?|not_yet_released)$/i.test(clean)) return '';
    const norm = clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (/\b(?:ongoing|on[- ]?going|releasing|publishing|em andamento|em lancamento|publicando)\b/.test(norm)) {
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
    if (/\b(?:axed)\b/.test(norm)) {
      return 'Axed';
    }
    if (/\b(?:cancell?ed|cancelado|cancelada)\b/.test(norm)) {
      return 'Cancelada';
    }
    return clean.length <= 32 ? clean : '';
  };

  const getWorkStatusCategory = (siteStatus) => {
    const norm = String(siteStatus || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!norm) return '';
    if (/\b(?:hiatus|hiato|on hiatus|em hiato|parada|stalled|pausado|pausada)\b/.test(norm)) {
      return 'hiatus';
    }
    if (/\b(?:ongoing|on[- ]?going|releasing|publishing|em andamento|em lancamento|publicando|ativo)\b/.test(norm)) {
      return 'ongoing';
    }
    if (/\b(?:completed?|complete|completa|completo|finished|finalizado|finalizada|concluido|concluida)\b/.test(norm)) {
      return 'completed';
    }
    if (/\b(?:dropped|dropado|abandonado|abandonada)\b/.test(norm)) {
      return 'dropped';
    }
    if (/\b(?:axed|cancell?ed|cancelado|cancelada)\b/.test(norm)) {
      return 'axed';
    }
    return '';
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
      altTitles: mergeAltTitles(
        existing.altTitles,
        incoming.altTitles,
        incoming.title &&
          String(incoming.title).trim().toLowerCase() !== String(existing.title || '').trim().toLowerCase()
          ? [{ title: String(incoming.title).trim(), source: 'site' }]
          : []
      ),
      relations: mergeRelations(existing.relations, incoming.relations),
      history,
      updatedAt: Date.now()
    };
  };

  Object.assign(X, {
    mapAniListType, extractAniListAuthor, parseChapNum, normalizeSiteStatus,
    getWorkStatusCategory, parseMalXml, fetchAniListMangaList, mergeImportedReading
  });
})();
