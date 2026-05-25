"use client";

import { ApolloClient, HttpLink, InMemoryCache, split } from "@apollo/client";
import { GraphQLWsLink } from "@apollo/client/link/subscriptions";
import { getMainDefinition } from "@apollo/client/utilities";
import { createClient } from "graphql-ws";

const HTTP_ENDPOINT =
  process.env.NEXT_PUBLIC_GRAPHQL_HTTP ?? "http://localhost:4000/graphql";
const WS_ENDPOINT =
  process.env.NEXT_PUBLIC_GRAPHQL_WS ?? "ws://localhost:4000/graphql";

const httpLink = new HttpLink({ uri: HTTP_ENDPOINT, credentials: "include" });

const wsLink =
  typeof window !== "undefined"
    ? new GraphQLWsLink(
        createClient({
          url: WS_ENDPOINT,
          retryAttempts: 10,
          shouldRetry: () => true,
        }),
      )
    : null;

const splitLink =
  typeof window !== "undefined" && wsLink
    ? split(
        ({ query }) => {
          const def = getMainDefinition(query);
          return (
            def.kind === "OperationDefinition" &&
            def.operation === "subscription"
          );
        },
        wsLink,
        httpLink,
      )
    : httpLink;

export const apolloClient = new ApolloClient({
  link: splitLink,
  cache: new InMemoryCache({
    typePolicies: {
      Quote: {
        keyFields: ["symbol"],
      },
      Stock: {
        keyFields: ["symbol"],
      },
      Holding: {
        keyFields: ["symbol"],
      },
    },
  }),
  defaultOptions: {
    watchQuery: { fetchPolicy: "cache-and-network", nextFetchPolicy: "cache-first" },
  },
});
