// In-page floating prompt (Shadow DOM) for new mangas on auto-track domains
const injectNewMangaPrompt = (payload) => {
  const HOST_ID = 'manga-summary-float-prompt';
  const existing = document.getElementById(HOST_ID);
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    .card {
      width: 300px;
      background: #181b24;
      color: #eef1f7;
      border: 1px solid #7c5cff;
      border-radius: 12px;
      padding: 12px 14px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.55);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .hdr { display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: #b7a6ff; font-weight: 700; }
    .close { background: none; border: none; color: #9aa4b8; cursor: pointer; font-size: 14px; padding: 0 2px; }
    .title { font-weight: 700; font-size: 13px; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sub { font-size: 12px; color: #9aa4b8; }
    .btns { display: flex; gap: 6px; margin-top: 2px; }
    .btn { flex: 1; border: none; border-radius: 7px; padding: 7px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .btn-save { background: #7c5cff; color: #fff; }
    .btn-save:hover { background: #6a46f5; }
    .btn-no { background: #222633; color: #eef1f7; border: 1px solid #2e3446; }
    .mute { background: none; border: none; color: #9aa4b8; font-size: 11px; text-decoration: underline; cursor: pointer; align-self: flex-start; padding: 0; }
  `;

  const card = document.createElement('div');
  card.className = 'card';

  const hdr = document.createElement('div');
  hdr.className = 'hdr';
  const hdrTxt = document.createElement('span');
  hdrTxt.textContent = '📖 Novo mangá detectado';
  const closeBtn = document.createElement('button');
  closeBtn.className = 'close';
  closeBtn.textContent = '✕';
  closeBtn.onclick = () => host.remove();
  hdr.append(hdrTxt, closeBtn);

  const titleEl = document.createElement('div');
  titleEl.className = 'title';
  titleEl.textContent = payload.title;

  const subEl = document.createElement('div');
  subEl.className = 'sub';
  subEl.textContent = `Capítulo ${payload.chapter} • Salvar na sua lista?`;

  const btns = document.createElement('div');
  btns.className = 'btns';
  const saveBtn = document.createElement('button');
  saveBtn.className = 'btn btn-save';
  saveBtn.textContent = 'Salvar';
  saveBtn.onclick = () => {
    chrome.runtime.sendMessage({ type: 'SAVE_PROMPTED_READING', data: payload });
    host.remove();
  };

  const noBtn = document.createElement('button');
  noBtn.className = 'btn btn-no';
  noBtn.textContent = 'Agora não';
  noBtn.onclick = () => host.remove();
  btns.append(saveBtn, noBtn);

  const muteBtn = document.createElement('button');
  muteBtn.className = 'mute';
  muteBtn.textContent = 'Não perguntar para novos mangás';
  muteBtn.onclick = () => {
    chrome.runtime.sendMessage({ type: 'DISABLE_NEW_MANGA_PROMPT' });
    host.remove();
  };

  card.append(hdr, titleEl, subEl, btns, muteBtn);
  shadow.append(style, card);
  document.body.appendChild(host);
};

// Auto-track chapter reading on approved domains
const handleAutoTrackTab = async (tabId, tabUrl) => {
  const host = getHostname(tabUrl);
  if (!host) return;

  if (isNonReadingPage(tabUrl)) {
    chrome.action.setBadgeText({ text: '', tabId }).catch(() => {});
    return;
  }

  const stored = await chrome.storage.local.get([
    AUTO_DOMAINS_KEY,
    IGNORED_DOMAINS_KEY,
    READINGS_KEY,
    PROMPT_NEW_MANGA_KEY
  ]);
  const autoDomains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];
  const ignoredDomains = Array.isArray(stored[IGNORED_DOMAINS_KEY]) ? stored[IGNORED_DOMAINS_KEY] : [];
  const existingReadings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
  const promptNewManga = stored[PROMPT_NEW_MANGA_KEY] !== false;

  // Auto-capture search URL pattern when user searches on a saved/tracked reading site
  const readingHosts = existingReadings.map((r) => getHostname(r.url)).filter(Boolean);
  const knownHosts = Array.from(new Set([...autoDomains, ...readingHosts]));
  if (knownHosts.includes(host)) {
    globalThis.SearchEngines.captureFromUrl(tabUrl, knownHosts).catch(() => {});
  }

  if (!autoDomains.includes(host)) {
    if (
      !ignoredDomains.includes(host) &&
      /\/(?:chapter|cap[ií]tulo|cap|manga|manhwa|manhua|webtoon|comic|hq|leitor|read)\b/i.test(tabUrl)
    ) {
      chrome.action.setBadgeText({ text: '+', tabId }).catch(() => {});
      chrome.action.setBadgeBackgroundColor({ color: '#7c5cff', tabId }).catch(() => {});
    } else {
      chrome.action.setBadgeText({ text: '', tabId }).catch(() => {});
    }
    return;
  }

  // Wait briefly for SPAs (MangaDex, WEBTOON, etc.) to render chapter info
  await new Promise((r) => setTimeout(r, 1200));

  try {
    const rule = await globalThis.SiteRules.getRuleForUrl(tabUrl);
    if (rule && rule.regex) {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (r) => {
          globalThis.__MANGA_SITE_RULE__ = r;
        },
        args: [rule.regex]
      });
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId },
      files: ['ext/extractor/ld.js', 'ext/extractor/title.js', 'ext/extractor/meta.js', 'ext/extractor/status.js', 'extractor.js']
    });
    const data = results && results.length && results[results.length - 1].result;
    if (data?.searchTemplate) {
      await maybeRegisterDiscoveredTemplate({
        url: data.url || tabUrl,
        name: data.siteName || data.publisher,
        template: data.searchTemplate
      });
    }
    if (!data || !data.title || !data.chapter) return;

    const learnedRule = await globalThis.SiteRules.learnFromUrl(data.url || tabUrl, data.chapter);
    if (learnedRule) {
      await chrome.storage.local.set({ rules_updated_at: Date.now() });
    }
    await globalThis.SearchEngines.registerFromReadingUrl(data.url || tabUrl);

    // Re-read fresh readings before mutating to avoid overwriting concurrent changes
    const freshStored = await chrome.storage.local.get(READINGS_KEY);
    const readings = Array.isArray(freshStored[READINGS_KEY]) ? freshStored[READINGS_KEY] : [];
    const matched = globalThis.SiteRules.findMatchingReading(readings, {
      url: data.url || tabUrl,
      title: data.title
    });
    const idx = matched ? readings.findIndex((r) => r.id === matched.id) : -1;

    const now = Date.now();
    let savedItem;

    if (idx >= 0) {
      const existing = readings[idx];
      const oldNum = parseFloat(String(existing.chapter || '').replace(',', '.'));
      const newNum = parseFloat(String(data.chapter || '').replace(',', '.'));

      // Never regress a higher saved chapter when re-reading an older chapter
      if (!Number.isNaN(oldNum) && !Number.isNaN(newNum) && newNum < oldNum) {
        chrome.action.setBadgeText({ text: String(existing.chapter).slice(0, 4), tabId }).catch(() => {});
        chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }).catch(() => {});
        return;
      }

      if (existing.chapter === data.chapter && existing.url === data.url) {
        chrome.action.setBadgeText({ text: String(data.chapter).slice(0, 4), tabId }).catch(() => {});
        chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }).catch(() => {});
        return;
      }
      const baseSeriesUrl = globalThis.SiteRules.getSeriesUrl(data.url || existing.url);
      const nextChapter = data.chapter || existing.chapter;
      const nextUrl = baseSeriesUrl || existing.url;
      savedItem = {
        ...existing,
        chapter: nextChapter,
        url: nextUrl,
        publisher: existing.publisher || data.publisher,
        author: existing.author || data.author,
        genres: existing.genres || data.genres,
        coverUrl: existing.coverUrl || data.coverUrl,
        siteStatus: existing.siteStatus || data.siteStatus || '',
        siteRating: Number(existing.siteRating) || Number(data.siteRating) || 0,
        altTitles: mergeAlts(
          existing.altTitles,
          existing.title && !isSiteOrGenericTitle(existing.title, existing.url)
            ? [{ title: existing.title, source: 'site' }]
            : [],
          data.title && !isSiteOrGenericTitle(data.title, data.url || tabUrl)
            ? [{ title: data.title, source: 'site' }]
            : [],
          data.altTitles
        ),
        isFavorite: Boolean(existing.isFavorite),
        history: globalThis.ReadingExtras?.recordHistory
          ? globalThis.ReadingExtras.recordHistory(existing.history, nextChapter, nextUrl)
          : Array.isArray(existing.history)
          ? existing.history
          : [],
        updatedAt: now
      };
      if (savedItem.siteStatus === 'Hiatus' && savedItem.releaseDay !== 'hiatus') {
        savedItem.releaseDay = 'hiatus';
      }
      if (savedItem.latestChapter) {
        const latNum = parseFloat(String(savedItem.latestChapter).replace(',', '.'));
        if (!Number.isNaN(newNum) && !Number.isNaN(latNum) && newNum > latNum) {
          savedItem.latestChapter = String(nextChapter);
          savedItem.latestChapterUrl = tabUrl || savedItem.latestChapterUrl || '';
        }
      }
      globalThis.ReadingExtras?.applyAutoCompleteReadingStatus?.(savedItem, existing.previousStatus || existing.status);
      readings[idx] = savedItem;
    } else {
      // New manga on an auto-track domain: ask user via floating card if enabled
      if (promptNewManga) {
        await chrome.scripting.executeScript({
          target: { tabId },
          func: injectNewMangaPrompt,
          args: [data]
        });
      }
      return;
    }

    await chrome.storage.local.set({ [READINGS_KEY]: readings });
    chrome.action.setBadgeText({ text: String(savedItem.chapter).slice(0, 4), tabId }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }).catch(() => {});

    await pushItemToSupabase(savedItem);
    await enrichReadingFromSeriesPage(savedItem.id);
  } catch (err) {
    const msg = err?.message || '';
    if (!msg.includes('No tab with id')) {
      await globalThis.AppLogger.logError('background:autoTrack', err, tabUrl);
    }
  }
};

// Debounced listener for both full page loads and SPA URL changes (changeInfo.url)
const scheduleAutoTrack = (tabId, tabUrl) => {
  if (tabTimers.has(tabId)) {
    clearTimeout(tabTimers.get(tabId));
  }
  const timer = setTimeout(() => {
    tabTimers.delete(tabId);
    handleAutoTrackTab(tabId, tabUrl);
  }, 1500);
  tabTimers.set(tabId, timer);
};


chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' && !changeInfo.url) return;
  const targetUrl = changeInfo.url || tab?.url;
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) return;
  if (changeInfo.status === 'complete') {
    void discoverSearchTemplateFromTab(tabId, targetUrl);
  }
  scheduleAutoTrack(tabId, targetUrl);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabTimers.has(tabId)) {
    clearTimeout(tabTimers.get(tabId));
    tabTimers.delete(tabId);
  }
});

