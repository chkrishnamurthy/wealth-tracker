// Canonical cache key builders. Ensures consistency across the system.
// Keys are namespaced and include version/TTL hints.

export { CacheTTL } from "./ttl.js";

export const CacheKeys = {
  // Market data
  quote: (symbol: string) => `quote:${symbol}`,
  candles: (symbol: string, interval: string, range: string) => `candles:${symbol}:${interval}:${range}`,
  instrument: (symbol: string) => `instrument:${symbol}`,
  instrumentById: (assetId: string) => `asset:${assetId}`,
  search: (query: string) => `search:${query.toLowerCase()}`,

  // Portfolio
  portfolio: (id: string, version: number) => `pf:${id}:v${version}`,
  portfolioMetrics: (id: string, version: number) => `pf:metrics:${id}:v${version}`,
  portfolioHoldings: (id: string, version: number) => `pf:holdings:${id}:v${version}`,
  portfolioPerf: (id: string, version: number, period: string) => `pf:perf:${id}:v${version}:${period}`,
  portfolioVersion: (id: string) => `pf:version:${id}`,

  // User
  user: (userId: string) => `user:${userId}`,
  session: (token: string) => `sess:${token}`,

  // Rate limiting
  rateLimit: (key: string, window: string) => `rl:${key}:${window}`,

  // WebSocket presence
  wsConnection: (connectionId: string) => `ws:conn:${connectionId}`,
  wsSymbolSubscribers: (symbol: string) => `ws:sym:${symbol}`,

  // Idempotency
  idempotency: (idempotencyKey: string) => `idem:${idempotencyKey}`,
};
