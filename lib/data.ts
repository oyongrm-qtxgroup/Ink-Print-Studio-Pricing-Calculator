// Reads and writes against Supabase. Row level security limits every query
// to the signed-in user's own rows, so no user_id filters are needed here.
import type { SupabaseClient } from "@supabase/supabase-js";
import { photosToSave, unusedPhotos } from "./photos";
import { normalizeProduct, piecesPerSheetOf } from "./recipe";
import { isUnit, toUnit } from "./units";
import {
  isSheet,
  SHEET_CATEGORIES,
  type AiField,
  type Bundle,
  type Expense,
  type Ink,
  type InkRate,
  type Library,
  type Machine,
  type Material,
  type MaterialToPrice,
  type Order,
  type Part,
  type Product,
  type Settings,
} from "./types";

export const PHOTO_BUCKET = "product-photos";

const n = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export async function loadLibrary(sb: SupabaseClient): Promise<Library> {
  const [settings, materials, machines, inks, inkRates] = await Promise.all([
    sb.from("settings").select("*").maybeSingle(),
    // Every column: unit is there only once the units update is applied.
    sb.from("materials").select("*").order("name"),
    // The printers table holds every machine, of every kind.
    sb.from("printers").select("id,name,kind,wear_mode,wear_per_side,printer_price,lifetime_pages,years,watts,ink_mode").order("name"),
    sb.from("inks").select("id,printer_id,position,name,bottle_price,bottle_ml").order("position"),
    sb.from("ink_rates").select("id,printer_id,paper_size,color_mode,cost_per_side").order("paper_size"),
  ]);
  const s = check(settings) as Settings | null;
  const materialRows = check(materials) as MaterialRow[];
  const { priced, toPrice } = splitMaterials(materialRows);
  return {
    settings: s
      ? {
          ...s,
          hour_value: n(s.hour_value),
          monthly_overhead: n(s.monthly_overhead),
          hours_per_month: n(s.hours_per_month),
          target_margin: n(s.target_margin) ?? 0.3,
          delivery_fuel: n(s.delivery_fuel),
          electricity_rate: n(s.electricity_rate),
          ink_ml_full: n(s.ink_ml_full) ?? 0.8,
          ai_monthly_limit: n(s.ai_monthly_limit),
          // Left missing until the design fee's database update, so the app can tell.
          ...("design_fee" in s ? { design_fee: n(s.design_fee), design_free_from: n(s.design_free_from) } : {}),
        }
      : null,
    materials: priced,
    toPrice,
    unitsReady: unitsReadyIn(materialRows),
    machines: (check(machines) as Machine[]).map((p) => ({
      ...p,
      kind: p.kind ?? "printer",
      ink_mode: p.ink_mode ?? "per_side",
      wear_per_side: n(p.wear_per_side),
      printer_price: n(p.printer_price),
      lifetime_pages: n(p.lifetime_pages),
      years: n(p.years),
      watts: n(p.watts),
    })),
    inks: (check(inks) as Ink[]).map((i) => ({ ...i, bottle_price: Number(i.bottle_price), bottle_ml: Number(i.bottle_ml) })),
    inkRates: (check(inkRates) as InkRate[]).map((r) => ({ ...r, cost_per_side: Number(r.cost_per_side) })),
  };
}

/** A materials row as stored: a material on her list has no pack price or size until she prices it. */
export interface MaterialRow {
  id: string;
  name: string;
  category: Material["category"];
  pack_price: number | string | null;
  pack_size: number | string | null;
  paper_size: string | null;
  /** Missing until the material_units migration is applied. */
  unit?: string | null;
}

/**
 * Whether the database stores units: its rows come with the column. With no
 * materials at all it cannot tell, so the first material is saved in pieces.
 */
export function unitsReadyIn(rows: MaterialRow[]): boolean {
  return rows.some((r) => "unit" in r);
}

/** A row's unit, when the database has the column: pieces for a sheet that goes through the printer, whatever it says. */
function rowUnit(m: MaterialRow): Pick<Material, "unit"> {
  if (!("unit" in m)) return {};
  return { unit: isSheet(m) ? "piece" : toUnit(m.unit) };
}

/**
 * Priced materials, which everything uses, apart from the ones still waiting
 * for a price, which only the Materials page shows.
 */
export function splitMaterials(rows: MaterialRow[]): { priced: Material[]; toPrice: MaterialToPrice[] } {
  const priced: Material[] = [];
  const toPrice: MaterialToPrice[] = [];
  for (const m of rows) {
    const price = n(m.pack_price);
    const size = n(m.pack_size);
    if (price === null || size === null || !(size > 0)) {
      toPrice.push({ id: m.id, name: m.name, category: m.category, paper_size: m.paper_size, ...rowUnit(m) });
    } else {
      priced.push({ id: m.id, name: m.name, category: m.category, pack_price: price, pack_size: size, paper_size: m.paper_size, ...rowUnit(m) });
    }
  }
  return { priced, toPrice };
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
  /** Missing until the material_units migration is applied. */
  unit?: string | null;
  coverage: Part["coverage"];
  machine_id: string | null;
  printer_id: string | null;
  minutes: number | null;
  /** Missing until the pieces_per_sheet migration is applied. */
  pieces_per_sheet?: number | null;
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
        unit: p.kind === "component" && isUnit(p.unit) ? p.unit : null,
        coverage: p.coverage ?? null,
        machine_id: p.machine_id ?? null,
        printer_id: p.printer_id ?? null,
        minutes: n(p.minutes),
        pieces_per_sheet: n(p.pieces_per_sheet) ?? 1,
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

/** One product as it is saved right now, or null when it is gone. */
export async function loadProduct(sb: SupabaseClient, id: string): Promise<Product | null> {
  const rows = check(await sb.from("products").select(PRODUCT_SELECT).eq("id", id)) as unknown as ProductRow[];
  return rows.length ? toProduct(rows[0]) : null;
}

export async function saveProduct(sb: SupabaseClient, p: Product): Promise<void> {
  const payload = {
    id: p.id,
    name: p.name.trim() || "Untitled product",
    product_type: p.product_type,
    size: p.size,
    // Older versions of the app read the product's printer: give them the first printed part's.
    printer_id: p.parts.find((x) => x.kind === "printed" && x.printer_id)?.printer_id ?? null,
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
      label: x.label.trim() || (x.kind === "printed" ? "Printed part" : x.kind === "machine" ? "Machine" : "Item"),
      material_id: x.kind === "machine" ? null : x.material_id,
      sheets: x.kind === "printed" ? x.sheets : null,
      spoilage: x.kind === "printed" ? x.spoilage : 0,
      sides: x.kind === "printed" ? x.sides : null,
      color_mode: x.kind === "printed" ? x.color_mode : null,
      quantity: x.kind === "component" ? x.quantity : null,
      // The unit the quantity is in. Null: the material's own (the database fills it in).
      unit: x.kind === "component" && isUnit(x.unit) ? x.unit : null,
      coverage: x.kind === "printed" ? x.coverage : null,
      machine_id: x.kind === "machine" ? x.machine_id : null,
      printer_id: x.kind === "printed" ? x.printer_id : null,
      minutes: x.kind === "component" ? null : x.minutes,
      pieces_per_sheet: piecesPerSheetOf(x),
      ai_fields: x.ai_fields,
    })),
  };
  check(await sb.rpc("save_product", { p: payload }));
}

/**
 * Changes only a saved product's photos: the rest is taken fresh, so a recipe changed on another device stays.
 * basedOn is the list the change started from: when that is no longer the saved one, nothing is overwritten.
 */
export async function savePhotos(sb: SupabaseClient, lib: Library, id: string, photos: string[], basedOn: string[]): Promise<void> {
  const fresh = await loadProduct(sb, id);
  if (!fresh) throw new Error("This product is not in your list any more.");
  const list = photosToSave(photos, basedOn, fresh.photos);
  if (list === fresh.photos) return;
  await saveProduct(sb, { ...normalizeProduct(fresh, lib), photos: list });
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
  const res = await sb.from("products").delete().eq("id", p.id);
  // Only a bundle holds on to a product (bundle_items): the screen checks first, the database is the backstop.
  if (res.error?.code === "23503") throw new Error(`${p.name.trim() || "This product"} is in a bundle. Take it out of the bundle first.`);
  check(res);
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
    // Paper always has a sheet size; a specialty sheet keeps one when it goes through the printer.
    paper_size: SHEET_CATEGORIES.includes(m.category) ? m.paper_size?.trim() || null : null,
  };
  // Sent only when the form knows the database stores units; a sheet is always counted in sheets.
  const withUnit = m.unit === undefined ? row : { ...row, unit: isSheet(row) ? "piece" : m.unit };
  const res = m.id
    ? await sb.from("materials").update(withUnit).eq("id", m.id).select().single()
    : await sb.from("materials").insert(withUnit).select().single();
  if (res.error?.code === "23505") throw new Error("You already have a material with that name.");
  return check(res) as Material;
}

export async function deleteMaterial(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("materials").delete().eq("id", id));
}

export type MachineInput = Omit<Machine, "id"> & { id?: string };

export async function saveMachine(sb: SupabaseClient, m: MachineInput): Promise<Machine> {
  const isPrinter = m.kind === "printer";
  // Only printers can have wear per printed side.
  const wearMode = isPrinter ? m.wear_mode : "years";
  const row = {
    name: m.name.trim(),
    kind: m.kind,
    wear_mode: wearMode,
    wear_per_side: wearMode === "direct" ? m.wear_per_side : null,
    printer_price: wearMode === "lifetime" || wearMode === "years" ? m.printer_price : null,
    lifetime_pages: wearMode === "lifetime" ? m.lifetime_pages : null,
    years: wearMode === "years" ? m.years : null,
    watts: m.watts,
    ink_mode: isPrinter ? m.ink_mode : "per_side",
  };
  const res = m.id
    ? await sb.from("printers").update(row).eq("id", m.id).select().single()
    : await sb.from("printers").insert(row).select().single();
  if (res.error?.code === "23505") throw new Error("You already have a machine with that name.");
  return check(res) as Machine;
}

/** Only the power, e.g. when a product asks for it. */
export async function saveMachineWatts(sb: SupabaseClient, id: string, watts: number): Promise<void> {
  check(await sb.from("printers").update({ watts }).eq("id", id));
}

export async function deleteMachine(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("printers").delete().eq("id", id));
}

/** Replace a printer's inks with this list, in this order, in one transaction. */
export async function saveInks(sb: SupabaseClient, printerId: string, inks: Pick<Ink, "name" | "bottle_price" | "bottle_ml">[]): Promise<void> {
  check(
    await sb.rpc("save_inks", {
      printer: printerId,
      inks: inks.map((i) => ({ name: i.name.trim(), bottle_price: i.bottle_price, bottle_ml: i.bottle_ml })),
    }),
  );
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

/** Never throws: a file left behind in storage does no harm. */
export async function removePhotoFiles(sb: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    await sb.storage.from(PHOTO_BUCKET).remove(paths);
  } catch {
    // left behind
  }
}

/** Removes those of these files that the product, as it is saved right now, does not use. Never throws. */
export async function removeUnusedPhotos(sb: SupabaseClient, productId: string, files: string[]): Promise<void> {
  if (files.length === 0) return;
  try {
    const now = await loadProduct(sb, productId);
    await removePhotoFiles(sb, unusedPhotos(files, [], now?.photos ?? []));
  } catch {
    // Not sure what is in use: the files stay, which does no harm.
  }
}

export async function signedPhotoUrls(sb: SupabaseClient, paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await sb.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
  if (error || !data) return {};
  const out: Record<string, string> = {};
  for (const d of data) if (d.signedUrl && d.path) out[d.path] = d.signedUrl;
  return out;
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

interface OrderItemRow {
  id: string;
  position: number;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  unit_cost: number | null;
  /** Missing until the bundles migration is applied. */
  bundle_id?: string | null;
  /** Missing until the bundles migration is applied. */
  bundle_pieces?: number | string | null;
}

interface OrderRow {
  id: string;
  ordered_on: string;
  customer: string | null;
  /** Missing until the order_paid migration is applied. */
  paid?: boolean | null;
  /** Missing until the order_down_payment migration is applied. */
  down_payment?: number | string | null;
  /** Missing until the design_fee migration is applied. */
  design_fee?: number | string | null;
  created_at: string;
  order_items: OrderItemRow[];
}

// Every item column: bundle_id and bundle_pieces are there only once the bundles update is applied.
const ORDER_SELECT = "*, order_items(*)";

export async function loadOrders(sb: SupabaseClient): Promise<Order[]> {
  const rows = check(
    await sb.from("orders").select(ORDER_SELECT).order("ordered_on", { ascending: false }).order("created_at", { ascending: false }),
  ) as unknown as OrderRow[];
  return rows.map((r) => ({
    id: r.id,
    ordered_on: r.ordered_on,
    customer: r.customer,
    paid: r.paid ?? true,
    down_payment: r.paid === false ? n(r.down_payment) : null,
    design_fee: n(r.design_fee),
    created_at: r.created_at,
    items: [...(r.order_items ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({
        key: i.id,
        product_id: i.product_id,
        product_name: i.product_name,
        quantity: Number(i.quantity),
        unit_price: Number(i.unit_price),
        unit_cost: n(i.unit_cost),
        bundle_id: i.bundle_id ?? null,
        bundle_pieces: n(i.bundle_pieces),
      })),
  }));
}

/** Saves the order and all its items in one transaction. */
export async function saveOrder(sb: SupabaseClient, o: Order): Promise<void> {
  check(
    await sb.rpc("save_order", {
      o: {
        id: o.id,
        ordered_on: o.ordered_on,
        customer: o.customer?.trim() || null,
        paid: o.paid,
        down_payment: o.paid ? null : o.down_payment,
        design_fee: o.design_fee != null && o.design_fee > 0 ? o.design_fee : null,
        items: o.items.map((i) => ({
          product_id: i.product_id,
          product_name: i.product_name.trim(),
          quantity: i.quantity,
          unit_price: i.unit_price,
          unit_cost: i.unit_cost,
          // Always sent, null on a product line: a save without them (an app from
          // before bundles) keeps the bundle a line had. The database before the
          // bundles update ignores them.
          bundle_id: i.bundle_pieces != null ? (i.bundle_id ?? null) : null,
          bundle_pieces: i.bundle_pieces ?? null,
        })),
      },
    }),
  );
}

export async function deleteOrder(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("orders").delete().eq("id", id));
}

// ---------------------------------------------------------------------------
// Bundles
// ---------------------------------------------------------------------------

interface BundleRow {
  id: string;
  name: string;
  selling_price: number | string;
  updated_at?: string;
  bundle_items: { id: string; position: number; product_id: string; quantity: number | string }[] | null;
}

/** The database has no bundles table yet (the bundles update is not applied). */
export function isMissingTable(e: { code?: string } | null | undefined): boolean {
  return e?.code === "PGRST205" || e?.code === "42P01";
}

export function toBundle(r: BundleRow): Bundle {
  return {
    id: r.id,
    name: r.name,
    selling_price: Number(r.selling_price),
    updated_at: r.updated_at,
    items: [...(r.bundle_items ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({ key: i.id, product_id: i.product_id, quantity: Number(i.quantity) })),
  };
}

/**
 * Every bundle, by name, or null when the database cannot store bundles yet: the
 * app then offers none, so the app and the database update can go live in either order.
 */
export async function loadBundles(sb: SupabaseClient): Promise<Bundle[] | null> {
  const res = await sb.from("bundles").select("*, bundle_items(*)").order("name");
  if (isMissingTable(res.error)) return null;
  return (check(res) as unknown as BundleRow[]).map(toBundle);
}

/** Saves the bundle and all its products in one transaction. */
export async function saveBundle(sb: SupabaseClient, b: Bundle): Promise<void> {
  check(
    await sb.rpc("save_bundle", {
      b: {
        id: b.id,
        name: b.name.trim(),
        selling_price: b.selling_price,
        items: b.items.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
      },
    }),
  );
}

/** Orders that sold it keep their lines, under its name. */
export async function deleteBundle(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("bundles").delete().eq("id", id));
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

/**
 * Every expense, or null when the database cannot store them yet: the app then
 * shows nothing about them, so the app and the database update can go live in
 * either order. The database sends at most 1000 rows at a time, so it is asked
 * until every one is here: one left out would make money left too high.
 */
export async function loadExpenses(sb: SupabaseClient): Promise<Expense[] | null> {
  const all: Expense[] = [];
  for (;;) {
    const res = await sb
      .from("expenses")
      .select("id,type,amount,spent_on,kind,note,paid_to,paid_with,created_at", { count: "exact" })
      .order("spent_on", { ascending: false })
      .order("id")
      .range(all.length, all.length + 999);
    if (isMissingTable(res.error)) return null;
    const page = check(res) as Expense[];
    all.push(...page.map((e) => ({ ...e, amount: Number(e.amount) })));
    if (page.length === 0 || all.length >= (res.count ?? 0)) return all;
  }
}

/**
 * Logs an expense, or replaces the one with its id: trying again after a lost
 * answer never logs it twice, and Undo puts a deleted one back as it was.
 */
export async function saveExpense(sb: SupabaseClient, e: Expense): Promise<void> {
  const row = {
    id: e.id,
    type: e.type,
    amount: e.amount,
    spent_on: e.spent_on,
    kind: e.type === "shop" ? e.kind : null,
    note: e.note?.trim() || null,
    paid_to: e.paid_to?.trim() || null,
    paid_with: e.paid_with,
    // Kept, so one brought back stays in its place in the list. A new one gets the database's own.
    ...(e.created_at ? { created_at: e.created_at } : {}),
  };
  check(await sb.from("expenses").upsert(row, { onConflict: "id" }));
}

export async function deleteExpense(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("expenses").delete().eq("id", id));
}
