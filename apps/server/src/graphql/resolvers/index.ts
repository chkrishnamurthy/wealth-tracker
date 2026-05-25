import { DateTimeResolver } from "graphql-scalars";
import type { GraphQLContext } from "../context.js";
import { marketResolvers } from "./market.js";
import { portfolioResolvers } from "./portfolio.js";
import { watchlistResolvers } from "./watchlist.js";

export const resolvers = {
  DateTime: DateTimeResolver,

  Query: {
    me: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      const user = await ctx.prisma.user.findUnique({
        where: { id: ctx.userId },
      });
      return user;
    },
    ...portfolioResolvers.Query,
    ...marketResolvers.Query,
    ...watchlistResolvers.Query,
  },

  Mutation: {
    ...portfolioResolvers.Mutation,
    ...watchlistResolvers.Mutation,
  },

  Subscription: {
    ...marketResolvers.Subscription,
  },

  Stock: marketResolvers.Stock,
};
