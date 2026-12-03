import { ShopChrome } from "@/components/shop-chrome";
import { getTheme } from "@/lib/site";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const theme = await getTheme();
  return <ShopChrome theme={theme}>{children}</ShopChrome>;
}
