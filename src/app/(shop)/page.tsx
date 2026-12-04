import { SectionRenderer } from "@/components/sections/section-renderer";
import { RememberDept } from "@/components/department-switch";
import { DEFAULT_HOME_SECTIONS, getSitePage } from "@/lib/site";

export const revalidate = 60;

export default async function HomePage() {
  const home = await getSitePage("home");
  return <><RememberDept dept={null} /><SectionRenderer sections={home?.sections ?? DEFAULT_HOME_SECTIONS} /></>;
}
