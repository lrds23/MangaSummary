const mergeMetaFields = (target, source) => {
  if (!source) return target;
  if (!target.title && source.title) target.title = source.title;
  if (!target.genres && source.genres) target.genres = source.genres;
  if (!target.author && source.author) target.author = source.author;
  if (!target.publisher && source.publisher) target.publisher = source.publisher;
  if (!target.coverUrl && source.coverUrl) target.coverUrl = source.coverUrl;
  if (!target.siteStatus && source.siteStatus) target.siteStatus = source.siteStatus;
  if (!target.siteRating && source.siteRating) target.siteRating = Number(source.siteRating) || 0;
  if ((!target.type || target.type === 'Mangá') && source.type) target.type = source.type;
  if (source.latestChapter) {
    const srcNum = parseFloat(String(source.latestChapter).replace(',', '.'));
    const tgtNum = parseFloat(String(target.latestChapter || '').replace(',', '.'));
    if (!target.latestChapter || (Number.isFinite(srcNum) && (Number.isNaN(tgtNum) || srcNum > tgtNum))) {
      target.latestChapter = source.latestChapter;
      if (source.latestChapterUrl) target.latestChapterUrl = source.latestChapterUrl;
    }
  }
  if (Array.isArray(source.altTitles) && source.altTitles.length) {
    target.altTitles = mergeAlts(target.altTitles, source.altTitles);
  }
  if (Array.isArray(source.relations) && source.relations.length) {
    target.relations = mergeRels(target.relations, source.relations);
  }
  return target;
};

const enrichReadingFromSeriesPage = async (readingId, options = {}) => {
  const { forceRefresh = false, rules: providedRules = null } = options;
  try {
    const stored = await chrome.storage.local.get(READINGS_KEY);
    const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
    const idx = readings.findIndex((r) => r.id === readingId);
    if (idx < 0) return false;

    const item = readings[idx];
    const currentAuthorInvalid = !item.author || isSiteOrInvalidAuthor(item.author, '', item.url, item.publisher);
    const needsEnrich =
      !item.genres ||
      currentAuthorInvalid ||
      !item.coverUrl ||
      !item.siteStatus ||
      !item.latestChapter ||
      !Array.isArray(item.altTitles) ||
      item.altTitles.length === 0 ||
      !Array.isArray(item.relations);
    if (!forceRefresh && !needsEnrich) return false;

    let meta = {
      title: '',
      type: '',
      author: '',
      genres: '',
      publisher: '',
      coverUrl: '',
      siteStatus: '',
      siteRating: 0,
      latestChapter: '',
      latestChapterUrl: '',
      altTitles: [],
      relations: []
    };
    let scrapedTitle = '';
    const altMangaDexUrl = Array.isArray(item.altUrls)
      ? item.altUrls.find((u) => /mangadex\.org/i.test(typeof u === 'string' ? u : u?.url || ''))
      : '';
    const mangaDexUrl = /mangadex\.org/i.test(item.url)
      ? item.url
      : typeof altMangaDexUrl === 'string'
      ? altMangaDexUrl
      : altMangaDexUrl?.url || '';

    if (mangaDexUrl) {
      meta = mergeMetaFields(meta, await fetchMangaDexMetadata(mangaDexUrl));
    } else {
      const seriesUrl = getSeriesPageUrl(item.url) || globalThis.SiteRules.getSeriesUrl(item.url);
      if (seriesUrl && /^https?:\/\//i.test(seriesUrl)) {
        try {
          const res = await fetchWithTimeout(
            seriesUrl,
            { headers: { Accept: 'text/html,application/xhtml+xml' } },
            7000
          );
          if (res.ok) {
            const html = await res.text();
            const scraped = extractSeriesMetadataFromHtml(html, seriesUrl);
            if (scraped?.title && !isSiteOrGenericTitle(scraped.title, item.url)) {
              scrapedTitle = scraped.title;
            }
            meta = mergeMetaFields(meta, scraped);
          }
        } catch {
          // Scraping failed; fall back to external title search below
        }
      }
    }

    const currentTitleInvalid = isSiteOrGenericTitle(item.title, item.url);
    const slugTitle = deriveTitleFromSlug(item.url);
    const searchTitle =
      (!isSiteOrGenericTitle(meta.title, item.url) && meta.title) ||
      (!currentTitleInvalid && item.title) ||
      slugTitle;

    if (searchTitle) {
      const preferMangaDex = Boolean(mangaDexUrl) || /mangadex\.org/i.test(item.url);
      const apiProviders = preferMangaDex
        ? [
            ...(mangaDexUrl ? [] : [fetchMangaDexMetadataByTitle]),
            fetchAniListMetadata,
            fetchJikanMetadata,
            fetchMangaUpdatesMetadata,
            fetchKitsuMetadata,
            fetchMetronMetadata
          ]
        : [
            fetchAniListMetadata,
            fetchMangaDexMetadataByTitle,
            fetchJikanMetadata,
            fetchMangaUpdatesMetadata,
            fetchKitsuMetadata,
            fetchMetronMetadata
          ];
      const settled = await Promise.allSettled(apiProviders.map((fn) => fn(searchTitle)));
      for (const res of settled) {
        if (res.status === 'fulfilled' && res.value) {
          meta = mergeMetaFields(meta, res.value);
        }
      }
    }

    if (!meta.latestChapter) {
      let rules = providedRules;
      if (!rules) {
        const rulesStored = await chrome.storage.local.get(SITE_RULES_KEY);
        rules =
          rulesStored[SITE_RULES_KEY] && typeof rulesStored[SITE_RULES_KEY] === 'object'
            ? rulesStored[SITE_RULES_KEY]
            : {};
      }
      const chapCheck = await checkSingleReadingChapter(item, rules);
      if (chapCheck?.latestChapter) {
        meta = mergeMetaFields(meta, chapCheck);
      }
    }

    if (isSiteOrGenericTitle(meta.title, item.url)) {
      meta.title = currentTitleInvalid ? slugTitle : '';
    }

    const siteTitleEntries = [];
    if (item.title && !isSiteOrGenericTitle(item.title, item.url)) {
      siteTitleEntries.push({ title: item.title, source: 'site' });
    }
    if (scrapedTitle) {
      siteTitleEntries.push({ title: scrapedTitle, source: 'site' });
    }

    const applyEnrichmentToReading = (targetItem) => {
      const next = { ...targetItem };
      let didChange = false;

      if (
        meta.title &&
        !isSiteOrGenericTitle(meta.title, targetItem.url) &&
        (!next.title || isSiteOrGenericTitle(next.title, targetItem.url))
      ) {
        next.title = meta.title;
        didChange = true;
      }

      if (meta.coverUrl && String(meta.coverUrl).trim() && meta.coverUrl !== next.coverUrl) {
        next.coverUrl = String(meta.coverUrl).trim();
        didChange = true;
      }
      if (
        meta.author &&
        String(meta.author).trim() &&
        !isSiteOrInvalidAuthor(meta.author, '', targetItem.url, meta.publisher || next.publisher) &&
        meta.author !== next.author
      ) {
        next.author = String(meta.author).trim();
        didChange = true;
      }
      if (meta.genres && String(meta.genres).trim() && meta.genres !== next.genres) {
        next.genres = String(meta.genres).trim();
        didChange = true;
      }
      if (meta.siteStatus && String(meta.siteStatus).trim() && meta.siteStatus !== next.siteStatus) {
        next.siteStatus = String(meta.siteStatus).trim();
        didChange = true;
      }
      if (next.siteStatus === 'Hiatus' && next.releaseDay !== 'hiatus') {
        next.releaseDay = 'hiatus';
        didChange = true;
      }
      const nextSiteRating = Number(meta.siteRating);
      if (Number.isFinite(nextSiteRating) && nextSiteRating > 0 && nextSiteRating !== Number(next.siteRating)) {
        next.siteRating = nextSiteRating;
        didChange = true;
      }
      if (meta.type && String(meta.type).trim() && meta.type !== next.type) {
        next.type = String(meta.type).trim();
        didChange = true;
      }
      if (meta.latestChapter && String(meta.latestChapter).trim()) {
        const cleanLatest = String(meta.latestChapter).trim();
        const metaLatNum = parseFloat(cleanLatest.replace(',', '.'));
        if (Number.isFinite(metaLatNum) && metaLatNum > 0) {
          if (cleanLatest !== next.latestChapter) {
            next.latestChapter = cleanLatest;
            didChange = true;
          }
          if (meta.latestChapterUrl && meta.latestChapterUrl !== next.latestChapterUrl) {
            next.latestChapterUrl = meta.latestChapterUrl;
            didChange = true;
          }
        }
      }
      if (!next.publisher && meta.publisher) {
        next.publisher = meta.publisher;
        didChange = true;
      }

      const nextAltTitles = mergeAlts(next.altTitles, siteTitleEntries, meta.altTitles);
      const prevAltJson = JSON.stringify(normAltTitles(next.altTitles));
      const nextAltJson = JSON.stringify(nextAltTitles);
      if (prevAltJson !== nextAltJson) {
        next.altTitles = nextAltTitles;
        didChange = true;
      }

      const nextRelations = mergeRels(next.relations, meta.relations);
      const prevRelJson = JSON.stringify(normRelations(next.relations));
      const nextRelJson = JSON.stringify(nextRelations);
      if (!Array.isArray(next.relations) || prevRelJson !== nextRelJson) {
        next.relations = nextRelations;
        didChange = true;
      }

      if (globalThis.ReadingExtras?.applyAutoCompleteReadingStatus?.(next, targetItem.previousStatus || targetItem.status)) {
        didChange = true;
      }

      return { mergedItem: next, didChange };
    };

    const preview = applyEnrichmentToReading(item);
    if (!preview.didChange) return false;

    // Re-read fresh readings before writing to avoid overwriting concurrent updates
    const freshStored = await chrome.storage.local.get(READINGS_KEY);
    const freshReadings = Array.isArray(freshStored[READINGS_KEY]) ? freshStored[READINGS_KEY] : [];
    const freshIdx = freshReadings.findIndex((r) => r.id === readingId);
    if (freshIdx < 0) return false;

    const currentFresh = freshReadings[freshIdx];
    const oldCoverUrl = currentFresh.coverUrl || '';
    const { mergedItem: merged, didChange } = applyEnrichmentToReading(currentFresh);
    if (!didChange) return false;

    if (oldCoverUrl && merged.coverUrl && oldCoverUrl !== merged.coverUrl) {
      await invalidateExtCoverCache(oldCoverUrl);
    }

    merged.updatedAt = Date.now();
    freshReadings[freshIdx] = merged;
    await chrome.storage.local.set({ [READINGS_KEY]: freshReadings });
    await pushItemToSupabase(merged);
    return true;
  } catch (err) {
    await globalThis.AppLogger.logError('background:enrichSeries', err);
    return false;
  }
};

const refreshAllReadingsMetadata = async () => {
  const stored = await chrome.storage.local.get([READINGS_KEY, SITE_RULES_KEY]);
  const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
  const rules =
    stored[SITE_RULES_KEY] && typeof stored[SITE_RULES_KEY] === 'object' ? stored[SITE_RULES_KEY] : {};
  let updatedCount = 0;
  const BATCH_SIZE = 4;
  const totalCount = readings.length;
  let processedCount = 0;

  const emitMetaProgress = () => {
    try {
      Promise.resolve(
        chrome.runtime.sendMessage({
          type: 'REFRESH_META_PROGRESS',
          current: processedCount,
          total: totalCount
        })
      ).catch(() => {});
    } catch {}
  };

  if (totalCount > 0) emitMetaProgress();

  for (let i = 0; i < readings.length; i += BATCH_SIZE) {
    const batch = readings.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (item) => {
        const ok = await enrichReadingFromSeriesPage(item.id, { forceRefresh: true, rules });
        processedCount += 1;
        emitMetaProgress();
        return ok;
      })
    );
    updatedCount += results.filter(Boolean).length;
  }

  return { updatedCount, totalCount: readings.length };
};

