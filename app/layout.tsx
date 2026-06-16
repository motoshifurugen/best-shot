import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Best Shot",
  description: "写真トーナメントで「最高の一枚」を決めるアプリ",
  // A minimal PWA manifest so the app can be added to a phone home screen.
  // NOTE: /manifest.json is already taken by the image manifest, so the PWA
  // manifest lives at /app.webmanifest instead.
  manifest: "/app.webmanifest",
  // Makes the app feel native when launched from the iOS home screen.
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Best Shot",
  },
};

// `viewportFit: "cover"` lets us paint behind the notch/home indicator and then
// reclaim that space with env(safe-area-inset-*) on sticky bars. We deliberately
// do NOT disable user zoom (pinch-zoom stays on for accessibility).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0c0d10",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
