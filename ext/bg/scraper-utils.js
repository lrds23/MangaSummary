// Derive series main page URL from a chapter URL
const getSeriesPageUrl = (rawUrl) => {
  try {
    const u = new URL(rawUrl);
    const origPath = u.pathname.replace(/\/+$/, '');
    const seriesPath = origPath
      .replace(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep|vol|volume)[-_/]?\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
      .replace(/\/c\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
      .replace(/[-_](?:chapter|capitulo|cap|chap|ch|ep)[-_/]?\d+(?:[.,]\d+)?(?:[-_][a-z0-9-]+)?$/i, '');

    if (!seriesPath || seriesPath === '/' || seriesPath === origPath) return '';
    return `${u.origin}${seriesPath}`;
  } catch {
    return '';
  }
};

const stripTags = (html) =>
  (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const decodeHtmlEntities = (str) =>
  (str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x27;/gi, "'");

const cleanSeriesTitle = (raw, rawUrl = '', siteName = '') => {
  if (!raw) return '';
  let t = decodeHtmlEntities(stripTags(raw)).replace(/\s+/g, ' ').trim();
  const normalizeCompact = (txt) =>
    String(txt || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  t = t.replace(
    /\s*[\|•·—–-]\s*(?:MangaDex|WEBTOON|Tapas|MANGA\s*Plus|Manhua\s*Plus|ToonGod|Bato\.to|ComicK|Asura(?:\s*Scans?)?|Flame(?:\s*Scans?)?|Reaper(?:\s*Scans?)?|Read .* Online|Ler .* Online|Mangá Online|Scan).*$/i,
    ''
  );
  const trailingSiteMatch = t.match(/^(.*?\S)\s+[\|•·—–-]\s+([^\|•·—–-]+)$/);
  if (trailingSiteMatch) {
    const suffixCompact = normalizeCompact(trailingSiteMatch[2]);
    const siteCompact = normalizeCompact(siteName);
    const hostCompact = getHostname(rawUrl).replace(/\.[a-z]{2,}$/i, '').replace(/[^a-z0-9]/g, '');
    if (
      suffixCompact &&
      ((siteCompact && (suffixCompact === siteCompact || suffixCompact.startsWith(siteCompact))) ||
        (hostCompact.length >= 4 && suffixCompact === hostCompact))
    ) {
      t = trailingSiteMatch[1];
    }
  }
  const hadTypeBracket = /^\[(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic|Novel)\]/i.test(t);
  t = t.replace(/^\[(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic|Novel)\]\s*[:\-–—]?\s*/i, '');
  const hadTrailingRead = /\s+(?:Read|Ler)(?:\s+(?:Online|Free|Gr[áa]tis))?$/i.test(t);
  t = t.replace(/\s+(?:Read|Ler)(?:\s+(?:Online|Free|Gr[áa]tis))?$/i, '');
  t = t.replace(/^(?:Read|Ler|Watch)\s+(?:(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic)\s+)?/i, '');
  if (hadTypeBracket || hadTrailingRead) {
    t = t.replace(/^(?:Mang[aá]|Manhwa|Manhua|Webtoon|Comic)\s+(?=\S)/i, '');
  }
  t = t.replace(
    /\s*[-–—|:]?\s*(?:Vol(?:ume)?\.?\s*\d+\s*)?(?:Chapter|Cap[ií]tulo|Cap\.?|Ch\.?|Epis[oó]dio|Episode|Ep\.?)\s*\d+(?:[.,]\d+)?(?:\s*[-–—:].*)?$/i,
    ''
  );
  t = t.replace(/^(?:Ep\.?|Episode|Cap\.?|Chapter)\s*\d+(?:[.,]\d+)?\s*[-–—:|]\s*/i, '');
  t = t.replace(/\s*[-–—|]\s*(?:Online|Free|Gr[áa]tis|PT-?BR|English|Eng|Raw)$/i, '');
  return t.replace(/\s+/g, ' ').trim();
};

const normalizeSiteStatus = (raw) => {
  const clean = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > 48) return '';
  if (/^(?:updating|n\/a|none|unknown|desconhecido|tba|soon|-|—|_|\?|not_yet_released)$/i.test(clean)) return '';
  if (
    /\b(?:chapter|cap[ií]tulo|cap\.?|ch\.?|ep\.?|episode|vol(?:ume)?\.?)\s*#?\d+/i.test(clean) ||
    /^\d+(?:[.,]\d+)?$/.test(clean) ||
    /\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b|\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/.test(clean) ||
    /\b\d+\s*(?:min|minute|hour|hr|day|week|month|year|hora|dia|semana|m[eê]s|ano)s?\s*(?:ago|atr[aá]s)\b/i.test(clean) ||
    /\d+(?:[.,]\d+)?\s*\/\s*\d+|[★⭐]/.test(clean) ||
    /\b\d+(?:[.,]\d+)?\s*[kmb]?\s*(?:views?|visualiza[çc][oõ]es|leituras?|reads?|followers?|bookmarks?)\b/i.test(clean)
  ) {
    return '';
  }
  const norm = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/\b(?:ongoing|on[- ]?going|in progress|releasing|publishing|serializing|em andamento|em lancamento|publicando|lancando)\b/.test(norm)) {
    return 'On Going';
  }
  if (/\b(?:hiatus|em hiato|on hiatus|indefinite hiatus)\b/.test(norm)) {
    return 'Hiatus';
  }
  if (/\b(?:completed?|complete|finished|finalizado|finalizada|concluido|concluida|completo|completa|ended|encerrado|encerrada)\b/.test(norm)) {
    return 'Completa';
  }
  if (/\b(?:dropped|abandonado|abandonada|descontinuado|descontinuada|discontinued)\b/.test(norm)) {
    return 'Dropped';
  }
  if (/\b(?:stalled|parado|parada|pausado|pausada|paused|on hold)\b/.test(norm)) {
    return 'Parada';
  }
  if (/\b(?:axed)\b/.test(norm)) {
    return 'Axed';
  }
  if (/\b(?:cancell?ed|cancelado|cancelada)\b/.test(norm)) {
    return 'Cancelada';
  }
  return '';
};

const isSiteOrGenericTitle = (txt, rawUrl = '', siteName = '') => {
  const clean = String(txt || '').replace(/\s+/g, ' ').trim();
  if (!clean) return true;
  if (
    /^(?:chapter|cap[ií]tulo|cap\.?|ch\.?|epis[oó]dio|episode|ep\.?)\s*\d+(?:[.,]\d+)?$/i.test(clean) ||
    /^(?:home|in[ií]cio|comments?|coment[aá]rios|popular|trending|latest|updates?|just a moment\.{0,3}|attention required!?|cloudflare|access denied|403 forbidden|404 not found)$/i.test(
      clean
    )
  ) {
    return true;
  }
  const norm = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  if (!norm) return true;
  if (siteName) {
    const siteNorm = String(siteName)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
    if (siteNorm && norm === siteNorm) return true;
  }
  const host = getHostname(rawUrl);
  const hostCompact = host.replace(/\.[a-z]{2,}$/i, '').replace(/[^a-z0-9]/g, '');
  if (hostCompact.length >= 4 && norm === hostCompact) return true;
  return false;
};

const isSiteOrInvalidAuthor = (val, siteName = '', rawUrl = '', publisher = '') => {
  const clean = String(val || '').replace(/\s+/g, ' ').trim();
  if (!clean || /^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?)$/i.test(clean)) return true;
  const compact = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  const norm = compact(clean);
  if (!norm || norm.length < 2) return true;
  if (/^(?:admin|staff|team|editor|redacao|scan|scans|uploader|unknown|anonimo|anonymous)$/i.test(norm)) {
    return true;
  }
  const siteCompact = compact(siteName);
  if (siteCompact && siteCompact.length >= 3 && (norm === siteCompact || norm.includes(siteCompact))) {
    return true;
  }
  const hostCompact = getHostname(rawUrl).replace(/\.[a-z]{2,}$/i, '').replace(/[^a-z0-9]/g, '');
  if (hostCompact && hostCompact.length >= 4 && (norm === hostCompact || norm.includes(hostCompact))) {
    return true;
  }
  const pubCompact = compact(publisher);
  if (pubCompact && pubCompact.length >= 4 && norm === pubCompact) {
    return true;
  }
  return false;
};

const deriveTitleFromSlug = (rawUrl) => {
  try {
    const pathname = new URL(rawUrl).pathname;
    const slugMatch = pathname.match(
      /\/(?:comics|series|manga|manhwa|manhua|webtoon|title)\/([^/?#]+)/i
    );
    const slug = slugMatch && slugMatch[1] ? slugMatch[1] : '';
    if (!slug) return '';
    const base = slug.replace(/-[a-f0-9]{6,}$/i, '').replace(/^\d+-/, '');
    const words = base.split(/[-_]+/).filter(Boolean);
    if (words.length < 2) return '';
    return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  } catch {
    return '';
  }
};

const parseSiteRating = (raw) => {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 && raw <= 10 ? Number(raw.toFixed(1)) : 0;
  }
  const str = String(raw).replace(/\s+/g, ' ').trim();
  if (!str) return 0;
  const match = str.match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return 0;
  const num = parseFloat(match[1].replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0 || num > 10) return 0;
  return Number(num.toFixed(1));
};

const getSeriesMatchSlug = (rawUrl) => {
  try {
    const pathname = new URL(rawUrl).pathname;
    const m = pathname.match(
      /\/(?:comics|series|manga|manhwa|manhua|webtoon|title)\/([^/?#]+)/i
    );
    if (m && m[1]) return m[1].replace(/-[a-f0-9]{6,}$/i, '').toLowerCase();
    const stripped = pathname
      .replace(/\/+$/, '')
      .replace(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep|vol|volume)[-_/]?\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
      .replace(/[-_](?:chapter|capitulo|cap|chap|ch|ep)[-_/]?\d+(?:[.,]\d+)?(?:[-_][a-z0-9-]+)?$/i, '');
    const seg = stripped.split('/').filter(Boolean).pop() || '';
    const cleanSeg = seg.replace(/-[a-f0-9]{6,}$/i, '').toLowerCase();
    return cleanSeg.length >= 4 && !/^(?:reader|read|en|pt|pt-br|es|latest|home)$/i.test(cleanSeg) ? cleanSeg : '';
  } catch {
    return '';
  }
};

const extractMaxChapterFromHtml = (html, baseUrl, options = {}) => {
  const { host = '', seriesMatchSlug = '', rule = null, extractChapterFn = null, initialMaxNum = 0, initialMaxStr = '' } = options;
  let maxNum = Number(initialMaxNum) || 0;
  let maxChapStr = initialMaxStr || '';
  let maxUrl = '';
  const baseHost = host || getHostname(baseUrl);
  const slug = seriesMatchSlug || getSeriesMatchSlug(baseUrl);

  const consider = (rawChap, linkUrl = '') => {
    if (!rawChap) return;
    const norm = String(rawChap).replace(',', '.').trim();
    const num = parseFloat(norm);
    if (Number.isFinite(num) && num > 0 && num < 50000 && num > maxNum) {
      maxNum = num;
      maxChapStr = norm;
      if (linkUrl) maxUrl = linkUrl;
    }
  };

  const isSameSeries = (absUrl) => {
    if (!/^https?:\/\//i.test(absUrl) || absUrl === baseUrl) return false;
    const linkHost = getHostname(absUrl);
    if (baseHost && linkHost && linkHost !== baseHost) return false;
    if (slug && slug.length >= 4) {
      try {
        if (!new URL(absUrl).pathname.toLowerCase().includes(slug)) return false;
      } catch {
        return false;
      }
    }
    return true;
  };

  const parseHrefChap = (rawHref, absUrl) => {
    if (typeof extractChapterFn === 'function') {
      const c = extractChapterFn(absUrl, rule);
      if (c) return c;
    }
    const hm =
      rawHref.match(/(?:^|[\/\-_])(?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[\/=\-_]?(\d+(?:[.,]\d+)?)(?=$|[\/?&#_\-])/i) ||
      rawHref.match(/[?&](?:chapter|cap|ch|ep|episode)=(\d+(?:[.,]\d+)?)(?=$|[&#])/i) ||
      rawHref.match(/\/c(\d+(?:[.,]\d+)?)(?=$|[\/?&#])/i);
    return hm ? hm[1] : '';
  };

  const parseTextChap = (txt) => {
    const m = decodeHtmlEntities(stripTags(txt)).match(
      /(?:^|\b)(?:chapter|cap[ií]tulo|cap\.?|ch\.?|ep\.?|episode|epis[oó]dio)\s*#?(\d+(?:[.,]\d+)?)\b/i
    );
    return m ? m[1] : '';
  };

  // 1. Anchor links
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const rawHref = m[1].trim();
    if (!rawHref || /^(?:javascript|mailto|tel):/i.test(rawHref)) continue;
    let absUrl = '';
    try {
      absUrl = new URL(rawHref, baseUrl).href;
    } catch {
      continue;
    }
    if (!isSameSeries(absUrl)) continue;
    const chapStr = parseHrefChap(rawHref, absUrl) || parseTextChap(m[2]);
    if (chapStr) consider(chapStr, absUrl);
  }

  // 2. <select> chapter dropdowns
  for (const sm of html.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/gi)) {
    const attrs = sm[1] || '';
    const isChapSel = /(?:chapter|cap[ií]tulo|chap|epis[oó]dio|episode)/i.test(attrs);
    const opts = Array.from(sm[2].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/gi));
    const hits = opts.filter((o) => parseTextChap(o[2])).length;
    if (!isChapSel && hits < 2) continue;
    for (const o of opts) {
      const valM = o[1].match(/\bvalue=["']([^"']*)["']/i);
      const val = valM ? valM[1].trim() : '';
      let absOpt = '';
      if (val && (/^https?:\/\//i.test(val) || val.startsWith('/'))) {
        try {
          const resolved = new URL(val, baseUrl).href;
          if (!isSameSeries(resolved)) continue;
          absOpt = resolved;
        } catch {
          absOpt = '';
        }
      }
      const txt = decodeHtmlEntities(stripTags(o[2]));
      const chap =
        (absOpt && parseHrefChap(val, absOpt)) ||
        parseTextChap(txt) ||
        (isChapSel && /^\d+(?:[.,]\d+)?$/.test(txt) ? txt : '') ||
        (isChapSel && /^\d+(?:[.,]\d+)?$/.test(val) ? val : '');
      if (chap) consider(chap, absOpt);
    }
  }

  // 3. Embedded JSON state (__NEXT_DATA__ / application/json)
  for (const jm of html.matchAll(/<script\b[^>]*?(?:id=["']__NEXT_DATA__["']|type=["']application\/json["'])[^>]*>([\s\S]*?)<\/script>/gi)) {
    const raw = (jm[1] || '').trim();
    if (!raw || raw.length > 600000) continue;
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }
    const stack = [parsed];
    let visited = 0;
    while (stack.length && visited < 2500) {
      const node = stack.pop();
      visited++;
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length && i < 1500; i++) stack.push(node[i]);
        continue;
      }
      const nodeSlug = String(node.slug || node.mangaSlug || node.seriesSlug || '').toLowerCase();
      if (slug && slug.length >= 4 && nodeSlug && !nodeSlug.includes(slug) && !slug.includes(nodeSlug)) continue;
      for (const k of ['latestChapter', 'latest_chapter', 'lastChapter', 'last_chapter', 'chapterNumber', 'chapter_number', 'chap', 'chapter']) {
        const v = node[k];
        if (typeof v === 'number' || (typeof v === 'string' && /^\d+(?:[.,]\d+)?$/.test(v.trim()))) {
          consider(v);
        }
      }
      for (const v of Object.values(node)) {
        if (v && typeof v === 'object') stack.push(v);
      }
    }
  }

  return { maxNum, maxChapStr, maxUrl };
};

const isValidScrapedGenre = (raw, seriesTitle = '') => {
  const txt = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!txt || txt.length < 2 || txt.length > 40 || txt.split(/\s+/).filter(Boolean).length > 4) return false;
  if (/^(?:more|ver mais|see all|show all|\+|genres?|g[êe]neros?|tags?|all|todos|status|type|author|artist|read|ler|home|in[ií]cio|n\/a|none|unknown|-|—|\?)$/i.test(txt)) {
    return false;
  }
  if (
    /\b(?:chapter|cap[ií]tulo|cap\.?|ch\.?|chap\.?|epis[oó]dio|episode|ep\.?|vol(?:ume)?\.?)\s*#?\d+/i.test(txt) ||
    /^\d+(?:[.,]\d+)?$/.test(txt) ||
    /^#\d+$/.test(txt) ||
    /\s+\d+(?:[.,]\d+)?$/.test(txt) ||
    /\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/.test(txt)
  ) {
    return false;
  }
  const normCmp = (s) =>
    String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const normTitle = normCmp(seriesTitle).replace(/\s+\d+(?:[.,]\d+)?$/, '').trim();
  const normTxt = normCmp(txt);
  if (normTitle && normTitle.length >= 3) {
    if (normTxt === normTitle || normTxt.startsWith(normTitle + ' ') || (normTxt.length >= 6 && normTitle.includes(normTxt))) {
      return false;
    }
  }
  return true;
};

