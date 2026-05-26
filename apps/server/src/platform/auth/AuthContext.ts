// Authentication and authorization context.
// Evaluates permissions on a per-request basis with caching.

export interface AuthContext {
  userId: string;
  email?: string;
  roles: string[];

  assert(action: string, resourceId?: string): Promise<void>;
  can(action: string, resourceId?: string): Promise<boolean>;
}

export class AuthContextImpl implements AuthContext {
  constructor(
    readonly userId: string,
    readonly email: string | undefined,
    readonly roles: string[],
  ) {}

  async assert(action: string, _resourceId?: string): Promise<void> {
    // Stub: in production, evaluate RBAC + resource-based policies
    // Check JWT scopes, verify resource ownership, etc.
    if (!this.userId) {
      throw new Error("Unauthorized");
    }
    // For now, all authenticated users can perform any action
  }

  async can(action: string, _resourceId?: string): Promise<boolean> {
    // Stub: in production, evaluate RBAC + resource-based policies
    return !!this.userId;
  }
}

export type AuthContextFactory = () => AuthContext | Promise<AuthContext>;
