import { redirect } from "next/navigation";

export default async function OrderLabelRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/print/orders?ids=${id}`);
}
