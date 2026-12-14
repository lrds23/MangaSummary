(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.merge = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const parseChapterNum = (val) => {
    const n = parseFloat(String(val || '').replace(',', '.'));
    return Number.isFinite(n) ? n : NaN;
  };

  const normalizeAltTitles = (raw) => {
    if (!Array.isArray(raw)) return [];
    const seen = new Map();
    for (const entry of raw) {
      const obj = typeof entry === 'string' ? { title: entry, source: 'manual' } : entry;
      const title = String(obj?.title || '').trim();
      if (!title) continue;
      const key = title.toLowerCase();
      const source = String(obj?.source || 'manual').trim() || 'manual';
      const lang = obj?.lang ? String(obj.lang).trim() : '';
      if (!seen.has(key)) {
        const clean = { title, source };
        if (lang) clean.lang = lang;
        seen.set(key, clean);
      } else if (lang && !seen.get(key).lang) {
        seen.get(key).lang = lang;
      }
    }
    return Array.from(seen.values());
  };

  const mergeAltTitles = (...lists) => {
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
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

  const effectiveTimestamp = (item) => {
    if (!item || typeof item !== 'object') return 0;
    const u = Number(item.updatedAt) || 0;
    const d = Number(item.deletedAt) || 0;
    return Math.max(u, d);
  };

  const mergeReadingFields = (winnerItem, otherItem) => {
    if (!otherItem) return { ...winnerItem };
    if (Number(winnerItem.deletedAt) > 0) {
      return {
        ...winnerItem,
        deletedAt: Math.max(Number(winnerItem.deletedAt) || 0, Number(otherItem.deletedAt) || 0)
      };
    }

    const winnerLatest = winnerItem.latestChapter || '';
    const otherLatest = otherItem.latestChapter || '';
    let latestChapter = winnerLatest;
    let latestChapterUrl = winnerItem.latestChapterUrl || '';

    if (!latestChapter && otherLatest) {
      latestChapter = otherLatest;
      latestChapterUrl = otherItem.latestChapterUrl || '';
    } else if (winnerLatest && otherLatest) {
      const winnerNum = parseChapterNum(winnerLatest);
      const otherNum = parseChapterNum(otherLatest);
      if (!Number.isNaN(otherNum) && (Number.isNaN(winnerNum) || otherNum > winnerNum)) {
        latestChapter = otherLatest;
        latestChapterUrl = otherItem.latestChapterUrl || '';
      }
    }

    const pickMarinateVal = (key, fallback = 0) =>
      winnerItem[key] !== undefined ? Number(winnerItem[key]) || 0 : Number(otherItem[key]) || fallback;
    const notificationsEnabled =
      winnerItem.notificationsEnabled !== undefined
        ? winnerItem.notificationsEnabled !== false
        : otherItem.notificationsEnabled !== undefined
          ? otherItem.notificationsEnabled !== false
          : true;

    const marinateDays = Math.max(0, pickMarinateVal('marinateDays'));
    const marinateUntil = Math.max(0, pickMarinateVal('marinateUntil'));
    const marinateMinChapters = Math.max(0, pickMarinateVal('marinateMinChapters'));
    const hasCustomMarinate =
      winnerItem.hasCustomMarinate !== undefined
        ? Boolean(winnerItem.hasCustomMarinate)
        : otherItem.hasCustomMarinate !== undefined
          ? Boolean(otherItem.hasCustomMarinate)
          : notificationsEnabled === false || marinateDays > 0 || marinateUntil > 0 || marinateMinChapters > 0;

    const merged = {
      ...winnerItem,
      siteStatus: winnerItem.siteStatus || otherItem.siteStatus || '',
      siteRating: Number(winnerItem.siteRating) || Number(otherItem.siteRating) || 0,
      latestChapter,
      latestChapterUrl,
      notificationsEnabled,
      marinateDays,
      marinateUntil,
      marinateMinChapters,
      hasCustomMarinate,
      altTitles: mergeAltTitles(winnerItem.altTitles, otherItem.altTitles),
      relations: mergeRelations(winnerItem.relations, otherItem.relations)
    };
    if (merged.status === 'Completo') {
      const prev = winnerItem.previousStatus || otherItem.previousStatus;
      if (prev && prev !== 'Completo') merged.previousStatus = prev;
    } else if ('previousStatus' in merged) {
      delete merged.previousStatus;
    }
    return merged;
  };

  const deepEqualJson = (a, b) => {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  };

  const mergeByIdList = (localList, remoteList, options = {}) => {
    const { mode = 'sync', isReadings = false } = options;
    const localMap = new Map();
    const remoteMap = new Map();

    for (const item of Array.isArray(localList) ? localList : []) {
      if (item && item.id) localMap.set(String(item.id), item);
    }
    for (const item of Array.isArray(remoteList) ? remoteList : []) {
      if (item && item.id) remoteMap.set(String(item.id), item);
    }

    const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);
    const merged = [];
    let remoteNeedsWrite = false;
    let localChanged = false;

    for (const id of allIds) {
      const localItem = localMap.get(id);
      const remoteItem = remoteMap.get(id);

      if (localItem && !remoteItem) {
        merged.push(localItem);
        remoteNeedsWrite = true;
        continue;
      }
      if (!localItem && remoteItem) {
        merged.push(remoteItem);
        localChanged = true;
        continue;
      }

      // Both exist
      let winner;
      let other;
      if (mode === 'push') {
        winner = localItem;
        other = remoteItem;
      } else if (mode === 'pull') {
        winner = remoteItem;
        other = localItem;
      } else {
        const localTs = effectiveTimestamp(localItem);
        const remoteTs = effectiveTimestamp(remoteItem);
        const localDel = Number(localItem.deletedAt) || 0;
        const remoteDel = Number(remoteItem.deletedAt) || 0;
        if (localDel > 0 && localDel >= remoteTs) {
          winner = localItem;
          other = remoteItem;
        } else if (remoteDel > 0 && remoteDel >= localTs) {
          winner = remoteItem;
          other = localItem;
        } else if (localTs >= remoteTs) {
          winner = localItem;
          other = remoteItem;
        } else {
          winner = remoteItem;
          other = localItem;
        }
      }

      const finalItem = isReadings ? mergeReadingFields(winner, other) : { ...winner };
      merged.push(finalItem);

      if (!deepEqualJson(finalItem, remoteItem)) remoteNeedsWrite = true;
      if (!deepEqualJson(finalItem, localItem)) localChanged = true;
    }

    merged.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
    return { items: merged, remoteNeedsWrite, localChanged };
  };

  const mergeSingleObject = (localObj, remoteObj, mode = 'sync') => {
    if (!localObj && !remoteObj) {
      return { value: null, remoteNeedsWrite: false, localChanged: false };
    }
    if (localObj && !remoteObj) {
      return { value: localObj, remoteNeedsWrite: true, localChanged: false };
    }
    if (!localObj && remoteObj) {
      return { value: remoteObj, remoteNeedsWrite: false, localChanged: true };
    }

    let winner;
    if (mode === 'push') {
      winner = localObj;
    } else if (mode === 'pull') {
      winner = remoteObj;
    } else {
      const localTs = Number(localObj.updatedAt) || 0;
      const remoteTs = Number(remoteObj.updatedAt) || 0;
      winner = localTs >= remoteTs ? localObj : remoteObj;
    }

    return {
      value: winner,
      remoteNeedsWrite: !deepEqualJson(winner, remoteObj),
      localChanged: !deepEqualJson(winner, localObj)
    };
  };

  const APPEARANCE_KEYS = new Set([
    'appearance',
    'theme',
    'palette',
    'mode',
    'darkMode',
    'layout',
    'viewMode',
    'compact',
    'showcase',
    'cardDensity',
    'colors',
    'icons'
  ]);

  const stripAppearanceKeys = (obj) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj || null;
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (!APPEARANCE_KEYS.has(k)) out[k] = v;
    }
    return out;
  };

  const mergeEnvelopes = (localEnv, remoteEnv, mode = 'sync') => {
    const loc = localEnv || {};
    const rem = remoteEnv || {};

    const readingsRes = mergeByIdList(loc.readings, rem.readings, { mode, isReadings: true });
    const enginesRes = mergeByIdList(loc.searchEngines, rem.searchEngines, { mode, isReadings: false });
    const notifsRes = mergeByIdList(loc.notifications, rem.notifications, { mode, isReadings: false });
    const rulesRes = mergeSingleObject(
      stripAppearanceKeys(loc.rules || null),
      stripAppearanceKeys(rem.rules || null),
      mode
    );

    const merged = {
      format: 1,
      writtenAt: Date.now(),
      deviceId: loc.deviceId || rem.deviceId || '',
      readings: readingsRes.items,
      searchEngines: enginesRes.items,
      rules: rulesRes.value,
      notifications: notifsRes.items
    };

    const remoteNeedsWrite =
      readingsRes.remoteNeedsWrite ||
      enginesRes.remoteNeedsWrite ||
      notifsRes.remoteNeedsWrite ||
      rulesRes.remoteNeedsWrite;

    const localChanged =
      readingsRes.localChanged ||
      enginesRes.localChanged ||
      notifsRes.localChanged ||
      rulesRes.localChanged;

    return { merged, remoteNeedsWrite, localChanged };
  };

  return {
    parseChapterNum,
    normalizeAltTitles,
    mergeAltTitles,
    normalizeRelations,
    mergeRelations,
    mergeReadingFields,
    mergeByIdList,
    mergeSingleObject,
    stripAppearanceKeys,
    mergeEnvelopes
  };
});
