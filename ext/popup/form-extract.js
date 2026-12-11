// Find existing reading matching extracted site+series or title
const findExistingMatch = (extracted) => {
  if (globalThis.SiteRules && globalThis.SiteRules.findMatchingReading) {
    return globalThis.SiteRules.findMatchingReading(readings, extracted);
  }
  const normTitle = normalizeText(extracted.title);
  return readings.find((r) => {
    if (extracted.url && r.url === extracted.url) return true;
    if (normTitle && normalizeText(r.title) === normTitle) return true;
    return false;
  });
};

// Extract metadata from active tab
const isSiteOrInvalidAuthor = (val, rawUrl = '', publisher = '') => {
  const clean = String(val || '').replace(/\s+/g, ' ').trim();
  if (!clean || /^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?)$/i.test(clean)) return true;
  const compact = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  const norm = compact(clean);
  if (!norm || norm.length < 2) return true;
  if (/^(?:admin|staff|team|editor|redacao|scan|scans|uploader|unknown|anonimo|anonymous)$/i.test(norm)) {
    return true;
  }
  try {
    const hostCompact = new URL(rawUrl).hostname
      .replace(/^www\./i, '')
      .replace(/\.[a-z]{2,}$/i, '')
      .replace(/[^a-z0-9]/g, '')
      .toLowerCase();
    if (hostCompact && hostCompact.length >= 4 && (norm === hostCompact || norm.includes(hostCompact))) {
      return true;
    }
  } catch {
    // Ignore invalid URL
  }
  const pubCompact = compact(publisher);
  if (pubCompact && pubCompact.length >= 4 && norm === pubCompact) return true;
  return false;
};

const extractFromActiveTab = async (options = {}) => {
  const preferExtractedTitle = Boolean(options && options.preferExtractedTitle);
  const autoSwitchToList = Boolean(options && options.autoSwitchToList);
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !tab.url) {
      if (autoSwitchToList) switchTab('list');
      else setBanner('warn', 'Nenhuma aba ativa encontrada.');
      return;
    }

    if (!/^https?:\/\//i.test(tab.url)) {
      if (autoSwitchToList) switchTab('list');
      else setBanner('warn', 'Página interna do navegador — preencha manualmente.');
      return;
    }

    if (globalThis.SearchEngines && tab.url) {
      const host = (() => {
        try {
          return new URL(tab.url).hostname.replace(/^www\./i, '').toLowerCase();
        } catch {
          return '';
        }
      })();
      if (host) {
        globalThis.SearchEngines.captureFromUrl(tab.url, [host]).then(() => renderEngines()).catch(() => {});
      }
    }

    if (isNonReadingPage(tab.url)) {
      clearForm();
      autoTrackBanner.classList.add('hidden');
      if (autoSwitchToList) {
        switchTab('list');
      } else {
        setBanner('info', 'Página inicial do site — abra uma obra ou capítulo para extrair.');
      }
      return;
    }

    if (globalThis.SiteRules) {
      const rule = await globalThis.SiteRules.getRuleForUrl(tab.url);
      if (rule && rule.regex) {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: (r) => {
            globalThis.__MANGA_SITE_RULE__ = r;
          },
          args: [rule.regex]
        });
      }
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['ext/extractor/ld.js', 'ext/extractor/title.js', 'ext/extractor/meta.js', 'ext/extractor/status.js', 'extractor.js']
    });

    const data = results && results.length && results[results.length - 1].result;
    if (!data) {
      if (autoSwitchToList) {
        switchTab('list');
        return;
      }
      urlInput.value = tab.url;
      titleInput.value = tab.title || '';
      syncTitleTooltip();
      setBanner('warn', 'Não foi possível extrair detalhes. Preencha manualmente.');
      return;
    }

    if (data.chapter) {
      const curNum = parseFloat(String(data.chapter).replace(',', '.')) || 0;
      const latNum = parseFloat(String(data.latestChapter || '').replace(',', '.')) || 0;
      if (!latNum || latNum <= curNum + 1) {
        const bgRes = await new Promise((resolve) => {
          chrome.runtime.sendMessage(
            { type: 'SCRAPE_SERIES_LATEST', url: data.url || tab.url, chapter: data.chapter, latestChapter: data.latestChapter },
            (resp) => resolve(chrome.runtime.lastError ? null : resp)
          );
        });
        const bgNum = parseFloat(String(bgRes?.latestChapter || '').replace(',', '.')) || 0;
        if (bgNum > latNum) {
          data.latestChapter = bgRes.latestChapter;
          if (bgRes.latestChapterUrl) data.latestChapterUrl = bgRes.latestChapterUrl;
        }
      }
    }

    // Check if site looks like a comic/manga reader and offer auto-tracking
    try {
      currentTabHost = new URL(tab.url).hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      currentTabHost = '';
    }

    if (currentTabHost) {
      const domStored = await chrome.storage.local.get([AUTO_DOMAINS_KEY, IGNORED_DOMAINS_KEY]);
      const autoDomains = Array.isArray(domStored[AUTO_DOMAINS_KEY]) ? domStored[AUTO_DOMAINS_KEY] : [];
      const ignoredDomains = Array.isArray(domStored[IGNORED_DOMAINS_KEY]) ? domStored[IGNORED_DOMAINS_KEY] : [];

      const looksLikeReader =
        Boolean(data.chapter) ||
        /manga|manhwa|manhua|webtoon|comic|chapter|cap[ií]tulo|leitor/i.test(
          `${tab.url} ${data.type} ${data.genres}`
        );

      if (looksLikeReader && !autoDomains.includes(currentTabHost) && !ignoredDomains.includes(currentTabHost)) {
        autoTrackText.textContent = `Site de leitura (${currentTabHost}). Gravar capítulos automaticamente?`;
        autoTrackBanner.classList.remove('hidden');
      } else {
        autoTrackBanner.classList.add('hidden');
      }
    }

    if (data.chapter && data.url && globalThis.SiteRules) {
      const learned = await globalThis.SiteRules.learnFromUrl(data.url, data.chapter);
      siteRulesCache = await globalThis.SiteRules.getAllRules();
      if (learned) await pushRulesIfEnabled();
    }

    const baseSeriesUrl = globalThis.SiteRules
      ? globalThis.SiteRules.getSeriesUrl(data.url || tab.url)
      : data.url || tab.url;

    if (data.searchTemplate && globalThis.SearchEngines?.registerDiscoveredTemplate) {
      Promise.resolve(
        globalThis.SearchEngines.registerDiscoveredTemplate({
          url: data.url || tab.url,
          name: data.siteName || data.publisher || '',
          template: data.searchTemplate
        })
      )
        .then((res) => {
          if (res?.created && res.engine && window.SupabaseSync?.upsertSearchEngine) {
            syncCloudAction(
              () => window.SupabaseSync.upsertSearchEngine(res.engine),
              'popup:engineAutoSync',
              'engines'
            );
          }
          return renderEngines();
        })
        .catch(() => {});
    }

    const existing = findExistingMatch(data);
    const hasReadingSignal =
      Boolean(existing) ||
      Boolean(data.chapter) ||
      Boolean(data.latestChapter) ||
      Boolean(globalThis.SiteRules?.hasChapterInUrl?.(tab.url)) ||
      /manga|manhwa|manhua|webtoon|comic|series|title|chapter|cap[ií]tulo|leitor|reader/i.test(
        `${tab.url} ${data.type || ''} ${data.genres || ''}`
      );
    if (autoSwitchToList && !hasReadingSignal) {
      clearForm();
      switchTab('list');
      return;
    }
    forceSaveAsNew = false;
    if (existing) {
      const cleanExistingUrl = globalThis.SiteRules
        ? globalThis.SiteRules.getSeriesUrl(existing.url || baseSeriesUrl)
        : existing.url || baseSeriesUrl;
      const existingTitleClean = String(existing.title || '').trim();
      const extractedTitleClean = String(data.title || '').trim();
      const isCleanerPrefix =
        Boolean(extractedTitleClean) &&
        existingTitleClean.length > extractedTitleClean.length &&
        existingTitleClean.toLowerCase().startsWith(extractedTitleClean.toLowerCase()) &&
        /^\s*[-–—\|•·:]/.test(existingTitleClean.slice(extractedTitleClean.length));
      const nextTitle =
        (preferExtractedTitle || isCleanerPrefix) && extractedTitleClean
          ? extractedTitleClean
          : existingTitleClean || extractedTitleClean;
      const mergedAltTitles = mergeAltTitles(
        existing.altTitles,
        extractedTitleClean ? [{ title: extractedTitleClean, source: 'site' }] : [],
        existingTitleClean && nextTitle !== existingTitleClean
          ? [{ title: existingTitleClean, source: 'site' }]
          : []
      );
      const mergedRelations = mergeRelations(existing.relations, data.relations);
      populateForm({
        ...existing,
        title: nextTitle,
        altTitles: mergedAltTitles,
        relations: mergedRelations,
        url: baseSeriesUrl || cleanExistingUrl,
        chapter: data.chapter || existing.chapter,
        latestChapter: data.latestChapter || existing.latestChapter || '',
        publisher: existing.publisher || data.publisher,
        siteStatus: existing.siteStatus || data.siteStatus || '',
        author:
          isSiteOrInvalidAuthor(existing.author, baseSeriesUrl || cleanExistingUrl, existing.publisher || data.publisher) && data.author
            ? data.author
            : existing.author || data.author,
        genres: existing.genres || data.genres,
        coverUrl: existing.coverUrl || data.coverUrl
      });
      const capInfo = existing.chapter ? `Cap. ${existing.chapter}` : 'salva';
      setBanner('update', `Obra já na lista (${capInfo}). Salvando atualizará.`, true);
    } else {
      const scrapedTitle = String(data.title || '').trim();
      populateForm({
        id: '',
        url: baseSeriesUrl,
        title: data.title || tab.title || '',
        altTitles: scrapedTitle ? normalizeAltTitles([{ title: scrapedTitle, source: 'site' }]) : [],
        relations: normalizeRelations(data.relations),
        chapter: data.chapter || '',
        latestChapter: data.latestChapter || '',
        type: data.type || 'Mangá',
        publisher: data.publisher || '',
        status: 'Lendo',
        siteStatus: data.siteStatus || '',
        author: data.author || '',
        genres: data.genres || '',
        coverUrl: data.coverUrl || '',
        notes: ''
      });
      setBanner('info', 'Dados extraídos automaticamente do site.');
    }

    const skipEnrich = Boolean(options && options.skipEnrich);
    const formTitleAfterExtract = (titleInput?.value || '').trim();
    const formEntryIdAfterExtract = entryIdInput ? entryIdInput.value.trim() : '';
    const formUrlAfterExtract = (urlInput?.value || '').trim();
    if (!skipEnrich && formTitleAfterExtract && globalThis.ReadingExtras?.fetchMetadataByTitle) {
      globalThis.ReadingExtras.fetchMetadataByTitle(formTitleAfterExtract, formUrlAfterExtract)
        .then((meta) => {
          if (!meta) return;
          const curTitle = (titleInput?.value || '').trim();
          const curId = entryIdInput ? entryIdInput.value.trim() : '';
          if (curId !== formEntryIdAfterExtract) return;
          if (normalizeText(curTitle) !== normalizeText(formTitleAfterExtract)) return;

          if (Array.isArray(meta.altTitles) && meta.altTitles.length > 0) {
            renderAltTitlesEditor(mergeAltTitles(currentAltTitles, meta.altTitles));
          }
          if (Array.isArray(meta.relations) && meta.relations.length > 0) {
            renderRelationsEditor(mergeRelations(currentRelations, meta.relations));
          }
        })
        .catch(() => {});
    }
  } catch (err) {
    if (globalThis.AppLogger) {
      globalThis.AppLogger.logError('popup:extractFromActiveTab', err);
    }
    setBanner('warn', 'Site bloqueou leitura automática — preencha manualmente.');
  }
};

