import type { GraphQLContext } from "../../graphql/context.js";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";

// Resolvers for the auth-specific GraphQL surface. Field-level guards
// like @requireAuth are applied by the directive transformer, so these
// resolvers can assume an authenticated principal when reached. They
// still re-check ownership for parameterized fields (revokeSession).

export const authResolvers = {
  Query: {
    // Overrides the existing me resolver from resolvers/index.ts: this
    // one returns null when anonymous, rather than throwing, so the SPA
    // can use the field as a login-state probe.
    me: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      if (!ctx.auth.isAuthenticated) return null;
      return ctx.prisma.user.findUnique({ where: { id: ctx.auth.userId } });
    },

    mySessions: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      const rows = await ctx.services.sessions.listActive(ctx.auth.userId);
      return rows.map((row) => ({
        id: row.id,
        deviceName: row.deviceName,
        ipAddress: row.ipAddress,
        geoCity: row.geoCity,
        geoCountry: row.geoCountry,
        current: row.id === ctx.auth.sessionId,
        createdAt: row.createdAt,
        lastUsedAt: row.lastUsedAt,
        expiresAt: row.expiresAt,
        isOAuth: row.isOAuth,
        oauthProvider: row.oauthProvider,
      }));
    },
  },

  Mutation: {
    revokeSession: async (
      _: unknown,
      args: { sessionId: string },
      ctx: GraphQLContext,
    ) => {
      await ctx.auth.assert("session.revoke.self", { type: "session", id: args.sessionId });
      await ctx.services.sessions.revoke(args.sessionId, "user_revoked");
      return true;
    },

    revokeAllOtherSessions: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      if (!ctx.auth.sessionId) {
        throw new AppError(ErrorCode.UNAUTHORIZED, "No active session", 401);
      }
      return ctx.services.sessions.revokeAllExcept(
        ctx.auth.userId,
        ctx.auth.sessionId,
        "user_logout_all",
      );
    },
  },

  // User type field resolvers — bridge Prisma's Date-or-null
  // `emailVerified` into the GraphQL Boolean! the SPA expects, and
  // surface the role enum as-is.
  User: {
    emailVerified: (parent: { emailVerified: Date | null }) => parent.emailVerified != null,
    role: (parent: { role: string }) => parent.role,
    imageUrl: (parent: { imageUrl: string | null }) => parent.imageUrl,
  },
};
