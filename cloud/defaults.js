(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.defaults = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  /**
   * Public OAuth Client IDs registered by the ChapTrack developer (PKCE — no client secret needed).
   * Fill these once before publishing so end users can click "Conectar" with 1 click without
   * typing any Client ID or Secret. Users can still override them under "Configuração avançada".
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

  const detectSurface = () => {
    if (
      typeof chrome !== 'undefined' &&
      chrome.runtime &&
      chrome.runtime.id &&
      typeof chrome.identity !== 'undefined'
    ) {
      return 'extension';
    }
    if (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.origin)) {
      return 'web';
    }
    return 'native';
  };

  const getDefaultClientId = (provider, surfaceOverride = '') => {
    const entry = DEFAULT_CLIENT_IDS[provider];
    if (!entry) return '';
    if (typeof entry === 'string') return entry.trim();
    const surface = surfaceOverride || detectSurface();
    return String(entry[surface] || entry.web || entry.default || '').trim();
  };

  return {
    DEFAULT_CLIENT_IDS,
    detectSurface,
    getDefaultClientId
  };
});
