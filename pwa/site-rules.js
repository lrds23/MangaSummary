(() => {
  const RULES_KEY = 'site_url_rules';

  const isExtension =
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined';

  const getHostname = (rawUrl) => {
    try {
      return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      return '';
    }
  };

  const getSeriesUrl = (rawUrl) => {
    try {
      const u = new URL(rawUrl);
      let path = u.pathname.replace(/\/+$/, '');
      path = path
        .replace(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep|vol|volume)[-_/]?\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
        .replace(/\/c\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
        .replace(/[-_](?:chapter|capitulo|cap|chap|ch|ep)[-_/]?\d+(?:[.,]\d+)?$/i, '');

      const params = new URLSearchParams(u.search);
      for (const k of ['chapter', 'cap', 'ch', 'ep', 'episode']) {
        params.delete(k);
      }
      const qs = params.toString();
      return `${u.origin}${path || '/'}${qs ? '?' + qs : ''}`;
    } catch {
      return rawUrl;
    }
  };

  const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const getAllRules = async () => {
    if (isExtension) {
      const res = await chrome.storage.local.get(RULES_KEY);
      return res[RULES_KEY] && typeof res[RULES_KEY] === 'object' ? res[RULES_KEY] : {};
    }
    try {
      const raw = localStorage.getItem(RULES_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };

  const buildChapterUrl = (rawUrl, newChapter, rule = null) => {
    const cleanNew = String(newChapter || '').trim();
    if (!rawUrl || !cleanNew) return rawUrl;

    if (rule && rule.regex) {
      try {
        const re = new RegExp(rule.regex, 'i');
        const m = rawUrl.match(re);
        if (m && m[1]) {
          const fullMatch = m[0];
          const replaced = fullMatch.replace(m[1], cleanNew);
          return rawUrl.replace(fullMatch, replaced);
        }
      } catch {
        // Fallback below
      }
    }

    const genericPatterns = [
      /((?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[\/=\-_]+)(\d+(?:[.,]\d+)?)(?=$|[\/?&#_\-])/i,
      /([?&](?:chapter|cap|ch|ep|episode)=)(\d+(?:[.,]\d+)?)(?=$|&|#)/i
    ];
    for (const re of genericPatterns) {
      if (re.test(rawUrl)) {
        return rawUrl.replace(re, `$1${cleanNew}`);
      }
    }
    return rawUrl;
  };

  const hasChapterInUrl = (rawUrl) => {
    if (!rawUrl) return false;
    return (
      /(?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[\/=\-_]+\d+(?:[.,]\d+)?/i.test(rawUrl) ||
      /[?&](?:chapter|cap|ch|ep|episode)=\d+/i.test(rawUrl) ||
      /\/c\d+(?:[.,]\d+)?(?:\/|$|\?|#)/i.test(rawUrl)
    );
  };

  const ensureChapterUrl = (rawUrl, chapter, rule = null, fallbackChapterUrl = '') => {
    const cleanChap = String(chapter || '').trim();
    if (!rawUrl || !cleanChap) return rawUrl;

    if (hasChapterInUrl(rawUrl)) {
      return buildChapterUrl(rawUrl, cleanChap, rule);
    }

    if (fallbackChapterUrl && hasChapterInUrl(fallbackChapterUrl)) {
      return buildChapterUrl(fallbackChapterUrl, cleanChap, rule);
    }

    const template =
      (rule && rule.template) ||
      (/\/(?:comics|series|manga|manhwa|manhua)\//i.test(rawUrl) ? 'chapter/{chapter}' : '');

    if (template) {
      const cleanTpl = template.replace('{chapter}', cleanChap);
      try {
        const u = new URL(rawUrl);
        if (cleanTpl.startsWith('?') || cleanTpl.startsWith('&')) {
          const sep = u.search ? '&' : '?';
          return `${u.origin}${u.pathname}${u.search}${sep}${cleanTpl.replace(/^[?&]/, '')}`;
        }
        const basePath = u.pathname.replace(/\/+$/, '');
        const suffix = cleanTpl.replace(/^\/+/, '');
        return `${u.origin}${basePath}/${suffix}`;
      } catch {
        // Ignore invalid URL
      }
    }

    return rawUrl;
  };

  globalThis.SiteRules = {
    getAllRules,
    buildChapterUrl,
    hasChapterInUrl,
    ensureChapterUrl,
    getSeriesUrl
  };
})();
