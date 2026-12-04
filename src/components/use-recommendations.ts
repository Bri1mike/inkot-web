"use client";
import { readDept } from "./department-switch";
import { useEffect, useState } from "react";
import type { UpsellItem } from "@/lib/upsell";

export function useRecommendations(productIds: string[], enabled = true) {
  const [data, setData] = useState<{ items: UpsellItem[]; freeDeliveryThreshold: number | null }>({ items: [], freeDeliveryThreshold: null });
  const key = [...new Set(productIds)].sort().join(",");
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch(`/api/recommendations?products=${key}&limit=4${readDept() ? `&dept=${readDept()}` : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && !cancelled) setData(d); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [key, enabled]);
  return data;
}
