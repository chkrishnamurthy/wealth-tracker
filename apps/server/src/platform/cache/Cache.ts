// Cache abstraction layer. Implementable via Redis, Memcached, or in-memory.
// Provides consistent interface for all caching concerns across the platform.

export type CacheValue = string | number | boolean | Record<string, any> | null | undefined;

export interface Cache {
  get(key: string): Promise<CacheValue | null>;
  set(key: string, value: CacheValue, ttlSec?: number): Promise<void>;
  del(key: string): Promise<void>;
  mget(keys: string[]): Promise<(CacheValue | null)[]>;
  mset(pairs: Array<[string, CacheValue]>, ttlSec?: number): Promise<void>;
  increment(key: string, delta?: number): Promise<number>;
  exists(key: string): Promise<boolean>;
  clear(): Promise<void>;
}

// In-memory cache with TTL support. Zero dependencies, suitable for dev/testing.
export class MemoryCache implements Cache {
  private store = new Map<string, { value: CacheValue; expiresAt: number }>();

  async get(key: string): Promise<CacheValue | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: CacheValue, ttlSec = 3600): Promise<void> {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlSec * 1000,
    });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async mget(keys: string[]): Promise<(CacheValue | null)[]> {
    return Promise.all(keys.map((k) => this.get(k)));
  }

  async mset(pairs: Array<[string, CacheValue]>, ttlSec = 3600): Promise<void> {
    for (const [k, v] of pairs) {
      await this.set(k, v, ttlSec);
    }
  }

  async increment(key: string, delta = 1): Promise<number> {
    const current = (await this.get(key)) as number | null;
    const next = (current ?? 0) + delta;
    await this.set(key, next);
    return next;
  }

  async exists(key: string): Promise<boolean> {
    const v = this.store.get(key);
    if (!v) return false;
    if (v.expiresAt < Date.now()) {
      this.store.delete(key);
      return false;
    }
    return true;
  }

  async clear(): Promise<void> {
    this.store.clear();
  }
}

// Redis cache implementation. Requires ioredis but graceful degradation if unavailable.
// NOTE: Not implemented here; would wrap ioredis. Falls back to MemoryCache in dev.
export async function createCache(_redisUrl?: string): Promise<Cache> {
  // For now, always use MemoryCache. Production: try to load ioredis.
  return new MemoryCache();
}
