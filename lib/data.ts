// Reads and writes against Supabase. Row level security limits every query
// to the signed-in user's own rows, so no user_id filters are needed here.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiField, InkRate, Library, Material, Part, Printer, Product, Settings } from "./types";

export const PHOTO_BUCKET = "product-photos";

const n = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export async function loadLibrary(sb: SupabaseClient): Promise<Library> {
  const [settings, materials, printers, inkRates] = await Promise.all([
    sb.from("settings").select("*").maybeSingle(),
    sb.from("materials").select("id,name,category,pack_price,pack_size,paper_size").order("name"),
    sb.from("printers").select("id,name,wear_mode,wear_per_side,printer_price,lifetime_pages").order("name"),
    sb.from("ink_rates").select("id,printer_id,paper_size,color_mode,cost_per_side").order("paper_size"),
  ]);
  const s = check(settings) as Settings | null;
  return {
    settings: s
      ? {
          ...s,
          hour_value: n(s.hour_value),
          monthly_overhead: n(s.monthly_overhead),
          hours_per_month: n(s.hours_per_month),
          target_margin: n(s.target_margin) ?? 0.3,
          delivery_fuel: n(s.delivery_fuel),
        }
      : null,
    materials: (check(materials) as Material[]).map((m) => ({ ...m, pack_price: Number(m.pack_price), pack_size: Number(m.pack_size) })),
    printers: (check(printers) as Printer[]).map((p) => ({
      ...p,
      wear_per_side: n(p.wear_per_side),
      printer_price: n(p.printer_price),
      lifetime_pages: n(p.lifetime_pages),
    })),
    inkRates: (check(inkRates) as InkRate[]).map((r) => ({ ...r, cost_per_side: Number(r.cost_per_side) })),
  };
}

interface PartRow {
  id: string;
  position: number;
  kind: Part["kind"];
  label: string;
  material_id: string | null;
  sheets: number | null;
  spoilage: number | null;
  sides: number | null;
  color_mode: Part["color_mode"];
  quantity: number | null;
  ai_fields: AiField[] | null;
}

interface ProductRow extends Omit<Product, "parts" | "photos"> {
  product_parts: PartRow[];
  product_photos: { path: string; position: number }[];
}

function toProduct(r: ProductRow): Product {
  const { product_parts, product_photos, ...rest } = r;
  return {
    ...rest,
    minutes_per_piece: n(rest.minutes_per_piece),
    selling_price: n(rest.selling_price),
    ai_fields: rest.ai_fields ?? [],
    parts: [...(product_parts ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((p) => ({
        key: p.id,
        kind: p.kind,
        label: p.label,
        material_id: p.material_id,
        sheets: n(p.sheets),
        spoilage: n(p.spoilage) ?? 0,
        sides: p.sides === 1 || p.sides === 2 ? p.sides : null,
        color_mode: p.color_mode,
        quantity: n(p.quantity),
        ai_fields: p.ai_fields ?? [],
      })),
    photos: [...(product_photos ?? [])].sort((a, b) => a.position - b.position).map((p) => p.path),
  };
}

const PRODUCT_SELECT = "*, product_parts(*), product_photos(path, position)";

export async function loadProducts(sb: SupabaseClient): Promise<Product[]> {
  const rows = check(await sb.from("products").select(PRODUCT_SELECT).order("updated_at", { ascending: false }));
  return (rows as unknown as ProductRow[]).map(toProduct);
}

export async function saveProduct(sb: SupabaseClient, p: Product): Promise<void> {
  const payload = {
    id: p.id,
    name: p.name.trim() || "Untitled product",
    product_type: p.product_type,
    size: p.size,
    printer_id: p.printer_id,
    minutes_per_piece: p.minutes_per_piece,
    selling_price: p.selling_price,
    is_template: p.is_template,
    from_template_id: p.from_template_id,
    order_pieces: p.order_pieces,
    delivery: p.delivery,
    ai_fields: p.ai_fields,
    photos: p.photos,
    parts: p.parts.map((x) => ({
      kind: x.kind,
      label: x.label.trim() || (x.kind === "printed" ? "Printed part" : "Item"),
      material_id: x.material_id,
      sheets: x.kind === "printed" ? x.sheets : null,
      spoilage: x.kind === "printed" ? x.spoilage : 0,
      sides: x.kind === "printed" ? x.sides : null,
      color_mode: x.kind === "printed" ? x.color_mode : null,
      quantity: x.kind === "component" ? x.quantity : null,
      ai_fields: x.ai_fields,
    })),
  };
  check(await sb.rpc("save_product", { p: payload }));
}

/** Small updates from the breakdown screen (template flag, order). */
export async function updateProductFields(
  sb: SupabaseClient,
  id: string,
  fields: Partial<Pick<Product, "is_template" | "order_pieces" | "delivery" | "selling_price">>,
): Promise<void> {
  check(await sb.from("products").update(fields).eq("id", id));
}

export async function deleteProduct(sb: SupabaseClient, p: Product): Promise<void> {
  check(await sb.from("products").delete().eq("id", p.id));
  if (p.photos.length) await sb.storage.from(PHOTO_BUCKET).remove(p.photos);
}

export async function saveSettings(sb: SupabaseClient, s: Partial<Settings>): Promise<void> {
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new Error("Not signed in");
  check(await sb.from("settings").upsert({ user_id: u.user.id, ...s }, { onConflict: "user_id" }));
}

export async function saveMaterial(sb: SupabaseClient, m: Omit<Material, "id"> & { id?: string }): Promise<Material> {
  const row = {
    name: m.name.trim(),
    category: m.category,
    pack_price: m.pack_price,
    pack_size: m.pack_size,
    paper_size: m.category === "paper" ? m.paper_size : null,
  };
  const res = m.id
    ? await sb.from("materials").update(row).eq("id", m.id).select().single()
    : await sb.from("materials").insert(row).select().single();
  if (res.error?.code === "23505") throw new Error("You already have a material with that name.");
  return check(res) as Material;
}

export async function deleteMaterial(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("materials").delete().eq("id", id));
}

export async function savePrinter(sb: SupabaseClient, p: Omit<Printer, "id"> & { id?: string }): Promise<Printer> {
  const row = {
    name: p.name.trim(),
    wear_mode: p.wear_mode,
    wear_per_side: p.wear_mode === "direct" ? p.wear_per_side : null,
    printer_price: p.wear_mode === "lifetime" ? p.printer_price : null,
    lifetime_pages: p.wear_mode === "lifetime" ? p.lifetime_pages : null,
  };
  const res = p.id
    ? await sb.from("printers").update(row).eq("id", p.id).select().single()
    : await sb.from("printers").insert(row).select().single();
  if (res.error?.code === "23505") throw new Error("You already have a printer with that name.");
  return check(res) as Printer;
}

export async function deletePrinter(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("printers").delete().eq("id", id));
}

export async function saveInkRate(sb: SupabaseClient, r: Omit<InkRate, "id">): Promise<void> {
  check(
    await sb
      .from("ink_rates")
      .upsert(
        { printer_id: r.printer_id, paper_size: r.paper_size, color_mode: r.color_mode, cost_per_side: r.cost_per_side },
        { onConflict: "printer_id,paper_size,color_mode" },
      ),
  );
}

export async function deleteInkRate(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("ink_rates").delete().eq("id", id));
}

export async function uploadPhoto(sb: SupabaseClient, path: string, blob: Blob): Promise<void> {
  const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: blob.type || "image/jpeg", upsert: true });
  if (error) throw new Error(error.message);
}

export async function signedPhotoUrls(sb: SupabaseClient, paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await sb.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
  if (error || !data) return {};
  const out: Record<string, string> = {};
  for (const d of data) if (d.signedUrl && d.path) out[d.path] = d.signedUrl;
  return out;
}
