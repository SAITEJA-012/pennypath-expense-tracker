import { Observable, concat, of, tap } from 'rxjs';

interface CacheEntry<T> {
  userKey: string;
  data: T;
  timestamp: number;
}

const cacheStore = new Map<string, CacheEntry<unknown>>();

function getCurrentUserKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (
      sessionStorage.getItem('pennypath_token') ||
      localStorage.getItem('pennypath_token') ||
      ''
    );
  } catch {
    return '';
  }
}

export function getCachedValue<T>(key: string, maxAgeMs: number = 120_000): T | null {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  if (entry.userKey !== getCurrentUserKey()) {
    cacheStore.delete(key);
    return null;
  }
  if (Date.now() - entry.timestamp > maxAgeMs) {
    return null;
  }
  return entry.data as T;
}

export function setCachedValue<T>(key: string, data: T): void {
  cacheStore.set(key, {
    userKey: getCurrentUserKey(),
    data,
    timestamp: Date.now(),
  });
}

export function invalidateCache(...prefixes: string[]): void {
  if (prefixes.length === 0) {
    cacheStore.clear();
    return;
  }
  for (const key of Array.from(cacheStore.keys())) {
    if (prefixes.some(prefix => key.startsWith(prefix))) {
      cacheStore.delete(key);
    }
  }
}

/**
 * Emits cached data immediately (0ms) if valid for the active user,
 * then revalidates silently in the background via request$.
 */
export function withSwrCache<T>(
  key: string,
  request$: Observable<T>,
  maxAgeMs: number = 120_000
): Observable<T> {
  const cached = getCachedValue<T>(key, maxAgeMs);
  const fresh$ = request$.pipe(tap(data => setCachedValue(key, data)));
  return cached !== null ? concat(of(cached), fresh$) : fresh$;
}
