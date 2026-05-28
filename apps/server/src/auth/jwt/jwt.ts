import { SignJWT, jwtVerify, type CryptoKey } from "jose";
import { randomUUID } from "node:crypto";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";
import type { AccessClaims, AccessClaimsInput } from "./claims.js";
import type { KeyRing } from "./keys.js";

export interface JwtConfig {
  issuer: string;
  audience: string;
  accessTtlSec: number;
}

export class JwtService {
  constructor(
    private readonly keys: KeyRing,
    private readonly cfg: JwtConfig,
  ) {}

  async signAccess(input: AccessClaimsInput): Promise<string> {
    const { privateKey, kid } = this.keys.active();
    return await new SignJWT({
      sid: input.sid,
      role: input.role,
      ver: input.ver,
      emv: input.emv,
      mfa: input.mfa,
    })
      .setProtectedHeader({ alg: "EdDSA", kid, typ: "JWT" })
      .setSubject(input.sub)
      .setIssuedAt()
      .setIssuer(this.cfg.issuer)
      .setAudience(this.cfg.audience)
      .setExpirationTime(`${this.cfg.accessTtlSec}s`)
      .setJti(randomUUID())
      .sign(privateKey as CryptoKey);
  }

  // Generic short-lived signed payload — used for OAuth state cookies,
  // link-challenge tokens, etc. Distinct from access JWTs via the `typ`
  // header to make confused-deputy bugs harder.
  async signShort<T extends Record<string, unknown>>(payload: T, ttlSec: number): Promise<string> {
    const { privateKey, kid } = this.keys.active();
    return await new SignJWT(payload)
      .setProtectedHeader({ alg: "EdDSA", kid, typ: "PFS" })
      .setIssuedAt()
      .setIssuer(this.cfg.issuer)
      .setAudience(this.cfg.issuer)
      .setExpirationTime(`${ttlSec}s`)
      .setJti(randomUUID())
      .sign(privateKey as CryptoKey);
  }

  async verifyShort<T extends Record<string, unknown>>(token: string): Promise<T> {
    try {
      const { payload, protectedHeader } = await jwtVerify(
        token,
        (header) => Promise.resolve(this.keys.byKid(header.kid) as CryptoKey),
        {
          issuer: this.cfg.issuer,
          audience: this.cfg.issuer,
          clockTolerance: 5,
          algorithms: ["EdDSA"],
        },
      );
      if (protectedHeader.typ !== "PFS") {
        throw new Error("Invalid token typ");
      }
      return payload as unknown as T;
    } catch (err) {
      throw new AppError(
        ErrorCode.UNAUTHORIZED,
        "Invalid short-lived token",
        401,
        { cause: (err as Error).message },
      );
    }
  }

  async verifyAccess(token: string): Promise<AccessClaims> {
    try {
      const { payload } = await jwtVerify(
        token,
        (header) => Promise.resolve(this.keys.byKid(header.kid) as CryptoKey),
        {
          issuer: this.cfg.issuer,
          audience: this.cfg.audience,
          clockTolerance: 5,
          algorithms: ["EdDSA"],
        },
      );
      // jose returns the standard claims at top-level (sub, iat, exp, iss,
      // aud, jti); we cast through unknown to our narrowed shape.
      return payload as unknown as AccessClaims;
    } catch (err) {
      throw new AppError(
        ErrorCode.UNAUTHORIZED,
        "Invalid or expired access token",
        401,
        { cause: (err as Error).message },
      );
    }
  }
}
