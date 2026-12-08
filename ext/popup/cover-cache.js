const appendCoverRetryNonce = (rawUrl, nonce) => {
  if (!rawUrl || !nonce) return rawUrl;
  const sep = rawUrl.includes('?') ? '&' : '?';
  return `${rawUrl}${sep}_r=${nonce}`;
};

const resolveCachedExtCover = async (rawUrl, forceRefresh = false) => {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return rawUrl;
  if (!forceRefresh && coverBlobUrlMap.has(rawUrl)) {
    return coverBlobUrlMap.get(rawUrl);
  }
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(EXT_COVER_CACHE);
      const match = await cache.match(rawUrl);
      if (match) {
        const blob = await match.blob();
        if (blob && blob.size > 0) {
          const prev = coverBlobUrlMap.get(rawUrl);
          if (prev) URL.revokeObjectURL(prev);
          const objUrl = URL.createObjectURL(blob);
          coverBlobUrlMap.set(rawUrl, objUrl);
          return objUrl;
        }
      }
    } catch {
      // Ignore CacheStorage errors
    }
  }
  return rawUrl;
};

const inflightCoverWarmMap = new Map();

const compressCoverBlob = async (blob) => {
  if (!blob || blob.size <= 55 * 1024) return blob;
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
    return blob;
  }
  try {
    const bmp = await createImageBitmap(blob);
    const maxW = 240;
    const scale = bmp.width > maxW ? maxW / bmp.width : 1;
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bmp.close?.();
      return blob;
    }
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const out = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
    return out && out.size > 0 && out.size < blob.size ? out : blob;
  } catch {
    return blob;
  }
};

const warmExtCoverCache = async (rawUrl, forceRefresh = false) => {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return null;
  if (!forceRefresh && inflightCoverWarmMap.has(rawUrl)) {
    return inflightCoverWarmMap.get(rawUrl);
  }
  const task = (async () => {
    const candidates = [
      rawUrl,
      `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&w=240&output=webp`
    ];
    for (const target of candidates) {
      try {
        const res = await fetch(target, {
          cache: forceRefresh ? 'reload' : 'default',
          referrerPolicy: 'no-referrer'
        });
        if (!res.ok) continue;
        const rawBlob = await res.blob();
        if (!rawBlob || rawBlob.size === 0) continue;
        const blob = await compressCoverBlob(rawBlob);
        if (typeof caches !== 'undefined') {
          try {
            const cache = await caches.open(EXT_COVER_CACHE);
            await cache.put(
              rawUrl,
              new Response(blob, {
                status: 200,
                headers: { 'Content-Type': blob.type || 'image/jpeg' }
              })
            );
          } catch {
            // Ignore CacheStorage put errors
          }
        }
        const prev = coverBlobUrlMap.get(rawUrl);
        if (prev) URL.revokeObjectURL(prev);
        const objUrl = URL.createObjectURL(blob);
        coverBlobUrlMap.set(rawUrl, objUrl);
        return objUrl;
      } catch {
        // Try next candidate
      }
    }
    return null;
  })();
  inflightCoverWarmMap.set(rawUrl, task);
  try {
    return await task;
  } finally {
    inflightCoverWarmMap.delete(rawUrl);
  }
};

const preloadAllCachedCovers = async () => {
  const urls = Array.from(
    new Set(
      readings
        .map((r) => String(r?.coverUrl || '').trim())
        .filter((u) => u && /^https?:\/\//i.test(u))
    )
  );
  if (!urls.length) return;
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(EXT_COVER_CACHE);
      await Promise.all(
        urls.map(async (rawUrl) => {
          if (coverBlobUrlMap.has(rawUrl)) return;
          try {
            const match = await cache.match(rawUrl);
            if (!match) return;
            const blob = await match.blob();
            if (blob && blob.size > 0) {
              const objUrl = URL.createObjectURL(blob);
              coverBlobUrlMap.set(rawUrl, objUrl);
            }
          } catch {
            // Ignore single entry error
          }
        })
      );
    } catch {
      // Ignore CacheStorage errors
    }
  }
  const missing = urls.filter((u) => !coverBlobUrlMap.has(u));
  if (missing.length > 0) {
    // Warm missing covers in throttled batches in background
    (async () => {
      const CONCURRENCY = 4;
      for (let i = 0; i < missing.length; i += CONCURRENCY) {
        await Promise.all(missing.slice(i, i + CONCURRENCY).map((u) => warmExtCoverCache(u, false)));
      }
    })();
  }
};

const invalidateExtCoverCache = async (rawUrl) => {
  if (!rawUrl) return;
  const prev = coverBlobUrlMap.get(rawUrl);
  if (prev) {
    URL.revokeObjectURL(prev);
    coverBlobUrlMap.delete(rawUrl);
  }
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(EXT_COVER_CACHE);
      await cache.delete(rawUrl);
    } catch {
      // Ignore CacheStorage delete errors
    }
  }
};

const hideExtLoadingOverlay = () => {
  if (!extLoadingOverlay || extLoadingOverlay.classList.contains('hidden')) return;
  extLoadingOverlay.classList.add('is-hiding');
  setTimeout(() => {
    extLoadingOverlay.classList.add('hidden');
  }, 230);
};

const getReleaseDaysFromForm = () => {
  if (!releaseDaysGroup) return [];
  return Array.from(releaseDaysGroup.querySelectorAll('input[type="checkbox"]:checked'))
    .map((cb) => String(cb.value))
    .filter((v) => v !== '');
};

const setReleaseDaysInForm = (days, legacyDay = '') => {
  if (!releaseDaysGroup) return;
  const normalized = new Set(
    Array.isArray(days) && days.length
      ? days.map((d) => String(d))
      : legacyDay !== undefined && legacyDay !== null && String(legacyDay).trim() !== ''
      ? [String(legacyDay).trim()]
      : []
  );
  releaseDaysGroup.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.checked = normalized.has(String(cb.value));
  });
};

const applyAutoHiatusIfNeeded = () => {
  if (siteStatusInput && siteStatusInput.value === 'Hiatus') {
    if (releasePeriodicityInput) releasePeriodicityInput.value = 'hiatus';
    setReleaseDaysInForm([], '');
  }
};

if (siteStatusInput) {
  siteStatusInput.addEventListener('change', applyAutoHiatusIfNeeded);
}

const getUrlHost = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
};

const getReadingSiteLabel = (item) => {
  const pub = String(item?.publisher || '').trim();
  if (pub) return pub;
  return getUrlHost(item?.url || '');
};

const PERIODICITY_LABELS = {
  weekly: 'Semanal',
  biweekly: 'Quinzenal',
  monthly: 'Mensal',
  bimonthly: 'Bimestral',
  hiatus: 'Hiato'
};

const WEEKDAY_SHORTS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const formatReleaseScheduleSafe = (item) => {
  if (typeof item === 'string' && globalThis.ReadingExtras?.formatReleaseSchedule) {
    return globalThis.ReadingExtras.formatReleaseSchedule(item);
  }
  const days = Array.isArray(item?.releaseDays) && item.releaseDays.length
    ? item.releaseDays.map((d) => String(d))
    : item?.releaseDay !== undefined && item?.releaseDay !== null && String(item.releaseDay).trim() !== ''
    ? [String(item.releaseDay).trim()]
    : [];
  const dayLabels = days
    .map((d) => WEEKDAY_SHORTS[Number(d)])
    .filter(Boolean);
  const periodKey = item?.releasePeriodicity || '';
  const period =
    PERIODICITY_LABELS[periodKey] ||
    (periodKey && globalThis.ReadingExtras?.formatReleaseSchedule
      ? globalThis.ReadingExtras.formatReleaseSchedule(periodKey)
      : '');
  if (dayLabels.length && period && periodKey !== 'weekly') {
    return `${dayLabels.join('/')} (${period})`;
  }
  if (dayLabels.length) return dayLabels.join('/');
  if (period) return period;
  if (globalThis.ReadingExtras?.formatReleaseSchedule && item?.mode) {
    return globalThis.ReadingExtras.formatReleaseSchedule(item);
  }
  return '';
};

const isReleaseTodaySafe = (item) => {
  if (globalThis.ReadingExtras?.isReleaseToday) {
    return Boolean(globalThis.ReadingExtras.isReleaseToday(item));
  }
  const todayStr = String(new Date().getDay());
  const days = Array.isArray(item?.releaseDays) && item.releaseDays.length
    ? item.releaseDays.map((d) => String(d))
    : item?.releaseDay !== undefined && item?.releaseDay !== null && String(item.releaseDay).trim() !== ''
    ? [String(item.releaseDay).trim()]
    : [];
  return days.includes(todayStr);
};

let coverPreviewSeq = 0;
const updateCoverPreview = (url, forceRefresh = false) => {
  const seq = ++coverPreviewSeq;
  const showPreviewImgs = (srcUrl) => {
    if (coverPreviewImg) {
      coverPreviewImg.referrerPolicy = 'no-referrer';
      coverPreviewImg.src = srcUrl;
      coverPreviewImg.classList.remove('hidden');
    }
    if (coverPlaceholder) coverPlaceholder.classList.add('hidden');
  };
  const hidePreviewImgs = () => {
    if (coverPreviewImg) {
      coverPreviewImg.src = '';
      coverPreviewImg.classList.add('hidden');
    }
    if (coverPlaceholder) coverPlaceholder.classList.remove('hidden');
  };

  const applyPreviewSrc = (srcUrl, rawUrl) => {
    if (seq !== coverPreviewSeq) return;
    showPreviewImgs(srcUrl);
    let triedWarmFallback = srcUrl.startsWith('blob:');
    const onLoaded = () => {
      if (seq !== coverPreviewSeq) return;
      if (srcUrl && !srcUrl.startsWith('blob:')) {
        warmExtCoverCache(rawUrl, false);
      }
    };
    const onFailed = async () => {
      if (seq !== coverPreviewSeq) return;
      if (!triedWarmFallback) {
        triedWarmFallback = true;
        const fallbackUrl = await warmExtCoverCache(rawUrl, false);
        if (seq !== coverPreviewSeq) return;
        if (fallbackUrl) {
          showPreviewImgs(fallbackUrl);
          return;
        }
      }
      hidePreviewImgs();
    };
    if (coverPreviewImg) {
      coverPreviewImg.onload = onLoaded;
      coverPreviewImg.onerror = onFailed;
    }
  };

  if (url && /^https?:\/\//i.test(url)) {
    if (!forceRefresh && coverBlobUrlMap.has(url)) {
      applyPreviewSrc(coverBlobUrlMap.get(url), url);
      return;
    }
    if (forceRefresh) {
      (async () => {
        await invalidateExtCoverCache(url);
        const refreshed = await warmExtCoverCache(url, true);
        applyPreviewSrc(refreshed || appendCoverRetryNonce(url, Date.now()), url);
      })();
      return;
    }
    resolveCachedExtCover(url, false).then((resolved) => {
      applyPreviewSrc(resolved, url);
    });
  } else {
    hidePreviewImgs();
  }
};

