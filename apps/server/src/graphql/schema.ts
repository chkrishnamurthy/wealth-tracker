import { makeExecutableSchema } from "@graphql-tools/schema";
import { typeDefs } from "@portfolio/shared/schema";
import { resolvers } from "./resolvers/index.js";

export const schema = makeExecutableSchema({
  typeDefs,
  resolvers,
});
