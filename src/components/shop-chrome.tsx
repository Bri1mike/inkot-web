import { CartProvider } from "./cart-provider";
import { CartDrawer } from "./cart-drawer";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { SiteTextProvider } from "./site-text";
import { WhatsAppButton } from "./whatsapp-button";
import { WishlistProvider } from "./wishlist";
import type { Theme } from "@/lib/site-types";
import { getCategoryAvailability } from "@/lib/catalog";
import { visibleMenus } from "@/lib/menus";

/** Header, footer, bag and editable text around every storefront page. */
export async function ShopChrome({ theme, children, hideHeader = false, hideFooter = false }: {
  theme: Theme; children: React.ReactNode; hideHeader?: boolean; hideFooter?: boolean;
}) {
  const menus = visibleMenus(theme, theme.menus.hideEmpty ? await getCategoryAvailability() : null);
  return (
    <SiteTextProvider text={theme.text}>
      <CartProvider><WishlistProvider>
        <div className="storefront flex min-h-screen flex-col">
        {!hideHeader && <SiteHeader nav={theme.nav} menus={menus} brand={theme.brand} announcement={theme.announcement} />}
        <main className="min-h-[60vh] flex-1">{children}</main>
        {!hideFooter && <SiteFooter theme={theme} />}
        </div>
        <CartDrawer />
        {theme.contact?.whatsapp && <WhatsAppButton number={theme.contact.whatsapp} brand={theme.brand.name} />}
      </WishlistProvider></CartProvider>
    </SiteTextProvider>
  );
}
