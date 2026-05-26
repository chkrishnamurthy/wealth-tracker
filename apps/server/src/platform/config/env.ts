// Environment configuration with runtime validation.
// Fails fast at boot with a precise error if anything is missing or malformed.

type RawEnv = NodeJS.ProcessEnv;

function required(env: RawEnv, key: string): string {
  const v = env[key];
  if (!v || v.length === 0) {
    throw new Error(`[config] Missing required env: ${key}`);
  }
  return v;
}

function optional(env: RawEnv, key: string, fallback: string): string {
  const v = env[key];
  return v && v.length > 0 ? v : fallback;
}

function num(env: RawEnv, key: string, fallback: number): number {
  const v = env[key];
  if (!v) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) {
    throw new Error(`[config] Env ${key} must be numeric, got: ${v}`);
  }
  return n;
}

function bool(env: RawEnv, key: string, fallback: boolean): boolean {
  const v = env[key];
  if (v == null) return fallback;
  return v === "1" || v.toLowerCase() === "true";
}

function csv(env: RawEnv, key: string, fallback: string[]): string[] {
  const v = env[key];
  if (!v) return fallback;
  return v.split(",").map((s) => s.trim()).filter(Boolean);
}

export type AppEnvironment = "development" | "test" | "staging" | "production";

export interface AppConfig {
  env: AppEnvironment;
  port: number;
  logLevel: "debug" | "info" | "warn" | "error";

  database: {
    url: string;
    directUrl: string;
    poolSize: number;
  };

  redis: {
    enabled: boolean;
    url: string | null;
  };

  cors: {
    origins: string[];
    credentials: boolean;
  };

  auth: {
    devUserId: string;
    jwtSecret: string;
    jwtIssuer: string;
    jwtAccessTtlSec: number;
    jwtRefreshTtlSec: number;
    sessionCookieName: string;
  };

  graphql: {
    introspection: boolean;
    maxDepth: number;
    maxAliases: number;
    maxComplexity: number;
  };

  market: {
    provider: "mock" | "polygon" | "finnhub" | "twelvedata" | "alphavantage";
    polygonKey: string | null;
    finnhubKey: string | null;
    twelvedataKey: string | null;
    alphavantageKey: string | null;
    tickIntervalMs: number;
  };

  rateLimit: {
    enabled: boolean;
    defaultWindowSec: number;
    defaultMax: number;
  };

  workers: {
    enabled: boolean;
    concurrency: number;
  };

  observability: {
    sentryDsn: string | null;
    otelEndpoint: string | null;
    metricsEnabled: boolean;
  };
}

let cached: AppConfig | null = null;

export function loadConfig(env: RawEnv = process.env): AppConfig {
  if (cached) return cached;

  const appEnv = optional(env, "NODE_ENV", "development") as AppEnvironment;

  cached = {
    env: appEnv,
    port: num(env, "PORT", 4000),
    logLevel: optional(env, "LOG_LEVEL", appEnv === "production" ? "info" : "debug") as AppConfig["logLevel"],

    database: {
      url: required(env, "DATABASE_URL"),
      directUrl: optional(env, "DATABASE_URL_DIRECT", env.DATABASE_URL ?? ""),
      poolSize: num(env, "DATABASE_POOL_SIZE", 10),
    },

    redis: {
      enabled: bool(env, "REDIS_ENABLED", false),
      url: env.REDIS_URL ?? null,
    },

    cors: {
      origins: csv(env, "CORS_ORIGINS", ["http://localhost:3000"]),
      credentials: bool(env, "CORS_CREDENTIALS", true),
    },

    auth: {
      devUserId: optional(env, "DEV_USER_ID", "dev-user"),
      jwtSecret: optional(env, "JWT_SECRET", "dev-only-do-not-use-in-prod"),
      jwtIssuer: optional(env, "JWT_ISSUER", "portfolio.local"),
      jwtAccessTtlSec: num(env, "JWT_ACCESS_TTL_SEC", 15 * 60),
      jwtRefreshTtlSec: num(env, "JWT_REFRESH_TTL_SEC", 30 * 24 * 60 * 60),
      sessionCookieName: optional(env, "SESSION_COOKIE", "pf_session"),
    },

    graphql: {
      introspection: bool(env, "GRAPHQL_INTROSPECTION", appEnv !== "production"),
      maxDepth: num(env, "GRAPHQL_MAX_DEPTH", 10),
      maxAliases: num(env, "GRAPHQL_MAX_ALIASES", 15),
      maxComplexity: num(env, "GRAPHQL_MAX_COMPLEXITY", 1000),
    },

    market: {
      provider: (optional(env, "MARKET_PROVIDER", "mock") as AppConfig["market"]["provider"]),
      polygonKey: env.POLYGON_API_KEY ?? null,
      finnhubKey: env.FINNHUB_API_KEY ?? null,
      twelvedataKey: env.TWELVEDATA_API_KEY ?? null,
      alphavantageKey: env.ALPHAVANTAGE_API_KEY ?? null,
      tickIntervalMs: num(env, "MARKET_TICK_INTERVAL_MS", 1500),
    },

    rateLimit: {
      enabled: bool(env, "RATELIMIT_ENABLED", appEnv === "production"),
      defaultWindowSec: num(env, "RATELIMIT_WINDOW_SEC", 60),
      defaultMax: num(env, "RATELIMIT_MAX", 120),
    },

    workers: {
      enabled: bool(env, "WORKERS_ENABLED", true),
      concurrency: num(env, "WORKERS_CONCURRENCY", 5),
    },

    observability: {
      sentryDsn: env.SENTRY_DSN ?? null,
      otelEndpoint: env.OTEL_EXPORTER_OTLP_ENDPOINT ?? null,
      metricsEnabled: bool(env, "METRICS_ENABLED", appEnv === "production"),
    },
  };

  return cached;
}

export function resetConfigForTests(): void {
  cached = null;
}
