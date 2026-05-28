import type { PrismaClient } from "@prisma/client";
import type { AuditService } from "../services/AuditService.js";

// Progressive lockout schedule. Each tier multiplies the cost of guessing.
// The 50-fail tier is intentionally a full day so ops has time to review.
const SCHEDULE: ReadonlyArray<{ atFails: number; lockoutSec: number }> = [
  { atFails: 5, lockoutSec: 60 },
  { atFails: 10, lockoutSec: 600 },
  { atFails: 20, lockoutSec: 3600 },
  { atFails: 50, lockoutSec: 24 * 3600 },
];

export interface LockoutInfo {
  lockedUntil: Date | null;
}

export class BruteForceService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly audit: AuditService,
  ) {}

  // Throw-friendly check used by login before verifying the password,
  // so locked accounts can't even race the password comparator. Returns
  // the remaining lockout window in seconds when locked.
  async assertNotLocked(userId: string): Promise<void> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { lockedUntil: true },
    });
    if (u?.lockedUntil && u.lockedUntil > new Date()) {
      const retryAfterSec = Math.ceil((u.lockedUntil.getTime() - Date.now()) / 1000);
      const err = new Error(`Account locked. Retry after ${retryAfterSec}s`);
      (err as Error & { retryAfterSec?: number }).retryAfterSec = retryAfterSec;
      (err as Error & { code?: string }).code = "ACCOUNT_LOCKED";
      throw err;
    }
  }

  // Bump the fail counter and, when a threshold is reached, lock the
  // account. Returns the (possibly null) new lockout window so the
  // login handler can include retry-after in its response.
  async onFailedLogin(
    userId: string,
    ctx: { ip?: string | null; userAgent?: string | null },
  ): Promise<LockoutInfo> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: { increment: 1 } },
      select: { failedLoginAttempts: true },
    });

    const tier = [...SCHEDULE].reverse().find((t) => updated.failedLoginAttempts >= t.atFails);
    if (!tier) return { lockedUntil: null };

    const lockedUntil = new Date(Date.now() + tier.lockoutSec * 1000);
    await this.prisma.user.update({
      where: { id: userId },
      data: { lockedUntil, status: "LOCKED" },
    });
    await this.audit.log({
      userId,
      action: "ACCOUNT_LOCKED",
      entity: "user",
      entityId: userId,
      ipAddress: ctx.ip ?? null,
      userAgent: ctx.userAgent ?? null,
      metadata: { fails: updated.failedLoginAttempts, lockoutSec: tier.lockoutSec },
    });
    return { lockedUntil };
  }

  // Clears the counter on a successful login. Also unlocks the account
  // if it was in LOCKED state due to brute force (and not via admin
  // suspend, which is a separate status). Two-step so we never override
  // SUSPENDED or DEACTIVATED.
  async onSuccessfulLogin(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
    await this.prisma.user.updateMany({
      where: { id: userId, status: "LOCKED" },
      data: { status: "ACTIVE" },
    });
  }
}
