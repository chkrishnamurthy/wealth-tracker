import type { RateLimiter } from "../../platform/ratelimit/RateLimiter.js";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";

// Named policies — the registry. Adding a new policy here makes it
// available across the codebase. Keys encode the dimension the policy
// applies to (ip, email, user, session, ...) so misuse stands out.
export const Policies = {
  "auth:signup:ip": { window: "1h", max: 10 },
  "auth:login:ip": { window: "15m", max: 20 },
  "auth:login:email": { window: "15m", max: 5 },
  "auth:refresh:session": { window: "1m", max: 30 },
  "auth:verify:email": { window: "10m", max: 3 },
  "auth:reset:email": { window: "1h", max: 3 },
  "auth:reset:ip": { window: "1h", max: 10 },
  "auth:mfa:user": { window: "10m", max: 10 },
  "auth:oauth:ip": { window: "5m", max: 30 },
  "graphql:anon:ip": { window: "1m", max: 30 },
  "graphql:user": { window: "1m", max: 240 },
  "graphql:mutation:user": { window: "1m", max: 60 },
  "ws:connect:ip": { window: "1m", max: 30 },
} as const;

export type PolicyName = keyof typeof Policies;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

// Thin façade over the platform RateLimiter. Callers pass a policy name
// and a discriminator (IP, email hash, userId, etc.), and we apply the
// configured (window, max) — keeps callers from inventing windows.
export class RateLimitMiddleware {
  constructor(private readonly rl: RateLimiter) {}

  async check(policy: PolicyName, discriminator: string): Promise<RateLimitResult> {
    const cfg = Policies[policy];
    const key = `${policy}:${discriminator}`;
    return this.rl.checkLimit(key, cfg.window, cfg.max);
  }

  // Throws RateLimitedError on miss. Use in handlers that should reject
  // fast (login, signup). For routes that should respond identically
  // either way (e.g. /auth/forgot — anti-enumeration), use check().
  async enforce(policy: PolicyName, discriminator: string): Promise<void> {
    const r = await this.check(policy, discriminator);
    if (!r.allowed) {
      const retry = Math.max(1, Math.ceil((r.resetAt - Date.now()) / 1000));
      throw new AppError(ErrorCode.RATE_LIMITED, "Too many requests", 429, {
        retryAfterSec: retry,
      });
    }
  }
}
