import type { Metadata, Viewport } from "next";
import "@fontsource/bricolage-grotesque/600.css";
import "@fontsource/bricolage-grotesque/700.css";
import "@fontsource/bricolage-grotesque/800.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "./globals.css";
import "@/components/scene/scene.css";
import "@/components/scene/alive.css";
import { AppProvider } from "@/components/AppProvider";
import { PartyProvider } from "@/components/Party";
import { ServiceWorker } from "@/components/ServiceWorker";

export const metadata: Metadata = {
  title: "Ink Print Studio",
  description: "See how much each product really earns after materials, time and overhead.",
  applicationName: "Ink Print Studio",
  appleWebApp: { capable: true, title: "Ink Print", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icons/badge-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/badge-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/badge-apple-180.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#161A20" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-PH">
      <body>
        <AppProvider>
          <PartyProvider>{children}</PartyProvider>
        </AppProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
