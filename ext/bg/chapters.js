const fetchWithTimeout = async (url, options = {}, timeoutMs = 4500) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const scrapeSeriesPageLatestChapter = async (item, curNum, host, rule) => {
  const seriesUrl = globalThis.SiteRules.getSeriesUrl(item.url);
  if (!seriesUrl || !/^https?:\/\//i.test(seriesUrl)) return null;

  try {
    const res = await fetchWithTimeout(
      seriesUrl,
      {
        redirect: 'follow',
        headers: { Accept: 'text/html,application/xhtml+xml' }
      },
      5000
    );
    if (!res.ok) return null;

    const finalSeriesUrl = res.url || seriesUrl;
    const seriesMatchSlug = getSeriesMatchSlug(finalSeriesUrl) || getSeriesMatchSlug(item.url);
    const html = await res.text();
    const linkMatches = html.matchAll(/<a\b[^>]*href=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi);

    let maxNum = 0;
    let maxChapStr = '';
    let maxUrl = '';

    for (const m of linkMatches) {
      const rawHref = m[1].trim();
      if (!rawHref || /^(?:javascript|mailto|tel):/i.test(rawHref)) continue;

      let absUrl = '';
      try {
        absUrl = new URL(rawHref, finalSeriesUrl).href;
      } catch {
        continue;
      }

      if (!/^https?:\/\//i.test(absUrl) || absUrl === finalSeriesUrl) continue;
      const linkHost = getHostname(absUrl);
      if (host && linkHost && linkHost !== host) continue;
      if (seriesMatchSlug && seriesMatchSlug.length >= 4) {
        try {
          if (!new URL(absUrl).pathname.toLowerCase().includes(seriesMatchSlug)) continue;
        } catch {
          continue;
        }
      }

      let chapStr = extractChapterFromLinkUrl(absUrl, rule);
      if (!chapStr) {
        const hrefMatch =
          rawHref.match(/\/chapter[-_/]?(\d+(?:\.\d+)?)/i) ||
          rawHref.match(/cap[íi]tulo[-_/\s]*(\d+(?:\.\d+)?)/i) ||
          rawHref.match(/ch(?:ap)?\.?[-_/\s]*(\d+(?:\.\d+)?)/i);
        if (hrefMatch) chapStr = hrefMatch[1];
      }
      if (!chapStr) {
        const linkText = decodeHtmlEntities(stripTags(m[2]));
        const textMatch = linkText.match(
          /(?:chapter[-_/]?(\d+(?:\.\d+)?)|cap[íi]tulo\s*(\d+(?:\.\d+)?)|ch(?:ap)?\.?\s*(\d+(?:\.\d+)?))/i
        );
        if (textMatch) {
          chapStr = textMatch[1] || textMatch[2] || textMatch[3] || '';
        }
      }

      if (!chapStr) continue;
      const num = parseFloat(String(chapStr).replace(',', '.'));
      if (Number.isFinite(num) && num > 0 && num < 50000 && num > maxNum) {
        maxNum = num;
        maxChapStr = String(chapStr).replace(',', '.');
        maxUrl = absUrl;
      }
    }

    if (maxNum > 0 && maxUrl && (maxNum >= curNum || !item.latestChapter)) {
      return {
        latestChapter: maxChapStr,
        latestChapterUrl: maxUrl
      };
    }
  } catch {
    // Fall back to curNum + 1 probe
  }
  return null;
};

const checkSingleReadingChapter = async (item, rules) => {
  const curNum = parseFloat(String(item.chapter || '').replace(',', '.'));
  if (Number.isNaN(curNum) || !item.url) return null;

  try {
    const host = getHostname(item.url);

    // 1. MangaDex API check
    if (host === 'mangadex.org' || host.endsWith('.mangadex.org')) {
      let mangaId = '';
      const titleMatch = item.url.match(/mangadex\.org\/title\/([0-9a-f-]{36})/i);
      const chapMatch = item.url.match(/mangadex\.org\/chapter\/([0-9a-f-]{36})/i);

      if (titleMatch) {
        mangaId = titleMatch[1];
      } else if (chapMatch) {
        const chapRes = await fetchWithTimeout(`https://api.mangadex.org/chapter/${chapMatch[1]}`, {}, 4500);
        if (chapRes.ok) {
          const chapJson = await chapRes.json();
          const rel = (chapJson?.data?.relationships || []).find((r) => r.type === 'manga');
          if (rel) mangaId = rel.id;
        }
      }

      if (!mangaId) return null;

      const feedRes = await fetchWithTimeout(
        `https://api.mangadex.org/manga/${mangaId}/feed?translatedLanguage[]=pt-br&translatedLanguage[]=en&order[chapter]=desc&limit=20`,
        {},
        4500
      );
      if (!feedRes.ok) return null;
      const feedJson = await feedRes.json();
      const entries = Array.isArray(feedJson?.data) ? feedJson.data : [];
      let candidate = null;
      let bestNum = -Infinity;
      for (const e of entries) {
        const num = parseFloat(String(e?.attributes?.chapter || '').replace(',', '.'));
        if (!Number.isFinite(num) || num <= 0) continue;
        if (
          num > bestNum ||
          (num === bestNum &&
            e?.attributes?.translatedLanguage === 'pt-br' &&
            candidate?.attributes?.translatedLanguage !== 'pt-br')
        ) {
          bestNum = num;
          candidate = e;
        }
      }

      if (candidate?.attributes?.chapter && (bestNum >= curNum || !item.latestChapter)) {
        return {
          latestChapter: String(candidate.attributes.chapter).replace(',', '.'),
          latestChapterUrl: candidate.id
            ? `https://mangadex.org/chapter/${candidate.id}`
            : `https://mangadex.org/title/${mangaId}`
        };
      }
      return null;
    }

    // 2. Series-page chapter scraping for non-MangaDex sites
    const rule = host ? rules[host] : null;
    const scrapedLatest = await scrapeSeriesPageLatestChapter(item, curNum, host, rule);
    if (scrapedLatest) {
      return scrapedLatest;
    }

    // 3. Fallback: Learned SiteRules or common comic/series/manga path patterns (curNum + 1 probe)
    const hasKnownPath = /\/(?:comics|series|manga)\//i.test(item.url) || globalThis.SiteRules.hasChapterInUrl(item.url);
    if (!rule && !hasKnownPath) return null;

    const nextChap = String(Math.floor(curNum) + 1);
    const nextUrl = globalThis.SiteRules.ensureChapterUrl(item.url, nextChap, rule);
    if (!nextUrl || nextUrl === item.url) return null;

    const res = await fetchWithTimeout(
      nextUrl,
      {
        redirect: 'follow',
        headers: { Accept: 'text/html,application/xhtml+xml' }
      },
      4500
    );
    if (!res.ok) return null;

    const finalUrl = res.url || nextUrl;
    const stillHasChapter =
      globalThis.SiteRules.hasChapterInUrl(finalUrl) || finalUrl.includes(nextChap);
    if (!stillHasChapter || isNonReadingPage(finalUrl)) return null;

    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1] : '';
    if (/(?:404|page not found|not found|p[áa]gina n[ãa]o encontrada)/i.test(pageTitle)) {
      return null;
    }

    return {
      latestChapter: nextChap,
      latestChapterUrl: nextUrl
    };
  } catch {
    return null;
  }
};

const checkNewChapters = async (forceNotify = false) => {
  const stored = await chrome.storage.local.get([
    READINGS_KEY,
    SITE_RULES_KEY,
    NOTIFY_NEW_CHAPTERS_KEY
  ]);
  const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
  const rules =
    stored[SITE_RULES_KEY] && typeof stored[SITE_RULES_KEY] === 'object' ? stored[SITE_RULES_KEY] : {};
  const shouldNotify = forceNotify || stored[NOTIFY_NEW_CHAPTERS_KEY] !== false;

  const candidates = readings
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => {
      if (item.status !== 'Lendo') return false;
      const num = parseFloat(String(item.chapter || '').replace(',', '.'));
      return !Number.isNaN(num);
    });

  let anyChanged = false;
  const changedItems = [];
  const newlyFound = [];
  const CONCURRENCY = 3;
  const totalCandidates = candidates.length;
  let processedCandidates = 0;

  const emitCheckProgress = () => {
    try {
      Promise.resolve(
        chrome.runtime.sendMessage({
          type: 'CHECK_CHAPTERS_PROGRESS',
          current: processedCandidates,
          total: totalCandidates
        })
      ).catch(() => {});
    } catch {}
  };

  if (totalCandidates > 0) emitCheckProgress();

  for (let i = 0; i < candidates.length; i += CONCURRENCY) {
    const batch = candidates.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async ({ item, index }) => {
        const res = await checkSingleReadingChapter(item, rules);
        processedCandidates += 1;
        emitCheckProgress();
        return { item, index, res };
      })
    );

    for (const { item, index, res } of results) {
      if (!res) continue;
      const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
      const resNum = parseFloat(String(res.latestChapter || '').replace(',', '.'));
      if (Number.isNaN(resNum)) continue;
      if (
        (!item.latestChapter || resNum >= curNum) &&
        (item.latestChapter !== res.latestChapter ||
          item.latestChapterUrl !== res.latestChapterUrl)
      ) {
        readings[index] = {
          ...item,
          latestChapter: res.latestChapter,
          latestChapterUrl: res.latestChapterUrl,
          updatedAt: Date.now()
        };
        anyChanged = true;
        changedItems.push(readings[index]);
        if (!Number.isNaN(curNum) && resNum > curNum) {
          newlyFound.push(readings[index]);
        }
      }
    }
  }

  if (anyChanged) {
    await chrome.storage.local.set({ [READINGS_KEY]: readings });
    await Promise.all(changedItems.map((updatedItem) => pushItemToSupabase(updatedItem)));
    for (const item of newlyFound) {
      await addAppNotification({
        id: 'chap_' + item.id + '_' + item.latestChapter,
        type: 'chapter',
        title: item.title,
        message: 'Próximo capítulo disponível: Cap. ' + item.latestChapter,
        url: item.latestChapterUrl || item.url || '',
        readingId: item.id,
        chapter: item.latestChapter
      });
    }
  }

  if (newlyFound.length > 0 && shouldNotify && chrome.notifications?.create) {
    const summary =
      newlyFound.length === 1
        ? `${newlyFound[0].title} — Cap. ${newlyFound[0].latestChapter}`
        : `${newlyFound
            .slice(0, 3)
            .map((r) => `${r.title} (Cap. ${r.latestChapter})`)
            .join(', ')}${newlyFound.length > 3 ? ` e +${newlyFound.length - 3}` : ''}`;

    const targetUrl = newlyFound[0].latestChapterUrl || newlyFound[0].url || '';
    const notifId = targetUrl
      ? `new-chap::${encodeURIComponent(targetUrl)}`
      : `new-chapters-${Date.now()}`;

    chrome.notifications.create(notifId, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title:
        newlyFound.length === 1
          ? 'Novo capítulo disponível!'
          : `${newlyFound.length} novos capítulos disponíveis!`,
      message: summary
    });
  } else if (newlyFound.length === 0 && forceNotify && chrome.notifications?.create) {
    chrome.notifications.create(`no-new-chapters-${Date.now()}`, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'ChapTrack',
      message: 'Nenhum capítulo novo encontrado no momento.'
    });
  }

  return newlyFound.length;
};

if (chrome.notifications?.onClicked) {
  chrome.notifications.onClicked.addListener((notifId) => {
    if (typeof notifId === 'string' && notifId.startsWith('new-chap::')) {
      const targetUrl = decodeURIComponent(notifId.slice('new-chap::'.length));
      if (/^https?:\/\//i.test(targetUrl) && chrome.tabs?.create) {
        chrome.tabs.create({ url: targetUrl });
      }
      chrome.notifications.clear?.(notifId);
    }
  });
}

const ensureCheckChaptersAlarm = () => {
  if (chrome.alarms?.create) {
    chrome.alarms.create(CHECK_CHAPTERS_ALARM, { periodInMinutes: 360 });
  }
};

