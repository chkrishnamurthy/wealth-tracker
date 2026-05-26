// Health check endpoints for Kubernetes liveness & readiness probes.

import type { PrismaClient } from "@prisma/client";
import { Cache } from "../cache/Cache.js";
import { EventBus } from "../pubsub/EventBus.js";

export interface HealthChecks {
  live(): Promise<{ status: "ok" | "degraded" | "down" }>;
  ready(): Promise<{ status: "ok" | "degraded"; checks: Record<string, boolean> }>;
}

export function createHealthChecks(
  prisma: PrismaClient,
  cache: Cache,
  eventBus: EventBus,
): HealthChecks {
  return {
    async live() {
      try {
        // Liveness: just check if process is running
        return { status: "ok" };
      } catch {
        return { status: "down" };
      }
    },

    async ready() {
      const checks: Record<string, boolean> = {};

      // Database
      try {
        await prisma.$queryRaw`SELECT 1`;
        checks.database = true;
      } catch {
        checks.database = false;
      }

      // Cache (optional, degraded mode ok)
      try {
        await cache.set("_health", "ok", 10);
        const val = await cache.get("_health");
        checks.cache = val === "ok";
      } catch {
        checks.cache = false;
      }

      const allOk = Object.values(checks).every((v) => v);
      return {
        status: allOk ? "ok" : "degraded",
        checks,
      };
    },
  };
}
