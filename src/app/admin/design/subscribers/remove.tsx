"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { removeSubscriber } from "../actions";

export function RemoveSubscriber({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} aria-label="Remove" onClick={() => { if (confirm("Remove this subscriber?")) start(async () => { await removeSubscriber(id); router.refresh(); }); }}
      className="p-1.5 text-muted hover:text-flame"><Trash2 className="size-4" /></button>
  );
}
