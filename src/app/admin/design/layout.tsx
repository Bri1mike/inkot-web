import { requireStaff } from "@/lib/admin";
import { DesignTabs } from "./design-tabs";

export default async function DesignLayout({ children }: { children: React.ReactNode }) {
  await requireStaff({ perm: "design" });
  return <><DesignTabs />{children}</>;
}
