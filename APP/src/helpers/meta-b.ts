import type { AltTitle, JikanMangaItem, MetadataResult, RelationEntry } from './types';
import { normForDup } from './meta-a';
import { normalizeAltTitles, normalizeRelations, normalizeSiteStatus } from './core';

async function fetchJikanMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const url = `https://api.jikan.moe/v4/manga?q=${encodeURIComponent(cleanTitle)}&limit=3`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: JikanMangaItem[] };
    const list = Array.isArray(json?.data) ? json.data : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const best =
      list.find((item) => {
        const candidates = [
          item.title,
          item.title_english,
          item.title_japanese,
          ...(item.title_synonyms || []),
          ...(item.titles || []).map((t) => t?.title)
        ].filter((t): t is string => Boolean(t));
        return candidates.some((t) => normForDup(t) === targetNorm);
      }) || list[0];

    const authors = (best.authors || []).map((a: any) => a?.name).filter((n): n is string => Boolean(n));
    const genres = [...(best.genres || []), ...(best.themes || [])]
      .map((g) => g?.name)
      .filter((n): n is string => Boolean(n))
      .slice(0, 6)
      .join(', ');
    const rawType = String(best.type || '').toLowerCase();
    const mappedType =
      rawType === 'manhwa'
        ? 'Manhwa'
        : rawType === 'manhua'
        ? 'Manhua'
        : rawType === 'novel' || rawType === 'light novel'
        ? 'Novel'
        : 'Mangá';

    const rawAlts: AltTitle[] = [];
    if (best.title_english) rawAlts.push({ title: best.title_english, source: 'jikan', lang: 'en' });
    if (best.title) rawAlts.push({ title: best.title, source: 'jikan', lang: 'romaji' });
    if (best.title_japanese) rawAlts.push({ title: best.title_japanese, source: 'jikan', lang: 'ja' });
    if (Array.isArray(best.titles)) {
      for (const t of best.titles) {
        if (!t?.title) continue;
        const typeLower = String(t.type || '').toLowerCase();
        const lang =
          typeLower === 'english'
            ? 'en'
            : typeLower === 'japanese'
            ? 'ja'
            : typeLower === 'default'
            ? 'romaji'
            : undefined;
        rawAlts.push(lang ? { title: t.title, source: 'jikan', lang } : { title: t.title, source: 'jikan' });
      }
    }
    if (Array.isArray(best.title_synonyms)) {
      for (const syn of best.title_synonyms) {
        if (syn) rawAlts.push({ title: syn, source: 'jikan' });
      }
    }

    const rawRelations: RelationEntry[] = [];
    if (best.mal_id) {
      try {
        const relRes = await fetch(`https://api.jikan.moe/v4/manga/${best.mal_id}/relations`, {
          headers: { Accept: 'application/json' }
        });
        if (relRes.ok) {
          const relJson = (await relRes.json()) as {
            data?: Array<{
              relation?: string;
              entry?: Array<{ mal_id?: number; type?: string; name?: string; url?: string }>;
            }>;
          };
          for (const group of Array.isArray(relJson?.data) ? relJson.data : []) {
            const relKind = String(group?.relation || '').trim().toLowerCase();
            if (relKind !== 'sequel' && relKind !== 'prequel') continue;
            for (const ent of Array.isArray(group?.entry) ? group.entry : []) {
              if (ent?.type && String(ent.type).toLowerCase() !== 'manga') continue;
              const relTitle = String(ent?.name || '').trim();
              if (!relTitle) continue;
              rawRelations.push({
                relation_type: relKind,
                title: relTitle,
                source: 'jikan',
                external_id: ent?.mal_id ? String(ent.mal_id) : undefined,
                url: ent?.url || undefined
              });
            }
          }
        }
      } catch {
        // Ignore relation fetch errors
      }
    }

    return {
      title: best.title_english || best.title || cleanTitle,
      type: mappedType,
      author: Array.from(new Set(authors)).slice(0, 3).join(', '),
      genres,
      coverUrl: best.images?.jpg?.large_image_url || best.images?.jpg?.image_url || '',
      publisher: 'MyAnimeList',
      sourceUrl: best.url || '',
      siteStatus: normalizeSiteStatus(best.status),
      siteRating: best.score && Number(best.score) > 0 ? Number(Number(best.score).toFixed(1)) : 0,
      latestChapter: best.chapters && Number(best.chapters) > 0 ? String(best.chapters) : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: normalizeRelations(rawRelations)
    };
  } catch {
    return null;
  }
}

interface MangaUpdatesSeries {
  series_id?: number;
  title?: string;
  url?: string;
  type?: string;
  status?: string;
  bayesian_rating?: number | null;
  latest_chapter?: number | null;
  authors?: Array<{ name?: string }>;
  genres?: Array<{ genre?: string }>;
  associated?: Array<{ title?: string }>;
  related_series?: Array<{
    relation_type?: string;
    related_series_id?: number;
    related_series_name?: string;
  }>;
  image?: { url?: { original?: string; thumb?: string } };
}

function mapMangaUpdatesStatus(raw?: string | null): string {
  const direct = normalizeSiteStatus(raw);
  if (direct) return direct;
  const firstLine = String(raw || '').split(/\r?\n/)[0]?.trim() || '';
  if (!firstLine) return '';
  const parens = Array.from(firstLine.matchAll(/\(([^)]+)\)/g));
  for (let i = parens.length - 1; i >= 0; i--) {
    const mapped = normalizeSiteStatus(parens[i][1]);
    if (mapped) return mapped;
  }
  return '';
}

async function fetchMangaUpdatesMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const res = await fetch('https://api.mangaupdates.com/v1/series/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ search: cleanTitle, perpage: 3 })
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      results?: Array<{ hit_title?: string; record?: MangaUpdatesSeries }>;
    };
    const list = Array.isArray(json?.results) ? json.results : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const hit =
      list.find((r) => normForDup(r?.record?.title || r?.hit_title || '') === targetNorm) || list[0];
    const rec = hit?.record || {};
    const seriesId = rec.series_id;

    let detail: MangaUpdatesSeries | null = null;
    if (seriesId) {
      try {
        const dRes = await fetch(`https://api.mangaupdates.com/v1/series/${seriesId}`, {
          headers: { Accept: 'application/json' }
        });
        if (dRes.ok) detail = (await dRes.json()) as MangaUpdatesSeries;
      } catch {
        // Ignore detail fetch errors
      }
    }

    const src = detail || rec;
    const authors = Array.isArray(src.authors)
      ? src.authors.map((a: any) => a?.name).filter((n): n is string => Boolean(n))
      : [];
    const genres = Array.isArray(src.genres)
      ? src.genres
          .map((g) => g?.genre)
          .filter((g): g is string => Boolean(g))
          .slice(0, 8)
          .join(', ')
      : '';
    const rawType = String(src.type || '').toLowerCase();
    const mappedType = rawType.includes('manhwa')
      ? 'Manhwa'
      : rawType.includes('manhua')
      ? 'Manhua'
      : rawType.includes('novel')
      ? 'Novel'
      : 'Mangá';

    const rawAlts: AltTitle[] = [];
    if (src.title) rawAlts.push({ title: src.title, source: 'mangaupdates' });
    if (hit?.hit_title) rawAlts.push({ title: hit.hit_title, source: 'mangaupdates' });
    if (Array.isArray(src.associated)) {
      for (const assoc of src.associated) {
        if (assoc?.title) rawAlts.push({ title: assoc.title, source: 'mangaupdates' });
      }
    }

    const rawRelations: RelationEntry[] = [];
    if (Array.isArray(src.related_series)) {
      for (const rel of src.related_series) {
        const rt = String(rel?.relation_type || '').trim().toLowerCase();
        const mappedTypeRel: 'sequel' | 'prequel' | null = rt.includes('sequel')
          ? 'sequel'
          : rt.includes('prequel')
          ? 'prequel'
          : null;
        if (!mappedTypeRel) continue;
        const relTitle = String(rel?.related_series_name || '').trim();
        if (!relTitle) continue;
        rawRelations.push({
          relation_type: mappedTypeRel,
          title: relTitle,
          source: 'mangaupdates',
          external_id: rel?.related_series_id ? String(rel.related_series_id) : undefined,
          url: rel?.related_series_id
            ? `https://www.mangaupdates.com/series.html?id=${rel.related_series_id}`
            : undefined
        });
      }
    }

    return {
      title: src.title || cleanTitle,
      type: mappedType,
      author: Array.from(new Set(authors)).slice(0, 3).join(', '),
      genres,
      coverUrl: src.image?.url?.original || src.image?.url?.thumb || '',
      publisher: 'MangaUpdates',
      sourceUrl: src.url || '',
      siteStatus: mapMangaUpdatesStatus(src.status),
      siteRating:
        src.bayesian_rating && Number(src.bayesian_rating) > 0
          ? Number(Number(src.bayesian_rating).toFixed(1))
          : 0,
      latestChapter:
        src.latest_chapter && Number(src.latest_chapter) > 0
          ? String(src.latest_chapter)
          : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: normalizeRelations(rawRelations)
    };
  } catch {
    return null;
  }
}

export { fetchJikanMetadata, fetchMangaUpdatesMetadata };
