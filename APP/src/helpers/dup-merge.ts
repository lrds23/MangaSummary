import { MAX_HISTORY, type AltTitle, type HistoryEntry, type ReadingItem } from './types';
import { mergeAltTitles, mergeRelations, normalizeAltTitles, normalizeRelations, parseChapterNum, parseTags } from './core';
import { isCatalogUrl } from './meta-c';

export function mergeImportedReading<T extends ReadingItem>(
  existing: T | null | undefined,
  incoming: T | null | undefined
): T | null | undefined {
  if (!existing) {
    return incoming
      ? {
          ...incoming,
          altTitles: normalizeAltTitles(incoming.altTitles),
          relations: normalizeRelations(incoming.relations),
        }
      : incoming;
  }
  if (!incoming) {
    return {
      ...existing,
      altTitles: normalizeAltTitles(existing.altTitles),
      relations: normalizeRelations(existing.relations),
    };
  }

  const existingUrl = String(existing.url || '').trim();
  const incomingUrl = String(incoming.url || '').trim();
  const url = (!existingUrl || isCatalogUrl(existingUrl)) && incomingUrl ? incomingUrl : existingUrl;

  const existingChap = String(existing.chapter ?? '').trim();
  const incomingChap = String(incoming.chapter ?? '').trim();
  let chapter = existingChap;
  if (!existingChap && incomingChap) {
    chapter = incomingChap;
  } else if (incomingChap) {
    const exNum = parseChapterNum(existingChap);
    const inNum = parseChapterNum(incomingChap);
    if (Number.isFinite(inNum) && (!Number.isFinite(exNum) || inNum > exNum)) {
      chapter = incomingChap;
    }
  }

  const existingType = existing.type || 'Mangá';
  const type =
    (!existing.type || existingType === 'Mangá') && incoming.type && incoming.type !== 'Mangá'
      ? incoming.type
      : existingType;

  const histMap = new Map<string, HistoryEntry>();
  for (const h of Array.isArray(existing.history) ? existing.history : []) {
    if (h?.chapter) histMap.set(String(h.chapter), h);
  }
  for (const h of Array.isArray(incoming.history) ? incoming.history : []) {
    if (h?.chapter && !histMap.has(String(h.chapter))) histMap.set(String(h.chapter), h);
  }
  const history = Array.from(histMap.values())
    .sort((a, b) => (b.readAt || 0) - (a.readAt || 0))
    .slice(0, MAX_HISTORY);

  const existingRating = Number(existing.rating) || 0;
  const incomingRating = Number(incoming.rating) || 0;
  const existingSiteRating = Number(existing.siteRating) || 0;
  const incomingSiteRating = Number(incoming.siteRating) || 0;

  const incomingTitle = String(incoming.title || '').trim();
  const existingTitle = String(existing.title || '').trim();
  const extraIncomingTitle =
    incomingTitle && incomingTitle.toLowerCase() !== existingTitle.toLowerCase()
      ? [{ title: incomingTitle, source: 'site' }]
      : undefined;

  return {
    ...existing,
    url,
    chapter,
    type,
    status: existing.status || incoming.status || 'Lendo',
    siteStatus: existing.siteStatus || incoming.siteStatus || '',
    publisher: existing.publisher || incoming.publisher || '',
    author: existing.author || incoming.author || '',
    genres: existing.genres || incoming.genres || '',
    coverUrl: existing.coverUrl || incoming.coverUrl || '',
    notes: existing.notes || incoming.notes || '',
    rating: existingRating > 0 ? existingRating : incomingRating,
    siteRating: existingSiteRating > 0 ? existingSiteRating : incomingSiteRating,
    altTitles: mergeAltTitles(existing.altTitles, incoming.altTitles, extraIncomingTitle),
    relations: mergeRelations(existing.relations, incoming.relations),
    history,
    updatedAt: Date.now()
  };
}

export function mergeDuplicateGroup<T extends ReadingItem>(
  group: T[]
): { mergedItem: T; removedIds: string[] } {
  const sorted = [...group].sort((a, b) => {
    const ca = parseChapterNum(a.chapter);
    const cb = parseChapterNum(b.chapter);
    const va = Number.isFinite(ca) ? ca : 0;
    const vb = Number.isFinite(cb) ? cb : 0;
    if (vb !== va) return vb - va;
    return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
  });

  const primary = sorted[0];
  const others = sorted.slice(1);
  const altMap = new Map<string, { label: string; url: string }>();

  const addAlt = (label?: string, url?: string) => {
    if (!url || url === primary.url) return;
    if (!altMap.has(url)) {
      let hostLabel = label || '';
      if (!hostLabel) {
        try {
          hostLabel = new URL(url).hostname.replace(/^www\./i, '');
        } catch {
          hostLabel = 'Alternativo';
        }
      }
      altMap.set(url, { label: hostLabel, url });
    }
  };

  for (const a of Array.isArray(primary.altUrls) ? primary.altUrls : []) {
    addAlt(a.label, a.url);
  }

  const tagSet = new Set(parseTags(primary.tags));
  const histMap = new Map<string, HistoryEntry>();
  for (const h of Array.isArray(primary.history) ? primary.history : []) {
    if (h?.chapter) histMap.set(String(h.chapter), h);
  }

  let maxRating = Number(primary.rating) || 0;
  let maxSiteRating = Number(primary.siteRating) || 0;
  let isFav = Boolean(primary.isFavorite);
  let releaseDay = primary.releaseDay || '';
  let author = primary.author || '';
  let genres = primary.genres || '';
  let coverUrl = primary.coverUrl || '';
  const notesParts = primary.notes ? [primary.notes] : [];
  const otherTitles: AltTitle[] = [];
  const primaryTitleLower = String(primary.title || '').trim().toLowerCase();

  for (const o of others) {
    addAlt(o.publisher, o.url);
    for (const a of Array.isArray(o.altUrls) ? o.altUrls : []) {
      addAlt(a.label, a.url);
    }
    for (const t of parseTags(o.tags)) {
      tagSet.add(t);
    }
    for (const h of Array.isArray(o.history) ? o.history : []) {
      if (h?.chapter && !histMap.has(String(h.chapter))) histMap.set(String(h.chapter), h);
    }
    maxRating = Math.max(maxRating, Number(o.rating) || 0);
    maxSiteRating = Math.max(maxSiteRating, Number(o.siteRating) || 0);
    if (o.isFavorite) isFav = true;
    if (!releaseDay && o.releaseDay) releaseDay = o.releaseDay;
    if (!author && o.author) author = o.author;
    if (!genres && o.genres) genres = o.genres;
    if (!coverUrl && o.coverUrl) coverUrl = o.coverUrl;
    if (o.notes && !notesParts.includes(o.notes)) notesParts.push(o.notes);
    const oTitle = String(o.title || '').trim();
    if (oTitle && oTitle.toLowerCase() !== primaryTitleLower) {
      otherTitles.push({ title: oTitle, source: 'site' });
    }
  }

  const mergedHistory = Array.from(histMap.values())
    .sort((a, b) => (b.readAt || 0) - (a.readAt || 0))
    .slice(0, MAX_HISTORY);

  return {
    mergedItem: {
      ...primary,
      author,
      genres,
      coverUrl,
      tags: Array.from(tagSet).join(', '),
      notes: notesParts.join('\n'),
      rating: maxRating,
      siteRating: maxSiteRating,
      isFavorite: isFav,
      releaseDay,
      altUrls: Array.from(altMap.values()),
      altTitles: mergeAltTitles(primary.altTitles, ...others.map((o) => o.altTitles), otherTitles),
      relations: mergeRelations(primary.relations, ...others.map((o) => o.relations)),
      history: mergedHistory,
      updatedAt: Date.now()
    },
    removedIds: others.map((o) => o.id).filter((id): id is string => Boolean(id))
  };
}

