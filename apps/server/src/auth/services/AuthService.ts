import type { PrismaClient, User } from "@prisma/client";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";
import { normalizeEmail } from "../security/emailNormalize.js";
import type { DeviceContext } from "../security/deviceContext.js";
import type { JwtService } from "../jwt/jwt.js";
import type { SessionService } from "./SessionService.js";
import type { RefreshTokenService } from "./RefreshTokenService.js";
import type { VerificationTokenService } from "./VerificationTokenService.js";
import type { AuditService } from "./AuditService.js";
import { PasswordService, dummyArgonHash } from "./PasswordService.js";
import type { BruteForceService } from "../security/bruteForce.js";
import type { SuspiciousActivityService } from "../security/suspiciousActivity.js";
import type { EmailTransport } from "../email/EmailService.js";
import { EmailTemplates } from "../email/EmailService.js";

export interface SignupInput {
  email: string;
  password: string;
  name?: string;
  ctx: DeviceContext;
}

export interface LoginInput {
  email: string;
  password: string;
  ctx: DeviceContext;
}

export interface AuthOutcome {
  user: User;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  riskScore?: number;
}

export interface PasswordResetInput {
  rawToken: string;
  newPassword: string;
  ctx: DeviceContext;
}

export interface AuthServiceConfig {
  appUrl: string;
  emailVerifyTtlSec: number;     // default 1h
  passwordResetTtlSec: number;   // default 30m
}

// Top-level orchestrator. The REST route handlers call into AuthService
// methods; nothing in here writes HTTP. That separation keeps the
// service unit-testable and lets us reuse the same primitives from a
// future admin GraphQL surface.
export class AuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly password: PasswordService,
    private readonly jwt: JwtService,
    private readonly sessions: SessionService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly verification: VerificationTokenService,
    private readonly email: EmailTransport,
    private readonly audit: AuditService,
    private readonly bruteForce: BruteForceService,
    private readonly suspicious: SuspiciousActivityService,
    private readonly cfg: AuthServiceConfig,
  ) {}

  // ── SIGNUP ──────────────────────────────────────────────────────
  async signup(input: SignupInput): Promise<AuthOutcome> {
    this.password.assertStrong(input.password);
    const normalized = normalizeEmail(input.email);

    // Constant-time response on duplicate: we still take the hash path
    // so the latency doesn't leak whether the email already exists.
    const hash = await this.password.hash(input.password);

    const existing = await this.prisma.user.findUnique({
      where: { emailNormalized: normalized },
      select: { id: true },
    });
    if (existing) {
      // Send a "someone tried to sign up with your email" notification
      // path could go here; for now we just fail with a generic message
      // that doesn't confirm or deny existence.
      throw new AppError(ErrorCode.CONFLICT, "Unable to create account", 409);
    }

    const user = await this.prisma.user.create({
      data: {
        email: input.email.toLowerCase(),
        emailNormalized: normalized,
        passwordHash: hash,
        name: input.name ?? null,
        status: "PENDING_VERIFICATION",
        preferences: { create: {} },
      },
    });

    // Issue verification token + send email. Failure to send must NOT
    // roll back signup — we audit and let the user retry verification.
    const { raw } = await this.verification.issue({
      userId: user.id,
      email: user.email,
      purpose: "EMAIL_VERIFY",
      ttlSec: this.cfg.emailVerifyTtlSec,
      ipAddress: input.ctx.ipAddress,
      userAgent: input.ctx.userAgent,
    });
    const link = `${this.cfg.appUrl}/auth/verify?token=${encodeURIComponent(raw)}`;
    await this.safeSendVerification(user, link);

    await this.audit.log({
      userId: user.id,
      action: "USER_SIGNUP",
      entity: "user",
      entityId: user.id,
      ipAddress: input.ctx.ipAddress,
      userAgent: input.ctx.userAgent,
      geoCountry: input.ctx.geoCountry,
    });

    const tokens = await this.mintTokensForNewSession(user, input.ctx, {
      isOAuth: false,
      mfaVerified: true, // no MFA yet
    });
    return { user, ...tokens };
  }

  // ── LOGIN ───────────────────────────────────────────────────────
  async login(input: LoginInput): Promise<AuthOutcome> {
    const normalized = normalizeEmail(input.email);
    const user = await this.prisma.user.findUnique({
      where: { emailNormalized: normalized },
    });

    // Branchless-feeling path: even on missing user, run argon verify
    // against a dummy hash so timing doesn't leak existence.
    if (!user) {
      await this.password.verify(await dummyArgonHash(this.password), input.password);
      throw new AppError(ErrorCode.UNAUTHORIZED, "Invalid email or password", 401);
    }

    if (user.status === "SUSPENDED" || user.status === "DEACTIVATED") {
      throw new AppError(ErrorCode.FORBIDDEN, "Account unavailable", 403);
    }

    await this.bruteForce.assertNotLocked(user.id);

    if (!user.passwordHash) {
      // OAuth-only account. Don't leak that detail; treat as login fail.
      throw new AppError(ErrorCode.UNAUTHORIZED, "Invalid email or password", 401);
    }

    const ok = await this.password.verify(user.passwordHash, input.password);
    if (!ok) {
      const lockout = await this.bruteForce.onFailedLogin(user.id, {
        ip: input.ctx.ipAddress,
        userAgent: input.ctx.userAgent,
      });
      await this.audit.log({
        userId: user.id,
        action: "USER_LOGIN_FAILED",
        entity: "user",
        entityId: user.id,
        ipAddress: input.ctx.ipAddress,
        userAgent: input.ctx.userAgent,
      });
      if (lockout.lockedUntil) {
        throw new AppError(ErrorCode.RATE_LIMITED, "Account temporarily locked", 429, {
          retryAfterSec: Math.ceil((lockout.lockedUntil.getTime() - Date.now()) / 1000),
        });
      }
      throw new AppError(ErrorCode.UNAUTHORIZED, "Invalid email or password", 401);
    }

    // Successful login bookkeeping.
    await this.bruteForce.onSuccessfulLogin(user.id);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), lastLoginIp: input.ctx.ipAddress ?? null },
    });

    // Re-hash on upgraded argon parameters.
    if (this.password.needsRehash(user.passwordHash)) {
      const newHash = await this.password.hash(input.password);
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash, passwordAlgo: "argon2id" },
      });
    }

    const risk = await this.suspicious.scoreLogin({ userId: user.id, ctx: input.ctx });

    await this.audit.log({
      userId: user.id,
      action: "USER_LOGIN_SUCCESS",
      entity: "user",
      entityId: user.id,
      ipAddress: input.ctx.ipAddress,
      userAgent: input.ctx.userAgent,
      geoCountry: input.ctx.geoCountry,
      riskScore: risk.score,
      metadata: { reasons: risk.reasons },
    });
    if (risk.score >= 70) {
      await this.audit.log({
        userId: user.id,
        action: "SUSPICIOUS_LOGIN",
        entity: "user",
        entityId: user.id,
        ipAddress: input.ctx.ipAddress,
        userAgent: input.ctx.userAgent,
        geoCountry: input.ctx.geoCountry,
        riskScore: risk.score,
        metadata: { reasons: risk.reasons },
      });
    }

    const tokens = await this.mintTokensForNewSession(user, input.ctx, {
      isOAuth: false,
      mfaVerified: true, // no MFA yet
    });

    // Best-effort "new device" notification — risk >= 30 OR a never-seen
    // deviceId triggers an email. We don't block the response on send.
    if (risk.reasons.includes("new_device") || risk.score >= 30) {
      this.safeSendNewDevice(user, input.ctx).catch(() => undefined);
    }

    return { user, ...tokens, riskScore: risk.score };
  }

  // ── REFRESH ─────────────────────────────────────────────────────
  async refresh(input: {
    rawRefreshToken: string;
    ctx: DeviceContext;
  }): Promise<{ accessToken: string; refreshToken: string; sessionId: string }> {
    const rotated = await this.refreshTokens.rotate(input.rawRefreshToken, {
      ipAddress: input.ctx.ipAddress,
      userAgent: input.ctx.userAgent,
    });

    const sess = await this.sessions.touch(rotated.row.sessionId);
    if (!sess) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "Session no longer active", 401);
    }
    const access = await this.jwt.signAccess({
      sub: sess.userId,
      sid: sess.id,
      role: sess.user.role,
      ver: sess.user.tokenVersion,
      emv: sess.user.emailVerified,
      mfa: sess.mfaVerified,
    });
    return { accessToken: access, refreshToken: rotated.rawToken, sessionId: sess.id };
  }

  // ── LOGOUT ──────────────────────────────────────────────────────
  async logout(input: { sessionId: string; userId: string; reason?: string }): Promise<void> {
    await this.sessions.revoke(input.sessionId, input.reason ?? "user_logout");
    await this.audit.log({
      userId: input.userId,
      action: "USER_LOGOUT",
      entity: "session",
      entityId: input.sessionId,
    });
  }

  // ── EMAIL VERIFICATION ──────────────────────────────────────────
  async verifyEmail(rawToken: string, ctx: DeviceContext): Promise<void> {
    const { userId } = await this.verification.consume(rawToken, "EMAIL_VERIFY");
    if (!userId) throw new AppError(ErrorCode.UNAUTHORIZED, "Invalid token", 400);
    await this.prisma.user.updateMany({
      where: { id: userId, emailVerified: null },
      data: { emailVerified: new Date(), status: "ACTIVE" },
    });
    await this.audit.log({
      userId,
      action: "USER_EMAIL_VERIFIED",
      entity: "user",
      entityId: userId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
  }

  // Resend verification — safe to call repeatedly; we rate-limit at the
  // route layer.
  async resendVerification(email: string, ctx: DeviceContext): Promise<void> {
    const u = await this.prisma.user.findUnique({
      where: { emailNormalized: normalizeEmail(email) },
    });
    if (!u || u.emailVerified) return;
    const { raw } = await this.verification.issue({
      userId: u.id,
      email: u.email,
      purpose: "EMAIL_VERIFY",
      ttlSec: this.cfg.emailVerifyTtlSec,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    const link = `${this.cfg.appUrl}/auth/verify?token=${encodeURIComponent(raw)}`;
    await this.safeSendVerification(u, link);
  }

  // ── PASSWORD RESET ──────────────────────────────────────────────
  // requestReset: always returns ok — never reveal whether the email exists.
  async requestPasswordReset(email: string, ctx: DeviceContext): Promise<void> {
    const u = await this.prisma.user.findUnique({
      where: { emailNormalized: normalizeEmail(email) },
    });
    if (!u) return;
    const { raw } = await this.verification.issue({
      userId: u.id,
      email: u.email,
      purpose: "PASSWORD_RESET",
      ttlSec: this.cfg.passwordResetTtlSec,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    const link = `${this.cfg.appUrl}/auth/reset?token=${encodeURIComponent(raw)}`;
    const tpl = EmailTemplates.passwordReset({
      name: u.name ?? u.email,
      link,
      ip: ctx.ipAddress ?? "unknown",
      ua: ctx.userAgent ?? "unknown",
    });
    await this.email.send({ to: u.email, category: "password_reset", ...tpl });
  }

  async performPasswordReset(input: PasswordResetInput): Promise<void> {
    this.password.assertStrong(input.newPassword);
    const { userId } = await this.verification.consume(input.rawToken, "PASSWORD_RESET");
    if (!userId) throw new AppError(ErrorCode.UNAUTHORIZED, "Invalid token", 400);

    const newHash = await this.password.hash(input.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          passwordHash: newHash,
          passwordAlgo: "argon2id",
          passwordChangedAt: new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
          tokenVersion: { increment: 1 }, // invalidates all existing JWTs
        },
      });
      await tx.session.updateMany({
        where: { userId, status: "ACTIVE" },
        data: { status: "REVOKED", revokedAt: new Date(), revokedReason: "password_reset" },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: "password_reset" },
      });
    });
    await this.audit.log({
      userId,
      action: "USER_PASSWORD_RESET",
      entity: "user",
      entityId: userId,
      ipAddress: input.ctx.ipAddress,
      userAgent: input.ctx.userAgent,
    });
  }

  // ── CHANGE PASSWORD (authenticated) ─────────────────────────────
  async changePassword(input: {
    userId: string;
    currentPassword: string;
    newPassword: string;
    currentSessionId: string;
    ctx: DeviceContext;
  }): Promise<void> {
    this.password.assertStrong(input.newPassword);
    const user = await this.prisma.user.findUnique({ where: { id: input.userId } });
    if (!user?.passwordHash) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "Cannot change password", 401);
    }
    const ok = await this.password.verify(user.passwordHash, input.currentPassword);
    if (!ok) throw new AppError(ErrorCode.UNAUTHORIZED, "Current password incorrect", 401);

    const newHash = await this.password.hash(input.newPassword);
    await this.prisma.user.update({
      where: { id: input.userId },
      data: {
        passwordHash: newHash,
        passwordAlgo: "argon2id",
        passwordChangedAt: new Date(),
        tokenVersion: { increment: 1 },
      },
    });
    // Revoke all OTHER sessions; keep the current one alive.
    await this.sessions.revokeAllExcept(input.userId, input.currentSessionId, "password_change");
    await this.audit.log({
      userId: input.userId,
      action: "USER_PASSWORD_CHANGED",
      entity: "user",
      entityId: input.userId,
      ipAddress: input.ctx.ipAddress,
      userAgent: input.ctx.userAgent,
    });
  }

  // ── PRIVATE ─────────────────────────────────────────────────────
  private async mintTokensForNewSession(
    user: User,
    ctx: DeviceContext,
    opts: { isOAuth: boolean; oauthProvider?: string | null; mfaVerified: boolean },
  ): Promise<{ accessToken: string; refreshToken: string; sessionId: string }> {
    const session = await this.sessions.create({
      userId: user.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      deviceId: ctx.deviceId,
      deviceName: ctx.deviceName,
      geoCountry: ctx.geoCountry,
      geoCity: ctx.geoCity,
      mfaVerified: opts.mfaVerified,
      isOAuth: opts.isOAuth,
      oauthProvider: opts.oauthProvider ?? null,
    });
    const minted = await this.refreshTokens.mintInitial(user.id, session.id, {
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    const access = await this.jwt.signAccess({
      sub: user.id,
      sid: session.id,
      role: user.role,
      ver: user.tokenVersion,
      emv: user.emailVerified != null,
      mfa: opts.mfaVerified,
    });
    return { accessToken: access, refreshToken: minted.rawToken, sessionId: session.id };
  }

  private async safeSendVerification(user: User, link: string): Promise<void> {
    const tpl = EmailTemplates.verifyEmail({ name: user.name ?? user.email, link });
    try {
      await this.email.send({ to: user.email, category: "verify_email", ...tpl });
    } catch {
      // Email send failure is non-fatal: user can request resend.
    }
  }

  private async safeSendNewDevice(user: User, ctx: DeviceContext): Promise<void> {
    const tpl = EmailTemplates.newDeviceLogin({
      name: user.name ?? user.email,
      ip: ctx.ipAddress ?? "unknown",
      ua: ctx.userAgent ?? "unknown",
      geo: [ctx.geoCity, ctx.geoCountry].filter(Boolean).join(", ") || "unknown",
    });
    try {
      await this.email.send({ to: user.email, category: "new_device_login", ...tpl });
    } catch {
      // best-effort
    }
  }
}
