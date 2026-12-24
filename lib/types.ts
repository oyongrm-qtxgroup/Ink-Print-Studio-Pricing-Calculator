// Shapes of the rows stored in Supabase (snake_case, as the database returns them).
import type { ColorMode, Delivery } from "./calc";
import type { Coverage } from "./ink";
import type { Unit } from "./units";

/**
 * Kinds of material, as her price list groups them. Paper goes through the
 * printer; specialty sheets (magnetic, PVC, PET) can too, once they have a
 * sheet size; everything else is bought and used per piece. Extras holds
 * whatever fits none of the others.
 */
export type Category = "paper" | "specialty" | "lamination" | "binding" | "packaging" | "extra";
/** Every kind but paper: what a component part can be made of. */
export type ItemCategory = Exclude<Category, "paper">;
/** printed: paper through the printer; component: bought per piece; machine: time on a machine. */
export type PartKind = "printed" | "component" | "machine";

export interface Settings {
  user_id?: string;
  hour_value: number | null;
  monthly_overhead: number | null;
  hours_per_month: number | null;
  target_margin: number;
  delivery_fuel: number | null;
  /** Pesos per kWh, from the latest electricity bill. */
  electricity_rate: number | null;
  /** Ink a full-page A4 photo takes, in ml. An estimate she can adjust. */
  ink_ml_full: number;
  setup_done: boolean;
  /** Her monthly AI spending limit, in US dollars. Missing before the Season Studio's database update. */
  ai_monthly_limit?: number | null;
  /**
   * The design fee for an order of fewer pieces than design_free_from.
   * Null when the app should never add one by itself. Missing (undefined) before
   * the design fee's database update: the app then offers no design fee at all.
   */
  design_fee?: number | null;
  /** From this many pieces in the order, design is free. Null when every order pays it. */
  design_free_from?: number | null;
}

export interface Material {
  id: string;
  name: string;
  category: Category;
  pack_price: number;
  /** How much is in the pack, in `unit`: 50 sheets, 100 eyelets, a 2 m roll, a 164 ft roll. */
  pack_size: number;
  /** The sheet size: always set on paper, set on a specialty sheet that goes through the printer, null otherwise. */
  paper_size: string | null;
  /**
   * What the pack is counted in: pieces (sheets for paper), or a length, volume or
   * weight. Missing means pieces (before the units database update, and in drafts).
   * Sheets that go through the printer are always pieces.
   */
  unit?: Unit;
}

/**
 * A material on her list that has no price yet. It shows on the Materials
 * page to be priced, and nothing can use it until it has one, so no product is
 * ever worked out from a made-up price.
 */
export interface MaterialToPrice {
  id: string;
  name: string;
  category: Category;
  paper_size: string | null;
  /** What it will be counted in once priced; missing means pieces. */
  unit?: Unit;
}

export type MachineKind = "printer" | "laminator" | "cutter" | "heat_press" | "other";

/**
 * Any machine in the shop. Stored in the "printers" table, which holds every
 * kind of machine. Only printers print sides, take ink, and can have wear per side.
 */
export interface Machine {
  id: string;
  name: string;
  kind: MachineKind;
  /** years: price spread over the years of use; direct / lifetime: per printed side (printers only). */
  wear_mode: "years" | "direct" | "lifetime";
  wear_per_side: number | null;
  /** What she paid for it. */
  printer_price: number | null;
  lifetime_pages: number | null;
  years: number | null;
  /** Power while it runs, from its label or specs. */
  watts: number | null;
  /** bottles: ink worked out from the bottles; per_side: a typed price per side and size. */
  ink_mode: "bottles" | "per_side";
}

/** A machine of kind "printer". */
export type Printer = Machine;

export interface Ink {
  id: string;
  printer_id: string;
  position: number;
  name: string;
  bottle_price: number;
  bottle_ml: number;
}

export interface InkRate {
  id: string;
  printer_id: string;
  paper_size: string;
  color_mode: ColorMode;
  cost_per_side: number;
}

/** Field names that the AI filled in and she has not changed yet. */
export type AiField =
  | "name"
  | "product_type"
  | "size"
  | "material_id"
  | "sheets"
  | "sides"
  | "color_mode"
  | "quantity"
  | "coverage"
  | "label";

export interface Part {
  /** Client-side key for React lists; not stored. */
  key: string;
  kind: PartKind;
  label: string;
  material_id: string | null;
  sheets: number | null;
  spoilage: number;
  sides: 1 | 2 | null;
  color_mode: ColorMode | null;
  /** Component parts: how much goes into one piece, in `unit`. */
  quantity: number | null;
  /**
   * Component parts: the unit the quantity is in (25 cm of a ribbon bought by the meter).
   * Same measure as its material's unit. Null or missing: the material's own unit
   * (every part saved before units existed, which were all pieces).
   */
  unit?: Unit | null;
  /** Printed parts: how much of the sheet is covered in ink. */
  coverage: Coverage | null;
  /** Machine parts: which machine (never a printer). */
  machine_id: string | null;
  /** Printed parts: the printer this part is printed on. */
  printer_id: string | null;
  /**
   * Minutes for one piece: how long the machine runs, or for a printed part how long its printer prints.
   * For one whole sheet instead when the part (or, for a machine, the product) is made several to a sheet.
   */
  minutes: number | null;
  /**
   * Printed parts: pieces printed together on one sheet (gift tags four to an A4).
   * Above 1, sheets is 1 and the sheet's paper, ink and printing time are shared by
   * its pieces. 1 or missing (drafts from before this existed): whole sheets per piece.
   */
  pieces_per_sheet?: number;
  ai_fields: AiField[];
  /** AI suggestions for the material, best first (only names already in the library). */
  candidates?: string[];
}

export interface Product {
  id: string;
  name: string;
  product_type: string | null;
  size: string | null;
  /** Kept for older versions of the app: the first printed part's printer. Each printed part has its own. */
  printer_id: string | null;
  /** Her minutes for one piece, or for one whole sheet when the product is made several to a sheet (see sheetYield). */
  minutes_per_piece: number | null;
  selling_price: number | null;
  is_template: boolean;
  from_template_id: string | null;
  order_pieces: number | null;
  delivery: Delivery;
  ai_fields: AiField[];
  parts: Part[];
  /** Storage paths of the photos in the private bucket. */
  photos: string[];
  updated_at?: string;
}

/** One product in an order. */
export interface OrderItem {
  /** Client-side key for React lists; not stored. */
  key: string;
  /** Null once the product has been deleted; its sales stay under product_name. */
  product_id: string | null;
  /** The product's name when it was logged. */
  product_name: string;
  quantity: number;
  /** What the customer paid for one piece. */
  unit_price: number;
  /** What one piece cost on the day it was logged; null when it could not be worked out yet. */
  unit_cost: number | null;
  /**
   * A line that sold a bundle (product_id is then null): the bundle, or null once
   * it has been deleted (its sales stay under product_name). Null or missing on a
   * product line, and before the bundles database update.
   */
  bundle_id?: string | null;
  /**
   * On a bundle line, and only there: the pieces in one bundle on the day it was
   * logged (20 regular candles + 1 big main candle = 21). quantity is then how many
   * bundles, unit_price and unit_cost are for one bundle.
   */
  bundle_pieces?: number | null;
}

/** One product in a bundle, with how many of it. */
export interface BundleItem {
  /** Client-side key for React lists; not stored. */
  key: string;
  product_id: string;
  quantity: number;
}

/**
 * Several of her products sold together at one price: "Standard: 20 regular
 * candles and 1 big main candle, ₱1,150". What it saves is never stored: it is
 * the products' own prices added up, less the bundle price (lib/bundles.ts).
 */
export interface Bundle {
  id: string;
  name: string;
  selling_price: number;
  items: BundleItem[];
  updated_at?: string;
}

/** A sale: one or more products, on a day, optionally for a named customer. */
export interface Order {
  id: string;
  /** The day it was ordered, YYYY-MM-DD. */
  ordered_on: string;
  customer: string | null;
  /** Whether the customer has paid. Orders logged before this was asked count as paid. */
  paid: boolean;
  /**
   * On an order not paid in full: what has been paid so far (the down payment,
   * plus anything paid since), always below the total. Null when nothing has been
   * paid, and once the order is paid.
   */
  down_payment: number | null;
  /**
   * What the customer pays for laying out or designing the order, once for the
   * whole order, on top of its products. All profit. Null when there is none.
   * An order can be design only: no products, just this.
   */
  design_fee: number | null;
  items: OrderItem[];
  created_at?: string;
}

/** Money out for the shop, or money sent to someone or used for herself. */
export type ExpenseType = "shop" | "personal";
export type ExpenseKind = "materials" | "packaging" | "bills" | "delivery" | "equipment" | "ads" | "other";
export type PaidWith = "cash" | "gcash" | "bank" | "other";

/** Money that went out. It comes off money left, never off profit. */
export interface Expense {
  id: string;
  type: ExpenseType;
  /** More than 0. */
  amount: number;
  /** The day it was spent, YYYY-MM-DD. */
  spent_on: string;
  /** What kind of shop expense; null on a personal one, and only there. */
  kind: ExpenseKind | null;
  /** What it was for. */
  note: string | null;
  paid_to: string | null;
  paid_with: PaidWith | null;
  created_at?: string;
}

export interface Library {
  settings: Settings | null;
  /** Materials with a price: the only ones products, the AI and every sum use. */
  materials: Material[];
  /** Materials on her list still waiting for a price (Materials page only). */
  toPrice?: MaterialToPrice[];
  /**
   * The database can store a material's unit (the units update is applied). Until
   * then every material is pieces and the app offers nothing else, so the app and
   * the database update can go live in either order.
   */
  unitsReady?: boolean;
  /** Every machine: printers, laminators, cutting machines and so on. */
  machines: Machine[];
  inks: Ink[];
  inkRates: InkRate[];
}

export const MACHINE_KIND_LABEL: Record<MachineKind, string> = {
  printer: "Printer",
  laminator: "Laminator",
  cutter: "Cutting machine",
  heat_press: "Heat press",
  other: "Other",
};

/** Printers only, for printed parts. */
export function printersOf(lib: Pick<Library, "machines">): Machine[] {
  return lib.machines.filter((m) => m.kind === "printer");
}

/** Every machine but the printers: a printer is chosen on each printed part instead. */
export function otherMachinesOf(lib: Pick<Library, "machines">): Machine[] {
  return lib.machines.filter((m) => m.kind !== "printer");
}

/** In the order her price list shows them. */
export const CATEGORY_LABEL: Record<Category, string> = {
  paper: "Paper & Stickers",
  specialty: "Specialty Materials",
  lamination: "Lamination & Finishing",
  binding: "Binding & Accessories",
  packaging: "Packaging",
  extra: "Extras",
};

/** Every kind but paper, in her price list's order. */
export const ITEM_CATEGORIES: ItemCategory[] = ["specialty", "lamination", "binding", "packaging", "extra"];

/** Kinds whose materials can be the sheet a printed part is printed on. */
export const SHEET_CATEGORIES: Category[] = ["paper", "specialty"];

/**
 * Whether a material is a sheet that goes through the printer: any paper, and
 * a specialty material (magnetic, PVC, PET sheet) once it has a sheet size.
 */
export function isSheet(m: Pick<Material, "category" | "paper_size">): boolean {
  return m.category === "paper" || (m.category === "specialty" && !!m.paper_size?.trim());
}

/** The sheets a printed part can be printed on. */
export function sheetsOf(lib: Pick<Library, "materials">): Material[] {
  return lib.materials.filter(isSheet);
}

/** What a material's pack is counted in; pieces unless it says otherwise. */
export function unitOf(m: Pick<Material, "unit">): Unit {
  return m.unit ?? "piece";
}

/** What a component part can be made of: everything but paper (a specialty sheet can be either). */
export function itemsOf(lib: Pick<Library, "materials">): (Material & { category: ItemCategory })[] {
  return lib.materials.filter((m): m is Material & { category: ItemCategory } => m.category !== "paper");
}

// The sizes each place offers are in lib/sizes.ts (SIZE_GROUPS).

/** Kinds of product offered as one tap, in order; anything else is kept as typed. */
export const PRODUCT_KINDS: string[] = [
  "Calendar",
  "Sticker sheet",
  "Invitation set",
  "Greeting card",
  "Planner",
  "Notebook",
  "Photo print",
  "ID photo",
  "ID card",
  "Calling card",
  "Ref magnet",
  "Keychain",
  "Other",
];
