import type { AltTitle, AniListMedia, MetadataResult, RelationEntry } from './types';
import { normalizeAltTitles, normalizeRelations, normalizeSearchText, normalizeSiteStatus, normalizeText } from './core';

function mapAniListType(media: AniListMedia): string {
  if (media?.format === 'NOVEL') return 'Novel';
  const country = media?.countryOfOrigin;
  if (country === 'KR') return 'Manhwa';
  if (country === 'CN' || country === 'TW') return 'Manhua';
  return 'Mangá';
}

function extractAniListAuthor(media: AniListMedia): string {
  const edges = media?.staff?.edges;
  if (!Array.isArray(edges) || !edges.length) return '';
  const preferred = edges.find((e) => {
    const r = String(e?.role || '').toLowerCase();
    return (r.includes('story') || r.includes('art')) && Boolean(e?.node?.name?.full);
  });
  const fallback = edges.find((e) => Boolean(e?.node?.name?.full));
  return (preferred?.node?.name?.full || fallback?.node?.name?.full || '').trim();
}

async function fetchAniListMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const query = `
      query ($search: String) {
        Media(search: $search, type: MANGA) {
          siteUrl
          format
          status
          chapters
          countryOfOrigin
          averageScore
          genres
          synonyms
          title { english romaji native }
          coverImage { large medium }
          staff(perPage: 3, sort: RELEVANCE) {
            edges {
              role
              node {
                name { full }
              }
            }
          }
          relations {
            edges {
              relationType
              node {
                id
                type
                siteUrl
                title { english romaji native }
              }
            }
          }
        }
      }
    `;
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { search: cleanTitle } })
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { Media?: AniListMedia } };
    const m = json?.data?.Media;
    if (!m) return null;

    const nativeLang =
      m.countryOfOrigin === 'KR'
        ? 'ko'
        : m.countryOfOrigin === 'CN' || m.countryOfOrigin === 'TW'
        ? 'zh'
        : 'ja';
    const rawAlts: AltTitle[] = [];
    if (m.title?.english) rawAlts.push({ title: m.title.english, source: 'anilist', lang: 'en' });
    if (m.title?.romaji) rawAlts.push({ title: m.title.romaji, source: 'anilist', lang: 'romaji' });
    if (m.title?.native) rawAlts.push({ title: m.title.native, source: 'anilist', lang: nativeLang });
    if (Array.isArray(m.synonyms)) {
      for (const syn of m.synonyms) {
        if (syn) rawAlts.push({ title: syn, source: 'anilist' });
      }
    }

    const rawRelations: RelationEntry[] = [];
    if (Array.isArray(m.relations?.edges)) {
      for (const edge of m.relations!.edges!) {
        const relType = String(edge?.relationType || '').toUpperCase();
        if (relType !== 'SEQUEL' && relType !== 'PREQUEL') continue;
        const node = edge?.node;
        if (!node || (node.type && node.type !== 'MANGA')) continue;
        const relTitle = node.title?.english || node.title?.romaji || node.title?.native || '';
        if (!relTitle) continue;
        rawRelations.push({
          relation_type: relType === 'SEQUEL' ? 'sequel' : 'prequel',
          title: relTitle,
          source: 'anilist',
          external_id: node.id ? String(node.id) : undefined,
          url: node.siteUrl || undefined
        });
      }
    }

    return {
      title: m.title?.english || m.title?.romaji || m.title?.native || cleanTitle,
      type: mapAniListType(m),
      author: extractAniListAuthor(m),
      genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
      coverUrl: m.coverImage?.large || m.coverImage?.medium || '',
      publisher: 'AniList',
      sourceUrl: m.siteUrl || '',
      siteStatus: normalizeSiteStatus(m.status),
      siteRating: m.averageScore && m.averageScore > 0 ? Number((m.averageScore / 10).toFixed(1)) : 0,
      latestChapter: m.chapters && m.chapters > 0 ? String(m.chapters) : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: normalizeRelations(rawRelations)
    };
  } catch {
    return null;
  }
}

function mapMangaDexType(origLang?: string): string {
  if (origLang === 'ko') return 'Manhwa';
  if (origLang === 'zh' || origLang === 'zh-hk') return 'Manhua';
  return 'Mangá';
}

export function normForDup(str?: string | null): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(?:manhwa|manga|manhua|webtoon|comic|official|colored)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface MangaDexRelationship {
  id?: string;
  type?: string;
  related?: string;
  attributes?: {
    name?: string;
    fileName?: string;
    title?: Record<string, string>;
  };
}

interface MangaDexMangaItem {
  id: string;
  attributes?: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    originalLanguage?: string;
    status?: string;
    lastChapter?: string | null;
    tags?: Array<{
      attributes?: {
        group?: string;
        name?: Record<string, string>;
      };
    }>;
  };
  relationships?: MangaDexRelationship[];
}

async function fetchMangaDexMetadata(cleanTitle: string): Promise<MetadataResult | null> {
  try {
    const url = `https://api.mangadex.org/manga?title=${encodeURIComponent(cleanTitle)}&limit=3&includes[]=author&includes[]=artist&includes[]=cover_art&includes[]=manga`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: MangaDexMangaItem[] };
    const list = Array.isArray(json?.data) ? json.data : [];
    if (!list.length) return null;

    const targetNorm = normForDup(cleanTitle);
    const best =
      list.find((item) => {
        const titles = [
          ...Object.values(item?.attributes?.title || {}),
          ...(Array.isArray(item?.attributes?.altTitles)
            ? item.attributes!.altTitles!.flatMap((obj) => Object.values(obj || {}))
            : [])
        ];
        return titles.some((t) => normForDup(t) === targetNorm);
      }) || list[0];

    const attrs = best.attributes || {};
    const titleObj = attrs.title || {};
    const resolvedTitle = titleObj.en || titleObj['pt-br'] || Object.values(titleObj)[0] || cleanTitle;
    const rels = Array.isArray(best.relationships) ? best.relationships : [];
    const authorRel = rels.find((r) => (r.type === 'author' || r.type === 'artist') && r.attributes?.name);
    const coverRel = rels.find((r) => r.type === 'cover_art' && r.attributes?.fileName);
    const tags = Array.isArray(attrs.tags) ? attrs.tags : [];
    const genres = tags
      .filter((t) => t?.attributes?.group === 'genre' || t?.attributes?.group === 'theme')
      .map((t) => t?.attributes?.name?.en)
      .filter((g): g is string => Boolean(g))
      .slice(0, 6)
      .join(', ');

    const rawAlts: AltTitle[] = [];
    for (const [lang, t] of Object.entries(titleObj)) {
      if (t) rawAlts.push({ title: t, source: 'mangadex', lang });
    }
    if (Array.isArray(attrs.altTitles)) {
      for (const altObj of attrs.altTitles) {
        if (!altObj || typeof altObj !== 'object') continue;
        for (const [lang, t] of Object.entries(altObj)) {
          if (t) rawAlts.push({ title: t, source: 'mangadex', lang });
        }
      }
    }

    const mdRelationsRaw = rels.filter(
      (r) =>
        r.type === 'manga' &&
        Boolean(r.id) &&
        (r.related === 'sequel' || r.related === 'prequel')
    );
    const rawRelations: RelationEntry[] = [];
    for (const r of mdRelationsRaw.slice(0, 6)) {
      let relTitleObj = r.attributes?.title;
      if (!relTitleObj && r.id) {
        try {
          const rRes = await fetch(`https://api.mangadex.org/manga/${r.id}`, {
            headers: { Accept: 'application/json' }
          });
          if (rRes.ok) {
            const rJson = (await rRes.json()) as { data?: MangaDexMangaItem };
            relTitleObj = rJson?.data?.attributes?.title;
          }
        } catch {
          // Ignore single relation lookup errors
        }
      }
      const relTitle = relTitleObj
        ? relTitleObj.en || relTitleObj['pt-br'] || Object.values(relTitleObj)[0] || ''
        : '';
      if (relTitle && (r.related === 'sequel' || r.related === 'prequel')) {
        rawRelations.push({
          relation_type: r.related,
          title: relTitle,
          source: 'mangadex',
          external_id: r.id,
          url: r.id ? `https://mangadex.org/title/${r.id}` : undefined
        });
      }
    }

    return {
      title: resolvedTitle,
      type: mapMangaDexType(attrs.originalLanguage),
      author: authorRel?.attributes?.name || '',
      genres,
      coverUrl: coverRel?.attributes?.fileName
        ? `https://uploads.mangadex.org/covers/${best.id}/${coverRel.attributes.fileName}.256.jpg`
        : '',
      publisher: 'MangaDex',
      sourceUrl: `https://mangadex.org/title/${best.id}`,
      siteStatus: normalizeSiteStatus(attrs.status),
      siteRating: 0,
      latestChapter: attrs.lastChapter ? String(attrs.lastChapter).trim() || undefined : undefined,
      altTitles: normalizeAltTitles(rawAlts),
      relations: normalizeRelations(rawRelations)
    };
  } catch {
    return null;
  }
}

export { fetchAniListMetadata, fetchMangaDexMetadata, mapAniListType, extractAniListAuthor };
