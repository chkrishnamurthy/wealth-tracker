import type { GraphQLSchema } from "graphql";
import { mapSchema, getDirective, MapperKind } from "@graphql-tools/utils";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";
import type { GraphQLContext } from "../../graphql/context.js";
import type { Action } from "../rbac/permissions.js";

// Walks every field in the schema. For each one, if it carries any of
// our auth directives, wrap the resolver in a guard that runs the check
// before the actual resolver. Order: auth → email-verified → role →
// permission, fail-fast.
//
// We cast the schema to `any` on graphql-tools calls to sidestep a
// duplicate-`graphql` install (`/Users/krishna/node_modules/graphql`)
// whose type identities don't match the workspace copy. Runtime is
// fine — only TS sees two copies.
export function applyAuthDirectives(schema: GraphQLSchema): GraphQLSchema {
  const s = schema as unknown as Parameters<typeof mapSchema>[0];
  return mapSchema(s, {
    [MapperKind.OBJECT_FIELD]: (fieldConfig) => {
      const reqAuth = getDirective(s, fieldConfig, "requireAuth")?.[0];
      const reqEmv = getDirective(s, fieldConfig, "requireEmailVerified")?.[0];
      const reqRole = getDirective(s, fieldConfig, "requireRole")?.[0] as
        | { roles: string[] }
        | undefined;
      const reqPerm = getDirective(s, fieldConfig, "requirePermission")?.[0] as
        | { action: string }
        | undefined;

      if (!reqAuth && !reqEmv && !reqRole && !reqPerm) return fieldConfig;

      const original = fieldConfig.resolve;
      fieldConfig.resolve = async (source, args, ctx: GraphQLContext, info) => {
        if (!ctx.auth?.isAuthenticated) {
          throw new AppError(ErrorCode.UNAUTHORIZED, "Authentication required", 401);
        }
        if (reqEmv && !ctx.auth.emailVerified) {
          throw new AppError(ErrorCode.FORBIDDEN, "Email verification required", 403);
        }
        if (reqRole && !reqRole.roles.includes(ctx.auth.role)) {
          throw new AppError(ErrorCode.FORBIDDEN, "Insufficient role", 403, {
            required: reqRole.roles,
            got: ctx.auth.role,
          });
        }
        if (reqPerm) {
          await ctx.auth.assert(reqPerm.action as Action);
        }
        // If no original resolver exists, GraphQL's default field resolver
        // takes over — we just need to return what it would have.
        if (original) return original(source, args, ctx, info);
        return (source as Record<string, unknown> | null)?.[info.fieldName];
      };
      return fieldConfig;
    },
  }) as unknown as GraphQLSchema;
}
