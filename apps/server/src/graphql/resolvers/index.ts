import { DateTimeResolver } from "graphql-scalars";
import type { GraphQLContext } from "../context.js";
import { marketResolvers } from "./market.js";
import { portfolioResolvers } from "./portfolio.js";
import { watchlistResolvers } from "./watchlist.js";
import { authResolvers } from "../../auth/graphql/auth.resolvers.js";

// Resolver merging order matters: auth.me OVERRIDES the legacy me
// resolver so unauthenticated reads return null instead of throwing.
export const resolvers = {
  DateTime: DateTimeResolver,

  Query: {
    ...portfolioResolvers.Query,
    ...marketResolvers.Query,
    ...watchlistResolvers.Query,
    ...authResolvers.Query,
  },

  Mutation: {
    ...portfolioResolvers.Mutation,
    ...watchlistResolvers.Mutation,
    ...authResolvers.Mutation,
  },

  Subscription: {
    ...marketResolvers.Subscription,
  },

  Stock: marketResolvers.Stock,
  User: authResolvers.User,
};
