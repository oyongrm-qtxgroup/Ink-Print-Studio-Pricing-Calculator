// Shapes of the rows stored in Supabase (snake_case, as the database returns them).
import type { ColorMode, Delivery } from "./calc";

export type Category = "paper" | "binding" | "extra" | "packaging";
export type PartKind = "printed" | "component";

export interface Settings {
  user_id?: string;
  hour_value: number | null;
  monthly_overhead: number | null;
  hours_per_month: number | null;
  target_margin: number;
  delivery_fuel: number | null;
  setup_done: boolean;
}

export interface Material {
  id: string;
  name: string;
  category: Category;
  pack_price: number;
  pack_size: number;
  paper_size: string | null;
}

export interface Printer {
  id: string;
  name: string;
  wear_mode: "direct" | "lifetime";
  wear_per_side: number | null;
  printer_price: number | null;
  lifetime_pages: number | null;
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
  quantity: number | null;
  ai_fields: AiField[];
  /** AI suggestions for the material, best first (only names already in the library). */
  candidates?: string[];
}

export interface Product {
  id: string;
  name: string;
  product_type: string | null;
  size: string | null;
  printer_id: string | null;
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

export interface Library {
  settings: Settings | null;
  materials: Material[];
  printers: Printer[];
  inkRates: InkRate[];
}

export const CATEGORY_LABEL: Record<Category, string> = {
  paper: "Paper",
  binding: "Binding",
  extra: "Extras",
  packaging: "Packaging",
};

export const PAPER_SIZES = ["A4", "A3", "A5", "A6", "Letter", "Legal", "4R", "13x19"] as const;
