import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "منظومة الشؤون القانونية",
    short_name: "الشؤون القانونية",
    description: "نظام إدارة الشؤون القانونية",
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f6f8",
    theme_color: "#1d5b8f",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
