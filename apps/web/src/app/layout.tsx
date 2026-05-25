import type { Metadata } from "next";
import { ApolloProviders } from "@/lib/apollo/provider";
import { ThemeSync, themeBootstrapScript } from "@/components/ThemeScript";
import { Header } from "@/components/layout/Header";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Google Finance",
  description: "Stocks, ETFs, mutual funds, and more",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
      </head>
      <body className="min-h-screen bg-bg-base text-fg-primary antialiased">
        <ThemeSync />
        <ApolloProviders>
          <div className="flex min-h-screen flex-col">
            <Header />
            <main className="flex-1">{children}</main>
          </div>
        </ApolloProviders>
      </body>
    </html>
  );
}
