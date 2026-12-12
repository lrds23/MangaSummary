(() => {
  const X = (globalThis.__CT_PwaExtras = globalThis.__CT_PwaExtras || {});
  const { normForDup, normalizeAltTitles, normalizeRelations, normalizeSiteStatus, clampSiteRating } = X;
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
        siteStatus: normalizeSiteStatus(src.status) || (src.completed === true ? 'Completa' : ''),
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
        siteStatus: normalizeSiteStatus(src?.status),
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

  Object.assign(X, { fetchKitsuMetadata, fetchMangaUpdatesMetadata, fetchMetronMetadata });
})();
