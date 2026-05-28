import type { IncomingMessage } from "node:http";
import type { PrismaClient } from "@prisma/client";
import { AuthContextImpl, AnonymousAuth, type AuthContext } from "../../platform/auth/AuthContext.js";
import type { JwtService } from "../jwt/jwt.js";
import type { SessionService } from "../services/SessionService.js";
import { parseCookies, extractBearer } from "../cookies/cookies.js";

export interface ParseAuthDeps {
  jwt: JwtService;
  sessions: SessionService;
  prisma: PrismaClient;
  accessCookieName: string;
}

// Resolve the calling principal for a request. Returns AnonymousAuth on
// any failure so handlers can choose to require auth via a separate
// guard (directive, .assert) rather than this returning null/throwing.
//
// Order of checks:
//   1. Extract token (cookie first, Authorization header second)
//   2. Verify JWT signature + claims
//   3. Look up session in Redis/DB — must be ACTIVE
//   4. Cross-check user.tokenVersion against the JWT `ver` claim
//   5. Cross-check user status (LOCKED/SUSPENDED/DEACTIVATED rejected)
export async function parseAuth(
  req: IncomingMessage,
  deps: ParseAuthDeps,
): Promise<AuthContext> {
  const token = extractToken(req, deps.accessCookieName);
  if (!token) return AnonymousAuth;

  try {
    const claims = await deps.jwt.verifyAccess(token);
    const session = await deps.sessions.touch(claims.sid);
    if (!session) return AnonymousAuth;
    if (session.user.tokenVersion !== claims.ver) return AnonymousAuth;
    if (session.user.status !== "ACTIVE" && session.user.status !== "PENDING_VERIFICATION") {
      return AnonymousAuth;
    }

    return new AuthContextImpl(
      session.user.id,
      session.user.email,
      session.user.role,
      session.id,
      session.user.emailVerified,
      session.mfaVerified,
      deps.prisma,
    );
  } catch {
    return AnonymousAuth;
  }
}

export function extractToken(req: IncomingMessage, cookieName: string): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const fromCookie = cookies[cookieName];
  if (fromCookie) return fromCookie;
  const authHeader = req.headers.authorization;
  const auth = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  return extractBearer(auth);
}
