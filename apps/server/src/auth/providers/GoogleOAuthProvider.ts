import { createRemoteJWKSet, jwtVerify } from "jose";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";
import type {
  IOAuthProvider,
  OAuthProfile,
  OAuthTokenSet,
} from "./IOAuthProvider.js";

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";

export class GoogleOAuthProvider implements IOAuthProvider {
  readonly id = "google";
  private readonly jwks = createRemoteJWKSet(new URL(JWKS_URL));

  constructor(private readonly cfg: GoogleOAuthConfig) {}

  buildAuthorizeUrl(input: { state: string; codeChallenge: string; nonce: string }): string {
    const params = new URLSearchParams({
      client_id: this.cfg.clientId,
      redirect_uri: this.cfg.redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state: input.state,
      nonce: input.nonce,
      code_challenge: input.codeChallenge,
      code_challenge_method: "S256",
      access_type: "offline",     // gets refresh_token on first consent
      prompt: "select_account",   // forces account chooser
    });
    return `${AUTH_URL}?${params.toString()}`;
  }

  async exchangeCode(input: { code: string; codeVerifier: string }): Promise<OAuthTokenSet> {
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: input.code,
        code_verifier: input.codeVerifier,
        client_id: this.cfg.clientId,
        client_secret: this.cfg.clientSecret,
        redirect_uri: this.cfg.redirectUri,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new AppError(
        ErrorCode.PROVIDER_ERROR,
        "OAuth token exchange failed",
        502,
        { status: res.status, body },
      );
    }
    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      id_token: string;
      expires_in: number;
      scope?: string;
      token_type?: string;
    };
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      idToken: data.id_token,
      expiresIn: data.expires_in,
      scope: data.scope,
      tokenType: data.token_type,
    };
  }

  async verifyIdToken(input: { idToken: string; nonce: string }): Promise<OAuthProfile> {
    const { payload } = await jwtVerify(input.idToken, this.jwks, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: this.cfg.clientId,
    });
    if (payload.nonce !== input.nonce) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "OAuth nonce mismatch", 401);
    }
    if (!payload.sub) {
      throw new AppError(ErrorCode.UNAUTHORIZED, "OAuth id_token missing sub", 401);
    }
    return {
      providerSub: String(payload.sub),
      email: String(payload.email ?? ""),
      emailVerified: payload.email_verified === true,
      name: (payload.name as string | undefined) ?? undefined,
      imageUrl: (payload.picture as string | undefined) ?? undefined,
      raw: payload as Record<string, unknown>,
    };
  }
}
