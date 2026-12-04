import type { Metadata, Viewport } from "next";
import "./globals.css";
import { env } from "@/lib/env";
import { getTheme, themeCss } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const theme = await getTheme();
  return {
    metadataBase: new URL(env.siteUrl),
    title: { default: theme.seo.title, template: `%s · ${theme.brand.name}` },
    description: theme.seo.description,
    icons: { ...(theme.brand.faviconUrl ? { icon: theme.brand.faviconUrl } : {}), apple: "/brand/apple-icon.png" },
    openGraph: { type: "website", siteName: theme.brand.name, locale: "en_GH" },
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = await getTheme();
  return (
    <html lang="en-GH">
      <head>
        <style id="inkot-theme" dangerouslySetInnerHTML={{ __html: themeCss(theme) }} />
        <meta name="theme-color" content={theme.colors.primary} />
      </head>
      <body>{children}</body>
    </html>
  );
}
