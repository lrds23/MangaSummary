import { Platform } from 'react-native';
import {
  type CoverStrategy,
  getCachedStrategy,
  getCachedWebBlobUrl,
} from '../../imageCache';

export interface ResolvedCover {
  strategy: CoverStrategy;
  source: {
    uri: string;
    headers?: Record<string, string>;
    cache?: 'default' | 'reload' | 'force-cache' | 'only-if-cached';
  };
  requestUrl: string;
}

export function resolveCardCover(params: {
  normalizedCover: string;
  itemUrl?: string;
  coverAttempt: number;
  coverRetryNonce?: number;
  canUsePcProxy: boolean;
}): ResolvedCover | null {
  const { normalizedCover, itemUrl, coverAttempt, coverRetryNonce, canUsePcProxy } = params;
  if (!normalizedCover) return null;
  const cachedStrategy = getCachedStrategy(normalizedCover);

  if (Platform.OS === 'web') {
    const orderedStrategies: CoverStrategy[] = canUsePcProxy
      ? ['pcProxy', 'direct']
      : cachedStrategy && cachedStrategy === 'direct'
        ? ['direct']
        : ['direct'];

    const strategy = orderedStrategies[coverAttempt];
    if (!strategy) return null;

    if (strategy === 'direct') {
      const directUri = coverRetryNonce
        ? `${normalizedCover}${normalizedCover.includes('?') ? '&' : '?'}_r=${coverRetryNonce}`
        : normalizedCover;
      return {
        strategy,
        source: { uri: directUri },
        requestUrl: directUri,
      };
    }

    const proxyUrl = `/img-proxy?url=${encodeURIComponent(normalizedCover)}&ref=${encodeURIComponent(itemUrl || '')}${coverRetryNonce ? `&refresh=1&v=${coverRetryNonce}` : ''}`;
    const cachedBlob = getCachedWebBlobUrl(proxyUrl);
    return {
      strategy,
      source: { uri: cachedBlob || proxyUrl },
      requestUrl: proxyUrl,
    };
  }

  const baseHeaders: Record<string, string> = {
    'User-Agent':
      'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
    Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
  };
  let refererOrigin: string | null = null;
  if (itemUrl && /^https?:\/\//i.test(itemUrl)) {
    try {
      refererOrigin = `${new URL(itemUrl).origin}/`;
    } catch {
      refererOrigin = null;
    }
  }

  const baseStrategies: CoverStrategy[] = [
    'direct',
    ...(refererOrigin ? (['referer'] as CoverStrategy[]) : []),
    'wsrv',
  ];
  const orderedStrategies =
    cachedStrategy && baseStrategies.includes(cachedStrategy)
      ? [cachedStrategy, ...baseStrategies.filter((s) => s !== cachedStrategy)]
      : baseStrategies;

  const strategy = orderedStrategies[coverAttempt];
  if (!strategy) return null;

  const cachePolicy = coverRetryNonce ? ('reload' as const) : ('force-cache' as const);

  if (strategy === 'direct') {
    return {
      strategy,
      source: { uri: normalizedCover, headers: baseHeaders, cache: cachePolicy },
      requestUrl: normalizedCover,
    };
  }
  if (strategy === 'referer' && refererOrigin) {
    return {
      strategy,
      source: {
        uri: normalizedCover,
        headers: { ...baseHeaders, Referer: refererOrigin },
        cache: cachePolicy,
      },
      requestUrl: normalizedCover,
    };
  }
  const wsrvUrl = `https://wsrv.nl/?url=${encodeURIComponent(normalizedCover)}&w=400&output=webp`;
  return {
    strategy: 'wsrv',
    source: { uri: wsrvUrl, cache: cachePolicy },
    requestUrl: wsrvUrl,
  };
}
