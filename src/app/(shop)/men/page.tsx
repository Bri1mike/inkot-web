import type { Metadata } from "next";
import { DepartmentPage } from "@/components/sections/department-page";
import { getSitePage } from "@/lib/site";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const res = await getSitePage("men");
  return { title: res?.page.seo_title || "Men", description: res?.page.seo_description || "KOTARE men's clothing — see every piece on video, pay with MoMo, delivered across Ghana." };
}

export default function MenPage() {
  return <DepartmentPage dept="men" />;
}
