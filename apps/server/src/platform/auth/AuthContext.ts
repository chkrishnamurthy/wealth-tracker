// Authentication and authorization context attached to every request.
// Evaluates RBAC + resource-ownership through a single chokepoint, with
// per-request memoization so the same (action, resource) pair only hits
// the policy engine (and possibly the DB) once.

import type { PrismaClient, UserRole } from "@prisma/client";
import { AppError, ErrorCode } from "../errors/AppError.js";
import { evaluate, type PolicyResource } from "../../auth/rbac/policy.js";
import type { Action } from "../../auth/rbac/permissions.js";

export interface AuthContext {
  readonly userId: string;
  readonly email: string | undefined;
  readonly role: UserRole;
  readonly roles: UserRole[];                  // legacy alias
  readonly sessionId: string | null;
  readonly emailVerified: boolean;
  readonly mfaVerified: boolean;
  readonly isAuthenticated: boolean;

  can(action: Action, resource?: PolicyResource): Promise<boolean>;
  assert(action: Action, resource?: PolicyResource): Promise<void>;
}

// Concrete auth context for an authenticated principal.
export class AuthContextImpl implements AuthContext {
  private readonly memo = new Map<string, boolean>();
  readonly isAuthenticated = true;

  constructor(
    readonly userId: string,
    readonly email: string | undefined,
    readonly role: UserRole,
    readonly sessionId: string,
    readonly emailVerified: boolean,
    readonly mfaVerified: boolean,
    private readonly prisma: PrismaClient,
  ) {}

  get roles(): UserRole[] {
    return [this.role];
  }

  async can(action: Action, resource?: PolicyResource): Promise<boolean> {
    if (!this.userId) return false;
    const key = `${action}::${resource?.type ?? "_"}::${resource?.id ?? "_"}`;
    const cached = this.memo.get(key);
    if (cached !== undefined) return cached;
    const ok = await evaluate(
      { userId: this.userId, role: this.role, action, resource },
      { prisma: this.prisma },
    );
    this.memo.set(key, ok);
    return ok;
  }

  async assert(action: Action, resource?: PolicyResource): Promise<void> {
    if (!(await this.can(action, resource))) {
      throw new AppError(ErrorCode.FORBIDDEN, `Forbidden: ${action}`, 403, {
        action,
        resourceType: resource?.type,
        resourceId: resource?.id,
      });
    }
  }
}

// Anonymous principal — used for unauthenticated GraphQL requests.
// Every capability check is a flat "no"; assert always throws.
export const AnonymousAuth: AuthContext = {
  userId: "",
  email: undefined,
  role: "USER" as UserRole,
  roles: [],
  sessionId: null,
  emailVerified: false,
  mfaVerified: false,
  isAuthenticated: false,
  async can() {
    return false;
  },
  async assert() {
    throw new AppError(ErrorCode.UNAUTHORIZED, "Authentication required", 401);
  },
};

export type AuthContextFactory = () => AuthContext | Promise<AuthContext>;
