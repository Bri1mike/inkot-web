/** All prices are stored in pesewas (GH₵1 = 100 pesewas). */
export function formatGHS(pesewas: number | null | undefined, opts: { decimals?: boolean } = {}): string {
  const value = (pesewas ?? 0) / 100;
  const decimals = opts.decimals ?? !Number.isInteger(value);
  return "GH₵" + value.toLocaleString("en-GH", {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  });
}

/** "120.50" → 12050. Returns null for invalid input. */
export function parseGHS(input: FormDataEntryValue | string | null | undefined): number | null {
  if (input == null) return null;
  const clean = String(input).replace(/[^0-9.]/g, "");
  if (!clean) return null;
  const n = Math.round(parseFloat(clean) * 100);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export const toCedis = (pesewas: number | null | undefined) => ((pesewas ?? 0) / 100).toFixed(2);
