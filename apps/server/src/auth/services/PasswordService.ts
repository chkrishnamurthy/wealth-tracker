import * as argon2 from "argon2";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";

export interface PasswordPolicy {
  minLength: number;
  maxLength: number;
  requireMixedCase: boolean;
  requireNumber: boolean;
  requireSymbol: boolean;
}

export const DefaultPasswordPolicy: PasswordPolicy = {
  minLength: 12,
  maxLength: 128,
  requireMixedCase: true,
  requireNumber: true,
  requireSymbol: false,
};

export interface PasswordServiceConfig {
  timeCost: number;     // argon2 iterations
  memoryCostKb: number; // argon2 memory budget
  parallelism: number;  // argon2 lanes
  policy?: PasswordPolicy;
}

// Argon2id is the OWASP-recommended password hash. We pin the parameters
// in config so any later change is deliberate; the hash string itself
// also encodes them, which lets us re-hash on login if the parameters
// have drifted upward (peppered upgrades).
export class PasswordService {
  private readonly policy: PasswordPolicy;

  constructor(private readonly cfg: PasswordServiceConfig) {
    this.policy = cfg.policy ?? DefaultPasswordPolicy;
  }

  assertStrong(password: string): void {
    const p = this.policy;
    if (typeof password !== "string") {
      throw new AppError(ErrorCode.VALIDATION_FAILED, "Password is required", 400);
    }
    if (password.length < p.minLength) {
      throw new AppError(
        ErrorCode.VALIDATION_FAILED,
        `Password must be at least ${p.minLength} characters`,
        400,
        { field: "password" },
      );
    }
    if (password.length > p.maxLength) {
      throw new AppError(
        ErrorCode.VALIDATION_FAILED,
        `Password must be at most ${p.maxLength} characters`,
        400,
        { field: "password" },
      );
    }
    if (p.requireMixedCase && !(/[a-z]/.test(password) && /[A-Z]/.test(password))) {
      throw new AppError(ErrorCode.VALIDATION_FAILED, "Password must contain upper and lower case letters", 400);
    }
    if (p.requireNumber && !/\d/.test(password)) {
      throw new AppError(ErrorCode.VALIDATION_FAILED, "Password must contain a number", 400);
    }
    if (p.requireSymbol && !/[^A-Za-z0-9]/.test(password)) {
      throw new AppError(ErrorCode.VALIDATION_FAILED, "Password must contain a symbol", 400);
    }
  }

  async hash(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      timeCost: this.cfg.timeCost,
      memoryCost: this.cfg.memoryCostKb,
      parallelism: this.cfg.parallelism,
    });
  }

  // Verify is constant-time inside argon2.verify. Always call this even on
  // missing users (with a dummy hash) so login latency doesn't leak user
  // existence — that's the caller's responsibility (AuthService).
  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  // True when the stored hash's parameters are weaker than current config —
  // login handlers should re-hash on success to upgrade.
  needsRehash(hash: string): boolean {
    return argon2.needsRehash(hash, {
      timeCost: this.cfg.timeCost,
      memoryCost: this.cfg.memoryCostKb,
      parallelism: this.cfg.parallelism,
    });
  }
}

// A precomputed argon2id hash of a random throwaway string. Used by the
// login path when the user lookup misses, so verify() is still called and
// timing stays identical to the happy path. Generated once at module load
// from an unguessable secret to make this hash useless on its own.
let dummyHashPromise: Promise<string> | null = null;
export function dummyArgonHash(svc: PasswordService): Promise<string> {
  if (!dummyHashPromise) {
    const seed = `dummy-${Date.now()}-${Math.random().toString(36)}`;
    dummyHashPromise = svc.hash(seed);
  }
  return dummyHashPromise;
}
