import { Suspense } from "react";
import { ShopChrome } from "@/components/shop-chrome";
import { PromoCapture } from "@/components/promo-capture";
import { getTheme } from "@/lib/site";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const theme = await getTheme();
  return <ShopChrome theme={theme}><Suspense fallback={null}><PromoCapture /></Suspense>{children}</ShopChrome>;
}
