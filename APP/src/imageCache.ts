import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image, Platform } from 'react-native';

const STRATEGY_CACHE_KEY = 'app_cover_strategy_cache_v1';
const WEB_CACHE_NAME = 'leituras-hq-covers-v1';
const MAX_CACHED_STRATEGIES = 500;

export type CoverStrategy = 'direct' | 'referer' | 'pcProxy' | 'wsrv';

interface StrategyEntry {
  strategy: CoverStrategy;
  ts: number;
}

const memoryStrategyMap = new Map<string, StrategyEntry>();
const memoryWebBlobMap = new Map<string, string>();
const inflightPrefetch = new Set<string>();
let strategyLoaded = false;
let strategyLoadPromise: Promise<void> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

async function ensureStrategyLoaded(): Promise<void> {
  if (strategyLoaded) return;
  if (strategyLoadPromise) return strategyLoadPromise;
  strategyLoadPromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(STRATEGY_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, StrategyEntry>;
        for (const [k, v] of Object.entries(parsed)) {
          if (v && v.strategy) {
            memoryStrategyMap.set(k, v);
          }
        }
      }
    } catch {
      // Ignore storage read errors
    } finally {
      strategyLoaded = true;
    }
  })();
  return strategyLoadPromise;
}

function schedulePersistStrategies() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const entries = Array.from(memoryStrategyMap.entries())
        .sort((a, b) => b[1].ts - a[1].ts)
        .slice(0, MAX_CACHED_STRATEGIES);
      await AsyncStorage.setItem(STRATEGY_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      // Ignore storage write errors
    }
  }, 500);
}

export function getCachedStrategy(normalizedUrl: string): CoverStrategy | null {
  if (!normalizedUrl) return null;
  const hit = memoryStrategyMap.get(normalizedUrl);
  return hit ? hit.strategy : null;
}

export function recordSuccessfulStrategy(normalizedUrl: string, strategy: CoverStrategy): void {
  if (!normalizedUrl) return;
  const existing = memoryStrategyMap.get(normalizedUrl);
  if (existing && existing.strategy === strategy) return;
  memoryStrategyMap.set(normalizedUrl, { strategy, ts: Date.now() });
  schedulePersistStrategies();
}

export async function initImageCache(): Promise<void> {
  await ensureStrategyLoaded();
}

export function getCachedWebBlobUrl(requestUrl: string): string | null {
  if (Platform.OS !== 'web' || !requestUrl) return null;
  return memoryWebBlobMap.get(requestUrl) || null;
}

/**
 * Warms the local cache (CacheStorage on web, Image.prefetch on native) without blocking UI.
 */
export async function cacheImageInBackground(
  requestUrl: string,
  headers?: Record<string, string>
): Promise<string | null> {
  if (!requestUrl) return null;
  if (Platform.OS === 'web') {
    const existing = memoryWebBlobMap.get(requestUrl);
    if (existing) return existing;
    if (inflightPrefetch.has(requestUrl)) return null;
    inflightPrefetch.add(requestUrl);
    try {
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(WEB_CACHE_NAME);
        let res = await cache.match(requestUrl);
        if (!res) {
          // Only cache same-origin (/img-proxy) or CORS-enabled responses cleanly
          const isSameOrigin = requestUrl.startsWith('/') || requestUrl.startsWith(window.location.origin);
          if (!isSameOrigin) return null;
          res = await fetch(requestUrl);
          if (!res.ok) return null;
          await cache.put(requestUrl, res.clone());
        }
        const blob = await res.blob();
        if (blob.size > 0) {
          const objUrl = URL.createObjectURL(blob);
          memoryWebBlobMap.set(requestUrl, objUrl);
          return objUrl;
        }
      }
    } catch {
      // Ignore CacheStorage errors
    } finally {
      inflightPrefetch.delete(requestUrl);
    }
    return null;
  }

  // Native Android/iOS prefetch
  if (inflightPrefetch.has(requestUrl)) return null;
  inflightPrefetch.add(requestUrl);
  try {
    if (headers && typeof Image.prefetch === 'function') {
      await Image.prefetch(requestUrl);
    } else if (typeof Image.prefetch === 'function') {
      await Image.prefetch(requestUrl);
    }
  } catch {
    // Ignore prefetch errors
  } finally {
    inflightPrefetch.delete(requestUrl);
  }
  return null;
}

/**
 * Invalidates cached strategy, blob URLs, and CacheStorage entries for a cover URL so it can be re-fetched.
 */
export async function invalidateCoverCache(
  normalizedUrl: string,
  itemUrl?: string,
  isPcProxy?: boolean
): Promise<void> {
  if (!normalizedUrl) return;
  memoryStrategyMap.delete(normalizedUrl);
  schedulePersistStrategies();

  const candidateUrls = [
    normalizedUrl,
    `https://wsrv.nl/?url=${encodeURIComponent(normalizedUrl)}&w=400&output=webp`,
  ];
  if (isPcProxy) {
    candidateUrls.push(
      `/img-proxy?url=${encodeURIComponent(normalizedUrl)}&ref=${encodeURIComponent(itemUrl || '')}`
    );
  }

  if (Platform.OS === 'web') {
    for (const u of candidateUrls) {
      const blobUrl = memoryWebBlobMap.get(u);
      if (blobUrl) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // Ignore
        }
        memoryWebBlobMap.delete(u);
      }
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(WEB_CACHE_NAME);
          await cache.delete(u);
        } catch {
          // Ignore
        }
      }
    }
    if (isPcProxy) {
      try {
        await fetch(
          `/img-proxy?url=${encodeURIComponent(normalizedUrl)}&ref=${encodeURIComponent(itemUrl || '')}&refresh=1`
        );
      } catch {
        // Ignore
      }
    }
  }
}
