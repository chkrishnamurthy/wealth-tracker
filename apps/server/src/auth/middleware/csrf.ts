import { randomBytes } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";
import { parseCookies } from "../cookies/cookies.js";
import { safeEqual } from "../security/hashing.js";

// Double-submit CSRF protection. On login/signup/refresh we mint a
// random CSRF token, set it in a (non-httpOnly) cookie, and require
// the SPA to echo the same value in an X-CSRF-Token header on every
// mutating request. A pure CSRF attacker controls cookies but can't
// read them across origins, so they can't forge the matching header.

const CSRF_HEADER = "x-csrf-token";

export function generateCsrfToken(): string {
  return randomBytes(32).toString("base64url");
}

export interface CsrfConfig {
  cookieName: string;
}

// Verifies a CSRF token is present in BOTH the cookie and the header,
// and that they match. Methods that don't mutate state (GET/HEAD/OPTIONS)
// short-circuit to true so SSR and link previews are unaffected.
export function verifyCsrf(req: IncomingMessage, cfg: CsrfConfig): void {
  const method = (req.method ?? "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;

  const cookies = parseCookies(req.headers.cookie);
  const fromCookie = cookies[cfg.cookieName];
  const headerVal = req.headers[CSRF_HEADER];
  const fromHeader = Array.isArray(headerVal) ? headerVal[0] : headerVal;

  if (!fromCookie || !fromHeader || !safeEqual(fromCookie, fromHeader)) {
    throw new AppError(ErrorCode.FORBIDDEN, "CSRF token missing or invalid", 403);
  }
}
