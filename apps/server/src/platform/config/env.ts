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
    jwtIssuer: string;
    jwtAudience: string;
    jwtAccessTtlSec: number;
    jwtRefreshTtlSec: number;
    jwtPrivateKeyJwk: string | null;          // active Ed25519 key (JWK JSON)
    jwtPrivateKeyJwkPrevious: string | null;  // previous key, kept for rotation grace
    accessCookieName: string;
    refreshCookieName: string;
    csrfCookieName: string;
    cookieDomain: string | null;
    cookieSecure: boolean;
    sessionTtlSec: number;
    sessionCacheTtlSec: number;
    appUrl: string;
    bcryptOrArgonRounds: number;              // argon2 timeCost (default 3)
    argonMemoryKb: number;                    // argon2 memoryCost (default 19MB)
    tokenEncKey: string | null;               // base64 32-byte key for OAuth-token-at-rest
    tokenEncKid: string;
  };

  oauth: {
    google: {
      clientId: string | null;
      clientSecret: string | null;
      redirectUri: string;
    };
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
      jwtIssuer: optional(env, "JWT_ISSUER", "portfolio.local"),
      jwtAudience: optional(env, "JWT_AUDIENCE", "portfolio.local"),
      jwtAccessTtlSec: num(env, "JWT_ACCESS_TTL_SEC", 15 * 60),
      jwtRefreshTtlSec: num(env, "JWT_REFRESH_TTL_SEC", 30 * 24 * 60 * 60),
      jwtPrivateKeyJwk: env.JWT_PRIVATE_KEY_JWK ?? null,
      jwtPrivateKeyJwkPrevious: env.JWT_PRIVATE_KEY_JWK_PREVIOUS ?? null,
      accessCookieName: optional(env, "ACCESS_COOKIE", "pf_access"),
      refreshCookieName: optional(env, "REFRESH_COOKIE", "pf_refresh"),
      csrfCookieName: optional(env, "CSRF_COOKIE", "pf_csrf"),
      cookieDomain: env.COOKIE_DOMAIN ?? null,
      cookieSecure: bool(env, "COOKIE_SECURE", appEnv === "production"),
      sessionTtlSec: num(env, "SESSION_TTL_SEC", 30 * 24 * 60 * 60),
      sessionCacheTtlSec: num(env, "SESSION_CACHE_TTL_SEC", 60),
      appUrl: optional(env, "APP_URL", "http://localhost:3000"),
      bcryptOrArgonRounds: num(env, "ARGON2_TIME_COST", 3),
      argonMemoryKb: num(env, "ARGON2_MEMORY_KB", 19 * 1024),
      tokenEncKey: env.TOKEN_ENC_KEY_BASE64 ?? null,
      tokenEncKid: optional(env, "TOKEN_ENC_KID", "k1"),
    },

    oauth: {
      google: {
        clientId: env.GOOGLE_OAUTH_CLIENT_ID ?? null,
        clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET ?? null,
        redirectUri: optional(
          env,
          "GOOGLE_OAUTH_REDIRECT_URI",
          "http://localhost:4000/auth/oauth/google/callback",
        ),
      },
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
