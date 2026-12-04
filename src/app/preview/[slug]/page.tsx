import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageView } from "@/components/sections/page-view";
import { getSitePage, getTheme } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

/** Draft preview for the design team (used by the page builder's live preview). */
export default async function PreviewPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ embed?: string; edit?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const [res, theme] = await Promise.all([getSitePage(slug, true), getTheme()]);
  if (!res) notFound();
  const banner = sp.embed ? null : (
    <div className="sticky top-0 z-[60] flex items-center justify-center gap-3 bg-flame px-4 py-2 text-xs font-semibold text-white">
      Draft preview — visitors don&apos;t see these changes until you publish.
      <Link href={`/admin/design/pages`} className="underline">Back to designer</Link>
    </div>
  );
  return <PageView theme={theme} page={res.page} sections={res.sections} banner={banner} edit={Boolean(sp.edit)} />;
}
