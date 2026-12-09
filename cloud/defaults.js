(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.defaults = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  /**
   * Public OAuth Client IDs registered by the ChapTrack developer.
   * Desktop secrets/overrides live in cloud/oauth-secrets.json (gitignored).
   */
  const DEFAULT_CLIENT_IDS = {
    google: {
      extension: '868067686144-fjlebcjoegeccb3dnakuo82e7s0dms66.apps.googleusercontent.com',
      web: '868067686144-fjlebcjoegeccb3dnakuo82e7s0dms66.apps.googleusercontent.com',
      native: '868067686144-3lr984jfgt1erfe44082tqot5t7422td.apps.googleusercontent.com'
    },
    onedrive: {
      default: '84ab1a85-7feb-4ea8-b738-994f592867f6'
    },
    dropbox: {
      default: '1q6quuv2ny9njiv'
    }
  };

  const loadLocalOAuthSecrets = () => {
    if (root.ChapTrackCloud && root.ChapTrackCloud.oauthSecrets) {
      return root.ChapTrackCloud.oauthSecrets;
    }
    if (typeof require === 'function') {
      try {
        return require('./oauth-secrets.json') || {};
      } catch {
        return {};
      }
    }
    return {};
  };

  const detectSurface = () => {
    if (
      typeof chrome !== 'undefined' &&
      chrome.runtime &&
      chrome.runtime.id &&
      typeof chrome.identity !== 'undefined'
    ) {
      return 'extension';
    }
    if (typeof window !== 'undefined') {
      const origin = String(window.location?.origin || '');
      if (
        window.electronAPI?.isDesktop ||
        /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)
      ) {
        return 'desktop';
      }
      if (/^https?:/i.test(origin)) {
        return 'web';
      }
    }
    return 'native';
  };

  const getDefaultClientId = (provider, surfaceOverride = '') => {
    const surface = surfaceOverride || detectSurface();
    const localEntry = loadLocalOAuthSecrets()?.[provider];
    const localId = localEntry?.[surface]?.clientId || localEntry?.default?.clientId;
    if (localId && String(localId).trim()) return String(localId).trim();
    const entry = DEFAULT_CLIENT_IDS[provider];
    if (!entry) return '';
    if (typeof entry === 'string') return entry.trim();
    return String(entry[surface] || entry.web || entry.default || '').trim();
  };

  const getDefaultClientSecret = (provider, surfaceOverride = '') => {
    const surface = surfaceOverride || detectSurface();
    const localEntry = loadLocalOAuthSecrets()?.[provider];
    const localSecret = localEntry?.[surface]?.clientSecret || localEntry?.default?.clientSecret;
    return localSecret ? String(localSecret).trim() : '';
  };

  return {
    DEFAULT_CLIENT_IDS,
    detectSurface,
    getDefaultClientId,
    getDefaultClientSecret
  };
});
