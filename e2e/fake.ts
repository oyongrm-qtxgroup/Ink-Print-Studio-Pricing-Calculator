// The app with its database, sign-in and photo storage faked in the browser, so
// nothing reaches Supabase. Used by the product editor's tests: sheet, photos
// and editor-*. Two shops: calendarShop (small, the reference costs) and
// fullShop (as hers will grow).
import type { BrowserContext, Page, Route } from "@playwright/test";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://faketestproject.supabase.co";
const REF = new URL(SUPABASE_URL).hostname.split(".")[0];
export const USER_ID = "00000000-0000-4000-8000-0000000000e5";
const BUCKET = "product-photos";

export type Row = Record<string, unknown>;
export type Db = Record<string, Row[]>;

export interface Fake {
  db: Db;
  /** Every write to a table or an rpc (table is then "rpc/save_product"), in order. */
  writes: { method: string; table: string; body: Row }[];
  /** Photo files in storage, by path. */
  files: Set<string>;
  /** Paths removed from storage, in order. */
  removed: string[];
  /** How many of the next product or order saves or photo uploads fail; answer: saves that go through, but say they failed. */
  fail: { save: number; upload: number; answer: number };
  /** Milliseconds a product or order save takes, to test two quick taps. */
  saveDelay: number;
}

function jwt() {
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub: USER_ID, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.fake`;
}
const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "owner@example.test", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const session = { access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "fake-refresh", user };

// A 1 x 1 picture, for every photo shown.
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

function body(route: Route): Row {
  try {
    return (route.request().postDataJSON() ?? {}) as Row;
  } catch {
    return {}; // a photo upload is not JSON
  }
}

async function storage(route: Route, url: URL, fake: Fake) {
  const method = route.request().method();
  const rest = decodeURIComponent(url.pathname.slice("/storage/v1/object/".length));
  if (method === "POST" && rest === `sign/${BUCKET}`) {
    const paths = body(route).paths as string[];
    return route.fulfill({
      json: paths.map((path) =>
        fake.files.has(path) ? { path, error: null, signedURL: `/object/sign/${BUCKET}/${path}?token=fake` } : { path, error: "Either the object does not exist or you do not have access to it", signedURL: null },
      ),
    });
  }
  if (method === "GET") return route.fulfill({ contentType: "image/png", body: PIXEL });
  if (method === "DELETE") {
    const gone = body(route).prefixes as string[];
    for (const p of gone) fake.files.delete(p);
    fake.removed.push(...gone);
    return route.fulfill({ json: gone.map((name) => ({ name })) });
  }
  if (fake.fail.upload > 0) {
    fake.fail.upload--;
    return route.fulfill({ status: 500, json: { statusCode: "500", error: "Internal", message: "Upload failed" } });
  }
  const path = rest.slice(BUCKET.length + 1);
  fake.files.add(path);
  return route.fulfill({ json: { Id: path, Key: `${BUCKET}/${path}` } });
}

/** What the database's save_product does: the product and all its parts and photos replaced together. */
function saveProduct(db: Db, p: Row) {
  const { parts, photos, ...fields } = p as Row & { parts: Row[]; photos: string[] };
  const row: Row = {
    ...fields,
    updated_at: new Date().toISOString(),
    product_parts: parts.map((x, position) => ({ id: `${p.id}-part-${position}-${Date.now()}`, position, ...x })),
    product_photos: photos.map((path, position) => ({ path, position })),
  };
  db.products = [row, ...db.products.filter((r) => r.id !== p.id)];
}

/** What the database's save_order does: the order and its items replaced together. */
function saveOrder(db: Db, o: Row) {
  const { items, ...fields } = o as Row & { items: Row[] };
  const before = db.orders.find((r) => r.id === o.id);
  const order_items = items.map((x, position) => ({ id: `${o.id}-${position}`, position, ...x }));
  db.orders = [{ created_at: new Date().toISOString(), ...before, ...fields, order_items }, ...db.orders.filter((r) => r !== before)];
}

async function answer(route: Route, fake: Fake) {
  const { db, writes } = fake;
  const req = route.request();
  const url = new URL(req.url());
  const method = req.method();
  if (url.pathname.startsWith("/auth/v1/")) {
    if (url.pathname.endsWith("/user")) return route.fulfill({ json: user });
    if (url.pathname.endsWith("/token")) return route.fulfill({ json: session });
    return route.fulfill({ status: 204, body: "" });
  }
  if (url.pathname.startsWith("/storage/v1/object/")) return storage(route, url, fake);
  if (!url.pathname.startsWith("/rest/v1/")) return route.fulfill({ status: 404, json: { message: "not faked" } });

  const table = url.pathname.slice("/rest/v1/".length);
  if (table === "rpc/save_product" || table === "rpc/save_order") {
    const p = (body(route).p ?? body(route).o) as Row;
    writes.push({ method, table, body: p });
    if (fake.saveDelay) await new Promise((r) => setTimeout(r, fake.saveDelay));
    if (fake.fail.save > 0) {
      fake.fail.save--;
      return route.fulfill({ status: 500, json: { message: "The connection was lost." } });
    }
    if (table === "rpc/save_order") saveOrder(db, p);
    else saveProduct(db, p);
    if (fake.fail.answer > 0) {
      fake.fail.answer--;
      return route.fulfill({ status: 500, json: { message: "The connection was lost." } });
    }
    return route.fulfill({ status: 204, body: "" });
  }
  const rows = db[table];
  if (!rows) return route.fulfill({ status: 404, json: { code: "PGRST205", message: `Could not find the table 'public.${table}'` } });

  // The filters the app uses: eq., is.null, in.(...) and or=(a.eq.x,b.eq.y).
  const fits = (r: Row, k: string, v: string): boolean => {
    if (v.startsWith("eq.")) return String(r[k]) === v.slice(3);
    if (v === "is.null") return r[k] == null;
    if (v.startsWith("in.(")) return v.slice(4, -1).split(",").includes(String(r[k]));
    return true;
  };
  const filters = [...url.searchParams].filter(([k]) => !["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k));
  const match = (r: Row) =>
    filters.every(([k, v]) =>
      k === "or"
        ? v
            .slice(1, -1)
            .split(",")
            .some((c) => {
              const [col, op, ...rest] = c.split(".");
              return fits(r, col, `${op}.${rest.join(".")}`);
            })
        : fits(r, k, v),
    );
  const sorted = (list: Row[]) => {
    const [col, dir] = (url.searchParams.get("order") ?? "").split(",")[0].split(".");
    if (!col) return list;
    const by = (a: Row, b: Row) => String(a[col] ?? "").localeCompare(String(b[col] ?? ""), "en", { numeric: true });
    return [...list].sort((a, b) => (dir === "desc" ? by(b, a) : by(a, b)));
  };
  const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
  const reply = (out: Row[], status = 200) => route.fulfill({ status, json: single ? (out[0] ?? null) : out });

  if (method === "GET" || method === "HEAD") return reply(sorted(rows.filter(match)));
  const sent = body(route);
  writes.push({ method, table, body: sent });
  if (method === "PATCH") {
    const hit = rows.filter(match);
    for (const r of hit) Object.assign(r, sent);
    return reply(hit);
  }
  if (method === "POST") {
    const keys = url.searchParams.get("on_conflict")?.split(",");
    const same = keys && rows.find((r) => keys.every((k) => r[k] === sent[k]));
    if (same) return reply([Object.assign(same, sent)]);
    const row = { id: `new-${table}-${rows.length}`, created_at: new Date().toISOString(), ...sent };
    rows.push(row);
    return reply([row], 201);
  }
  if (method === "DELETE") {
    db[table] = rows.filter((r) => !match(r));
    return route.fulfill({ status: 204, body: "" });
  }
  return route.fulfill({ status: 405, body: "" });
}

/** Signs in and answers everything from db, for every page of this browser context. */
export async function openApp(context: BrowserContext, page: Page, db: Db): Promise<Fake> {
  const files = db.products.flatMap((p) => ((p.product_photos as { path: string }[]) ?? []).map((x) => x.path));
  const fake: Fake = { db, writes: [], files: new Set(files), removed: [], fail: { save: 0, upload: 0, answer: 0 }, saveDelay: 0 };
  await context.addCookies([
    { name: `sb-${REF}-auth-token`, value: `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`, domain: "localhost", path: "/" },
  ]);
  await context.route(`${SUPABASE_URL}/**`, (route) => answer(route, fake));
  // No AI here: anything that asks it is refused.
  await context.route("**/api/**", (route) => route.fulfill({ status: 404, json: { ok: false, reason: "bad_request", message: "not faked" } }));
  page.setDefaultTimeout(15_000);
  return fake;
}

/** Opens the editor on a draft as an earlier screen left it. Only what matters needs to be given. */
export async function openDraft(page: Page, draft: { product?: Row; meta?: Row; step?: string } = {}): Promise<string> {
  const product: Row = {
    id: "draft-1",
    name: "",
    product_type: null,
    size: null,
    printer_id: null,
    minutes_per_piece: null,
    selling_price: null,
    is_template: false,
    from_template_id: null,
    order_pieces: null,
    delivery: "customer",
    ai_fields: [],
    parts: [],
    photos: [],
    ...draft.product,
  };
  const stored = JSON.stringify({ product, meta: { source: "manual", ...draft.meta }, step: draft.step ?? "product" });
  // Once only, so a reload keeps what she changed since.
  await page.addInitScript(
    ([id, value]) => {
      if (sessionStorage.getItem(`given:${id}`)) return;
      sessionStorage.setItem(`given:${id}`, "1");
      sessionStorage.setItem(`ink-draft:${id}`, value);
    },
    [String(product.id), stored],
  );
  await page.goto(`/edit/${product.id}`);
  return String(product.id);
}

// ---------------------------------------------------------------------------
// Shops
// ---------------------------------------------------------------------------

/** A part as a draft holds it; give its kind and what matters. */
export const draftPart = (p: Row): Row => ({
  key: `k-${p.label}`,
  kind: "component",
  label: "",
  material_id: null,
  sheets: null,
  spoilage: 0,
  sides: null,
  color_mode: null,
  quantity: null,
  unit: null,
  coverage: null,
  machine_id: null,
  printer_id: null,
  minutes: null,
  pieces_per_sheet: 1,
  ai_fields: [],
  ...p,
});

/** A product as the database returns it. Parts are given as draftPart takes them, without a key. */
export function savedProduct(p: Row & { parts: Row[]; photos?: string[] }): Row {
  const { parts, photos = [], ...fields } = p;
  return {
    product_type: "Other",
    size: "A4",
    printer_id: null,
    minutes_per_piece: 5,
    selling_price: 100,
    is_template: false,
    from_template_id: null,
    order_pieces: null,
    delivery: "customer",
    ai_fields: [],
    updated_at: "2026-12-01T00:00:00Z",
    ...fields,
    product_parts: parts.map((x, position) => {
      const { key: _key, ...row } = draftPart(x);
      return { id: `${p.id}-${position}`, position, ...row };
    }),
    product_photos: photos.map((path, position) => ({ path, position })),
  };
}

const settings = {
  user_id: USER_ID,
  hour_value: 90,
  monthly_overhead: 4800,
  hours_per_month: 160,
  target_margin: 0.3,
  delivery_fuel: 60,
  electricity_rate: 12.5,
  ink_ml_full: 0.8,
  setup_done: true,
  ai_monthly_limit: 60,
  design_fee: 125,
  design_free_from: 10,
};

const material = (id: string, name: string, category: string, pack_price: number | null, pack_size: number | null, more: Row = {}): Row => ({
  id,
  name,
  category,
  pack_price,
  pack_size,
  paper_size: null,
  unit: "piece",
  ...more,
});

const machine = (id: string, name: string, kind: string, watts: number | null, more: Row = {}): Row => ({
  id,
  name,
  kind,
  wear_mode: "years",
  wear_per_side: null,
  printer_price: 0,
  lifetime_pages: null,
  years: 5,
  watts,
  ink_mode: "per_side",
  ...more,
});

const emptyTables = (): Db => ({ inks: [], ink_rates: [], products: [], orders: [], bundles: [], expenses: [], seasons: [], ideas: [], ai_usage: [] });

/** The A3 calendar the app's costs are checked against: ₱207.52 at 12 minutes, ₱142.48 profit at ₱350. */
export const calendarParts = (): Row[] => [
  { kind: "printed", label: "Cover", material_id: "cover", sheets: 1, sides: 1, color_mode: "color", printer_id: "tank", minutes: 1 },
  { kind: "printed", label: "Inside pages", material_id: "gloss", sheets: 12, spoilage: 1, sides: 1, color_mode: "color", printer_id: "tank", minutes: 4 },
  { label: "Wire-o and hanger", material_id: "wire", quantity: 1, unit: "piece" },
  { label: "Backing board A3", material_id: "board", quantity: 1, unit: "piece" },
  { label: "Clear sleeve A3", material_id: "sleeve", quantity: 1, unit: "piece" },
];

/** A small shop with what the calendar needs and no products yet. */
export function calendarShop(): Db {
  return {
    ...emptyTables(),
    settings: [{ ...settings }],
    materials: [
      material("cover", "Cover paper 250gsm A3", "paper", 900, 100, { paper_size: "A3" }),
      material("gloss", "Gloss paper 200gsm A3", "paper", 650, 100, { paper_size: "A3" }),
      material("wire", "Wire-o and hanger", "binding", 600, 50),
      material("board", "Backing board A3", "extra", 200, 25),
      material("sleeve", "Clear sleeve A3", "packaging", 500, 100),
    ],
    printers: [machine("tank", "A3 tank inkjet", "printer", 18, { wear_mode: "direct", wear_per_side: 0.8, printer_price: null, years: null })],
    ink_rates: [{ id: "r1", printer_id: "tank", paper_size: "A3", color_mode: "color", cost_per_side: 4.2 }],
  };
}

const PAPERS: [name: string, sizes: string[]][] = [
  ["Glossy Photo Paper 230 gsm", ["4R", "A4", "A3"]],
  ["Matte Photo Paper 220 gsm", ["4R", "A4", "A3"]],
  ["RC Satin Photo Paper 260 gsm, resin coated", ["4R", "5R", "A4"]],
  ["Hard Copy Bondpaper 70 gsm", ["A4", "Letter", "Long"]],
  ["Quaff Glossy Sticker Paper 150 gsm, waterproof", ["A4", "A3"]],
  ["Vinyl Sticker Paper, matte white, removable", ["A4", "A3"]],
  ["Specialty Board 200 gsm, cream linen finish", ["A4", "Letter"]],
  ["Vellum Board 180 gsm", ["A4", "Letter"]],
];
const ITEMS: [category: string, names: string[]][] = [
  ["specialty", ["PVC Direct Print Sheet for ID Cards", "Sintra Board 3 mm", "Sintra Board 5 mm", "Acrylic Keychain Blank, round 2 in", "Ref Magnet Backing, adhesive 2 x 3 in"]],
  ["lamination", ["Laminating Film 125 microns A4", "Laminating Film 250 microns A4", "Cold Laminating Film, matte, A4 cut sheets", "Cold Laminating Film, glossy, A4 cut sheets", "Laminating Pouch 125 microns, ATM size"]],
  [
    "binding",
    [
      "Wire-O Binding 3:1, 1/4 in, white",
      "Wire-O Binding 3:1, 1/4 in, black",
      "Wire-O Binding 3:1, 3/8 in, white",
      "Wire-O Binding 2:1, 5/8 in, rose gold",
      "Calendar Hanger 12 in",
      "Eyelet, silver 5 mm",
      "Keychain Ring with Chain, silver 25 mm",
      "Lobster Clasp, gold 12 mm",
      "Ring Binder Mechanism, A5 6 rings",
      "Staple Wire No. 35",
    ],
  ],
  [
    "packaging",
    [
      "Clear Sleeve A3",
      "Clear Sleeve A4",
      "OPP Plastic with Adhesive Flap 4 x 6 in",
      "OPP Plastic with Adhesive Flap 9 x 12 in",
      "Gift Box, kraft with window, 6 x 4 x 2 in",
      "Bubble Mailer, pink, 6 x 9 in",
      "Rigid Photo Mailer, white, 9 x 12 in",
      "Thank You Card, printed both sides",
      "Paper Bag, small with twisted handle",
    ],
  ],
  [
    "extra",
    [
      "Backing Board A3",
      "Backing Board A4",
      "Double-sided Foam Tape Square 1 in",
      "Wax Seal Sticker, burgundy with gold flakes",
      "Pearl Head Pin, ivory",
      "Dried Flower Sprig, baby's breath, natural white",
      "Envelope, 5 x 7 in, champagne metallic 120 gsm",
      "Envelope, 5 x 7 in, kraft 120 gsm",
      "Popsicle Stick, natural 11 cm",
      "Wooden Tag, round 2 in with hole",
    ],
  ],
];
const WAITING: [category: string, names: string[]][] = [
  ["paper", ["Kraft Paper 120 gsm", "Holographic Sticker Paper, broken glass pattern", "Transparent Sticker Paper", "Canvas Paper 240 gsm"]],
  ["specialty", ["PET Transparency Sheet, inkjet, frosted", "Magnetic Sheet 0.5 mm with adhesive", "Acrylic Sheet 2 mm"]],
  ["lamination", ["Holographic Cold Laminating Film, sparkle", "Soft Touch Film", "Laminating Film 38 microns"]],
  ["binding", ["Plastic Comb 1/2 in", "Screw Post, brass 10 mm", "Elastic Band Closure, black"]],
  ["packaging", ["Poly Mailer, black 10 x 14 in", "Tissue Paper, blush", "Honeycomb Paper Wrap"]],
  ["extra", ["Glitter Cardstock, champagne gold, single sided", "Washi Tape, floral", "Tassel, mini, gold", "Ribbon Rose, tiny, red"]],
];

/** Lowercase id from a name, so a test can name what it means: "wire-o-binding-3-1-1-4-in-white". */
export const idOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Her shop once it has grown: over 90 materials of every kind, long names, 20
 * with no price, rolls and bottles, 2 printers (one priced per side, one from
 * its bottles), 4 other machines, and 12 products, the oldest with 14 parts.
 * Her latest product was printed on the Epson L18050 at 2 minutes a sheet.
 */
export function fullShop(): Db {
  const materials: Row[] = [
    ...PAPERS.flatMap(([name, sizes], i) => sizes.map((s, j) => material(`${idOf(name)}-${s.toLowerCase()}`, `${name} ${s}`, "paper", 120 + 35 * i + 60 * j, 50, { paper_size: s }))),
    ...ITEMS.flatMap(([category, names], i) => names.map((name, j) => material(idOf(name), name, category, 80 + 15 * i + 12 * j, 20 + 5 * j))),
    // A specialty sheet that can go through the printer
    material("magnetic-sheet-a4", "Magnetic Sheet, printable matte A4", "specialty", 450, 20, { paper_size: "A4" }),
    // Rolls and bottles
    material("jute", "Jute Burlap Ribbon 5 cm", "extra", 58, 2, { unit: "m" }),
    material("satin", "Satin Ribbon 1 cm, dusty rose", "extra", 45, 25, { unit: "m" }),
    material("rope", "Jute Rope 2 mm", "extra", 199, 200, { unit: "m" }),
    material("photo-top", "Nexjet Photo Top Roll 8.5 in", "lamination", 519, 164, { unit: "ft" }),
    material("glue", "Mod Podge Glue, matte finish", "extra", 60, 120, { unit: "ml" }),
    ...["Gold", "Silver", "Rose Gold", "Copper", "Black", "White"].map((c) => material(idOf(`foil ${c}`), `Metallic Transfer Foil, ${c}, 8 x 10 in sheet`, "extra", 150, 10)),
    ...["A4", "A3"].map((s) => material(idOf(`parchment ${s}`), `Parchment Paper 100 gsm, antique ${s}`, "paper", 210, 100, { paper_size: s })),
    ...WAITING.flatMap(([category, names]) => names.map((name) => material(idOf(name), name, category, null, null, category === "paper" ? { paper_size: "A4" } : {}))),
  ];
  const sheet = (label: string, material_id: string, sheets: number, more: Row = {}): Row => ({
    kind: "printed",
    label,
    material_id,
    sheets,
    sides: 1,
    color_mode: "color",
    printer_id: "l18050",
    minutes: 2 * sheets,
    ...more,
  });
  const item = (name: string, quantity = 1, unit = "piece", id = idOf(name)): Row => ({ label: name, material_id: id, quantity, unit });
  const NAMES = [
    "Wall calendar 2027, A3 with hanger and backing board",
    "Photo print 4R",
    "Sticker sheet, floral",
    "ID photo set",
    "Baptism souvenir tag",
    "Debut invitation, champagne with wax seal",
    "Ref magnet, family portrait",
    "Greeting card, Christmas",
    "Planner 2027, A5 ring bound",
    "Calling card, 100 pieces",
    "Notebook, kraft cover",
  ];
  const products = NAMES.map((name, i) =>
    savedProduct({
      id: `prod-${i + 1}`,
      name,
      updated_at: `2026-12-${String(20 - i).padStart(2, "0")}T00:00:00Z`,
      selling_price: 60 + 40 * i,
      parts: [
        sheet("Glossy Photo Paper 230 gsm A4", "glossy-photo-paper-230-gsm-a4", 1),
        item(ITEMS[2][1][i % ITEMS[2][1].length]),
        item(ITEMS[3][1][i % ITEMS[3][1].length]),
      ],
    }),
  );
  products.push(
    savedProduct({
      id: "prod-big",
      name: "Wedding planner box set with keepsakes, ribbons and matching stationery",
      updated_at: "2026-11-02T00:00:00Z",
      minutes_per_piece: 45,
      selling_price: 1800,
      parts: [
        sheet("Cover", "specialty-board-200-gsm-cream-linen-finish-a4", 1),
        sheet("Inside pages", "hard-copy-bondpaper-70-gsm-a4", 24, { sides: 2, spoilage: 1 }),
        sheet("Back", "specialty-board-200-gsm-cream-linen-finish-a4", 1),
        sheet("Save the date insert with vellum overlay", "vellum-board-180-gsm-a4", 2),
        item("Wire-O Binding 2:1, 5/8 in, rose gold"),
        item("Gift Box, kraft with window, 6 x 4 x 2 in"),
        item("Wax Seal Sticker, burgundy with gold flakes", 2),
        item("Dried Flower Sprig, baby's breath, natural white", 3),
        item("Envelope, 5 x 7 in, champagne metallic 120 gsm", 4),
        item("Satin Ribbon 1 cm, dusty rose", 60, "cm", "satin"),
        item("Mod Podge Glue, matte finish", 5, "ml", "glue"),
        item("Thank You Card, printed both sides"),
        { kind: "machine", label: "Cricut Maker 3 cutting machine", machine_id: "cricut", minutes: 12 },
        { kind: "machine", label: "A3 Hot and Cold Laminator", machine_id: "laminator", minutes: 4 },
      ],
    }),
  );
  return {
    ...emptyTables(),
    settings: [{ ...settings }],
    materials,
    printers: [
      machine("l18050", "Epson L18050", "printer", 18, { wear_mode: "direct", wear_per_side: 0.8, printer_price: null, years: null }),
      machine("l3210", "Epson L3210", "printer", 12, { wear_mode: "direct", wear_per_side: 0.4, printer_price: null, years: null, ink_mode: "bottles" }),
      machine("cricut", "Cricut Maker 3 cutting machine", "cutter", 60),
      machine("laminator", "A3 Hot and Cold Laminator", "laminator", 900),
      machine("heat-press", "Heat Press 15 x 15 in, clamshell", "heat_press", 1800),
      machine("wire-o-machine", "Electric Wire-O Punch and Closer", "other", 250),
    ],
    inks: ["Cyan", "Magenta", "Yellow", "Black"].map((name, position) => ({ id: `ink-${position}`, printer_id: "l3210", position, name, bottle_price: 290, bottle_ml: 65 })),
    ink_rates: ["4R", "5R", "A4", "A3", "Letter", "Long"].flatMap((s, i) => [
      { id: `rc-${s}`, printer_id: "l18050", paper_size: s, color_mode: "color", cost_per_side: 1 + 0.6 * i },
      { id: `rb-${s}`, printer_id: "l18050", paper_size: s, color_mode: "bw", cost_per_side: 0.5 + 0.2 * i },
    ]),
    products,
  };
}
