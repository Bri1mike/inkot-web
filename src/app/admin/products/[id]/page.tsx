import { notFound } from "next/navigation";
import { env } from "@/lib/env";
import { loadEditor } from "../editor/load";
import { ProductEditor } from "../editor/product-editor";

export const metadata = { title: "Edit product" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadEditor(id);
  if (!data) notFound();
  return <ProductEditor key={JSON.stringify(data.initial)} {...data} siteUrl={env.siteUrl} />;
}
