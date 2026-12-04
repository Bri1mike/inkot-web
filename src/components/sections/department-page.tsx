import { SectionRenderer } from "./section-renderer";
import { RememberDept } from "@/components/department-switch";
import { getSitePage } from "@/lib/site";
import { DEPT_LABEL, type Dept } from "@/lib/department";
import defaults from "@/lib/site-defaults.json";
import type { Section } from "@/lib/site-types";

/** /women and /men: the department's own landing page, built in the page builder. */
export async function DepartmentPage({ dept }: { dept: Dept }) {
  const res = await getSitePage(dept);
  const fallback: Section[] = [
    { id: `${dept}-hero`, type: "hero", enabled: true, settings: { eyebrow: DEPT_LABEL[dept], heading: `Shop *${DEPT_LABEL[dept].toLowerCase()}.*`, subheading: "", primaryLabel: "Shop now", primaryHref: "/shop", media: "none", height: "small", align: "left", background: "primary" } },
    ...(defaults.homeSections as Section[]).filter((s) => s.type === "product_grid" || s.type === "collections"),
  ];
  return <><RememberDept dept={dept} /><SectionRenderer sections={res?.sections ?? fallback} dept={dept} /></>;
}
