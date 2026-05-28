import { serialize, parse } from "cookie";
import type { ServerResponse, IncomingHttpHeaders } from "node:http";

export interface CookieConfig {
  accessName: string;
  refreshName: string;
  csrfName: string;
  domain: string | null;
  secure: boolean;
  accessTtlSec: number;
  refreshTtlSec: number;
}

// Default cookie options. Two non-obvious choices:
//   - refresh cookie is scoped to /auth/refresh so the browser doesn't
//     attach it to every request; an XSS that exfiltrates `document.cookie`
//     still cannot read it (httpOnly), and a separate access-token XSS
//     never sees the refresh secret travel.
//   - csrf cookie is NOT httpOnly — the SPA must read it to echo into a
//     custom header for double-submit verification on mutations.

export function buildAccessCookie(token: string, cfg: CookieConfig) {
  return serialize(cfg.accessName, token, {
    httpOnly: true,
    secure: cfg.secure,
    sameSite: "lax",
    path: "/",
    maxAge: cfg.accessTtlSec,
    ...(cfg.domain ? { domain: cfg.domain } : {}),
  });
}

export function buildRefreshCookie(token: string, cfg: CookieConfig) {
  return serialize(cfg.refreshName, token, {
    httpOnly: true,
    secure: cfg.secure,
    sameSite: "strict",
    path: "/auth/refresh",
    maxAge: cfg.refreshTtlSec,
    ...(cfg.domain ? { domain: cfg.domain } : {}),
  });
}

export function buildCsrfCookie(token: string, cfg: CookieConfig) {
  return serialize(cfg.csrfName, token, {
    httpOnly: false,
    secure: cfg.secure,
    sameSite: "lax",
    path: "/",
    maxAge: cfg.refreshTtlSec,
    ...(cfg.domain ? { domain: cfg.domain } : {}),
  });
}

export function buildClearCookie(name: string, path: string, cfg: CookieConfig) {
  return serialize(name, "", {
    httpOnly: true,
    secure: cfg.secure,
    sameSite: "lax",
    path,
    maxAge: 0,
    ...(cfg.domain ? { domain: cfg.domain } : {}),
  });
}

// Append a Set-Cookie header without clobbering an existing one.
export function appendSetCookie(res: ServerResponse, cookie: string) {
  const existing = res.getHeader("set-cookie");
  if (!existing) {
    res.setHeader("set-cookie", cookie);
    return;
  }
  if (Array.isArray(existing)) {
    res.setHeader("set-cookie", [...existing, cookie]);
    return;
  }
  res.setHeader("set-cookie", [String(existing), cookie]);
}

export function setAllAuthCookies(
  res: ServerResponse,
  tokens: { access: string; refresh: string; csrf?: string },
  cfg: CookieConfig,
) {
  appendSetCookie(res, buildAccessCookie(tokens.access, cfg));
  appendSetCookie(res, buildRefreshCookie(tokens.refresh, cfg));
  if (tokens.csrf) appendSetCookie(res, buildCsrfCookie(tokens.csrf, cfg));
}

export function clearAllAuthCookies(res: ServerResponse, cfg: CookieConfig) {
  appendSetCookie(res, buildClearCookie(cfg.accessName, "/", cfg));
  appendSetCookie(res, buildClearCookie(cfg.refreshName, "/auth/refresh", cfg));
  appendSetCookie(res, buildClearCookie(cfg.csrfName, "/", cfg));
}

// Parse cookies from a raw header. Accepts the Headers map shape we get
// from both Node http and the upgrade event for WebSockets.
export function parseCookies(
  header: string | string[] | undefined | IncomingHttpHeaders["cookie"],
): Record<string, string> {
  if (!header) return {};
  const raw = Array.isArray(header) ? header.join("; ") : header;
  return parse(raw) as Record<string, string>;
}

// Extract a bearer token from an Authorization header.
export function extractBearer(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const m = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const token = m?.[1];
  return token ? token.trim() : null;
}
