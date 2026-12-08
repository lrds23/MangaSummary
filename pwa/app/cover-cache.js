  const COVER_STRATEGY_KEY = 'pwa_cover_strategy_v1';
  const IMAGE_CACHE_NAME = 'chaptrack-pwa-images-v1';
  const COVER_STRATEGIES = ['direct', 'wsrv', 'wsrv_min', 'alt_proxy'];
  const coverRetryNonces = new Map();

  const normalizeCoverUrl = (rawUrl) => {
    const trimmed = String(rawUrl || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : '';
  };

  const buildWsrvCoverUrl = (rawUrl) =>
    `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&output=webp`;

  const buildWsrvMinCoverUrl = (rawUrl) =>
    `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}`;

  const buildAltProxyCoverUrl = (rawUrl) =>
    `https://images.weserv.nl/?url=${encodeURIComponent(rawUrl)}`;

  const appendCacheBust = (url, nonce) => {
    if (!nonce) return url;
    return `${url}${url.includes('?') ? '&' : '?'}_r=${nonce}`;
  };

  const resolveCoverSrc = (rawUrl, strategy = 'direct', nonce = 0) => {
    let base = rawUrl;
    if (strategy === 'wsrv') base = buildWsrvCoverUrl(rawUrl);
    else if (strategy === 'wsrv_min') base = buildWsrvMinCoverUrl(rawUrl);
    else if (strategy === 'alt_proxy') base = buildAltProxyCoverUrl(rawUrl);
    return appendCacheBust(base, nonce);
  };

  const getCoverFallbackOrder = (startStrategy) => {
    const start = COVER_STRATEGIES.includes(startStrategy) ? startStrategy : 'direct';
    const idx = COVER_STRATEGIES.indexOf(start);
    return COVER_STRATEGIES.map((_, offset) => COVER_STRATEGIES[(idx + offset) % COVER_STRATEGIES.length]);
  };

  const readCoverStrategyMap = () => {
    try {
      const raw = localStorage.getItem(COVER_STRATEGY_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };

  const getCoverStrategy = (rawUrl) => {
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean) return null;
    const map = readCoverStrategyMap();
    const val = map[clean];
    return COVER_STRATEGIES.includes(val) ? val : null;
  };

  const setCoverStrategy = (rawUrl, strategy) => {
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean || !COVER_STRATEGIES.includes(strategy)) return;
    const map = readCoverStrategyMap();
    if (map[clean] === strategy) return;
    map[clean] = strategy;
    try {
      localStorage.setItem(COVER_STRATEGY_KEY, JSON.stringify(map));
    } catch {}
  };

  const attachCoverWithFallback = (imgEl, rawUrl, { nonce = 0, onSuccess, onExhausted } = {}) => {
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean) {
      if (onExhausted) onExhausted();
      return;
    }
    const order = getCoverFallbackOrder(getCoverStrategy(clean) || 'direct');
    let step = 0;
    imgEl.onload = () => {
      const usedStrategy = order[step] || 'direct';
      setCoverStrategy(clean, usedStrategy);
      if (onSuccess) onSuccess(usedStrategy);
    };
    imgEl.onerror = () => {
      step += 1;
      if (step < order.length) {
        imgEl.src = resolveCoverSrc(clean, order[step], nonce);
        return;
      }
      if (onExhausted) onExhausted();
    };
    imgEl.src = resolveCoverSrc(clean, order[0], nonce);
  };

  const invalidatePwaCoverCache = async (rawUrl) => {
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean) return;
    const map = readCoverStrategyMap();
    if (clean in map) {
      delete map[clean];
      try {
        localStorage.setItem(COVER_STRATEGY_KEY, JSON.stringify(map));
      } catch {}
    }
    if ('caches' in window) {
      try {
        const cache = await caches.open(IMAGE_CACHE_NAME);
        await Promise.all([
          cache.delete(clean),
          cache.delete(buildWsrvCoverUrl(clean)),
          cache.delete(buildWsrvMinCoverUrl(clean)),
          cache.delete(buildAltProxyCoverUrl(clean))
        ]);
      } catch {}
    }
  };

  const updateEditCoverPreview = (rawUrl, { bust = false } = {}) => {
    if (!editCoverPreview) return;
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean) {
      editCoverPreview.classList.add('hidden');
      editCoverPreview.removeAttribute('src');
      if (editCoverPlaceholder) editCoverPlaceholder.classList.remove('hidden');
      return;
    }
    const nonce = bust ? Date.now() : 0;
    editCoverPreview.classList.remove('hidden');
    if (editCoverPlaceholder) editCoverPlaceholder.classList.add('hidden');
    attachCoverWithFallback(editCoverPreview, clean, {
      nonce,
      onSuccess: () => {
        if (editCoverPlaceholder) editCoverPlaceholder.classList.add('hidden');
      },
      onExhausted: () => {
        editCoverPreview.classList.add('hidden');
        if (editCoverPlaceholder) editCoverPlaceholder.classList.remove('hidden');
      }
    });
  };

  // Cloud File-Sync Facade Helpers
