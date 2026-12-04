/**
 * Zero-Latency Placeholder & State Cache (ICNLI-OS)
 * 
 * Provides optimistic instantaneous transitions between extensions without spinners.
 * Uses an in-memory + localStorage LRU cache with ETag/hash revalidation in background.
 */

interface CacheEntry<T> {
  data: T;
  etag?: string | null;
  savedAt: number;
  ttlMs: number;
}

const MEMORY_CACHE = new Map<string, CacheEntry<unknown>>();
const STORAGE_PREFIX = 'imperal_skel_cache_v1:';
const DEFAULT_TTL_MS = 1000 * 60 * 10; // 10 minutes cache validity

export function getCachedSkeleton<T>(key: string): { data: T; isStale: boolean; etag?: string | null } | null {
  const fullKey = STORAGE_PREFIX + key;
  
  // 1. Memory check (fastest, 0ms)
  let entry = MEMORY_CACHE.get(fullKey) as CacheEntry<T> | undefined;

  // 2. LocalStorage fallback
  if (!entry && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(fullKey);
      if (raw) {
        entry = JSON.parse(raw) as CacheEntry<T>;
        if (entry) {
          MEMORY_CACHE.set(fullKey, entry);
        }
      }
    } catch {
      // Ignore quota / parse errors
    }
  }

  if (!entry) return null;

  const isStale = Date.now() - entry.savedAt > entry.ttlMs;
  return {
    data: entry.data,
    isStale,
    etag: entry.etag,
  };
}

export function setCachedSkeleton<T>(key: string, data: T, etag?: string | null, ttlMs: number = DEFAULT_TTL_MS): void {
  const fullKey = STORAGE_PREFIX + key;
  const entry: CacheEntry<T> = {
    data,
    etag: etag || null,
    savedAt: Date.now(),
    ttlMs,
  };

  MEMORY_CACHE.set(fullKey, entry as CacheEntry<unknown>);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(fullKey, JSON.stringify(entry));
    } catch {
      // LocalStorage full or quota exceeded - gracefully continue with memory cache
    }
  }
}

export function invalidateSkeleton(key: string): void {
  const fullKey = STORAGE_PREFIX + key;
  MEMORY_CACHE.delete(fullKey);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(fullKey);
    } catch {}
  }
}

/**
 * Optimistic fetch with background revalidation (stale-while-revalidate pattern)
 */
export async function fetchOptimisticSkeleton<T>(
  url: string,
  cacheKey: string,
  onUpdate?: (freshData: T) => void
): Promise<T> {
  const cached = getCachedSkeleton<T>(cacheKey);

  // Background fetch for freshness
  const backgroundFetch = async () => {
    try {
      const headers: Record<string, string> = {};
      if (cached?.etag) {
        headers['If-None-Match'] = cached.etag;
      }

      const res = await fetch(url, {
        headers,
        cache: 'no-store',
      });

      if (res.status === 304) {
        // Not modified, refresh cache timestamp
        if (cached) {
          setCachedSkeleton(cacheKey, cached.data, cached.etag);
        }
        return;
      }

      if (res.ok) {
        const freshData = await res.json();
        const newEtag = res.headers.get('ETag');
        setCachedSkeleton(cacheKey, freshData, newEtag);
        if (onUpdate) {
          onUpdate(freshData);
        }
      }
    } catch (err) {
      console.warn('[SkeletonCache] Background revalidation failed:', err);
    }
  };

  // If cached data is available, trigger background revalidation and return cached immediately
  if (cached && cached.data) {
    // Fire and forget revalidation
    backgroundFetch();
    return cached.data;
  }

  // If nothing cached, await real network call
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to load app cache: ${res.statusText}`);
  }
  const freshData = await res.json();
  const newEtag = res.headers.get('ETag');
  setCachedSkeleton(cacheKey, freshData, newEtag);
  return freshData;
}
