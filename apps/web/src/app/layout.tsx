import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ApolloProviders } from "@/lib/apollo/provider";
import { ThemeSync, themeBootstrapScript } from "@/components/ThemeScript";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import "@/styles/globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-ui",
  display: "swap",
});
const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-data",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Portfolio",
  description: "Real-time stock portfolio tracking",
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
      <body className={`${inter.variable} ${jetbrains.variable}`}>
        <ThemeSync />
        <ApolloProviders>
          <div className="flex h-screen overflow-hidden">
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
              <TopBar />
              <main className="flex-1 overflow-y-auto bg-bg-subtle/40">
                {children}
              </main>
            </div>
          </div>
        </ApolloProviders>
      </body>
    </html>
  );
}
