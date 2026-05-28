import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";

// What we capture about a request for session/audit purposes. None of
// this is treated as authoritative for identity — it's used for risk
// scoring, "new device" emails, and forensic queries.
export interface DeviceContext {
  ipAddress: string | null;
  userAgent: string | null;
  deviceId: string | null;
  deviceName: string | null;
  geoCountry: string | null;
  geoCity: string | null;
}

// Resolve the real client IP from common proxy headers. Order matters:
// Vercel-specific headers first (highest trust on Vercel deployments),
// then standard X-Forwarded-For, then the raw socket.
export function extractIp(req: IncomingMessage): string | null {
  const h = req.headers;
  const cand =
    pickFirst(h["x-vercel-forwarded-for"]) ??
    pickFirst(h["cf-connecting-ip"]) ??
    firstFromCsv(pickFirst(h["x-forwarded-for"])) ??
    pickFirst(h["x-real-ip"]) ??
    req.socket.remoteAddress ??
    null;
  return cand?.trim() || null;
}

// Vercel sets geo headers automatically; everywhere else this is null
// and a GeoIP lookup step would fill it in.
export function extractGeo(req: IncomingMessage): { country: string | null; city: string | null } {
  return {
    country: pickFirst(req.headers["x-vercel-ip-country"]) ?? null,
    city: decodeURIComponent(pickFirst(req.headers["x-vercel-ip-city"]) ?? "") || null,
  };
}

// Soft device fingerprint: UA + accept-language hash. Stable enough to
// recognize a returning browser, weak enough that we make no privacy
// claims. Used only for "new device" detection and risk scoring.
export function computeDeviceId(req: IncomingMessage): string | null {
  const ua = pickFirst(req.headers["user-agent"]) ?? "";
  const lang = pickFirst(req.headers["accept-language"]) ?? "";
  if (!ua && !lang) return null;
  return createHash("sha256").update(`${ua}|${lang}`).digest("base64url").slice(0, 16);
}

export function describeDevice(userAgent: string | null): string | null {
  if (!userAgent) return null;
  // Cheap pretty-name extraction. A real implementation would use a
  // ua-parser library; this avoids the dep and produces usable strings
  // for the "Manage Devices" UI.
  const ua = userAgent;
  const browser =
    /Edg\//.test(ua) ? "Edge" :
    /Chrome\//.test(ua) ? "Chrome" :
    /Firefox\//.test(ua) ? "Firefox" :
    /Safari\//.test(ua) ? "Safari" :
    "Browser";
  const os =
    /Windows/.test(ua) ? "Windows" :
    /Mac OS X/.test(ua) ? "macOS" :
    /Android/.test(ua) ? "Android" :
    /iPhone|iPad/.test(ua) ? "iOS" :
    /Linux/.test(ua) ? "Linux" :
    "Unknown";
  return `${browser} on ${os}`;
}

export function buildDeviceContext(req: IncomingMessage): DeviceContext {
  const ip = extractIp(req);
  const ua = pickFirst(req.headers["user-agent"]) ?? null;
  const { country, city } = extractGeo(req);
  return {
    ipAddress: ip,
    userAgent: ua,
    deviceId: computeDeviceId(req),
    deviceName: describeDevice(ua),
    geoCountry: country,
    geoCity: city,
  };
}

function pickFirst(v: string | string[] | undefined): string | undefined {
  if (v == null) return undefined;
  return Array.isArray(v) ? v[0] : v;
}

function firstFromCsv(v: string | undefined): string | undefined {
  if (!v) return undefined;
  const first = v.split(",")[0];
  return first ? first.trim() : undefined;
}
