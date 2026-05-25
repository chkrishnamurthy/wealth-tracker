// Generates deterministic synthetic price history for a symbol so the UI has
// realistic-looking charts without a real backfill provider. Uses a hashed
// seed per (symbol, range) so reloads return the same shape, but tail of
// the series anchors to the live current price for visual continuity.

type Range = "DAY" | "WEEK" | "MONTH" | "QUARTER" | "YEAR" | "FIVE_YEAR" | "MAX";

interface RangeConfig {
  points: number;
  spanMs: number;
  volatility: number;
}

const CONFIG: Record<Range, RangeConfig> = {
  DAY: { points: 78, spanMs: 6.5 * 60 * 60 * 1000, volatility: 0.0008 },
  WEEK: { points: 130, spanMs: 5 * 24 * 60 * 60 * 1000, volatility: 0.0015 },
  MONTH: { points: 90, spanMs: 30 * 24 * 60 * 60 * 1000, volatility: 0.004 },
  QUARTER: { points: 120, spanMs: 90 * 24 * 60 * 60 * 1000, volatility: 0.008 },
  YEAR: { points: 180, spanMs: 365 * 24 * 60 * 60 * 1000, volatility: 0.014 },
  FIVE_YEAR: { points: 260, spanMs: 5 * 365 * 24 * 60 * 60 * 1000, volatility: 0.025 },
  MAX: { points: 320, spanMs: 10 * 365 * 24 * 60 * 60 * 1000, volatility: 0.04 },
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function mulberry32(seed: number) {
  let a = Math.floor(seed * 0xffffffff);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateHistory(
  symbol: string,
  range: Range,
  currentPrice: number,
): { time: number; value: number }[] {
  const cfg = CONFIG[range];
  const rand = mulberry32(hashSeed(`${symbol}|${range}`));
  const now = Date.now();

  // Start from a price that is plausibly older — drift backwards then forward.
  // We'll generate in reverse so the last point ends near currentPrice.
  const series: number[] = [];
  let p = currentPrice;
  for (let i = 0; i < cfg.points; i++) {
    series.push(p);
    const drift = (rand() - 0.5) * 2 * cfg.volatility;
    p = Math.max(0.01, p * (1 - drift));
  }
  series.reverse();

  // Smooth the very last bucket so it lands exactly on currentPrice
  series[series.length - 1] = currentPrice;

  const step = cfg.spanMs / (cfg.points - 1);
  const startTime = now - cfg.spanMs;
  return series.map((value, idx) => ({
    time: Math.floor((startTime + idx * step) / 1000),
    value: Math.round(value * 100) / 100,
  }));
}
