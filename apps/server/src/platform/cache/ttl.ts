// Cache TTL strategy by data class.
// Balances freshness, hit rate, and invalidation complexity.

export const CacheTTL = {
  // Live market data: short, refresh via provider tick
  liveQuote: 2,
  afterHoursQuote: 30,

  // Historical: longer since it's immutable
  historicalCandles: 24 * 3600,
  intradayCandles: 60,

  // Instrument metadata: changes rarely
  instrumentMetadata: 24 * 3600,
  symbolSearch: 5 * 60,

  // Portfolio metrics: versioned, short until next recalc
  portfolioMetrics: 5 * 60,
  portfolioPerformance: 15 * 60,

  // User session: matches JWT lifetime
  session: 30 * 24 * 3600,
  userProfile: 10 * 60,

  // Transient data
  rateLimit: 60,
  idempotency: 24 * 3600,
};

