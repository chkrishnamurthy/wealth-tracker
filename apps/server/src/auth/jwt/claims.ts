import type { UserRole } from "@prisma/client";

// Access-token claim shape. Kept narrow so the JWT stays small
// (cookie-size budget) and so changes here force compile errors at
// every read site instead of silent string-key drift.
export interface AccessClaims {
  sub: string;     // user.id
  sid: string;     // session.id — looked up server-side for revocation
  role: UserRole;
  ver: number;     // user.tokenVersion — bumps invalidate all live JWTs for a user
  emv: boolean;    // email verified
  mfa: boolean;    // mfa verified for this session
  iat: number;
  exp: number;
  iss: string;
  aud: string;
  jti: string;
}

export interface AccessClaimsInput {
  sub: string;
  sid: string;
  role: UserRole;
  ver: number;
  emv: boolean;
  mfa: boolean;
}
