import type { PrismaClient, Session, User, UserRole } from "@prisma/client";
import type { Cache } from "../../platform/cache/Cache.js";
import type { EventBus } from "../../platform/pubsub/EventBus.js";
import type { Logger } from "../../platform/logging/logger.js";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";

export interface SessionCreateInput {
  userId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  deviceId?: string | null;
  deviceName?: string | null;
  geoCountry?: string | null;
  geoCity?: string | null;
  mfaVerified: boolean;
  isOAuth: boolean;
  oauthProvider?: string | null;
}

// What we cache in Redis per session. Kept narrow: only the bits that
// every authenticated request needs. Anything else requires a DB hit.
export interface CachedSession {
  id: string;
  userId: string;
  status: "ACTIVE" | "REVOKED" | "EXPIRED";
  expiresAt: number; // epoch ms
  mfaVerified: boolean;
  user: {
    id: string;
    email: string;
    role: UserRole;
    status: User["status"];
    emailVerified: boolean;
    tokenVersion: number;
  };
}

export interface SessionServiceConfig {
  sessionTtlSec: number;
  cacheTtlSec: number;
}

export class SessionService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly cache: Cache,
    private readonly eventBus: EventBus,
    private readonly logger: Logger,
    private readonly cfg: SessionServiceConfig,
  ) {}

  private key(sid: string) {
    return `sess:${sid}`;
  }
  private revokeChannel(sid: string) {
    return `sess:revoke:${sid}`;
  }

  // Create a fresh session row + warm the cache. Caller is responsible
  // for minting the access JWT and refresh token from `result.session`.
  async create(input: SessionCreateInput): Promise<Session> {
    const session = await this.prisma.session.create({
      data: {
        userId: input.userId,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        deviceId: input.deviceId ?? null,
        deviceName: input.deviceName ?? null,
        geoCountry: input.geoCountry ?? null,
        geoCity: input.geoCity ?? null,
        mfaVerified: input.mfaVerified,
        isOAuth: input.isOAuth,
        oauthProvider: input.oauthProvider ?? null,
        expiresAt: new Date(Date.now() + this.cfg.sessionTtlSec * 1000),
      },
    });
    await this.warmCache(session.id);
    return session;
  }

  // Hot path called on every authenticated request. Redis first, DB
  // fallback. Touches lastUsedAt asynchronously to keep the hot path
  // read-only.
  async touch(sessionId: string): Promise<CachedSession | null> {
    const cached = (await this.cache.get(this.key(sessionId))) as
      | CachedSession
      | null;
    if (cached) {
      if (cached.status !== "ACTIVE" || cached.expiresAt < Date.now()) {
        await this.cache.del(this.key(sessionId));
        return null;
      }
      // Best-effort lastUsedAt bump — never block the request.
      this.bumpLastUsed(sessionId).catch((err) =>
        this.logger.warn("session.touch.bump_failed", { sessionId, err }),
      );
      return cached;
    }
    return this.warmCache(sessionId);
  }

  private async warmCache(sessionId: string): Promise<CachedSession | null> {
    const row = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            role: true,
            status: true,
            emailVerified: true,
            tokenVersion: true,
          },
        },
      },
    });
    if (!row || row.status !== "ACTIVE" || row.expiresAt < new Date()) {
      await this.cache.del(this.key(sessionId));
      return null;
    }
    const cached: CachedSession = {
      id: row.id,
      userId: row.userId,
      status: row.status,
      expiresAt: row.expiresAt.getTime(),
      mfaVerified: row.mfaVerified,
      user: {
        id: row.user.id,
        email: row.user.email,
        role: row.user.role,
        status: row.user.status,
        emailVerified: row.user.emailVerified != null,
        tokenVersion: row.user.tokenVersion,
      },
    };
    // Cache TTL must be short — never longer than the configured ceiling
    // so that revokes propagate quickly even if pub/sub fails.
    const secondsLeft = Math.max(
      1,
      Math.floor((row.expiresAt.getTime() - Date.now()) / 1000),
    );
    await this.cache.set(
      this.key(sessionId),
      cached as unknown as Record<string, unknown>,
      Math.min(this.cfg.cacheTtlSec, secondsLeft),
    );
    return cached;
  }

  private async bumpLastUsed(sessionId: string): Promise<void> {
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { lastUsedAt: new Date() },
    });
  }

  // Revoke a single session and cascade revoke its refresh tokens.
  // Publishes on the revoke channel so any open WebSocket can close.
  async revoke(sessionId: string, reason: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.session.updateMany({
        where: { id: sessionId, status: "ACTIVE" },
        data: { status: "REVOKED", revokedAt: now, revokedReason: reason },
      }),
      this.prisma.refreshToken.updateMany({
        where: { sessionId, revokedAt: null },
        data: { revokedAt: now, revokedReason: reason },
      }),
    ]);
    await this.cache.del(this.key(sessionId));
    await this.eventBus.publish(this.revokeChannel(sessionId), { reason });
  }

  // Revoke every active session for a user except `keepSessionId`. Used
  // by "Sign out everywhere" and forced on password change.
  async revokeAllExcept(
    userId: string,
    keepSessionId: string | null,
    reason: string,
  ): Promise<number> {
    const sessions = await this.prisma.session.findMany({
      where: {
        userId,
        status: "ACTIVE",
        ...(keepSessionId ? { id: { not: keepSessionId } } : {}),
      },
      select: { id: true },
    });
    if (sessions.length === 0) return 0;
    const ids = sessions.map((s) => s.id);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.session.updateMany({
        where: { id: { in: ids } },
        data: { status: "REVOKED", revokedAt: now, revokedReason: reason },
      }),
      this.prisma.refreshToken.updateMany({
        where: { sessionId: { in: ids }, revokedAt: null },
        data: { revokedAt: now, revokedReason: reason },
      }),
    ]);
    await Promise.all(ids.map((id) => this.cache.del(this.key(id))));
    await Promise.all(
      ids.map((id) => this.eventBus.publish(this.revokeChannel(id), { reason })),
    );
    return ids.length;
  }

  // Slide the session expiry forward (called from refresh-token rotation).
  async slideExpiry(sessionId: string): Promise<void> {
    const newExpiry = new Date(Date.now() + this.cfg.sessionTtlSec * 1000);
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { expiresAt: newExpiry, lastUsedAt: new Date() },
    });
    // Re-warm cache so the new expiry is reflected.
    await this.cache.del(this.key(sessionId));
    await this.warmCache(sessionId);
  }

  // Subscribe a callback to revocations for one specific session — used by
  // the WS handshake to close the socket the moment the session dies.
  // Returns an unsubscribe function.
  async onRevoke(
    sessionId: string,
    handler: (reason: string) => void | Promise<void>,
  ): Promise<() => Promise<void>> {
    return this.eventBus.subscribe(this.revokeChannel(sessionId), async (p) => {
      await handler(String((p as { reason?: string }).reason ?? "unknown"));
    });
  }

  // List active sessions for the "Manage Devices" UI.
  async listActive(userId: string): Promise<Session[]> {
    return this.prisma.session.findMany({
      where: { userId, status: "ACTIVE" },
      orderBy: { lastUsedAt: "desc" },
    });
  }

  // Look up a single session row (no caching). Used for the
  // "is this session mine?" ownership check before remote revoke.
  async findById(sessionId: string): Promise<Session | null> {
    return this.prisma.session.findUnique({ where: { id: sessionId } });
  }

  // Guard: throws if the session does not belong to the given user.
  async assertOwnership(sessionId: string, userId: string): Promise<void> {
    const row = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
      select: { id: true },
    });
    if (!row) throw new AppError(ErrorCode.FORBIDDEN, "Not your session", 403);
  }
}
