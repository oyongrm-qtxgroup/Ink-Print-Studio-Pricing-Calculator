import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ink Print Studio Pricing Calculator",
    short_name: "Ink Print",
    description: "Profit per product after materials, time and overhead.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F3F5F7",
    theme_color: "#FFFFFF",
    icons: [
      { src: "/icons/badge-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/badge-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/badge-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
