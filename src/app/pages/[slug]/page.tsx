import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageView } from "@/components/sections/page-view";
import { getSitePage, getTheme } from "@/lib/site";

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const res = await getSitePage(slug);
  if (!res) return {};
  return { title: res.page.seo_title || res.page.title, description: res.page.seo_description || undefined };
}

export default async function DesignedPage({ params }: Props) {
  const { slug } = await params;
  if (slug === "home") notFound();
  const [res, theme] = await Promise.all([getSitePage(slug), getTheme()]);
  if (!res) notFound();
  if (res.page.kind === "department") redirect(`/${res.page.slug}`);
  return <PageView theme={theme} page={res.page} sections={res.sections} />;
}
