// Search verification helper
const verifySingleEngine = async (eng, term) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);

  try {
    const host = (eng.host || '').toLowerCase();

    // 1. Exact JSON API check for MangaDex
    if (host === 'mangadex.org' || host.endsWith('.mangadex.org')) {
      const apiRes = await fetch(
        `https://api.mangadex.org/manga?title=${encodeURIComponent(term)}&limit=3`,
        { signal: controller.signal }
      );
      if (apiRes.ok) {
        const json = await apiRes.json();
        const total = Number(json?.total || 0);
        return total > 0
          ? { id: eng.id, status: 'found', count: total }
          : { id: eng.id, status: 'not_found' };
      }
    }

    // 2. HTML fetch check for other sites
    const res = await fetch(eng.targetUrl, {
      signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml' }
    });

    if (res.status === 403 || res.status === 503 || res.headers.get('cf-mitigated')) {
      return { id: eng.id, status: 'unknown', reason: 'Proteção anti-bot' };
    }
    if (!res.ok) {
      return { id: eng.id, status: 'unknown', reason: `HTTP ${res.status}` };
    }

    const html = await res.text();
    if (
      /Just a moment\.\.\.|Attention Required!\s*\|\s*Cloudflare|Enable JavaScript and cookies to continue/i.test(
        html
      )
    ) {
      return { id: eng.id, status: 'unknown', reason: 'Cloudflare' };
    }

    // Strip scripts, styles, inputs, and <title> so the search input/title doesn't cause false positives
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<title[\s\S]*?<\/title>/gi, ' ')
      .replace(/<input[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length < 180) {
      return { id: eng.id, status: 'unknown', reason: 'Página dinâmica (JS)' };
    }

    if (
      /(?:no results found|nothing found|no comics found|no manga found|no series found|0 results|no matches found|nenhum resultado|nada encontrado|sem resultados)/i.test(
        cleaned
      )
    ) {
      return { id: eng.id, status: 'not_found' };
    }

    const normBody = normalizeText(cleaned);
    const words = normalizeText(term)
      .split(' ')
      .filter((w) => w.length >= 3);

    if (words.length === 0) {
      return { id: eng.id, status: 'unknown' };
    }

    const matchedWords = words.filter((w) => normBody.includes(w));
    const ratio = matchedWords.length / words.length;
    if (ratio >= 0.6) {
      return { id: eng.id, status: 'found' };
    }

    return { id: eng.id, status: 'not_found' };
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'Tempo esgotado' : 'Erro de rede';
    return { id: eng.id, status: 'unknown', reason };
  } finally {
    clearTimeout(timer);
  }
};

