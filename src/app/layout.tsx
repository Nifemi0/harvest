import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const display = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz"],
});

const sans = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Harvest: prune your losing bags before Dec 31",
  description:
    "Year-end gains check for Solana traders. Every swap priced by CoinGecko down to the smallest memecoin, the losing bags worth selling before Dec 31, and a CSV for your tax app.",
};

export const viewport: Viewport = {
  themeColor: "#0e1410",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} antialiased`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
