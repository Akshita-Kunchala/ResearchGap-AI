import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ResearchGap AI — Neural Research System",
  description: "A cyberpunk research intelligence lab for private literature analysis, evidence retrieval, and persistent research-gap history.",
  applicationName: "ResearchGap AI",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#070914", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
