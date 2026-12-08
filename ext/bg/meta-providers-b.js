const fetchJikanMetadata = async (title) => {
  const result = {
    title: '',
    type: '',
    author: '',
    genres: '',
    coverUrl: '',
    siteStatus: '',
    siteRating: 0,
    latestChapter: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const res = await fetchWithTimeout(
      `https://api.jikan.moe/v4/manga?q=${encodeURIComponent(title)}&limit=3`,
      { headers: { Accept: 'application/json' } },
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    if (!list.length) return result;

    const normTitle = (s) =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
    const targetNorm = normTitle(title);
    const best =
      list.find((item) =>
        [item.title, item.title_english, ...(item.title_synonyms || [])]
          .filter(Boolean)
          .some((t) => normTitle(t) === targetNorm)
      ) || list[0];

    result.title = best.title_english || best.title || '';
    const rawAlts = [
      best.title ? { title: best.title, source: 'jikan' } : null,
      best.title_english ? { title: best.title_english, source: 'jikan', lang: 'en' } : null,
      best.title_japanese ? { title: best.title_japanese, source: 'jikan', lang: 'ja' } : null,
      ...(Array.isArray(best.title_synonyms)
        ? best.title_synonyms.map((s) => ({ title: s, source: 'jikan' }))
        : []),
      ...(Array.isArray(best.titles)
        ? best.titles.map((tObj) => {
            if (!tObj?.title) return null;
            const tType = String(tObj.type || '').toLowerCase();
            const lang = tType === 'english' ? 'en' : tType === 'japanese' ? 'ja' : '';
            return lang ? { title: tObj.title, source: 'jikan', lang } : { title: tObj.title, source: 'jikan' };
          })
        : [])
    ];
    result.altTitles = normAltTitles(rawAlts);

    const authors = (best.authors || []).map((a) => a?.name).filter(Boolean);
    if (authors.length) result.author = Array.from(new Set(authors)).slice(0, 3).join(', ');
    const genres = [...(best.genres || []), ...(best.themes || [])]
      .map((g) => g?.name)
      .filter(Boolean)
      .slice(0, 8);
    if (genres.length) result.genres = genres.join(', ');
    result.coverUrl = best.images?.jpg?.large_image_url || best.images?.jpg?.image_url || '';
    const rawType = String(best.type || '').toLowerCase();
    if (rawType === 'manhwa') result.type = 'Manhwa';
    else if (rawType === 'manhua') result.type = 'Manhua';
    else if (rawType === 'novel' || rawType === 'light novel') result.type = 'Novel';
    else if (rawType === 'manga') result.type = 'Mangá';
    if (best.status) {
      const normStatus = normalizeSiteStatus(best.status);
      if (normStatus) result.siteStatus = normStatus;
    }
    if (best.chapters && Number.isFinite(Number(best.chapters)) && Number(best.chapters) > 0) {
      result.latestChapter = String(best.chapters);
    }
    if (best.score && Number.isFinite(Number(best.score))) {
      result.siteRating = Number(Number(best.score).toFixed(1));
    }
    if (best?.mal_id) {
      try {
        const relRes = await fetchWithTimeout(
          `https://api.jikan.moe/v4/manga/${best.mal_id}/relations`,
          { headers: { Accept: 'application/json' } },
          4000
        );
        if (relRes.ok) {
          const relJson = await relRes.json();
          const rawRelations = [];
          for (const rel of relJson?.data || []) {
            if (!/^(?:sequel|prequel)$/i.test(String(rel?.relation || '').trim())) continue;
            const relType = String(rel.relation).trim().toLowerCase();
            for (const e of Array.isArray(rel?.entry) ? rel.entry : []) {
              if (!e?.name) continue;
              rawRelations.push({
                relation_type: relType,
                title: e.name || '',
                source: 'jikan',
                external_id: e.mal_id ? String(e.mal_id) : '',
                url: e.url || ''
              });
            }
          }
          result.relations = normRelations(rawRelations);
        }
      } catch {
        // Ignore non-fatal relations fetch errors
      }
    }
  } catch {
    // Ignore Jikan / MyAnimeList API errors
  }
  return result;
};

const fetchMangaUpdatesMetadata = async (title) => {
  const result = {
    title: '',
    type: '',
    author: '',
    genres: '',
    coverUrl: '',
    siteStatus: '',
    siteRating: 0,
    latestChapter: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const res = await fetchWithTimeout(
      'https://api.mangaupdates.com/v1/series/search',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ search: title, perpage: 3 })
      },
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const list = Array.isArray(json?.results) ? json.results : [];
    if (!list.length) return result;
    const rec = list[0]?.record || {};
    let src = rec;
    if (rec.series_id) {
      try {
        const dRes = await fetchWithTimeout(
          `https://api.mangaupdates.com/v1/series/${rec.series_id}`,
          { headers: { Accept: 'application/json' } },
          5000
        );
        if (dRes.ok) src = await dRes.json();
      } catch {
        // Ignore detail fetch errors
      }
    }
    result.title = src.title || '';
    const rawAlts = [
      src.title ? { title: src.title, source: 'mangaupdates' } : null,
      ...(Array.isArray(src.associated)
        ? src.associated.map((a) => (a?.title ? { title: a.title, source: 'mangaupdates' } : null))
        : [])
    ];
    result.altTitles = normAltTitles(rawAlts);

    const authors = Array.isArray(src.authors) ? src.authors.map((a) => a?.name).filter(Boolean) : [];
    if (authors.length) result.author = Array.from(new Set(authors)).slice(0, 3).join(', ');
    const genres = Array.isArray(src.genres)
      ? src.genres.map((g) => g?.genre).filter(Boolean).slice(0, 8)
      : [];
    if (genres.length) result.genres = genres.join(', ');
    result.coverUrl = src.image?.url?.original || src.image?.url?.thumb || '';
    const rawType = String(src.type || '').toLowerCase();
    if (rawType.includes('manhwa')) result.type = 'Manhwa';
    else if (rawType.includes('manhua')) result.type = 'Manhua';
    else if (rawType.includes('novel')) result.type = 'Novel';
    if (src.status) {
      const normStatus = normalizeSiteStatus(src.status);
      if (normStatus) result.siteStatus = normStatus;
    }
    if (src.latest_chapter && Number.isFinite(Number(src.latest_chapter)) && Number(src.latest_chapter) > 0) {
      result.latestChapter = String(src.latest_chapter);
    }
    if (src.bayesian_rating && Number.isFinite(Number(src.bayesian_rating))) {
      result.siteRating = Number(Number(src.bayesian_rating).toFixed(1));
    }
    const rawRelations = [];
    for (const r of Array.isArray(src.related_series) ? src.related_series : []) {
      if (!r || typeof r !== 'object') continue;
      if (!/^(?:sequel|prequel)$/i.test(String(r.relation_type || '').trim())) continue;
      if (!r.related_series_name) continue;
      const extId = r.related_series_id ? String(r.related_series_id) : '';
      rawRelations.push({
        relation_type: String(r.relation_type).trim().toLowerCase(),
        title: r.related_series_name,
        source: 'mangaupdates',
        external_id: extId,
        url: r.related_series_url || (extId ? `https://www.mangaupdates.com/series/${extId}` : '')
      });
    }
    result.relations = normRelations(rawRelations);
  } catch {
    // Ignore MangaUpdates API errors
  }
  return result;
};

const fetchKitsuMetadata = async (title) => {
  const result = {
    title: '',
    type: '',
    coverUrl: '',
    siteStatus: '',
    siteRating: 0,
    latestChapter: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const res = await fetchWithTimeout(
      `https://kitsu.io/api/edge/manga?filter[text]=${encodeURIComponent(title)}&page[limit]=3&include=mediaRelationships.destination`,
      { headers: { Accept: 'application/vnd.api+json' } },
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const best = json?.data?.[0];
    const attrs = best?.attributes;
    if (!attrs) return result;
    result.title = attrs.canonicalTitle || attrs.titles?.en || '';
    const rawAlts = [
      attrs.canonicalTitle ? { title: attrs.canonicalTitle, source: 'kitsu' } : null,
      ...Object.entries(attrs.titles || {}).map(([langKey, val]) =>
        val ? { title: val, source: 'kitsu', lang: langKey } : null
      ),
      ...(Array.isArray(attrs.abbreviatedTitles)
        ? attrs.abbreviatedTitles.map((t) => ({ title: t, source: 'kitsu' }))
        : [])
    ];
    result.altTitles = normAltTitles(rawAlts);
    result.coverUrl =
      attrs.posterImage?.large ||
      attrs.posterImage?.medium ||
      attrs.posterImage?.original ||
      '';
    const subtype = String(attrs.subtype || '').toLowerCase();
    if (subtype === 'manhwa') result.type = 'Manhwa';
    else if (subtype === 'manhua') result.type = 'Manhua';
    else if (subtype === 'novel') result.type = 'Novel';
    if (attrs.status) {
      const normStatus = normalizeSiteStatus(attrs.status);
      if (normStatus) result.siteStatus = normStatus;
    }
    if (attrs.chapterCount && Number.isFinite(Number(attrs.chapterCount)) && Number(attrs.chapterCount) > 0) {
      result.latestChapter = String(attrs.chapterCount);
    }
    if (attrs.averageRating && Number.isFinite(Number(attrs.averageRating))) {
      result.siteRating = Number((Number(attrs.averageRating) / 10).toFixed(1));
    }
    const includedMap = new Map();
    for (const inc of Array.isArray(json?.included) ? json.included : []) {
      if (inc?.type && inc?.id) {
        includedMap.set(`${inc.type}:${inc.id}`, inc);
      }
    }
    const rawRelations = [];
    const mediaRelRefs = best?.relationships?.mediaRelationships?.data;
    for (const relRef of Array.isArray(mediaRelRefs) ? mediaRelRefs : []) {
      const relItem = includedMap.get(`${relRef?.type}:${relRef?.id}`);
      const role = String(relItem?.attributes?.role || '').trim().toLowerCase();
      if (role !== 'sequel' && role !== 'prequel') continue;
      const destRef = relItem?.relationships?.destination?.data;
      if (!destRef?.id || (destRef.type && destRef.type !== 'manga')) continue;
      const dest = includedMap.get(`${destRef.type || 'manga'}:${destRef.id}`);
      const destAttrs = dest?.attributes || {};
      const relTitle =
        destAttrs.canonicalTitle ||
        destAttrs.titles?.en ||
        destAttrs.titles?.en_jp ||
        Object.values(destAttrs.titles || {})[0] ||
        '';
      if (!relTitle) continue;
      rawRelations.push({
        relation_type: role,
        title: relTitle,
        source: 'kitsu',
        external_id: String(dest.id),
        url: dest.id ? `https://kitsu.io/manga/${dest.id}` : ''
      });
    }
    result.relations = normRelations(rawRelations);
  } catch {
    // Ignore Kitsu API errors
  }
  return result;
};

const fetchMetronMetadata = async (title) => {
  const result = {
    title: '',
    type: '',
    genres: '',
    coverUrl: '',
    publisher: '',
    latestChapter: '',
    altTitles: [],
    relations: []
  };
  if (!title) return result;
  try {
    const stored = await chrome.storage.local.get('metron_creds');
    const creds = stored?.metron_creds;
    if (!creds || typeof creds !== 'object') return result;
    const username = String(creds.username || creds.user || '').trim();
    const password = String(creds.password || creds.pass || '').trim();
    if (!username || !password) return result;

    const authHeader = 'Basic ' + btoa(`${username}:${password}`);
    const res = await fetchWithTimeout(
      `https://metron.cloud/api/series/?name=${encodeURIComponent(title)}`,
      { headers: { Accept: 'application/json', Authorization: authHeader } },
      6000
    );
    if (!res.ok) return result;
    const json = await res.json();
    const list = Array.isArray(json?.results) ? json.results : [];
    if (!list.length) return result;
    const best = list[0];
    let src = best;
    if (best?.id) {
      try {
        const dRes = await fetchWithTimeout(
          `https://metron.cloud/api/series/${best.id}/`,
          { headers: { Accept: 'application/json', Authorization: authHeader } },
          5000
        );
        if (dRes.ok) src = await dRes.json();
      } catch {
        // Ignore detail fetch errors
      }
    }
    result.title = src.name || '';
    result.type = 'HQ / Comic';
    result.publisher = src.publisher?.name || 'Metron';
    result.coverUrl = src.image || '';
    if (Array.isArray(src.genres) && src.genres.length) {
      result.genres = src.genres.map((g) => g?.name).filter(Boolean).slice(0, 8).join(', ');
    }
    if (src.issue_count && Number.isFinite(Number(src.issue_count)) && Number(src.issue_count) > 0) {
      result.latestChapter = String(src.issue_count);
    }
    result.altTitles = normAltTitles([
      src.name ? { title: src.name, source: 'metron' } : null,
      src.sort_name ? { title: src.sort_name, source: 'metron' } : null
    ]);
    const rawRelations = [];
    for (const arr of [src.associated, src.relations]) {
      if (!Array.isArray(arr)) continue;
      for (const r of arr) {
        if (!r || typeof r !== 'object') continue;
        const relType = String(r.relation_type || r.relation || r.type || '').trim().toLowerCase();
        if (relType !== 'sequel' && relType !== 'prequel') continue;
        const relTitle = String(r.title || r.name || r.series?.name || '').trim();
        if (!relTitle) continue;
        const extId = r.id || r.series?.id || '';
        rawRelations.push({
          relation_type: relType,
          title: relTitle,
          source: 'metron',
          external_id: extId ? String(extId) : '',
          url: r.url || (extId ? `https://metron.cloud/series/${extId}/` : '')
        });
      }
    }
    result.relations = normRelations(rawRelations);
  } catch {
    // Ignore Metron API errors
  }
  return result;
};

