// Per-request DataLoader for batching and deduplication.
// Prevents N+1 queries and provider calls within a single request.

export interface Batch<K, V> {
  load: (keys: K[]) => Promise<V[]>;
}

export class DataLoader<K, V> {
  private queue: K[] = [];
  private cache = new Map<K, V>();
  private scheduled = false;

  constructor(private batch: Batch<K, V>, private cacheSize = 1000) {}

  async load(key: K): Promise<V> {
    const cached = this.cache.get(key);
    if (cached !== undefined) return cached;

    this.queue.push(key);
    if (!this.scheduled) {
      this.scheduled = true;
      // Schedule microtask so we batch within this event loop turn
      await new Promise((resolve) => setImmediate(resolve));
      await this.flush();
    }

    // Loop until loaded
    for (;;) {
      const cached = this.cache.get(key);
      if (cached !== undefined) return cached;
      // Wait for next flush
      await new Promise((resolve) => setTimeout(resolve, 1));
    }
  }

  async loadMany(keys: K[]): Promise<V[]> {
    return Promise.all(keys.map((k) => this.load(k)));
  }

  private async flush(): Promise<void> {
    if (this.queue.length === 0) {
      this.scheduled = false;
      return;
    }

    const keys = Array.from(new Set(this.queue)) as K[]; // deduplicate
    this.queue = [];

    try {
      const values = await this.batch.load(keys);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i]!;
        const v = values[i] as V;
        this.cache.set(k, v);
      }
    } catch (err) {
      // On error, requeue and rethrow
      this.queue.push(...keys);
      throw err;
    } finally {
      this.scheduled = false;
      if (this.cache.size > this.cacheSize) {
        // Evict oldest entries (simple FIFO)
        const entries = Array.from(this.cache.entries());
        this.cache.clear();
        for (const [k, v] of entries.slice(-this.cacheSize)) {
          this.cache.set(k, v);
        }
      }
    }
  }

  clear(): void {
    this.queue = [];
    this.cache.clear();
  }

  prime(key: K, value: V): void {
    this.cache.set(key, value);
  }
}
