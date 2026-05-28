import type { PrismaClient } from "@prisma/client";
import type { DeviceContext } from "./deviceContext.js";

export interface RiskInput {
  userId: string;
  ctx: DeviceContext;
}

export interface RiskAssessment {
  score: number;       // 0..100
  reasons: string[];   // ordered list, most-important first
}

// Heuristic risk score for login attempts. Each signal adds points;
// thresholds elsewhere decide what to do (notify, step-up MFA, block).
// All signals are intentionally cheap (single DB read for the prior
// sessions list); anything heavier (IP intel feeds, ML scoring) goes
// behind an interface in a later phase.
export class SuspiciousActivityService {
  constructor(private readonly prisma: PrismaClient) {}

  async scoreLogin(input: RiskInput): Promise<RiskAssessment> {
    const reasons: string[] = [];
    let score = 0;

    const recent = await this.prisma.session.findMany({
      where: {
        userId: input.userId,
        status: { in: ["ACTIVE", "REVOKED"] },
        createdAt: { gte: new Date(Date.now() - 90 * 24 * 3600 * 1000) },
      },
      orderBy: { lastUsedAt: "desc" },
      take: 10,
      select: {
        deviceId: true,
        ipAddress: true,
        userAgent: true,
        geoCountry: true,
        lastUsedAt: true,
      },
    });

    // New device: deviceId has never been seen for this user in the
    // past 90d. Worth 15 points and a "new device" email.
    const knownDevices = new Set(recent.map((s) => s.deviceId).filter(Boolean));
    if (input.ctx.deviceId && !knownDevices.has(input.ctx.deviceId)) {
      score += 15;
      reasons.push("new_device");
    }

    // New country: 30 points. Strong signal that something's off.
    const knownCountries = new Set(recent.map((s) => s.geoCountry).filter(Boolean));
    if (input.ctx.geoCountry && knownCountries.size > 0 && !knownCountries.has(input.ctx.geoCountry)) {
      score += 30;
      reasons.push("new_country");
    }

    // "Impossible travel" — most recent session was in another country
    // less than an hour ago. We don't have city distance without GeoIP
    // proper, so we approximate at the country level.
    const last = recent[0];
    if (
      last?.geoCountry &&
      input.ctx.geoCountry &&
      last.geoCountry !== input.ctx.geoCountry &&
      last.lastUsedAt &&
      Date.now() - last.lastUsedAt.getTime() < 60 * 60 * 1000
    ) {
      score += 35;
      reasons.push("impossible_travel");
    }

    // New IP address entirely: only adds when we also have a known
    // device — otherwise the new_device signal already covers it.
    const knownIps = new Set(recent.map((s) => s.ipAddress).filter(Boolean));
    if (
      input.ctx.ipAddress &&
      knownIps.size > 0 &&
      !knownIps.has(input.ctx.ipAddress) &&
      knownDevices.has(input.ctx.deviceId ?? "")
    ) {
      score += 10;
      reasons.push("new_ip");
    }

    return { score: Math.min(score, 100), reasons };
  }
}
