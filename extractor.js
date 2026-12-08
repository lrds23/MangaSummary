(() => {
  const E = globalThis.__CT_EX || {};
  const {
    cleanText, jsonLdItems, resolveLdRef, getLdTypes, url,
    title, chapter, latestChapter, latestChapterUrl,
    type, publisher, siteNameGlobal, author, genres, coverUrl, siteStatus, siteRating
  } = E;
  const extractJsonLdSearchTemplate = () => {
    const SEARCH_PLACEHOLDER = '%termo-da-busca%';
    const actions = [];
    const seenActions = new Set();

    const addActionCandidate = (act) => {
      const resolved = resolveLdRef(act);
      if (!resolved || typeof resolved !== 'object') return;
      if (Array.isArray(resolved)) {
        resolved.forEach(addActionCandidate);
        return;
      }
      if (seenActions.has(resolved)) return;
      seenActions.add(resolved);
      const types = getLdTypes(resolved).map((t) => String(t || '').toLowerCase());
      if (types.includes('searchaction')) {
        actions.push(resolved);
      }
    };

    for (const node of jsonLdItems) {
      addActionCandidate(node);
      if (node?.potentialAction) {
        addActionCandidate(node.potentialAction);
      }
    }

    const resolveValidTemplate = (rawStr) => {
      const str = cleanText(rawStr);
      if (!str || !str.includes(SEARCH_PLACEHOLDER)) return '';
      try {
        const u = new URL(str, window.location.origin);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
        const href = u.href;
        return href.includes(SEARCH_PLACEHOLDER) ? href : '';
      } catch {
        return '';
      }
    };

    const extractQueryInputParam = (qiRaw) => {
      if (!qiRaw) return '';
      const list = Array.isArray(qiRaw) ? qiRaw : [qiRaw];
      for (const qi of list) {
        if (typeof qi === 'string') {
          const m = qi.match(/\bname=([a-zA-Z0-9_.-]+)/i);
          if (m && m[1]) return m[1];
        } else if (qi && typeof qi === 'object') {
          const nameVal = cleanText(qi.valueName || qi.name || '');
          if (nameVal) return nameVal;
        }
      }
      return '';
    };

    for (const action of actions) {
      const rawTargets = Array.isArray(action.target) ? action.target : [action.target];
      const candidates = [];
      for (const t of rawTargets) {
        const resolvedT = resolveLdRef(t);
        if (!resolvedT) continue;
        if (typeof resolvedT === 'string') {
          candidates.push(resolvedT);
        } else if (typeof resolvedT === 'object') {
          if (typeof resolvedT.urlTemplate === 'string') candidates.push(resolvedT.urlTemplate);
          if (typeof resolvedT.url === 'string') candidates.push(resolvedT.url);
        }
      }
      if (typeof action.urlTemplate === 'string') candidates.push(action.urlTemplate);

      for (const cand of candidates) {
        if (/\{[^}]+\}/.test(cand)) {
          const replaced = cand.replace(/\{[^}]+\}/g, SEARCH_PLACEHOLDER);
          const valid = resolveValidTemplate(replaced);
          if (valid) return valid;
        }
      }

      const qiParam = extractQueryInputParam(action['query-input']);
      if (qiParam) {
        const paramName = /^(?:search_term_string|search_term)$/i.test(qiParam) ? 'q' : qiParam;
        for (const cand of candidates) {
          const trimmed = cleanText(cand);
          if (!trimmed) continue;
          let withParam = '';
          if (trimmed.endsWith('=')) {
            withParam = `${trimmed}${SEARCH_PLACEHOLDER}`;
          } else {
            const sep = trimmed.includes('?') ? (/[?&]$/.test(trimmed) ? '' : '&') : '?';
            withParam = `${trimmed}${sep}${encodeURIComponent(paramName)}=${SEARCH_PLACEHOLDER}`;
          }
          const valid = resolveValidTemplate(withParam);
          if (valid) return valid;
        }
      }
    }

    return '';
  };

  const searchTemplate = extractJsonLdSearchTemplate();

  delete globalThis.__CT_EX;

  return {
    url,
    title,
    chapter,
    latestChapter,
    latestChapterUrl,
    type,
    publisher,
    siteName: siteNameGlobal || publisher || '',
    author,
    genres,
    coverUrl,
    siteStatus,
    siteRating,
    searchTemplate
  };
})();
