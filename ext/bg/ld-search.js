const extractJsonLdSearchFromPage = () => {
  const PLACEHOLDER = '%termo-da-busca%';
  const clean = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');
  const rawNodes = [];
  const seen = new Set();
  const pushNode = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(pushNode);
      return;
    }
    if (seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node['@graph'])) node['@graph'].forEach(pushNode);
    rawNodes.push(node);
    for (const k of ['mainEntity', 'mainEntityOfPage', 'about', 'isPartOf', 'potentialAction']) {
      if (node[k] && typeof node[k] === 'object') pushNode(node[k]);
    }
  };
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      pushNode(JSON.parse(script.textContent));
    } catch {
      // Ignore malformed JSON-LD
    }
  }
  if (!rawNodes.length) return null;
  const byId = new Map();
  for (const n of rawNodes) {
    if (typeof n['@id'] === 'string' && n['@id']) byId.set(n['@id'], n);
  }
  const resolveRef = (val) => {
    if (!val) return null;
    if (typeof val === 'string') return byId.get(val) || val;
    if (typeof val === 'object' && typeof val['@id'] === 'string' && byId.has(val['@id'])) {
      const target = byId.get(val['@id']);
      return Object.keys(val).length <= 1 ? target : { ...target, ...val };
    }
    return val;
  };
  const getTypes = (item) => {
    const t = item?.['@type'];
    return Array.isArray(t) ? t : t ? [t] : [];
  };
  let siteName = '';
  const ogMeta = document.querySelector('meta[property="og:site_name"], meta[name="application-name"]');
  if (ogMeta) siteName = clean(ogMeta.getAttribute('content') || '');
  if (!siteName) {
    for (const n of rawNodes) {
      const types = getTypes(n);
      if (types.includes('WebSite') || types.includes('Organization')) {
        const candidate = clean(n.name || n.alternateName);
        if (candidate) {
          siteName = candidate;
          break;
        }
      }
    }
  }
  const actions = [];
  const seenAct = new Set();
  const addAct = (act) => {
    const res = resolveRef(act);
    if (!res || typeof res !== 'object') return;
    if (Array.isArray(res)) {
      res.forEach(addAct);
      return;
    }
    if (seenAct.has(res)) return;
    seenAct.add(res);
    if (getTypes(res).some((t) => String(t || '').toLowerCase() === 'searchaction')) {
      actions.push(res);
    }
  };
  for (const n of rawNodes) {
    addAct(n);
    if (n.potentialAction) addAct(n.potentialAction);
  }
  const resolveValid = (raw) => {
    const s = clean(raw);
    if (!s || !s.includes(PLACEHOLDER)) return '';
    try {
      const u = new URL(s, window.location.origin);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return u.href.includes(PLACEHOLDER) ? u.href : '';
    } catch {
      return '';
    }
  };
  const getQiParam = (qiRaw) => {
    if (!qiRaw) return '';
    const list = Array.isArray(qiRaw) ? qiRaw : [qiRaw];
    for (const qi of list) {
      if (typeof qi === 'string') {
        const m = qi.match(/\bname=([a-zA-Z0-9_.-]+)/i);
        if (m && m[1]) return m[1];
      } else if (qi && typeof qi === 'object') {
        const v = clean(qi.valueName || qi.name || '');
        if (v) return v;
      }
    }
    return '';
  };
  for (const act of actions) {
    const targets = Array.isArray(act.target) ? act.target : [act.target];
    const cands = [];
    for (const t of targets) {
      const rt = resolveRef(t);
      if (!rt) continue;
      if (typeof rt === 'string') cands.push(rt);
      else if (typeof rt === 'object') {
        if (typeof rt.urlTemplate === 'string') cands.push(rt.urlTemplate);
        if (typeof rt.url === 'string') cands.push(rt.url);
      }
    }
    if (typeof act.urlTemplate === 'string') cands.push(act.urlTemplate);
    for (const c of cands) {
      if (/\{[^}]+\}/.test(c)) {
        const valid = resolveValid(c.replace(/\{[^}]+\}/g, PLACEHOLDER));
        if (valid) return { url: window.location.href, siteName, searchTemplate: valid };
      }
    }
    const qiParam = getQiParam(act['query-input']);
    if (qiParam) {
      const paramName = /^(?:search_term_string|search_term)$/i.test(qiParam) ? 'q' : qiParam;
      for (const c of cands) {
        const trimmed = clean(c);
        if (!trimmed) continue;
        const withParam = trimmed.endsWith('=')
          ? `${trimmed}${PLACEHOLDER}`
          : `${trimmed}${trimmed.includes('?') ? (/[?&]$/.test(trimmed) ? '' : '&') : '?'}${encodeURIComponent(paramName)}=${PLACEHOLDER}`;
        const valid = resolveValid(withParam);
        if (valid) return { url: window.location.href, siteName, searchTemplate: valid };
      }
    }
  }
  return null;
};

const discoverSearchTemplateFromTab = async (tabId, tabUrl) => {
  try {
    const host = getHostname(tabUrl);
    if (!host || !globalThis.SearchEngines?.registerDiscoveredTemplate) return;

    const [engines, stored] = await Promise.all([
      globalThis.SearchEngines.getEngines(),
      chrome.storage.local.get([AUTO_DOMAINS_KEY, IGNORED_DOMAINS_KEY, READINGS_KEY])
    ]);
    if (Array.isArray(engines) && engines.some((e) => e.host === host)) return;

    const autoDomains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];
    const ignoredDomains = Array.isArray(stored[IGNORED_DOMAINS_KEY]) ? stored[IGNORED_DOMAINS_KEY] : [];
    const readings = Array.isArray(stored[READINGS_KEY]) ? stored[READINGS_KEY] : [];
    const readingHosts = readings.map((r) => getHostname(r.url)).filter(Boolean);
    const knownHosts = Array.from(new Set([...autoDomains, ...readingHosts]));
    const looksLikeReadingSite =
      !ignoredDomains.includes(host) &&
      /\/(?:chapter|cap[ií]tulo|cap|manga|manhwa|manhua|webtoon|comic|hq|leitor|read|series|comics|title)\b/i.test(
        tabUrl
      );
    if (!knownHosts.includes(host) && !looksLikeReadingSite) return;

    const res = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractJsonLdSearchFromPage
    });
    const info = res?.[0]?.result;
    if (info?.searchTemplate) {
      await maybeRegisterDiscoveredTemplate({
        url: info.url || tabUrl,
        name: info.siteName || '',
        template: info.searchTemplate
      });
    }
  } catch {
    // Ignore tabs that cannot be scripted (chrome://, PDF, closed, etc.)
  }
};

