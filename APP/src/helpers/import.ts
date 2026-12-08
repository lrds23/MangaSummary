import type { AniListMedia, ReadingItem } from './types';
import { normalizeAltTitles, normalizeSiteStatus } from './core';
import { extractAniListAuthor, mapAniListType } from './meta-a';

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

function mapMalStatus(raw: string): string {
  const s = String(raw || '').toLowerCase();
  if (s.includes('completed')) return 'Completo';
  if (s.includes('plan')) return 'Planejando';
  if (s.includes('hold')) return 'Em Pausa';
  if (s.includes('drop')) return 'Dropado';
  return 'Lendo';
}

export function parseMalXml(xmlText: string): Partial<ReadingItem>[] {
  const text = String(xmlText || '');
  if (!text.trim()) return [];
  const items: Partial<ReadingItem>[] = [];
  const mangaBlocks = text.match(/<manga\b[^>]*>[\s\S]*?<\/manga>/gi) || [];

  const getTagVal = (block: string, tag: string): string => {
    const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
    const m = block.match(re);
    return m ? decodeXmlEntities(m[1]) : '';
  };

  for (const block of mangaBlocks) {
    const title = getTagVal(block, 'manga_title');
    if (!title) continue;
    const id = getTagVal(block, 'manga_mangadb_id');
    const chap = getTagVal(block, 'my_read_chapters');
    const rawScore = Number(getTagVal(block, 'my_score'));
    const rating =
      Number.isFinite(rawScore) && rawScore >= 1 && rawScore <= 10
        ? Math.max(0, Math.min(10, Math.round(rawScore)))
        : 0;
    const chapterStr = chap && chap !== '0' ? chap : '';
    items.push({
      title,
      chapter: chapterStr,
      type: 'Mangá',
      status: mapMalStatus(getTagVal(block, 'my_status')),
      publisher: 'MyAnimeList',
      url: id ? `https://myanimelist.net/manga/${id}` : 'https://myanimelist.net',
      notes: getTagVal(block, 'my_comments'),
      rating,
      isFavorite: false,
      history: chapterStr ? [{ chapter: chapterStr, url: '', readAt: Date.now() }] : [],
    });
  }

  return items;
}

function mapAniListStatus(status?: string): string {
  switch (status) {
    case 'COMPLETED':
      return 'Completo';
    case 'PLANNING':
      return 'Planejando';
    case 'PAUSED':
      return 'Em Pausa';
    case 'DROPPED':
      return 'Dropado';
    default:
      return 'Lendo';
  }
}

export async function fetchAniListMangaList(username: string): Promise<Partial<ReadingItem>[]> {
  const cleanUser = String(username || '').trim();
  if (!cleanUser) {
    throw new Error('Informe o nome de usuário do AniList.');
  }

  const query = `
    query ($userName: String) {
      MediaListCollection(userName: $userName, type: MANGA) {
        lists {
          status
          entries {
            progress
            score(format: POINT_10_DECIMAL)
            notes
            media {
              siteUrl
              format
              status
              countryOfOrigin
              genres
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
            }
          }
        }
      }
    }
  `;

  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables: { userName: cleanUser } }),
  });

  if (!res.ok) {
    throw new Error(`AniList retornou HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    errors?: Array<{ message?: string }>;
    data?: {
      MediaListCollection?: {
        lists?: Array<{
          status?: string;
          entries?: Array<{
            progress?: number;
            score?: number;
            notes?: string;
            media?: AniListMedia;
          }>;
        }>;
      };
    };
  };

  if (json.errors && json.errors.length > 0) {
    throw new Error(json.errors[0]?.message || 'Usuário não encontrado no AniList.');
  }

  const lists = json?.data?.MediaListCollection?.lists || [];
  const items: Partial<ReadingItem>[] = [];

  for (const list of lists) {
    for (const entry of list.entries || []) {
      const m = entry.media;
      if (!m) continue;
      const title = m.title?.english || m.title?.romaji || m.title?.native || '';
      if (!title) continue;
      const chap = entry.progress ? String(entry.progress) : '';
      const rawScore = Number(entry.score);
      const rating =
        Number.isFinite(rawScore) && rawScore > 0
          ? Math.max(0, Math.min(10, Math.round(rawScore)))
          : 0;
      const altTitles = normalizeAltTitles([
        m.title?.english ? { title: m.title.english, source: 'anilist', lang: 'en' } : null,
        m.title?.romaji ? { title: m.title.romaji, source: 'anilist', lang: 'ja-ro' } : null,
        m.title?.native ? { title: m.title.native, source: 'anilist', lang: 'orig' } : null,
      ]);
      items.push({
        title,
        altTitles,
        chapter: chap,
        type: mapAniListType(m),
        status: mapAniListStatus(list.status),
        siteStatus: normalizeSiteStatus(m.status),
        publisher: 'AniList',
        url: m.siteUrl || 'https://anilist.co',
        author: extractAniListAuthor(m),
        genres: Array.isArray(m.genres) ? m.genres.slice(0, 6).join(', ') : '',
        coverUrl: m.coverImage?.large || m.coverImage?.medium || '',
        notes: entry.notes || '',
        rating,
        isFavorite: false,
        history: chap ? [{ chapter: chap, url: m.siteUrl || '', readAt: Date.now() }] : [],
      });
    }
  }

  return items;
}

