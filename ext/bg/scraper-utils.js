// Derive series main page URL from a chapter URL
const getSeriesPageUrl = (rawUrl) => {
  try {
    const u = new URL(rawUrl);
    const origPath = u.pathname.replace(/\/+$/, '');
    const seriesPath = origPath
      .replace(/\/(?:chapter|capitulo|cap|chap|ch|episodio|episode|ep|vol|volume)[-_/]?\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
      .replace(/\/c\d+(?:[.,]\d+)?(?:\/.*)?$/i, '')
      .replace(/[-_](?:chapter|capitulo|cap|chap|ch|ep)[-_/]?\d+(?:[.,]\d+)?$/i, '');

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
  if (!clean) return '';
  if (/^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?|not_yet_released)$/i.test(clean)) return '';
  const norm = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/\b(?:ongoing|on[- ]?going|releasing|publishing|em andamento|em lancamento|publicando)\b/.test(norm)) {
    return 'On Going';
  }
  if (/\b(?:hiatus|em hiato|on hiatus)\b/.test(norm)) {
    return 'Hiatus';
  }
  if (/\b(?:completed?|finished|finalizado|finalizada|concluido|concluida|completo|completa)\b/.test(norm)) {
    return 'Completa';
  }
  if (/\b(?:dropped|abandonado|abandonada)\b/.test(norm)) {
    return 'Dropped';
  }
  if (/\b(?:stalled|parado|parada|pausado|pausada)\b/.test(norm)) {
    return 'Parada';
  }
  if (/\b(?:axed)\b/.test(norm)) {
    return 'Axed';
  }
  if (/\b(?:cancell?ed|cancelado|cancelada)\b/.test(norm)) {
    return 'Cancelada';
  }
  return clean.length <= 32 ? clean : '';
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
    if (!m || !m[1]) return '';
    return m[1].replace(/-[a-f0-9]{6,}$/i, '').toLowerCase();
  } catch {
    return '';
  }
};

