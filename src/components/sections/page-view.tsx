import { ShopChrome } from "@/components/shop-chrome";
import { SectionRenderer } from "./section-renderer";
import { EditorBridge } from "./editor-bridge";
import { isDept } from "@/lib/department";
import type { Section, SitePage, Theme } from "@/lib/site-types";

/** A designer-built page with (or, for landing pages, optionally without) the shop header/footer. */
export function PageView({ theme, page, sections, banner, edit = false }: { theme: Theme; page: SitePage; sections: Section[]; banner?: React.ReactNode; edit?: boolean }) {
  return (
    <ShopChrome theme={theme} hideHeader={page.hide_header} hideFooter={page.hide_footer}>
      {banner}
      {sections.length ? <SectionRenderer sections={sections} edit={edit} dept={page.kind === "department" && isDept(page.slug) ? page.slug : null} />
        : <div className="container-x py-24 text-center text-muted">{edit ? "\u00a0" : "This page has no sections yet."}</div>}
      {edit && <EditorBridge slug={page.slug} />}
    </ShopChrome>
  );
}
