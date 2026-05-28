import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient, User } from "@prisma/client";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";
import { normalizeEmail } from "../security/emailNormalize.js";
import type { DeviceContext } from "../security/deviceContext.js";
import type { JwtService } from "../jwt/jwt.js";
import type { SessionService } from "./SessionService.js";
import type { RefreshTokenService } from "./RefreshTokenService.js";
import type { AuditService } from "./AuditService.js";
import type { EncryptionService } from "../security/encryption.js";
import type {
  IOAuthProvider,
  OAuthProfile,
  OAuthTokenSet,
} from "../providers/IOAuthProvider.js";

export interface OAuthStartResult {
  authorizeUrl: string;
  stateCookieValue: string;  // signed/encrypted blob to round-trip
}

export interface OAuthCallbackInput {
  provider: string;
  code: string;
  state: string;
  storedState: OAuthStateBlob;
  ctx: DeviceContext;
}

export interface OAuthStateBlob {
  state: string;
  nonce: string;
  codeVerifier: string;
  createdAt: number;
}

export interface OAuthOutcome {
  user: User;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  isNewUser: boolean;
  linked: boolean;
}

// Coordinates the OAuth dance. Provider-specific bits live behind
// IOAuthProvider; account-linking semantics live here so all providers
// share the same identity-merging rules.
export class OAuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly providers: Map<string, IOAuthProvider>,
    private readonly jwt: JwtService,
    private readonly sessions: SessionService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly audit: AuditService,
    private readonly enc: EncryptionService | null,
  ) {}

  // ── START ──────────────────────────────────────────────────────
  // Generates state, nonce, and PKCE verifier. Returns the authorize
  // URL plus the opaque blob the caller must store in a signed cookie.
  // The caller (route handler) decides how to seal the cookie — here
  // we just produce the values.
  start(providerId: string): OAuthStartResult {
    const provider = this.requireProvider(providerId);
    const state = b64url(randomBytes(32));
    const nonce = b64url(randomBytes(32));
    const codeVerifier = b64url(randomBytes(64));
    const codeChallenge = b64url(createHash("sha256").update(codeVerifier).digest());

    const blob: OAuthStateBlob = {
      state,
      nonce,
      codeVerifier,
      createdAt: Date.now(),
    };

    const authorizeUrl = provider.buildAuthorizeUrl({
      state,
      codeChallenge,
      nonce,
    });

    return {
      authorizeUrl,
      stateCookieValue: JSON.stringify(blob),
    };
  }

  // ── CALLBACK ───────────────────────────────────────────────────
  async handleCallback(input: OAuthCallbackInput): Promise<OAuthOutcome> {
    const provider = this.requireProvider(input.provider);

    // CSRF on the OAuth flow itself: the round-tripped state cookie
    // must match what came back from the provider.
    if (input.state !== input.storedState.state) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "OAuth state mismatch", 401);
    }
    if (Date.now() - input.storedState.createdAt > 10 * 60 * 1000) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "OAuth state expired", 401);
    }

    const tokens = await provider.exchangeCode({
      code: input.code,
      codeVerifier: input.storedState.codeVerifier,
    });
    const profile = await provider.verifyIdToken({
      idToken: tokens.idToken,
      nonce: input.storedState.nonce,
    });

    const { user, isNewUser, linked } = await this.upsertIdentity(
      provider.id,
      profile,
      tokens,
    );

    const session = await this.sessions.create({
      userId: user.id,
      ipAddress: input.ctx.ipAddress,
      userAgent: input.ctx.userAgent,
      deviceId: input.ctx.deviceId,
      deviceName: input.ctx.deviceName,
      geoCountry: input.ctx.geoCountry,
      geoCity: input.ctx.geoCity,
      mfaVerified: true, // no MFA yet for OAuth users
      isOAuth: true,
      oauthProvider: provider.id,
    });
    const minted = await this.refreshTokens.mintInitial(user.id, session.id, {
      ipAddress: input.ctx.ipAddress,
      userAgent: input.ctx.userAgent,
    });
    const access = await this.jwt.signAccess({
      sub: user.id,
      sid: session.id,
      role: user.role,
      ver: user.tokenVersion,
      emv: user.emailVerified != null,
      mfa: true,
    });

    await this.audit.log({
      userId: user.id,
      action: isNewUser ? "OAUTH_LOGIN" : linked ? "OAUTH_LINKED" : "OAUTH_LOGIN",
      entity: "user",
      entityId: user.id,
      ipAddress: input.ctx.ipAddress,
      userAgent: input.ctx.userAgent,
      geoCountry: input.ctx.geoCountry,
      metadata: { provider: provider.id, isNewUser, linked },
    });

    return {
      user,
      accessToken: access,
      refreshToken: minted.rawToken,
      sessionId: session.id,
      isNewUser,
      linked,
    };
  }

  // Identity merge logic. The matrix:
  //   1. Existing Account(provider, sub) → log that user in.
  //   2. Else if profile.emailVerified && user with that email exists:
  //        - if user has a password → REJECT linking without challenge,
  //          surfacing a 409 so the route can ask the user to log in
  //          with password first to confirm ownership.
  //        - else (OAuth-only user) → link the new provider.
  //   3. Else → create a brand-new user.
  private async upsertIdentity(
    providerId: string,
    profile: OAuthProfile,
    tokens: OAuthTokenSet,
  ): Promise<{ user: User; isNewUser: boolean; linked: boolean }> {
    if (!profile.providerSub) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "Provider profile missing sub", 401);
    }

    // (1) Already linked
    const existingAccount = await this.prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider: providerId,
          providerAccountId: profile.providerSub,
        },
      },
      include: { user: true },
    });
    if (existingAccount) {
      // Keep stored provider tokens current.
      await this.prisma.account.update({
        where: { id: existingAccount.id },
        data: this.accountTokenData(tokens),
      });
      return { user: existingAccount.user, isNewUser: false, linked: false };
    }

    // (2) Email-match linking
    if (profile.emailVerified && profile.email) {
      const normalized = normalizeEmail(profile.email);
      const byEmail = await this.prisma.user.findUnique({
        where: { emailNormalized: normalized },
      });
      if (byEmail) {
        if (byEmail.passwordHash) {
          // Refuse to auto-link an OAuth identity onto a passworded
          // account. The user must prove ownership first (password
          // login, then "Link Google" in account settings).
          throw new AppError(
            ErrorCode.CONFLICT,
            "An account with this email already exists. Please log in with your password and then link Google from account settings.",
            409,
            { reason: "link_requires_verification", email: byEmail.email },
          );
        }
        // OAuth-only account: link silently.
        await this.prisma.account.create({
          data: {
            userId: byEmail.id,
            provider: providerId,
            providerAccountId: profile.providerSub,
            type: "oidc",
            emailAtLink: profile.email,
            ...this.accountTokenData(tokens),
          },
        });
        return { user: byEmail, isNewUser: false, linked: true };
      }
    }

    // (3) Brand-new user
    const created = await this.prisma.user.create({
      data: {
        email: profile.email.toLowerCase(),
        emailNormalized: normalizeEmail(profile.email),
        emailVerified: profile.emailVerified ? new Date() : null,
        status: profile.emailVerified ? "ACTIVE" : "PENDING_VERIFICATION",
        name: profile.name ?? null,
        imageUrl: profile.imageUrl ?? null,
        preferences: { create: {} },
        accounts: {
          create: {
            provider: providerId,
            providerAccountId: profile.providerSub,
            type: "oidc",
            emailAtLink: profile.email,
            ...this.accountTokenData(tokens),
          },
        },
      },
    });
    return { user: created, isNewUser: true, linked: true };
  }

  private accountTokenData(tokens: OAuthTokenSet): {
    accessTokenEnc: string | null;
    refreshTokenEnc: string | null;
    idTokenEnc: string | null;
    expiresAt: number | null;
    tokenType: string | null;
    scope: string | null;
  } {
    const ttlSec = tokens.expiresIn ?? null;
    return {
      accessTokenEnc: this.encOrNull(tokens.accessToken),
      refreshTokenEnc: tokens.refreshToken ? this.encOrNull(tokens.refreshToken) : null,
      idTokenEnc: this.encOrNull(tokens.idToken),
      expiresAt: ttlSec ? Math.floor(Date.now() / 1000) + ttlSec : null,
      tokenType: tokens.tokenType ?? null,
      scope: tokens.scope ?? null,
    };
  }

  private encOrNull(s: string | null | undefined): string | null {
    if (!s) return null;
    // If no key is configured, refuse to store the token rather than
    // persist plaintext — caller can configure TOKEN_ENC_KEY_BASE64
    // before going to prod.
    if (!this.enc) return null;
    return this.enc.encrypt(s);
  }

  private requireProvider(id: string): IOAuthProvider {
    const p = this.providers.get(id);
    if (!p) throw new AppError(ErrorCode.NOT_FOUND, `Unknown OAuth provider: ${id}`, 404);
    return p;
  }
}

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}
