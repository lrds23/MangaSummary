(() => {
  const X = (globalThis.__CT_Extras = globalThis.__CT_Extras || {});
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

  const normalizeAltTitles = (raw) => {
    if (!Array.isArray(raw)) return [];
    const map = new Map();
    for (const entry of raw) {
      if (!entry) continue;
      const rawTitle = typeof entry === 'string' ? entry : entry.title;
      const title = String(rawTitle || '').trim();
      if (!title) continue;
      const key = title.toLowerCase();
      const rawSource =
        typeof entry === 'object' ? String(entry.source || '').trim().toLowerCase() : 'manual';
      const source = ALLOWED_ALT_TITLE_SOURCES.has(rawSource) ? rawSource : 'manual';
      const lang = typeof entry === 'object' && entry.lang ? String(entry.lang).trim() : '';
      const existing = map.get(key);
      if (!existing) {
        const normalized = { title, source };
        if (lang) normalized.lang = lang;
        map.set(key, normalized);
      } else if (!existing.lang && lang) {
        existing.lang = lang;
      }
    }
    return Array.from(map.values());
  };

  const normalizeRelationTitle = (title) =>
    String(title || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const normalizeRelations = (raw) => {
    if (!Array.isArray(raw)) return [];
    const map = new Map();
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const relationType = String(entry.relation_type || entry.relationType || '')
        .trim()
        .toLowerCase();
      if (relationType !== 'sequel' && relationType !== 'prequel') continue;
      const title = String(entry.title || '').replace(/\s+/g, ' ').trim();
      if (!title) continue;
      const normTitle = normalizeRelationTitle(title) || title.toLowerCase();
      const key = `${relationType}|${normTitle}`;
      const source = entry.source ? String(entry.source).trim().toLowerCase() : '';
      const externalId =
        entry.external_id !== undefined && entry.external_id !== null
          ? String(entry.external_id).trim()
          : '';
      const url = entry.url ? String(entry.url).trim() : '';
      const existing = map.get(key);
      if (!existing) {
        const normalized = { relation_type: relationType, title };
        if (source) normalized.source = source;
        if (externalId) normalized.external_id = externalId;
        if (url) normalized.url = url;
        map.set(key, normalized);
      } else {
        if (!existing.url && url) existing.url = url;
        if (!existing.external_id && externalId) existing.external_id = externalId;
        if (!existing.source && source) existing.source = source;
      }
    }
    return Array.from(map.values());
  };

  const mergeRelations = (...lists) => {
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeRelations(combined);
  };

  const mergeAltTitles = (...lists) => {
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeAltTitles(combined);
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
    const { site = '', type = '', genre = '' } = filters || {};
    const normSite = String(site || '').trim().toLowerCase();
    const normType = String(type || '').trim().toLowerCase();
    const normGenre = String(genre || '').trim().toLowerCase();

    const list = rawList.filter((item) => {
      if (normType && String(item.type || 'Mangá').trim().toLowerCase() !== normType) {
        return false;
      }
      if (normSite) {
        const pub = String(item.publisher || '').trim().toLowerCase();
        let host = '';
        try {
          if (item.url) host = new URL(item.url).hostname.replace(/^www\./i, '').toLowerCase();
        } catch {
          host = '';
        }
        if (pub !== normSite && !pub.includes(normSite) && !host.includes(normSite)) {
          return false;
        }
      }
      if (normGenre) {
        const itemGenres = Array.isArray(item.genres)
          ? item.genres
          : String(item.genres || '').split(',');
        const hasGenre = itemGenres.some((g) => String(g || '').trim().toLowerCase() === normGenre);
        if (!hasGenre) return false;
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
      if (item.isFavorite) favorites++;
      const chapNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
      const wholeChaps = !Number.isNaN(chapNum) && chapNum > 0 ? Math.ceil(chapNum) : 0;
      if (wholeChaps > 0) {
        totalChapters += wholeChaps;
      }

      const itemGenres = Array.isArray(item.genres)
        ? item.genres
        : String(item.genres || '')
            .split(',')
            .map((g) => g.trim())
            .filter(Boolean);
      const seenGenres = new Set();
      for (const g of itemGenres) {
        if (!g || seenGenres.has(g)) continue;
        seenGenres.add(g);
        if (!byGenre[g]) byGenre[g] = { count: 0, chapters: 0 };
        byGenre[g].count += 1;
        byGenre[g].chapters += wholeChaps;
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
      totalChapters: Math.round(totalChapters * 100) / 100,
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

  const applyAutoCompleteReadingStatus = (item, prevStatusHint) => {
    if (!item || typeof item !== 'object') return false;
    const rawSiteStatus = item.siteStatus || item.work_status || '';
    const wsCat = typeof X.getWorkStatusCategory === 'function' ? X.getWorkStatusCategory(rawSiteStatus) : '';
    const cur = parseFloat(String(item.chapter ?? item.current_chapter ?? '').replace(',', '.'));
    const total = parseFloat(String(item.latestChapter ?? item.total_chapters ?? '').replace(',', '.'));

    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(cur)) return false;

    if (wsCat === 'completed' && cur >= total) {
      if (item.status !== 'Completo') {
        const prev =
          prevStatusHint && prevStatusHint !== 'Completo'
            ? prevStatusHint
            : item.status && item.status !== 'Completo'
              ? item.status
              : item.previousStatus && item.previousStatus !== 'Completo'
                ? item.previousStatus
                : 'Lendo';
        item.previousStatus = prev || 'Lendo';
        item.status = 'Completo';
        return true;
      }
      return false;
    }

    if (cur < total && item.status === 'Completo') {
      item.status =
        item.previousStatus && item.previousStatus !== 'Completo'
          ? item.previousStatus
          : prevStatusHint && prevStatusHint !== 'Completo'
            ? prevStatusHint
            : 'Lendo';
      delete item.previousStatus;
      return true;
    }

    return false;
  };

  const parseChapterFloat = (val) => {
    const n = parseFloat(String(val ?? '').replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const computeChaptersToRead = (item) => {
    if (!item || typeof item !== 'object') return 0;
    const total = parseChapterFloat(item.latestChapter ?? item.total_chapters);
    if (total <= 0) return 0;
    const cur = parseChapterFloat(item.chapter ?? item.current_chapter);
    return Math.max(0, Math.round((total - cur) * 100) / 100);
  };

  const hasCustomMarinateRule = (item) => {
    if (!item || typeof item !== 'object') return false;
    if (item.hasCustomMarinate === true) return true;
    if (item.hasCustomMarinate === false) return false;
    return (
      item.notificationsEnabled === false ||
      (Number(item.marinateDays) || 0) > 0 ||
      (Number(item.marinateUntil) || 0) > 0 ||
      (Number(item.marinateMinChapters) || 0) > 0
    );
  };

  const shouldNotifyReadingChapter = (item, candidateLatest, now = Date.now(), globalRule = null) => {
    if (!item || typeof item !== 'object') return false;
    const rule = hasCustomMarinateRule(item)
      ? item
      : (globalRule && typeof globalRule === 'object' ? globalRule : {});
    if (rule.notificationsEnabled === false) return false;
    const marinateUntil = Number(rule.marinateUntil) || 0;
    if (marinateUntil > 0 && now < marinateUntil) return false;
    const minChapters = Math.max(0, Math.floor(Number(rule.marinateMinChapters) || 0));
    if (minChapters > 1) {
      const latestNum = parseChapterFloat(candidateLatest ?? item.latestChapter ?? item.total_chapters);
      const curNum = parseChapterFloat(item.chapter ?? item.current_chapter);
      const unreadChapters = latestNum > 0 ? Math.max(0, Math.round((latestNum - curNum) * 100) / 100) : 0;
      if (unreadChapters < minChapters) return false;
    }
    return true;
  };

  Object.assign(X, {
    normForDup,
    applyAutoCompleteReadingStatus,
    computeChaptersToRead,
    shouldNotifyReadingChapter,
    MAX_HISTORY, DAY_MS, normalizeSearchText, normalizeAltTitles,
    normalizeRelations, mergeRelations, mergeAltTitles, recordHistory, computeStats
  });
})();
