import { ShopChrome } from "@/components/shop-chrome";
import { SectionRenderer } from "./section-renderer";
import type { Section, SitePage, Theme } from "@/lib/site-types";

/** A designer-built page with (or, for landing pages, optionally without) the shop header/footer. */
export function PageView({ theme, page, sections, banner }: { theme: Theme; page: SitePage; sections: Section[]; banner?: React.ReactNode }) {
  return (
    <ShopChrome theme={theme} hideHeader={page.hide_header} hideFooter={page.hide_footer}>
      {banner}
      {sections.length ? <SectionRenderer sections={sections} />
        : <div className="container-x py-24 text-center text-muted">This page has no sections yet.</div>}
    </ShopChrome>
  );
}
