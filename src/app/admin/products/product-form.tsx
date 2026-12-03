import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { saveProduct } from "../actions";
import { toCedis } from "@/lib/money";
import type { Category, Collection, Product } from "@/lib/types";

const Field = ({ label, children, hint, className }: { label: string; children: React.ReactNode; hint?: string; className?: string }) => (
  <div className={className}><label className="label">{label}</label>{children}{hint && <p className="mt-1 text-xs text-muted">{hint}</p>}</div>
);

export function ProductForm({ product, categories, collections }: { product?: Product; categories: Category[]; collections: Collection[] }) {
  return (
    <ActionForm action={saveProduct} className="space-y-6">
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Product name" className="sm:col-span-2"><input name="name" required defaultValue={product?.name} className="input" /></Field>
        <Field label="Description" className="sm:col-span-2"><textarea name="description" rows={4} defaultValue={product?.description ?? ""} className="input" /></Field>
        <Field label="Category">
          <select name="category_id" defaultValue={product?.category_id ?? ""} className="input"><option value="">—</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </Field>
        <Field label="Collection">
          <select name="collection_id" defaultValue={product?.collection_id ?? ""} className="input"><option value="">—</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </Field>
        <Field label="Price (GH₵)" hint="Default for all variants; a variant can override it."><input name="price" required inputMode="decimal" defaultValue={product ? toCedis(product.price_pesewas) : ""} className="input" /></Field>
        <Field label="Compare-at price (GH₵)" hint="Optional — shows a 'Sale' strike-through."><input name="compare_at" inputMode="decimal" defaultValue={product?.compare_at_pesewas ? toCedis(product.compare_at_pesewas) : ""} className="input" /></Field>
        <Field label="Status">
          <select name="status" defaultValue={product?.status ?? "draft"} className="input">
            <option value="draft">Draft — hidden</option><option value="active">Active — visible in shop</option><option value="archived">Archived</option>
          </select>
        </Field>
        <Field label="Stock type">
          <select name="stock_class" defaultValue={product?.stock_class ?? "ready_to_wear"} className="input">
            <option value="ready_to_wear">Ready-to-wear (INKOT Shop)</option><option value="blank">Blank garment (for INKOT Create printing)</option>
          </select>
        </Field>
        <Field label="Web address (slug)" hint="Leave blank to generate from the name."><input name="slug" defaultValue={product?.slug} className="input font-mono" /></Field>
        <Field label="Tags" hint="Comma separated"><input name="tags" defaultValue={product?.tags?.join(", ")} className="input" /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="is_featured" defaultChecked={product?.is_featured} /> Feature on the home page</label>
      </div>

      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <p className="text-sm font-semibold sm:col-span-2">Transparency details <span className="font-normal text-muted">— shown on the product page so customers know exactly what they&apos;re buying</span></p>
        <Field label="Fabric"><input name="fabric" placeholder="100% cotton, 220gsm" defaultValue={product?.fabric ?? ""} className="input" /></Field>
        <Field label="Fit"><input name="fit_notes" placeholder="Relaxed fit. Size down for regular." defaultValue={product?.fit_notes ?? ""} className="input" /></Field>
        <Field label="Stretch"><select name="stretch" defaultValue={product?.stretch ?? ""} className="input"><option value="">—</option>{["None", "Slight", "Medium", "High"].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Thickness"><select name="thickness" defaultValue={product?.thickness ?? ""} className="input"><option value="">—</option>{["Light", "Medium", "Heavy"].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Transparency"><select name="transparency" defaultValue={product?.transparency ?? ""} className="input"><option value="">—</option>{["Opaque", "Slightly sheer", "Sheer"].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Care"><input name="care" placeholder="Machine wash cold, inside out" defaultValue={product?.care ?? ""} className="input" /></Field>
        <Field label="Model info" className="sm:col-span-2"><input name="model_info" placeholder="Model is 1.83m, 78kg and wears size L" defaultValue={product?.model_info ?? ""} className="input" /></Field>
      </div>
      <SubmitButton variant="accent">{product ? "Save product" : "Create product"}</SubmitButton>
    </ActionForm>
  );
}
