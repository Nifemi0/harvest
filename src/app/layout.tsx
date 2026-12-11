import type { Metadata, Viewport } from "next";
import { EB_Garamond, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const serif = EB_Garamond({
  variable: "--font-eb-garamond",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

const mono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Harvest: prune your losing bags before Dec 31",
  description:
    "Year-end gains check for Solana traders. Every swap priced by CoinGecko down to the smallest memecoin, the losing bags worth selling before Dec 31, and a CSV for your tax app.",
};

export const viewport: Viewport = {
  themeColor: "#f3f3ef",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${serif.variable} ${mono.variable} antialiased`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
