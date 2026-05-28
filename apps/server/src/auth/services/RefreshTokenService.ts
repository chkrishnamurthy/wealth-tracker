import { randomBytes, randomUUID } from "node:crypto";
import type { PrismaClient, RefreshToken } from "@prisma/client";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";
import { sha256 } from "../security/hashing.js";
import type { SessionService } from "./SessionService.js";
import type { AuditService } from "./AuditService.js";

export interface RefreshTokenConfig {
  refreshTtlSec: number;
}

export interface RotationCtx {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface MintedRefreshToken {
  rawToken: string;       // returned to client, set as cookie
  row: RefreshToken;
}

// The refresh-token lifecycle is the core of the session security model.
// Rules enforced here:
//   1. Raw tokens are 384 random bits (48 bytes, base64url). Never stored.
//   2. Storage is SHA-256(raw). DB leak ≠ usable tokens.
//   3. Every rotation marks the previous token "used" and chains the new
//      token's parentId. The chain ("family") binds all RTs from one login.
//   4. If a token presents as already-used, we treat it as a replay:
//      revoke the entire family + the session, and audit it.
//   5. Successful rotation slides the parent Session expiry.
export class RefreshTokenService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly cfg: RefreshTokenConfig,
  ) {}

  // Mint a brand-new RT family — called on login / signup / OAuth callback.
  async mintInitial(
    userId: string,
    sessionId: string,
    ctx: RotationCtx,
  ): Promise<MintedRefreshToken> {
    const raw = this.generateRaw();
    const family = randomUUID();
    const row = await this.prisma.refreshToken.create({
      data: {
        userId,
        sessionId,
        tokenHash: sha256(raw),
        family,
        parentId: null,
        expiresAt: new Date(Date.now() + this.cfg.refreshTtlSec * 1000),
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ?? null,
      },
    });
    return { rawToken: raw, row };
  }

  // Rotate: caller hands the raw cookie value, we verify & mint a successor.
  async rotate(rawToken: string, ctx: RotationCtx): Promise<MintedRefreshToken> {
    const hash = sha256(rawToken);
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hash },
    });

    if (!row) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "Invalid refresh token", 401);
    }
    if (row.revokedAt) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "Refresh token revoked", 401);
    }
    if (row.expiresAt < new Date()) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "Refresh token expired", 401);
    }

    // ── REUSE DETECTION ─────────────────────────────────────────────
    // If we see a token that's already been used, an attacker has it
    // (or there's a serious client bug). Either way: nuke the family.
    if (row.usedAt) {
      await this.handleReuse(row, ctx);
      throw new AppError(
        ErrorCode.UNAUTHORIZED,
        "Refresh token reuse detected",
        401,
        { reason: "reuse" },
      );
    }

    // ── HAPPY PATH ──────────────────────────────────────────────────
    const newRaw = this.generateRaw();
    const now = new Date();
    const newExpiresAt = new Date(now.getTime() + this.cfg.refreshTtlSec * 1000);

    const [, newRow] = await this.prisma.$transaction([
      this.prisma.refreshToken.update({
        where: { id: row.id },
        data: { usedAt: now },
      }),
      this.prisma.refreshToken.create({
        data: {
          userId: row.userId,
          sessionId: row.sessionId,
          tokenHash: sha256(newRaw),
          family: row.family,
          parentId: row.id,
          expiresAt: newExpiresAt,
          ipAddress: ctx.ipAddress ?? null,
          userAgent: ctx.userAgent ?? null,
        },
      }),
    ]);

    // Slide the parent session expiry — keeps long-lived sessions warm
    // without making them eternal.
    await this.sessions.slideExpiry(row.sessionId);
    return { rawToken: newRaw, row: newRow };
  }

  // Revoke every RT in a family (called from SessionService.revoke too).
  async revokeFamily(family: string, reason: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { family, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  // Revoke a single token (e.g. on logout).
  async revokeOne(id: string, reason: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  private async handleReuse(
    row: RefreshToken,
    ctx: RotationCtx,
  ): Promise<void> {
    await this.revokeFamily(row.family, "reuse_detected");
    await this.sessions.revoke(row.sessionId, "refresh_token_reuse");
    await this.audit.log({
      userId: row.userId,
      action: "REFRESH_TOKEN_REUSE",
      entity: "session",
      entityId: row.sessionId,
      ipAddress: ctx.ipAddress ?? null,
      userAgent: ctx.userAgent ?? null,
      riskScore: 95,
      metadata: { family: row.family, replayedTokenId: row.id },
    });
  }

  private generateRaw(): string {
    // 48 bytes ~= 384 bits of entropy. base64url to be cookie-safe.
    return randomBytes(48).toString("base64url");
  }
}
