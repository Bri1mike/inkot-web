import type { Metadata } from "next";
import { DEFAULT_THEME, getTheme } from "@/lib/site";
import { ThemeEditor } from "./theme-editor";

export const metadata: Metadata = { title: "Website design" };
export const dynamic = "force-dynamic";

export default async function DesignThemePage() {
  const theme = await getTheme();
  return <ThemeEditor initial={theme} defaults={DEFAULT_THEME} />;
}
