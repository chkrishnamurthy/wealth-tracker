// Rate limiter with sliding window algorithm.
// Compatible with Redis Lua scripts for distributed systems.

import { Cache } from "../cache/Cache.js";

export class RateLimiter {
  constructor(private cache: Cache) {}

  // Check if (key, window) is within the limit.
  // Returns { allowed: boolean, remaining: number, resetAt: number }
  async checkLimit(
    key: string,
    window: string,
    maxRequests: number,
  ): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
    const cacheKey = `rl:${key}:${window}`;
    const now = Date.now();

    let count = ((await this.cache.get(cacheKey)) as number | null) ?? 0;

    if (count < maxRequests) {
      count += 1;
      const resetAt = now + this.parseWindowSec(window) * 1000;
      await this.cache.set(cacheKey, count, this.parseWindowSec(window));
      return { allowed: true, remaining: maxRequests - count, resetAt };
    }

    return {
      allowed: false,
      remaining: 0,
      resetAt: now + this.parseWindowSec(window) * 1000,
    };
  }

  private parseWindowSec(window: string): number {
    if (window.endsWith("s")) return parseInt(window, 10);
    if (window.endsWith("m")) return parseInt(window, 10) * 60;
    if (window.endsWith("h")) return parseInt(window, 10) * 3600;
    return 60; // default 1 min
  }
}
