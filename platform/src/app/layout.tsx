import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { dirOf } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "منظومة الشؤون القانونية", template: "%s · الشؤون القانونية" },
  description: "نظام إدارة الشؤون القانونية",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "الشؤون القانونية", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0f141b" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const locale = store.get("locale")?.value === "en" ? "en" : "ar";
  const theme = store.get("theme")?.value;
  return (
    <html lang={locale} dir={dirOf(locale)} data-theme={theme === "dark" || theme === "light" ? theme : undefined} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
