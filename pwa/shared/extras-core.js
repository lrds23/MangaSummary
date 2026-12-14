(() => {
  const X = (globalThis.__CT_PwaExtras = globalThis.__CT_PwaExtras || {});
  const MAX_HISTORY = 500;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const ALLOWED_ALT_TITLE_SOURCES = new Set(['site', 'anilist', 'mangadex', 'jikan', 'mangaupdates', 'kitsu', 'metron', 'manual']);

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

  const normForDup = (str) =>
    String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\b(?:manhwa|manga|manhua|webtoon|comic|official|colored)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const applyAutoCompleteReadingStatus = (item) => {
    if (!item || typeof item !== 'object') return false;
    const cur = parseFloat(String(item.chapter ?? '').replace(',', '.'));
    const total = parseFloat(String(item.latestChapter ?? '').replace(',', '.'));
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(cur)) return false;

    const cat = X.getWorkStatusCategory ? X.getWorkStatusCategory(item.siteStatus) : '';
    if (cat === 'completed' && cur >= total) {
      if (item.status !== 'Completo') {
        item.previousStatus = item.status || 'Lendo';
        item.status = 'Completo';
        return true;
      }
      return false;
    }
    if (cur < total && item.status === 'Completo') {
      item.status = item.previousStatus || 'Lendo';
      delete item.previousStatus;
      return true;
    }
    return false;
  };

  const parseNum = (val) => {
    const n = parseFloat(String(val ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };

  const computeChaptersToRead = (item) => {
    if (!item || typeof item !== 'object') return 0;
    const total = parseNum(item.latestChapter);
    if (total <= 0) return 0;
    const current = parseNum(item.chapter);
    return Math.round(Math.max(0, total - current) * 1000) / 1000;
  };

  const shouldNotifyReadingChapter = (item, candidateLatest, now = Date.now(), globalRule = null) => {
    if (!item || typeof item !== 'object') return true;
    const nowTs = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const hasLegacyCustom =
      item.notificationsEnabled === false ||
      (Number(item.marinateDays) || 0) > 0 ||
      (Number(item.marinateUntil) || 0) > 0 ||
      (Number(item.marinateMinChapters) || 0) > 0;
    const useCustom = item.hasCustomMarinate === true || (item.hasCustomMarinate !== false && hasLegacyCustom);
    const rule = useCustom ? item : (globalRule && typeof globalRule === 'object' ? globalRule : null);
    if (!rule) return true;
    if (rule.notificationsEnabled === false) return false;
    const marinateUntil = Number(rule.marinateUntil) || 0;
    if (marinateUntil > nowTs) return false;
    if (!useCustom && marinateUntil <= 0) {
      const globalDays = Math.max(0, Math.floor(Number(rule.marinateDays) || 0));
      const refTs = Number(rule.updatedAt) || Number(item.updatedAt) || Number(item.createdAt) || 0;
      if (globalDays > 0 && refTs > 0 && refTs + globalDays * DAY_MS > nowTs) return false;
    }
    const minChapters = Math.max(0, Math.floor(Number(rule.marinateMinChapters) || 0));
    if (minChapters > 0) {
      const latestVal =
        candidateLatest !== undefined && candidateLatest !== null && candidateLatest !== ''
          ? candidateLatest
          : item.latestChapter;
      const latest = parseNum(latestVal);
      if (latest <= 0) return false;
      const accumulated = Math.max(0, latest - parseNum(item.chapter));
      if (accumulated < minChapters) return false;
    }
    return true;
  };

  const compareReadings = (a, b, sortMode, dirMul = 1) => {
    const favDiff = (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0);
    if (favDiff !== 0) return favDiff;
    if (sortMode === 'title') return dirMul * (a.title || '').localeCompare(b.title || '', 'pt-BR');
    if (sortMode === 'chapter' || sortMode === 'chaptersRead') return dirMul * (parseNum(b.chapter) - parseNum(a.chapter));
    if (sortMode === 'totalChapters') return dirMul * (parseNum(b.latestChapter) - parseNum(a.latestChapter));
    if (sortMode === 'chaptersToRead') return dirMul * (computeChaptersToRead(b) - computeChaptersToRead(a));
    if (sortMode === 'rating') return dirMul * ((b.rating || 0) - (a.rating || 0));
    return dirMul * ((b.updatedAt || 0) - (a.updatedAt || 0));
  };

  const isChapterNotif = (n) => n && (n.type === 'chapter' || n.type === 'new_chapter');

  const upsertGroupedChapterNotification = (notifications, item, latestChapter, now = Date.now()) => {
    if (!Array.isArray(notifications) || !item?.id) return null;
    const latest = latestChapter ?? item.latestChapter ?? '';
    const rawDelta = computeChaptersToRead({ ...item, latestChapter: latest });
    const delta = rawDelta > 0 ? (Number.isInteger(rawDelta) ? rawDelta : Math.round(rawDelta * 100) / 100) : 1;
    const notifId = `chap_${item.id}`;
    const title = item.title || 'Novo capítulo';
    const message = `${title} • +${delta} ${delta === 1 ? 'novo capítulo' : 'novos capítulos'} (até Cap. ${latest})`;
    let existing = null;
    for (let i = notifications.length - 1; i >= 0; i--) {
      const n = notifications[i];
      if (isChapterNotif(n) && (n.readingId === item.id || n.id === notifId || String(n.id || '').startsWith(`${notifId}_`))) {
        if (!existing && n.id === notifId) existing = n;
        notifications.splice(i, 1);
      }
    }
    const notif = Object.assign(existing || {}, {
      id: notifId, type: 'chapter', readingId: item.id, title, message,
      url: item.latestChapterUrl || item.url || '', chapter: String(latest), latestChapter: String(latest),
      isRead: false, read: false, readAt: 0, createdAt: now, updatedAt: now
    });
    notifications.unshift(notif);
    return notif;
  };

  const cleanupChapterNotifications = (notifications, readings, now = Date.now(), retentionMs = 3 * DAY_MS) => {
    if (!Array.isArray(notifications)) return { notifications: [], removedIds: [] };
    const byId = new Map((Array.isArray(readings) ? readings : []).filter((r) => r?.id).map((r) => [r.id, r]));
    const kept = [];
    const removedIds = [];
    for (const n of notifications) {
      if (!isChapterNotif(n)) { kept.push(n); continue; }
      let reading = n.readingId ? byId.get(n.readingId) : null;
      if (!reading && String(n.id || '').startsWith('chap_')) {
        const rest = String(n.id).slice(5);
        reading = byId.get(rest) || (Array.isArray(readings) ? readings.find((r) => r?.id && rest.startsWith(`${r.id}_`)) : null);
      }
      if (reading) {
        const latest = parseNum(reading.latestChapter || n.latestChapter || n.chapter);
        if (latest > 0 && parseNum(reading.chapter) >= latest) { if (n.id) removedIds.push(n.id); continue; }
      }
      if (n.isRead ?? n.read) {
        const refTs = Number(n.readAt || n.updatedAt || n.createdAt) || 0;
        if (refTs > 0 && now - refTs >= retentionMs) { if (n.id) removedIds.push(n.id); continue; }
      }
      kept.push(n);
    }
    return { notifications: kept, removedIds };
  };

  Object.assign(X, {
    normForDup,
    MAX_HISTORY, DAY_MS, normalizeSearchText, normalizeAltTitles,
    mergeAltTitles, normalizeRelations, mergeRelations, clampSiteRating,
    recordHistory, computeStats, applyAutoCompleteReadingStatus,
    computeChaptersToRead, shouldNotifyReadingChapter, compareReadings,
    upsertGroupedChapterNotification, cleanupChapterNotifications
  });
})();
