import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Prise de rendez-vous",
  description: "Réservez votre consultation en ligne et recevez une confirmation par SMS.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0e6b5c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Bricolage+Grotesque:opsz,wght@12..96,600..800&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
