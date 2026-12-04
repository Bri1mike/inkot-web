import type { Metadata } from "next";
import { DepartmentPage } from "@/components/sections/department-page";
import { getSitePage } from "@/lib/site";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const res = await getSitePage("women");
  return { title: res?.page.seo_title || "Women", description: res?.page.seo_description || "KOTARE women's clothing — see every piece on video, pay with MoMo, delivered across Ghana." };
}

export default function WomenPage() {
  return <DepartmentPage dept="women" />;
}
