importScripts('logger.js', 'site-rules.js', 'search-engines.js', 'ext/shared/extras-core.js', 'ext/shared/extras-notifs.js', 'ext/shared/extras-import.js', 'ext/shared/extras-meta-a.js', 'ext/shared/extras-meta-b.js', 'ext/shared/extras-backups.js', 'ext/shared/extras-dup.js', 'ext/shared/extras-summary.js', 'reading-extras.js', 'ext/shared/sec-pin-queue.js', 'security-sync.js', 'ext/bg/helpers.js', 'ext/bg/supabase.js', 'ext/bg/scraper-utils.js', 'ext/bg/scraper.js', 'ext/bg/meta-providers-a.js', 'ext/bg/meta-providers-b.js', 'ext/bg/metadata.js', 'ext/bg/engine-verify.js', 'ext/bg/chapters.js', 'ext/bg/ld-search.js', 'ext/bg/autotrack.js', 'ext/bg/context-actions.js');

chrome.runtime.onInstalled.addListener(() => {
  ensureCheckChaptersAlarm();
  ensureContextMenus();
  void prewarmExtensionCovers();
});

chrome.runtime.onStartup.addListener(() => {
  ensureCheckChaptersAlarm();
  ensureContextMenus();
  void prewarmExtensionCovers();
});

const extractAndSaveTab = async (tab, fallbackTitle = '') => {
  const tabId = tab?.id;
  if (!tabId || !tab?.url || !/^https?:\/\//i.test(tab.url)) {
    await showFeedbackOnTab(tabId, '⚠️ Abra uma página web válida para salvar.', true);
    return;
  }

  const rule = await globalThis.SiteRules.getRuleForUrl(tab.url);
  if (rule?.regex) {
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
  const data = results?.[results.length - 1]?.result || {};
  if (data.searchTemplate) {
    await maybeRegisterDiscoveredTemplate({
      url: data.url || tab.url,
      name: data.siteName || data.publisher,
      template: data.searchTemplate
    });
  }
  if (!data.title && fallbackTitle) {
    data.title = fallbackTitle.trim();
  }
  if (!data.url) {
    data.url = tab.url;
  }
  if (data.chapter) {
    const curNum = parseFloat(String(data.chapter).replace(',', '.')) || 0;
    const latNum = parseFloat(String(data.latestChapter || '').replace(',', '.')) || 0;
    if (!latNum || latNum <= curNum + 1) {
      const scraped = await scrapeSeriesPageLatestChapter(
        { url: data.url, chapter: data.chapter, latestChapter: data.latestChapter },
        curNum,
        getHostname(data.url),
        rule
      );
      const scrapedNum = parseFloat(String(scraped?.latestChapter || '').replace(',', '.')) || 0;
      if (scrapedNum > latNum) {
        data.latestChapter = scraped.latestChapter;
        if (scraped.latestChapterUrl) data.latestChapterUrl = scraped.latestChapterUrl;
      }
    }
  }
  if (!data.title) {
    await showFeedbackOnTab(
      tabId,
      '⚠️ Não foi possível identificar o título desta página.',
      true
    );
    return;
  }

  const { action, item } = await upsertReadingFromData(data, tabId);
  const capLabel = item.chapter ? ` (Cap. ${item.chapter})` : '';
  await showFeedbackOnTab(
    tabId,
    action === 'updated'
      ? `🔄 Atualizado: ${item.title}${capLabel}`
      : `✅ Salvo: ${item.title}${capLabel}`
  );
};

if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    const tabId = tab?.id;
    try {
      if (info.menuItemId === CTX_SAVE_LINK_ID && info.linkUrl) {
        if (!/^https?:\/\//i.test(info.linkUrl)) {
          await showFeedbackOnTab(tabId, '⚠️ Link inválido para salvar.', true);
          return;
        }
        const linkUrl = info.linkUrl;
        const rule = await globalThis.SiteRules.getRuleForUrl(linkUrl);
        const chapter = extractChapterFromLinkUrl(linkUrl, rule);

        const stored = await chrome.storage.local.get(READINGS_KEY);
        const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
        let matched = globalThis.SiteRules.findMatchingReading(readings, { url: linkUrl, title: '' });
        let meta = {};

        if (!matched) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 7000);
          try {
            const res = await fetch(linkUrl, {
              signal: controller.signal,
              headers: { Accept: 'text/html,application/xhtml+xml' }
            });
            if (res.ok) {
              const html = await res.text();
              meta = extractSeriesMetadataFromHtml(html, linkUrl);
            }
          } catch {
            // Best-effort fetch; fallback below if blocked
          } finally {
            clearTimeout(timer);
          }
          if (meta.title) {
            matched = globalThis.SiteRules.findMatchingReading(readings, {
              url: linkUrl,
              title: meta.title
            });
          }
        }

        const resolvedTitle = matched?.title || meta.title || '';
        if (!resolvedTitle) {
          await showFeedbackOnTab(
            tabId,
            '⚠️ Não foi possível extrair o título deste link. Abra a página e tente novamente.',
            true
          );
          return;
        }

        const { action, item } = await upsertReadingFromData(
          {
            url: linkUrl,
            title: resolvedTitle,
            chapter,
            type: meta.type || matched?.type || 'Mangá',
            publisher: meta.publisher || '',
            author: meta.author || '',
            genres: meta.genres || '',
            coverUrl: meta.coverUrl || '',
            siteStatus: meta.siteStatus || ''
          },
          tabId
        );
        const capLabel = item.chapter ? ` (Cap. ${item.chapter})` : '';
        await showFeedbackOnTab(
          tabId,
          action === 'updated'
            ? `🔄 Atualizado: ${item.title}${capLabel}`
            : `✅ Salvo: ${item.title}${capLabel}`
        );
        return;
      }

      if (info.menuItemId === CTX_SAVE_PAGE_ID) {
        await extractAndSaveTab(tab, info.selectionText || '');
      }
    } catch (err) {
      await globalThis.AppLogger.logError('background:contextMenu', err, info.linkUrl || tab?.url);
      await showFeedbackOnTab(tabId, '❌ Erro ao salvar leitura pelo menu.', true);
    }
  });
}

if (chrome.commands?.onCommand) {
  chrome.commands.onCommand.addListener(async (command) => {
    try {
      if (command === 'quick-save-reading') {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await extractAndSaveTab(tab);
      } else if (command === 'check-new-chapters') {
        await checkNewChapters(true);
      }
    } catch (err) {
      await globalThis.AppLogger.logError(`background:command:${command}`, err);
    }
  });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm?.name === CHECK_CHAPTERS_ALARM) {
    checkNewChapters().catch((err) => {
      globalThis.AppLogger.logError('background:alarmCheckChapters', err);
    });
  }
});

// Runtime message handlers
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg) return false;

  if (msg.type === 'SAVE_PROMPTED_READING' && msg.data) {
    (async () => {
      try {
        await upsertReadingFromData(msg.data, _sender?.tab?.id);
        sendResponse({ ok: true });
      } catch (err) {
        await globalThis.AppLogger.logError('background:savePrompted', err);
        sendResponse({ ok: false, error: err?.message || 'Erro ao salvar.' });
      }
    })();
    return true;
  }

  if (msg.type === 'DISABLE_NEW_MANGA_PROMPT') {
    chrome.storage.local.set({ [PROMPT_NEW_MANGA_KEY]: false });
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'ENRICH_READING') {
    if (msg.id) {
      enrichReadingFromSeriesPage(msg.id);
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'SCRAPE_SERIES_LATEST' && msg.url) {
    (async () => {
      try {
        const host = getHostname(msg.url);
        const rule = host ? await globalThis.SiteRules.getRuleForUrl(msg.url) : null;
        const curNum = parseFloat(String(msg.chapter || '').replace(',', '.')) || 0;
        const res = await scrapeSeriesPageLatestChapter(
          { url: msg.url, chapter: msg.chapter || '', latestChapter: msg.latestChapter || '' },
          curNum,
          host,
          rule
        );
        sendResponse({ ok: true, ...(res || {}) });
      } catch {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }

  if (msg.type === 'VERIFY_SEARCH_RESULTS') {
    (async () => {
      try {
        const engines = Array.isArray(msg.engines) ? msg.engines : [];
        const term = String(msg.term || '').trim();
        const results = await Promise.all(engines.map((eng) => verifySingleEngine(eng, term)));
        sendResponse({ ok: true, results });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Erro ao verificar busca' });
      }
    })();
    return true;
  }

  if (msg.type === 'CHECK_NEW_CHAPTERS') {
    (async () => {
      try {
        const foundCount = await checkNewChapters();
        sendResponse({ ok: true, foundCount });
      } catch (err) {
        await globalThis.AppLogger.logError('background:checkNewChaptersMsg', err);
        sendResponse({ ok: false, foundCount: 0, error: err?.message || 'Erro ao verificar capítulos' });
      }
    })();
    return true;
  }

  if (msg.type === 'REFRESH_ALL_METADATA') {
    (async () => {
      try {
        const res = await refreshAllReadingsMetadata();
        sendResponse({ ok: true, ...res });
      } catch (err) {
        await globalThis.AppLogger.logError('background:refreshAllMetadata', err);
        sendResponse({ ok: false, updatedCount: 0, error: err?.message || 'Erro ao atualizar dados das obras' });
      }
    })();
    return true;
  }

  if (msg.type !== 'SUPABASE_GOOGLE_LOGIN') return false;

  (async () => {
    try {
      const [jsonCfg, stored] = await Promise.all([
        loadSupabaseJsonConfig(),
        chrome.storage.local.get(CONFIG_KEY)
      ]);
      const savedCfg = stored[CONFIG_KEY] || {};
      const url = (msg.url || jsonCfg.SUPABASE_URL || savedCfg.url || '').trim().replace(/\/+$/, '');
      const anonKey = (msg.anonKey || jsonCfg.SUPABASE_ANON_KEY || savedCfg.anonKey || '').trim();

      if (!url || !anonKey) {
        throw new Error('Configure a URL e Anon Key do Supabase primeiro.');
      }

      const redirectTo = chrome.identity.getRedirectURL();
      const authUrl = `${url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;

      const responseUrl = await new Promise((resolve, reject) => {
        chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (cbUrl) => {
          if (chrome.runtime.lastError || !cbUrl) {
            reject(
              new Error(
                chrome.runtime.lastError?.message ||
                  'Login cancelado ou Redirect URL não autorizada no Supabase.'
              )
            );
            return;
          }
          resolve(cbUrl);
        });
      });

      const parsed = parseHashParams(responseUrl);
      if (!parsed) {
        throw new Error('Token não retornado pelo Google/Supabase.');
      }

      const userRes = await fetch(`${url}/auth/v1/user`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${parsed.access_token}`
        }
      });
      if (!userRes.ok) {
        const body = await userRes.text().catch(() => '');
        throw new Error(`Falha ao obter usuário (${userRes.status}): ${body}`);
      }
      const user = await userRes.json();

      const session = { ...parsed, user };
      await chrome.storage.local.set({ [SESSION_KEY]: session });
      sendResponse({ ok: true, session });
    } catch (err) {
      await globalThis.AppLogger.logError('background:login', err);
      sendResponse({ ok: false, error: err?.message || 'Erro no login Google.' });
    }
  })();

  return true;
});


