import type { IncomingMessage, ServerResponse } from "node:http";
import { serialize } from "cookie";
import type { AuthService } from "../services/AuthService.js";
import type { OAuthService } from "../services/OAuthService.js";
import type { SessionService } from "../services/SessionService.js";
import type { JwtService } from "../jwt/jwt.js";
import type { AuthContext } from "../../platform/auth/AuthContext.js";
import type { RateLimitMiddleware } from "../middleware/rateLimit.js";
import { verifyCsrf } from "../middleware/csrf.js";
import { parseAuth, type ParseAuthDeps } from "../middleware/parseAuth.js";
import {
  setAllAuthCookies,
  clearAllAuthCookies,
  parseCookies,
  appendSetCookie,
  buildCsrfCookie,
  type CookieConfig,
} from "../cookies/cookies.js";
import { buildDeviceContext } from "../security/deviceContext.js";
import {
  ChangePasswordSchema,
  ForgotSchema,
  LoginSchema,
  ResendVerifySchema,
  ResetSchema,
  RevokeSessionSchema,
  SignupSchema,
  VerifyEmailSchema,
} from "./validators.js";
import { readJson, redirect, sendError, sendJson } from "./httpHelpers.js";
import { generateCsrfToken } from "../middleware/csrf.js";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";
import { sha256 } from "../security/hashing.js";

export interface AuthRouterDeps {
  auth: AuthService;
  oauth: OAuthService;
  sessions: SessionService;
  jwt: JwtService;
  rateLimit: RateLimitMiddleware;
  cookies: CookieConfig;
  parseAuth: ParseAuthDeps;
  appUrl: string;
  oauthStateCookieName: string;
}

type Handler = (req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) => Promise<void>;

// Route table — exact (method, path) match. Keeps the dispatcher dumb;
// per-route concerns (rate limits, CSRF) live inside each handler so a
// glance at the handler is enough to know its contract.
const routes: Array<{ method: string; path: string; handler: Handler }> = [
  { method: "POST", path: "/auth/signup", handler: handleSignup },
  { method: "POST", path: "/auth/login", handler: handleLogin },
  { method: "POST", path: "/auth/refresh", handler: handleRefresh },
  { method: "POST", path: "/auth/logout", handler: handleLogout },
  { method: "POST", path: "/auth/logout-all", handler: handleLogoutAll },
  { method: "POST", path: "/auth/forgot", handler: handleForgot },
  { method: "POST", path: "/auth/reset", handler: handleReset },
  { method: "POST", path: "/auth/verify-email", handler: handleVerifyEmail },
  { method: "POST", path: "/auth/resend-verify", handler: handleResendVerify },
  { method: "POST", path: "/auth/change-password", handler: handleChangePassword },
  { method: "POST", path: "/auth/sessions/revoke", handler: handleRevokeSession },
  { method: "GET", path: "/auth/me", handler: handleMe },
  { method: "GET", path: "/auth/csrf", handler: handleCsrf },
  { method: "GET", path: "/auth/oauth/google", handler: handleGoogleStart },
  { method: "GET", path: "/auth/oauth/google/callback", handler: handleGoogleCallback },
];

// Returns true if this request was handled; false lets the caller fall
// through to the GraphQL handler. We do a path prefix check first to
// avoid scanning the route table on every GraphQL request.
export async function dispatchAuth(
  req: IncomingMessage,
  res: ServerResponse,
  deps: AuthRouterDeps,
): Promise<boolean> {
  const url = req.url ?? "";
  if (!url.startsWith("/auth/")) return false;

  const pathOnly = url.split("?", 1)[0]!;
  const match = routes.find((r) => r.method === req.method && r.path === pathOnly);
  if (!match) {
    sendJson(res, 404, { error: { code: "NOT_FOUND", message: "Auth route not found" } });
    return true;
  }
  try {
    await match.handler(req, res, deps);
  } catch (err) {
    sendError(res, err);
  }
  return true;
}

// ─── HANDLERS ───────────────────────────────────────────────────────

async function handleSignup(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  const ctx = buildDeviceContext(req);
  await deps.rateLimit.enforce("auth:signup:ip", ctx.ipAddress ?? "anon");
  const body = await readJson(req, SignupSchema);

  const out = await deps.auth.signup({
    email: body.email,
    password: body.password,
    name: body.name,
    ctx,
  });

  const csrf = generateCsrfToken();
  setAllAuthCookies(res, { access: out.accessToken, refresh: out.refreshToken, csrf }, deps.cookies);
  sendJson(res, 201, { user: publicUser(out.user) });
}

async function handleLogin(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  const ctx = buildDeviceContext(req);
  await deps.rateLimit.enforce("auth:login:ip", ctx.ipAddress ?? "anon");
  const body = await readJson(req, LoginSchema);
  // Email-dimension limit too — prevents distributed brute-force from
  // grinding a single account.
  await deps.rateLimit.enforce("auth:login:email", sha256(body.email));

  const out = await deps.auth.login({ email: body.email, password: body.password, ctx });
  const csrf = generateCsrfToken();
  setAllAuthCookies(res, { access: out.accessToken, refresh: out.refreshToken, csrf }, deps.cookies);
  sendJson(res, 200, { user: publicUser(out.user) });
}

async function handleRefresh(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  // CSRF: refresh is state-changing (rotates the token). Even though it
  // lives at a tight path scope, we require the double-submit token.
  verifyCsrf(req, { cookieName: deps.cookies.csrfName });
  const ctx = buildDeviceContext(req);

  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[deps.cookies.refreshName];
  if (!raw) throw new AppError(ErrorCode.UNAUTHORIZED, "Missing refresh token", 401);

  await deps.rateLimit.enforce("auth:refresh:session", sha256(raw).slice(0, 16));

  const out = await deps.auth.refresh({ rawRefreshToken: raw, ctx });
  const csrf = generateCsrfToken();
  setAllAuthCookies(res, { access: out.accessToken, refresh: out.refreshToken, csrf }, deps.cookies);
  sendJson(res, 200, { ok: true });
}

async function handleLogout(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  verifyCsrf(req, { cookieName: deps.cookies.csrfName });
  const principal = await parseAuth(req, deps.parseAuth);
  if (principal.isAuthenticated && principal.sessionId) {
    await deps.auth.logout({
      sessionId: principal.sessionId,
      userId: principal.userId,
      reason: "user_logout",
    });
  }
  clearAllAuthCookies(res, deps.cookies);
  sendJson(res, 200, { ok: true });
}

async function handleLogoutAll(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  verifyCsrf(req, { cookieName: deps.cookies.csrfName });
  const principal = await requireAuth(req, deps);
  const revoked = await deps.sessions.revokeAllExcept(principal.userId, null, "user_logout_all");
  clearAllAuthCookies(res, deps.cookies);
  sendJson(res, 200, { revoked });
}

async function handleForgot(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  const ctx = buildDeviceContext(req);
  const body = await readJson(req, ForgotSchema);

  // Apply rate limit on both dimensions, but never throw to the user:
  // /auth/forgot must always return 200 to avoid enumeration. If a
  // limit is hit, silently no-op.
  const ipOk = await deps.rateLimit.check("auth:reset:ip", ctx.ipAddress ?? "anon");
  const emailOk = await deps.rateLimit.check("auth:reset:email", sha256(body.email));
  if (ipOk.allowed && emailOk.allowed) {
    await deps.auth.requestPasswordReset(body.email, ctx);
  }
  sendJson(res, 200, { ok: true });
}

async function handleReset(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  const ctx = buildDeviceContext(req);
  await deps.rateLimit.enforce("auth:reset:ip", ctx.ipAddress ?? "anon");
  const body = await readJson(req, ResetSchema);
  await deps.auth.performPasswordReset({
    rawToken: body.token,
    newPassword: body.newPassword,
    ctx,
  });
  // Reset invalidates all sessions; force the client to re-login.
  clearAllAuthCookies(res, deps.cookies);
  sendJson(res, 200, { ok: true });
}

async function handleVerifyEmail(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  const ctx = buildDeviceContext(req);
  const body = await readJson(req, VerifyEmailSchema);
  await deps.auth.verifyEmail(body.token, ctx);
  sendJson(res, 200, { ok: true });
}

async function handleResendVerify(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  const ctx = buildDeviceContext(req);
  const body = await readJson(req, ResendVerifySchema);
  // Always 200, regardless of whether the email exists or is already
  // verified — anti-enumeration.
  const ok = await deps.rateLimit.check("auth:verify:email", sha256(body.email));
  if (ok.allowed) {
    await deps.auth.resendVerification(body.email, ctx);
  }
  sendJson(res, 200, { ok: true });
}

async function handleChangePassword(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  verifyCsrf(req, { cookieName: deps.cookies.csrfName });
  const principal = await requireAuth(req, deps);
  const ctx = buildDeviceContext(req);
  const body = await readJson(req, ChangePasswordSchema);
  if (!principal.sessionId) {
    throw new AppError(ErrorCode.UNAUTHORIZED, "No session", 401);
  }
  await deps.auth.changePassword({
    userId: principal.userId,
    currentPassword: body.currentPassword,
    newPassword: body.newPassword,
    currentSessionId: principal.sessionId,
    ctx,
  });
  sendJson(res, 200, { ok: true });
}

async function handleRevokeSession(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  verifyCsrf(req, { cookieName: deps.cookies.csrfName });
  const principal = await requireAuth(req, deps);
  const body = await readJson(req, RevokeSessionSchema);

  await principal.assert("session.revoke.self", { type: "session", id: body.sessionId });
  await deps.sessions.revoke(body.sessionId, "user_revoked");

  // If the user revoked their own current session, clear cookies so the
  // browser stops sending a now-dead access token.
  if (body.sessionId === principal.sessionId) {
    clearAllAuthCookies(res, deps.cookies);
  }
  sendJson(res, 200, { ok: true });
}

async function handleMe(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  const principal = await parseAuth(req, deps.parseAuth);
  if (!principal.isAuthenticated) {
    sendJson(res, 200, { user: null });
    return;
  }
  sendJson(res, 200, {
    user: {
      id: principal.userId,
      email: principal.email,
      role: principal.role,
      emailVerified: principal.emailVerified,
      mfaVerified: principal.mfaVerified,
    },
  });
}

// Mint a CSRF token for SPAs that need to bootstrap one before any
// authenticated mutation. The body returns the token too so SPAs can
// avoid an extra cookie read.
async function handleCsrf(_req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  const token = generateCsrfToken();
  appendSetCookie(res, buildCsrfCookie(token, deps.cookies));
  sendJson(res, 200, { csrfToken: token });
}

async function handleGoogleStart(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  const ctx = buildDeviceContext(req);
  await deps.rateLimit.enforce("auth:oauth:ip", ctx.ipAddress ?? "anon");

  const { authorizeUrl, stateCookieValue } = deps.oauth.start("google");
  const stateJwt = await deps.jwt.signShort(
    JSON.parse(stateCookieValue) as Record<string, unknown>,
    600, // 10 min
  );
  appendSetCookie(
    res,
    serialize(deps.oauthStateCookieName, stateJwt, {
      httpOnly: true,
      secure: deps.cookies.secure,
      sameSite: "lax",
      path: "/auth/oauth",
      maxAge: 600,
      ...(deps.cookies.domain ? { domain: deps.cookies.domain } : {}),
    }),
  );
  redirect(res, authorizeUrl);
}

async function handleGoogleCallback(req: IncomingMessage, res: ServerResponse, deps: AuthRouterDeps) {
  const ctx = buildDeviceContext(req);
  const url = new URL(req.url ?? "/", "http://localhost"); // base ignored for query parsing
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    redirect(res, `${deps.appUrl}/login?error=${encodeURIComponent(oauthError)}`);
    return;
  }
  if (!code || !state) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, "Missing OAuth code/state", 400);
  }

  const cookies = parseCookies(req.headers.cookie);
  const stateJwt = cookies[deps.oauthStateCookieName];
  if (!stateJwt) throw new AppError(ErrorCode.UNAUTHORIZED, "Missing OAuth state cookie", 401);

  const storedState = await deps.jwt.verifyShort<{
    state: string;
    nonce: string;
    codeVerifier: string;
    createdAt: number;
  }>(stateJwt);

  // Clear the state cookie regardless of outcome to prevent replay.
  appendSetCookie(
    res,
    serialize(deps.oauthStateCookieName, "", {
      httpOnly: true,
      secure: deps.cookies.secure,
      sameSite: "lax",
      path: "/auth/oauth",
      maxAge: 0,
      ...(deps.cookies.domain ? { domain: deps.cookies.domain } : {}),
    }),
  );

  const out = await deps.oauth.handleCallback({
    provider: "google",
    code,
    state,
    storedState,
    ctx,
  });
  const csrf = generateCsrfToken();
  setAllAuthCookies(res, { access: out.accessToken, refresh: out.refreshToken, csrf }, deps.cookies);
  redirect(res, out.isNewUser ? `${deps.appUrl}/onboarding` : deps.appUrl);
}

// ─── PRIVATE ────────────────────────────────────────────────────────

async function requireAuth(req: IncomingMessage, deps: AuthRouterDeps): Promise<AuthContext> {
  const a = await parseAuth(req, deps.parseAuth);
  if (!a.isAuthenticated) {
    throw new AppError(ErrorCode.UNAUTHORIZED, "Authentication required", 401);
  }
  return a;
}

function publicUser(user: {
  id: string;
  email: string;
  name: string | null;
  role: string;
  emailVerified: Date | null;
  imageUrl: string | null;
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    emailVerified: user.emailVerified ? user.emailVerified.toISOString() : null,
    imageUrl: user.imageUrl,
  };
}
