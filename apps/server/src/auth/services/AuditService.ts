import type { AuditAction, PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import type { Logger } from "../../platform/logging/logger.js";

export interface AuditInput {
  userId?: string | null;
  actorEmail?: string | null;
  action: AuditAction;
  entity: string;
  entityId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  geoCountry?: string | null;
  riskScore?: number | null;
  metadata?: Record<string, unknown> | null;
}

// Audit writes are append-only and transactional with the action that
// caused them where possible. When called outside a tx, we still want
// them to land — failure to write is logged loudly but does not throw,
// because we never want a failed audit to undo a successful auth event.
// Production wiring should add a secondary durable sink (e.g. SIEM) so
// audit isn't single-database-tier dependent.
export class AuditService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly logger: Logger,
  ) {}

  async log(input: AuditInput): Promise<void> {
    try {
      const J = Prisma.JsonNull;
      await this.prisma.auditLog.create({
        data: {
          userId: input.userId ?? null,
          actorEmail: input.actorEmail ?? null,
          action: input.action,
          entity: input.entity,
          entityId: input.entityId,
          before: input.before ? (input.before as Prisma.InputJsonValue) : J,
          after: input.after ? (input.after as Prisma.InputJsonValue) : J,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
          geoCountry: input.geoCountry ?? null,
          riskScore: input.riskScore ?? null,
          metadata: input.metadata ? (input.metadata as Prisma.InputJsonValue) : J,
        },
      });
    } catch (err) {
      this.logger.error("audit.write_failed", {
        err,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
      });
    }
  }
}
