import { makeExecutableSchema } from "@graphql-tools/schema";
import { typeDefs } from "@portfolio/shared/schema";
import { resolvers } from "./resolvers/index.js";
import { authTypeDefs } from "../auth/graphql/auth.schema.js";
import { applyAuthDirectives } from "../auth/graphql/directives.js";

// Base schema = shared typedefs + auth extensions, with directives
// applied as a post-processing transform.
const baseSchema = makeExecutableSchema({
  typeDefs: [typeDefs, authTypeDefs],
  resolvers,
});

export const schema = applyAuthDirectives(baseSchema);
