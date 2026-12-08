  const COVER_STRATEGY_KEY = 'pwa_cover_strategy_v1';
  const IMAGE_CACHE_NAME = 'chaptrack-pwa-images-v1';
  const coverRetryNonces = new Map();

  const normalizeCoverUrl = (rawUrl) => {
    const trimmed = String(rawUrl || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : '';
  };

  const buildWsrvCoverUrl = (rawUrl) =>
    `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&output=webp`;

  const appendCacheBust = (url, nonce) => {
    if (!nonce) return url;
    return `${url}${url.includes('?') ? '&' : '?'}_r=${nonce}`;
  };

  const resolveCoverSrc = (rawUrl, strategy = 'direct', nonce = 0) => {
    const base = strategy === 'wsrv' ? buildWsrvCoverUrl(rawUrl) : rawUrl;
    return appendCacheBust(base, nonce);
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
    return val === 'direct' || val === 'wsrv' ? val : null;
  };

  const setCoverStrategy = (rawUrl, strategy) => {
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean || (strategy !== 'direct' && strategy !== 'wsrv')) return;
    const map = readCoverStrategyMap();
    if (map[clean] === strategy) return;
    map[clean] = strategy;
    try {
      localStorage.setItem(COVER_STRATEGY_KEY, JSON.stringify(map));
    } catch {}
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
          cache.delete(buildWsrvCoverUrl(clean))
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
    let activeStrategy = getCoverStrategy(clean) || 'direct';
    editCoverPreview.classList.remove('hidden');
    if (editCoverPlaceholder) editCoverPlaceholder.classList.add('hidden');
    editCoverPreview.onload = () => {
      setCoverStrategy(clean, activeStrategy);
      if (editCoverPlaceholder) editCoverPlaceholder.classList.add('hidden');
    };
    editCoverPreview.onerror = () => {
      if (activeStrategy === 'direct') {
        activeStrategy = 'wsrv';
        editCoverPreview.src = resolveCoverSrc(clean, 'wsrv', nonce);
        return;
      }
      editCoverPreview.classList.add('hidden');
      if (editCoverPlaceholder) editCoverPlaceholder.classList.remove('hidden');
    };
    editCoverPreview.src = resolveCoverSrc(clean, activeStrategy, nonce);
  };

  // Cloud File-Sync Facade Helpers
