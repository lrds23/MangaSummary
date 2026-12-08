import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AltTitle, CoverSearchResult, KitsuIncludedItem, KitsuMangaItem, MetadataResult, RelationEntry } from './types';
import { mergeAltTitles, mergeRelations, normalizeAltTitles, normalizeRelations, normalizeSiteStatus, parseChapterNum, normalizeCoverUrl } from './core';
import { fetchAniListMetadata, fetchMangaDexMetadata, normForDup } from './meta-a';
import { fetchJikanMetadata, fetchMangaUpdatesMetadata } from './meta-b';

async function fetchKitsuMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const url = `https://kitsu.io/api/edge/manga?filter[text]=${encodeURIComponent(cleanTitle)}&page[limit]=3&include=mediaRelationships.destination`;
    const res = await fetch(url, { headers: { Accept: 'application/vnd.api+json' } });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: KitsuMangaItem[];
      included?: KitsuIncludedItem[];
    };
    const list = Array.isArray(json?.data) ? json.data : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const best =
      list.find((item) => {
        const attrs = item?.attributes || {};
        const candidates = [
          attrs.canonicalTitle,
          ...Object.values(attrs.titles || {}),
          ...(attrs.abbreviatedTitles || [])
        ].filter((t): t is string => Boolean(t));
        return candidates.some((t) => normForDup(t) === targetNorm);
      }) || list[0];

    const attrs = best.attributes || {};
    const subtype = String(attrs.subtype || '').toLowerCase();
    const mappedType =
      subtype === 'manhwa'
        ? 'Manhwa'
        : subtype === 'manhua'
        ? 'Manhua'
        : subtype === 'novel'
        ? 'Novel'
        : 'Mangá';

    const rawAlts: AltTitle[] = [];
    if (attrs.canonicalTitle) rawAlts.push({ title: attrs.canonicalTitle, source: 'kitsu' });
    if (attrs.titles && typeof attrs.titles === 'object') {
      for (const [k, v] of Object.entries(attrs.titles)) {
        if (!v) continue;
        const lang =
          k === 'en' || k === 'en_us'
            ? 'en'
            : k === 'en_jp'
            ? 'romaji'
            : k === 'ja_jp'
            ? 'ja'
            : k;
        rawAlts.push({ title: v, source: 'kitsu', lang });
      }
    }
    if (Array.isArray(attrs.abbreviatedTitles)) {
      for (const abbr of attrs.abbreviatedTitles) {
        if (abbr) rawAlts.push({ title: abbr, source: 'kitsu' });
      }
    }

    const rawRelations: RelationEntry[] = [];
    const included = Array.isArray(json?.included) ? json.included : [];
    const relRefs = best.relationships?.mediaRelationships?.data;
    if (Array.isArray(relRefs) && included.length > 0) {
      for (const ref of relRefs) {
        if (!ref?.id) continue;
        const mr = included.find(
          (inc) => inc.type === 'mediaRelationships' && inc.id === ref.id
        );
        if (!mr) continue;
        const role = String(mr.attributes?.role || '').trim().toLowerCase();
        if (role !== 'sequel' && role !== 'prequel') continue;
        const destRef = mr.relationships?.destination?.data;
        if (!destRef?.id || (destRef.type && destRef.type !== 'manga')) continue;
        const dest = included.find(
          (inc) => inc.id === destRef.id && inc.type === (destRef.type || 'manga')
        );
        const destTitle =
          dest?.attributes?.canonicalTitle ||
          dest?.attributes?.titles?.en ||
          dest?.attributes?.titles?.en_jp ||
          '';
        if (!destTitle) continue;
        rawRelations.push({
          relation_type: role,
          title: destTitle,
          source: 'kitsu',
          external_id: destRef.id,
          url: `https://kitsu.io/manga/${destRef.id}`
        });
      }
    }

    const avg = Number(attrs.averageRating);
    return {
      title: attrs.canonicalTitle || attrs.titles?.en || cleanTitle,
      type: mappedType,
      author: '',
      genres: '',
      coverUrl:
        attrs.posterImage?.large ||
        attrs.posterImage?.medium ||
        attrs.posterImage?.original ||
        attrs.posterImage?.small ||
        '',
      publisher: 'Kitsu',
      sourceUrl: best.id ? `https://kitsu.io/manga/${best.id}` : '',
      siteStatus: normalizeSiteStatus(attrs.status),
      siteRating: Number.isFinite(avg) && avg > 0 ? Number((avg / 10).toFixed(1)) : 0,
      latestChapter:
        attrs.chapterCount && Number(attrs.chapterCount) > 0
          ? String(attrs.chapterCount)
          : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: normalizeRelations(rawRelations)
    };
  } catch {
    return null;
  }
}

function encodeBasicAuthBase64(input: string): string {
  if (typeof btoa === 'function') {
    return btoa(input);
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  let output = '';
  for (let i = 0; i < input.length; i += 3) {
    const c1 = input.charCodeAt(i);
    const c2 = i + 1 < input.length ? input.charCodeAt(i + 1) : NaN;
    const c3 = i + 2 < input.length ? input.charCodeAt(i + 2) : NaN;
    const e1 = c1 >> 2;
    const e2 = ((c1 & 3) << 4) | (Number.isNaN(c2) ? 0 : c2 >> 4);
    const e3 = Number.isNaN(c2) ? 64 : ((c2 & 15) << 2) | (Number.isNaN(c3) ? 0 : c3 >> 6);
    const e4 = Number.isNaN(c3) ? 64 : c3 & 63;
    output += chars.charAt(e1) + chars.charAt(e2) + chars.charAt(e3) + chars.charAt(e4);
  }
  return output;
}

interface MetronSeriesResult {
  id?: number;
  name?: string;
  sort_name?: string;
  issue_count?: number | null;
  image?: string;
  genres?: Array<{ name?: string }>;
  publisher?: { name?: string };
  series_type?: { name?: string };
}

async function fetchMetronMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const rawCreds = await AsyncStorage.getItem('metron_creds');
    if (!rawCreds) return null;

    let username = '';
    let password = '';
    try {
      const parsed = JSON.parse(rawCreds) as {
        username?: string;
        user?: string;
        password?: string;
        pass?: string;
      };
      username = String(parsed?.username || parsed?.user || '').trim();
      password = String(parsed?.password || parsed?.pass || '').trim();
    } catch {
      const parts = rawCreds.split(':');
      if (parts.length >= 2) {
        username = parts[0].trim();
        password = parts.slice(1).join(':').trim();
      }
    }
    if (!username || !password) return null;

    const authHeader = `Basic ${encodeBasicAuthBase64(`${username}:${password}`)}`;
    const url = `https://metron.cloud/api/series/?name=${encodeURIComponent(cleanTitle)}`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        Authorization: authHeader
      }
    });
    if (!res.ok) return null;

    const json = (await res.json()) as { results?: MetronSeriesResult[] };
    const list = Array.isArray(json?.results) ? json.results : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const best =
      list.find((item) => normForDup(item?.name || item?.sort_name || '') === targetNorm) || list[0];

    let detail: MetronSeriesResult | null = null;
    if (best.id) {
      try {
        const dRes = await fetch(`https://metron.cloud/api/series/${best.id}/`, {
          headers: {
            Accept: 'application/json',
            Authorization: authHeader
          }
        });
        if (dRes.ok) detail = (await dRes.json()) as MetronSeriesResult;
      } catch {
        // Ignore detail fetch errors
      }
    }

    const src = detail || best;
    const rawType = String(src.series_type?.name || '').toLowerCase();
    const mappedType = rawType.includes('manga') ? 'Mangá' : 'HQ / Comic';
    const genres = Array.isArray(src.genres)
      ? src.genres
          .map((g) => g?.name)
          .filter((n): n is string => Boolean(n))
          .slice(0, 6)
          .join(', ')
      : '';
    const issueCount = Number(src.issue_count);
    const rawAlts: AltTitle[] = [];
    if (src.name) rawAlts.push({ title: src.name, source: 'metron', lang: 'en' });
    if (src.sort_name) rawAlts.push({ title: src.sort_name, source: 'metron', lang: 'en' });

    return {
      title: src.name || cleanTitle,
      type: mappedType,
      author: '',
      genres,
      coverUrl: src.image || '',
      publisher: src.publisher?.name || 'Metron',
      sourceUrl: best.id ? `https://metron.cloud/series/${best.id}/` : '',
      siteStatus: '',
      siteRating: 0,
      latestChapter: Number.isFinite(issueCount) && issueCount > 0 ? String(issueCount) : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: []
    };
  } catch {
    return null;
  }
}

export async function fetchMetadataByTitle(
  title: string,
  currentUrl: string = ''
): Promise<MetadataResult | null> {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return null;

  const preferMangaDex = /mangadex\.org/i.test(String(currentUrl || ''));
  const providers = preferMangaDex
    ? [
        fetchMangaDexMetadata,
        fetchAniListMetadata,
        fetchJikanMetadata,
        fetchMangaUpdatesMetadata,
        fetchKitsuMetadata,
        fetchMetronMetadata
      ]
    : [
        fetchAniListMetadata,
        fetchMangaDexMetadata,
        fetchJikanMetadata,
        fetchMangaUpdatesMetadata,
        fetchKitsuMetadata,
        fetchMetronMetadata
      ];

  const settled = await Promise.allSettled(providers.map((fn) => fn(cleanTitle)));
  const results = settled
    .filter((r): r is PromiseFulfilledResult<MetadataResult | null> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((v): v is MetadataResult => Boolean(v));

  if (!results.length) return null;

  const firstNonEmpty = (pick: (item: MetadataResult) => string | undefined): string => {
    for (const item of results) {
      const val = String(pick(item) || '').trim();
      if (val) return val;
    }
    return '';
  };

  const firstRating =
    results.find((r) => typeof r.siteRating === 'number' && r.siteRating > 0)?.siteRating ?? 0;
  const firstLatestChapter = firstNonEmpty((r) => r.latestChapter);

  return {
    title: firstNonEmpty((r) => r.title) || cleanTitle,
    type: firstNonEmpty((r) => r.type) || 'Mangá',
    author: firstNonEmpty((r) => r.author),
    genres: firstNonEmpty((r) => r.genres),
    coverUrl: firstNonEmpty((r) => r.coverUrl),
    publisher: firstNonEmpty((r) => r.publisher),
    sourceUrl: firstNonEmpty((r) => r.sourceUrl),
    siteStatus: firstNonEmpty((r) => r.siteStatus),
    siteRating: firstRating,
    latestChapter: firstLatestChapter || undefined,
    altTitles: mergeAltTitles(...results.map((r) => r.altTitles)),
    relations: mergeRelations(...results.map((r) => r.relations))
  };
}

export async function fetchCoversByTitle(title: string): Promise<CoverSearchResult[]> {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return [];

  const providers: Array<{ source: string; fn: (t: string) => Promise<MetadataResult | null> }> = [
    { source: 'AniList', fn: fetchAniListMetadata },
    { source: 'MangaDex', fn: fetchMangaDexMetadata },
    { source: 'MyAnimeList', fn: fetchJikanMetadata },
    { source: 'Kitsu', fn: fetchKitsuMetadata },
    { source: 'MangaUpdates', fn: fetchMangaUpdatesMetadata },
    { source: 'Metron', fn: fetchMetronMetadata },
  ];

  const settled = await Promise.allSettled(providers.map((p) => p.fn(cleanTitle)));
  const seen = new Set<string>();
  const covers: CoverSearchResult[] = [];
  settled.forEach((res, idx) => {
    if (res.status !== 'fulfilled' || !res.value?.coverUrl) return;
    const url = normalizeCoverUrl(res.value.coverUrl);
    if (!url || seen.has(url)) return;
    seen.add(url);
    covers.push({
      source: providers[idx].source,
      title: res.value.title || cleanTitle,
      coverUrl: url,
    });
  });
  return covers;
}


export function isCatalogUrl(url?: string): boolean {
  const u = String(url || '').toLowerCase();
  return /\/(manga|series|comic|webtoon|title)\/[^/]+\/?$/.test(u) || /mangadex\.org\/title\//.test(u);
}
