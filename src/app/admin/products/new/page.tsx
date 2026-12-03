import { env } from "@/lib/env";
import { loadEditor } from "../editor/load";
import { ProductEditor } from "../editor/product-editor";

export const metadata = { title: "Add product" };

export default async function NewProduct() {
  const data = (await loadEditor(null))!;
  return <ProductEditor {...data} siteUrl={env.siteUrl} />;
}
