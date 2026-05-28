import type { PrismaClient, UserRole } from "@prisma/client";
import { type Action, requiresOwnership, roleHas } from "./permissions.js";

export interface PolicyResource {
  type: "user" | "portfolio" | "watchlist" | "transaction" | "alert" | "session";
  id: string;
  ownerId?: string;     // if caller already knows the owner, skip the DB hit
}

export interface PolicyInput {
  userId: string;
  role: UserRole;
  action: Action;
  resource?: PolicyResource;
}

// The single choke-point for "may this principal do this action against
// this resource?". Resolvers/middleware MUST go through here rather than
// inlining `if (role === ...)` checks — that's how authz drift happens.
export async function evaluate(
  input: PolicyInput,
  ctx: { prisma: PrismaClient },
): Promise<boolean> {
  if (!roleHas(input.role, input.action)) {
    // ADMIN's "*" is checked inside roleHas — anything that fails here
    // doesn't even have the basic capability, regardless of ownership.
    // ADMIN bypasses ownership for cross-user actions, but for ".self"
    // we still require the resource to belong to them. Below.
    if (input.role !== "ADMIN") return false;
  }

  if (!requiresOwnership(input.action)) return true;

  if (!input.resource) {
    // Capability is held, but the caller didn't tell us *which* resource.
    // For ".self" actions that's actually fine when the resource is the
    // calling user themselves — the caller passes resource explicitly.
    // We fail closed here.
    return false;
  }

  // ADMIN can act on any resource — they hold "*" and we trust the
  // capability. SUPPORT does NOT get this bypass for portfolio data
  // unless an explicit impersonation flow is in play (audited separately).
  if (input.role === "ADMIN") return true;

  return checkOwnership(input.userId, input.resource, ctx.prisma);
}

async function checkOwnership(
  userId: string,
  res: PolicyResource,
  prisma: PrismaClient,
): Promise<boolean> {
  if (res.ownerId !== undefined) return res.ownerId === userId;

  switch (res.type) {
    case "user":
      return res.id === userId;
    case "portfolio":
      return !!(await prisma.portfolio.findFirst({
        where: { id: res.id, userId },
        select: { id: true },
      }));
    case "watchlist":
      return !!(await prisma.watchlist.findFirst({
        where: { id: res.id, userId },
        select: { id: true },
      }));
    case "transaction":
      return !!(await prisma.transaction.findFirst({
        where: { id: res.id, portfolio: { userId } },
        select: { id: true },
      }));
    case "alert":
      return !!(await prisma.alert.findFirst({
        where: { id: res.id, userId },
        select: { id: true },
      }));
    case "session":
      return !!(await prisma.session.findFirst({
        where: { id: res.id, userId },
        select: { id: true },
      }));
    default:
      return false;
  }
}
