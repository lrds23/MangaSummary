// In-page Shadow DOM toast for quick feedback on context menu actions
const injectContextToast = (message, isError) => {
  const HOST_ID = 'manga-summary-context-toast';
  const existing = document.getElementById(HOST_ID);
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    .toast {
      max-width: 320px;
      background: #181b24;
      color: #eef1f7;
      border: 1px solid ${isError ? '#ef4444' : '#22c55e'};
      border-radius: 10px;
      padding: 10px 14px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      font-weight: 600;
      box-shadow: 0 10px 28px rgba(0,0,0,0.5);
      line-height: 1.35;
    }
  `;
  const box = document.createElement('div');
  box.className = 'toast';
  box.textContent = message;
  shadow.append(style, box);
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 3200);
};

const showFeedbackOnTab = async (tabId, message, isError = false) => {
  if (tabId) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: injectContextToast,
        args: [message, isError]
      });
      return;
    } catch {
      // Fallback to OS notification below when tab cannot be scripted
    }
  }
  if (chrome.notifications?.create) {
    chrome.notifications.create(`ctx-feedback-${Date.now()}`, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'ChapTrack',
      message
    });
  }
};

const extractChapterFromLinkUrl = (rawUrl, rule) => {
  if (!rawUrl) return '';
  if (rule?.regex) {
    const re = globalThis.SiteRules?.compileSafeRegex
      ? globalThis.SiteRules.compileSafeRegex(rule.regex, 'i')
      : null;
    if (re) {
      const m = rawUrl.match(re);
      if (m && m[1]) return m[1];
    }
  }
  const match =
    rawUrl.match(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep)[-_/]?(\d+(?:[.,]\d+)?)/i) ||
    rawUrl.match(/[?&](?:chapter|cap|ch|ep|episode)=(\d+(?:[.,]\d+)?)/i) ||
    rawUrl.match(/\/c(\d+(?:[.,]\d+)?)(?:\/|$)/i);
  return match && match[1] ? match[1].replace(',', '.') : '';
};

const upsertReadingFromData = async (d, tabId) => {
  const stored = await chrome.storage.local.get(READINGS_KEY);
  const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
  const matched = globalThis.SiteRules.findMatchingReading(readings, {
    url: d.url,
    title: d.title
  });
  const now = Date.now();
  let savedItem;
  let action = 'created';

  if (matched) {
    action = 'updated';
    const nextUrl = globalThis.SiteRules.getSeriesUrl(d.url || matched.url);
    const nextChapter = d.chapter || matched.chapter;
    savedItem = {
      ...matched,
      chapter: nextChapter,
      url: nextUrl,
      publisher: matched.publisher || d.publisher || '',
      author: matched.author || d.author || '',
      genres: matched.genres || d.genres || '',
      coverUrl: matched.coverUrl || d.coverUrl || '',
      siteStatus: matched.siteStatus || d.siteStatus || '',
      siteRating: Number(matched.siteRating) || Number(d.siteRating) || 0,
      altTitles: mergeAlts(
        matched.altTitles,
        matched.title && !isSiteOrGenericTitle(matched.title, matched.url)
          ? [{ title: matched.title, source: 'site' }]
          : [],
        d.title && !isSiteOrGenericTitle(d.title, d.url)
          ? [{ title: d.title, source: 'site' }]
          : [],
        d.altTitles
      ),
      isFavorite: Boolean(matched.isFavorite),
      history: globalThis.ReadingExtras?.recordHistory
        ? globalThis.ReadingExtras.recordHistory(matched.history, nextChapter, nextUrl)
        : Array.isArray(matched.history)
        ? matched.history
        : [],
      updatedAt: now
    };
    if (savedItem.siteStatus === 'Hiatus' && savedItem.releaseDay !== 'hiatus') {
      savedItem.releaseDay = 'hiatus';
    }
    if (savedItem.latestChapter && nextChapter) {
      const newNum = parseFloat(String(nextChapter).replace(',', '.'));
      const latNum = parseFloat(String(savedItem.latestChapter).replace(',', '.'));
      if (!Number.isNaN(newNum) && !Number.isNaN(latNum) && newNum > latNum) {
        savedItem.latestChapter = String(nextChapter);
        savedItem.latestChapterUrl = d.url || savedItem.latestChapterUrl || '';
      }
    } else if (!savedItem.latestChapter && d.latestChapter) {
      savedItem.latestChapter = d.latestChapter;
      savedItem.latestChapterUrl = d.latestChapterUrl || '';
    }
    globalThis.ReadingExtras?.applyAutoCompleteReadingStatus?.(savedItem, matched.previousStatus || matched.status);
    const i = readings.findIndex((r) => r.id === matched.id);
    readings[i] = savedItem;
  } else {
    if (d.chapter) {
      const learnedRule = await globalThis.SiteRules.learnFromUrl(d.url, d.chapter);
      if (learnedRule) {
        await chrome.storage.local.set({ rules_updated_at: Date.now() });
      }
    }
    await globalThis.SearchEngines.registerFromReadingUrl(d.url).catch(() => {});
    const seriesUrl = globalThis.SiteRules.getSeriesUrl(d.url);
    savedItem = {
      id: generateId(),
      title: d.title,
      chapter: d.chapter || '',
      type: d.type || 'Mangá',
      url: seriesUrl,
      publisher: d.publisher || '',
      status: 'Lendo',
      siteStatus: d.siteStatus || '',
      author: d.author || '',
      genres: d.genres || '',
      coverUrl: d.coverUrl || '',
      notes: '',
      releaseDay: d.siteStatus === 'Hiatus' ? 'hiatus' : '',
      altUrls: [],
      altTitles: mergeAlts(
        d.title && !isSiteOrGenericTitle(d.title, d.url) ? [{ title: d.title, source: 'site' }] : [],
        d.altTitles
      ),
      rating: 0,
      siteRating: Number(d.siteRating) || 0,
      isFavorite: false,
      history:
        d.chapter && globalThis.ReadingExtras?.recordHistory
          ? globalThis.ReadingExtras.recordHistory([], d.chapter, seriesUrl)
          : [],
      createdAt: now,
      updatedAt: now
    };
    if (savedItem.siteStatus === 'Hiatus' && savedItem.releaseDay !== 'hiatus') {
      savedItem.releaseDay = 'hiatus';
    }
    globalThis.ReadingExtras?.applyAutoCompleteReadingStatus?.(savedItem);
    readings.unshift(savedItem);
  }

  await chrome.storage.local.set({ [READINGS_KEY]: readings });
  if (tabId && savedItem.chapter) {
    chrome.action.setBadgeText({ text: String(savedItem.chapter).slice(0, 4), tabId }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }).catch(() => {});
  }
  await pushItemToSupabase(savedItem);
  await markChapterNotificationsRead(savedItem.id, savedItem.chapter);
  await enrichReadingFromSeriesPage(savedItem.id);
  return { action, item: savedItem };
};

const CTX_SAVE_PAGE_ID = 'save-reading-page';
const CTX_SAVE_LINK_ID = 'save-reading-link';

const ensureContextMenus = () => {
  if (!chrome.contextMenus?.create) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CTX_SAVE_PAGE_ID,
      title: 'Salvar / Atualizar página no ChapTrack',
      contexts: ['page', 'selection']
    });
    chrome.contextMenus.create({
      id: CTX_SAVE_LINK_ID,
      title: 'Salvar / Atualizar link no ChapTrack',
      contexts: ['link']
    });
  });
};

const prewarmExtensionCovers = async () => {
  if (typeof caches === 'undefined') return;
  try {
    const stored = await chrome.storage.local.get(READINGS_KEY);
    const list = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
    const urls = Array.from(
      new Set(
        list
          .map((r) => String(r?.coverUrl || '').trim())
          .filter((u) => u && /^https?:\/\//i.test(u))
      )
    );
    if (!urls.length) return;
    const cache = await caches.open(EXT_COVER_CACHE);
    const missing = [];
    for (const u of urls) {
      const hit = await cache.match(u);
      if (!hit) missing.push(u);
    }
    const CONCURRENCY = 4;
    for (let i = 0; i < missing.length; i += CONCURRENCY) {
      await Promise.all(
        missing.slice(i, i + CONCURRENCY).map(async (rawUrl) => {
          const candidates = [
            rawUrl,
            `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&w=240&output=webp`
          ];
          for (const target of candidates) {
            try {
              const res = await fetchWithTimeout(target, { referrerPolicy: 'no-referrer' }, 7000);
              if (!res.ok) continue;
              const blob = await res.blob();
              if (!blob || blob.size === 0) continue;
              await cache.put(
                rawUrl,
                new Response(blob, {
                  status: 200,
                  headers: { 'Content-Type': blob.type || 'image/jpeg' }
                })
              );
              return;
            } catch {
              // Try next candidate
            }
          }
        })
      );
    }
  } catch {
    // Ignore background cover prewarm errors
  }
};

