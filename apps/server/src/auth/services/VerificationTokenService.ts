import { randomBytes } from "node:crypto";
import type { PrismaClient, VerificationPurpose, VerificationToken } from "@prisma/client";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";
import { sha256 } from "../security/hashing.js";

export interface IssueInput {
  userId?: string | null;
  email: string;
  purpose: VerificationPurpose;
  ttlSec: number;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface ConsumeResult {
  userId: string | null;
  email: string;
}

// Single-use, single-purpose, short-lived bearer tokens used for email
// verification, password reset, MFA recovery, and email-change confirms.
// The raw token never leaves the issue() call site (returned to the
// caller who emails it). On consume() we look up by SHA-256 hash so a
// DB leak yields no forgeable links.
export class VerificationTokenService {
  constructor(private readonly prisma: PrismaClient) {}

  async issue(input: IssueInput): Promise<{ raw: string; row: VerificationToken }> {
    const raw = randomBytes(32).toString("base64url");
    const row = await this.prisma.verificationToken.create({
      data: {
        userId: input.userId ?? null,
        email: input.email.toLowerCase(),
        tokenHash: sha256(raw),
        purpose: input.purpose,
        expiresAt: new Date(Date.now() + input.ttlSec * 1000),
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
    return { raw, row };
  }

  async consume(rawToken: string, purpose: VerificationPurpose): Promise<ConsumeResult> {
    const row = await this.prisma.verificationToken.findUnique({
      where: { tokenHash: sha256(rawToken) },
    });
    if (!row || row.purpose !== purpose) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "Invalid token", 400);
    }
    if (row.consumedAt) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "Token already used", 400);
    }
    if (row.expiresAt < new Date()) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "Token expired", 400);
    }
    await this.prisma.verificationToken.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
    return { userId: row.userId, email: row.email };
  }

  // Best-effort janitor — call from a periodic worker. Deletes rows
  // long past expiry so the table doesn't grow without bound.
  async purgeExpired(olderThanDays = 7): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 3600 * 1000);
    const res = await this.prisma.verificationToken.deleteMany({
      where: { expiresAt: { lt: cutoff } },
    });
    return res.count;
  }
}
