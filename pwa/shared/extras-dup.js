(() => {
  const X = (globalThis.__CT_PwaExtras = globalThis.__CT_PwaExtras || {});
  const { MAX_HISTORY, DAY_MS, normForDup, mergeAltTitles, mergeRelations } = X;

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

  Object.assign(X, {
    findDuplicateGroups, mergeDuplicateGroup, getDaysSinceUpdate, isStalledReading,
    incrementChapterString, getRelatedReadings, linkRelatedReadings, unlinkRelatedReadings
  });
})();
