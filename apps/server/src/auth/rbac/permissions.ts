import type { UserRole } from "@prisma/client";

// Permission keys are stable strings. Adding a permission means:
//   1. Add to this union
//   2. Add it to the role(s) that own it in RolePermissions below
//   3. (Optional) Add ownership semantics in policy.ts
//
// We deliberately keep the list narrow — broad permissions are how
// authorization decays. ".self" suffix → resource-ownership required.
// ".any" suffix → admin/support paths only.
export type Action =
  // Self-service
  | "user.read.self"
  | "user.update.self"
  | "user.delete.self"
  | "audit.read.self"
  | "session.read.self"
  | "session.revoke.self"
  | "portfolio.read"
  | "portfolio.write"
  | "portfolio.delete"
  | "watchlist.read"
  | "watchlist.write"
  | "transaction.read"
  | "transaction.write"
  | "transaction.delete"
  | "alert.read"
  | "alert.write"
  // Cross-user (privileged)
  | "user.read.any"
  | "user.update.any"
  | "user.role.assign"
  | "audit.read.any"
  | "session.read.any"
  | "session.revoke.any"
  | "support.impersonate"
  | "analytics.export";

// Sentinel that grants every action. ADMIN gets it. Avoid the temptation
// to give it to anyone else — every additional role with "*" makes the
// audit story muddier.
const ALL = "*" as const;
type RolePerms = ReadonlyArray<Action | typeof ALL>;

export const RolePermissions: Record<UserRole, RolePerms> = {
  USER: [
    "user.read.self",
    "user.update.self",
    "user.delete.self",
    "audit.read.self",
    "session.read.self",
    "session.revoke.self",
    "portfolio.read",
    "portfolio.write",
    "portfolio.delete",
    "watchlist.read",
    "watchlist.write",
    "transaction.read",
    "transaction.write",
    "transaction.delete",
    "alert.read",
    "alert.write",
  ],
  SUPPORT: [
    "user.read.any",
    "session.read.any",
    "session.revoke.any",
    "audit.read.any",
    "support.impersonate",
  ],
  ANALYTICS: [
    "user.read.any",
    "analytics.export",
  ],
  ADMIN: [ALL],
} as const;

export function roleHas(role: UserRole, action: Action): boolean {
  const perms = RolePermissions[role];
  for (const p of perms) {
    if (p === ALL) return true;
    if (p === action) return true;
  }
  return false;
}

// Some actions are inherently resource-scoped even without a ".self"
// suffix — listed here so the policy engine knows to require an
// ownership check.
const OWNERSHIP_REQUIRED: ReadonlySet<Action> = new Set<Action>([
  "portfolio.read",
  "portfolio.write",
  "portfolio.delete",
  "watchlist.read",
  "watchlist.write",
  "transaction.read",
  "transaction.write",
  "transaction.delete",
  "alert.read",
  "alert.write",
]);

export function requiresOwnership(action: Action): boolean {
  if (action.endsWith(".self")) return true;
  return OWNERSHIP_REQUIRED.has(action);
}
