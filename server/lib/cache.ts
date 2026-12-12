interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Bounded LRU + TTL cache with single-flight promise coalescing to prevent
 * cache stampedes under high concurrent web traffic.
 */
export class TtlCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private readonly maxEntries: number;

  constructor(maxEntries = 5000) {
    this.maxEntries = maxEntries;
  }

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh insertion order for simple LRU eviction
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    if (ttlMs <= 0) return;
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async getOrLoad<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const hit = this.get<T>(key);
    if (hit !== undefined) return hit;

    const existingFlight = this.inflight.get(key) as Promise<T> | undefined;
    if (existingFlight) return existingFlight;

    const flight = loader()
      .then((val) => {
        if (val !== undefined && val !== null) {
          this.set(key, val, ttlMs);
        }
        return val;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, flight);
    return flight;
  }

  delete(key: string): void {
    this.store.delete(key);
    this.inflight.delete(key);
  }

  deleteByPrefix(prefix: string): void {
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) this.store.delete(k);
    }
    for (const k of this.inflight.keys()) {
      if (k.startsWith(prefix)) this.inflight.delete(k);
    }
  }

  clear(): void {
    this.store.clear();
    this.inflight.clear();
  }
}
