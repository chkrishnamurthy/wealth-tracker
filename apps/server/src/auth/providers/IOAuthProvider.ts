// Provider-neutral OAuth interface. New providers (GitHub, Apple, ...)
// implement this; AuthService/OAuthService never reach for provider
// specifics. Keep the surface minimal — buildAuthorizeUrl + exchange +
// verifyIdToken is enough to model OIDC providers we care about.

export interface OAuthProfile {
  providerSub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  imageUrl?: string;
  raw: Record<string, unknown>;
}

export interface OAuthTokenSet {
  accessToken: string;
  refreshToken?: string;
  idToken: string;
  expiresIn: number;
  scope?: string;
  tokenType?: string;
}

export interface IOAuthProvider {
  readonly id: string;

  buildAuthorizeUrl(input: {
    state: string;
    codeChallenge: string;
    nonce: string;
  }): string;

  exchangeCode(input: {
    code: string;
    codeVerifier: string;
  }): Promise<OAuthTokenSet>;

  verifyIdToken(input: {
    idToken: string;
    nonce: string;
  }): Promise<OAuthProfile>;
}
