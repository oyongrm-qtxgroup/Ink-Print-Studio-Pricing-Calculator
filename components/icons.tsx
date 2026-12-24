// Line icons on a 24px grid, drawn in the text color. Decorative: always hidden
// from screen readers, so they never change a button's or link's name.
import type { Category, MachineKind } from "@/lib/types";

const PATHS = {
  // navigation
  products: (
    <>
      <path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z" />
      <circle cx="7" cy="7" r="1.3" />
    </>
  ),
  materials: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="8" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" />
    </>
  ),
  settings: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  sales: (
    <>
      <path d="M3 3v18h18" />
      <path d="M7 15l4-4 3 3 6-7" />
    </>
  ),
  bulb: (
    <>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.9V16h5v-.2c0-.8.4-1.5 1-1.9A6 6 0 0 0 12 3z" />
    </>
  ),
  check: <path d="M20 6L9 17l-5-5" />,
  cart: (
    <>
      <circle cx="9" cy="20" r="1.4" />
      <circle cx="18" cy="20" r="1.4" />
      <path d="M2 3h3l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.8a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </>
  ),
  back: <path d="M15 18l-6-6 6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  camera: (
    <>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </>
  ),
  // kinds of material
  paper: (
    <>
      <rect x="7" y="3" width="12" height="16" rx="1.5" />
      <path d="M5 7v12.5A1.5 1.5 0 0 0 6.5 21H15" />
    </>
  ),
  specialty: (
    <>
      <path d="M12 3l9 4.5-9 4.5-9-4.5z" />
      <path d="M3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5" />
    </>
  ),
  lamination: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="1.5" />
      <path d="M8.5 10.5l4-4M8.5 15.5l9-9" />
    </>
  ),
  binding: (
    <>
      <rect x="7" y="4" width="13" height="17" rx="1.5" />
      <path d="M4 7.5h5M4 12h5M4 16.5h5" />
    </>
  ),
  extra: (
    <>
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
      <path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" />
    </>
  ),
  packaging: (
    <>
      <path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7z" />
      <path d="M3.3 7L12 12l8.7-5M12 22V12" />
    </>
  ),
  // machines
  registration: (
    <>
      <circle cx="12" cy="12" r="5" />
      <path d="M12 2v20M2 12h20" />
    </>
  ),
  printer: (
    <>
      <path d="M6 9V3h12v6" />
      <rect x="2" y="9" width="20" height="8" rx="2" />
      <rect x="6" y="14" width="12" height="7" />
    </>
  ),
  laminator: (
    <>
      <rect x="3" y="7" width="18" height="6" rx="3" />
      <path d="M7 13v6h10v-6M8 4h8" />
    </>
  ),
  cutter: (
    <>
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12" />
    </>
  ),
  heat_press: (
    <>
      <path d="M5 5h14v5H5z" />
      <path d="M12 10v3" />
      <rect x="3" y="16" width="18" height="4" rx="1" />
    </>
  ),
  machine: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  // shop costs
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  shop: (
    <>
      <path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
      <path d="M9 21v-7h6v7" />
    </>
  ),
  wear: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" />,
  power: <path d="M13 2L3 14h9l-1 8 10-12h-9z" />,
  // products
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="16" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  sticker: (
    <>
      <path d="M15 21H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v9z" />
      <path d="M15 21v-3a3 3 0 0 1 3-3h3" />
    </>
  ),
  invitation: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 8l9 6 9-6" />
    </>
  ),
  card: (
    <>
      <path d="M12 4v16" />
      <rect x="3" y="4" width="18" height="16" rx="2" />
    </>
  ),
  book: (
    <>
      <path d="M5 4h11a3 3 0 0 1 3 3v14H8a3 3 0 0 1-3-3z" />
      <path d="M5 18a3 3 0 0 1 3-3h11" />
    </>
  ),
  idcard: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <circle cx="8" cy="12" r="2.5" />
      <path d="M13 10h5M13 14h4" />
    </>
  ),
  magnet: (
    <>
      <path d="M5 3h4v8a3 3 0 0 0 6 0V3h4v8a7 7 0 0 1-14 0z" />
      <path d="M5 7h4M15 7h4" />
    </>
  ),
  keychain: (
    <>
      <circle cx="7" cy="7" r="4" />
      <path d="M10 10l2 2" />
      <path d="M12 12h7a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z" />
    </>
  ),
  photo: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="2" />
      <path d="M21 16l-5-5-9 9" />
    </>
  ),
  receipt: (
    <>
      <path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  // expenses
  truck: (
    <>
      <path d="M2 5h12v11H2zM14 9h4l4 4v3h-8" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  megaphone: <path d="M3 10v4h4l9 5V5l-9 5zM19 9.5a4 4 0 0 1 0 5" />,
  dots: (
    <>
      <circle cx="5.5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="18.5" cy="12" r="1" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  // A bundle: three boxes stacked, sold as one.
  bundle: (
    <>
      <rect x="2.5" y="12.5" width="9" height="8" rx="1.5" />
      <rect x="12.5" y="12.5" width="9" height="8" rx="1.5" />
      <rect x="7.5" y="3.5" width="9" height="8" rx="1.5" />
      <path d="M12 3.5v3M7 12.5v3M17 12.5v3" />
    </>
  ),
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24, strokeWidth = 1.75 }: { name: IconName; size?: number; strokeWidth?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

/** The glyph for each kind of material. */
export const CATEGORY_ICON: Record<Category, IconName> = {
  paper: "paper",
  specialty: "specialty",
  lamination: "lamination",
  binding: "binding",
  packaging: "packaging",
  extra: "extra",
};

/** The glyph for each kind of machine. */
export const MACHINE_ICON: Record<MachineKind, IconName> = {
  printer: "printer",
  laminator: "laminator",
  cutter: "cutter",
  heat_press: "heat_press",
  other: "machine",
};

/** A glyph for a product, from its kind. */
export function productIcon(type: string | null): IconName {
  switch (type) {
    case "Calendar":
      return "calendar";
    case "Sticker sheet":
      return "sticker";
    case "Invitation set":
      return "invitation";
    case "Greeting card":
      return "card";
    case "Planner":
    case "Notebook":
      return "book";
    case "Photo print":
    case "ID photo":
      return "photo";
    case "ID card":
    case "Calling card":
      return "idcard";
    case "Ref magnet":
      return "magnet";
    case "Keychain":
      return "keychain";
    default:
      return "paper";
  }
}
