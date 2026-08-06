import type { Metadata } from "next";
import { Figtree, Fraunces, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

// Atelier type pairing. Figtree carries everything you read and operate;
// Fraunces appears only on page titles and the wordmark, where a voice is
// worth more than neutrality. Both self-host through next/font, so the strict
// CSP in middleware.ts never sees a font CDN.
const figtree = Figtree({
  variable: "--font-sans-ui",
  subsets: ["latin"],
  display: "swap",
});

// opsz 96 is Fraunces' display cut: higher contrast, tighter joins. Asking for
// the soft/wonk axes here would ship weight we never use.
const fraunces = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  display: "swap",
  axes: ["opsz"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "TaskDrop",
  description: "Report and track feedback with your team, no account required.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    // The font variables stay on <body>: next-themes owns <html>'s className
    // (it rewrites it to "light"/"dark"), so anything set there is discarded.
    // globals.css therefore applies `font-sans` to body, not html — see the
    // note there.
    <html lang="en" suppressHydrationWarning>
      <body className={`${figtree.variable} ${fraunces.variable} ${geistMono.variable} antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem nonce={nonce}>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
