"use client";

import { ApolloProvider } from "@apollo/client";
import { apolloClient } from "./client";

export function ApolloProviders({ children }: { children: React.ReactNode }) {
  return <ApolloProvider client={apolloClient}>{children}</ApolloProvider>;
}
