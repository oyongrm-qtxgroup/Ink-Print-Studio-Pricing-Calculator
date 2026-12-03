// Cleans a drawing the AI wrote as SVG code before it is stored or shown.
// Only plain drawing elements and attributes are kept: no scripts, styles,
// embedded documents, images, event handlers or links outside the drawing.
// The app also shows every drawing as an <img>, where scripts never run, so
// this is a second lock, not the only one.

const ELEMENTS = new Set([
  "svg", "g", "defs", "symbol", "use", "title", "desc",
  "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
  "text", "tspan",
  "lineargradient", "radialgradient", "stop", "pattern", "clippath", "mask",
]);

/** Elements whose content is text, kept (escaped). */
const TEXT_ELEMENTS = new Set(["text", "tspan", "title", "desc"]);

const ATTRIBUTES = new Set([
  "id", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "dx", "dy",
  "width", "height", "d", "points", "transform", "viewbox", "preserveaspectratio",
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin",
  "stroke-dasharray", "stroke-dashoffset", "stroke-opacity", "stroke-miterlimit", "opacity",
  "clip-rule", "clip-path", "mask", "vector-effect", "paint-order",
  "font-family", "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline",
  "letter-spacing", "textlength", "lengthadjust",
  "offset", "stop-color", "stop-opacity", "gradientunits", "gradienttransform", "spreadmethod",
  "patternunits", "patterncontentunits", "patterntransform", "clippathunits", "maskunits", "maskcontentunits",
  "href", "xlink:href", "role", "aria-label",
]);

// Attribute names keep their SVG spelling (camelCase) when written back.
const SPELLING: Record<string, string> = {
  viewbox: "viewBox",
  preserveaspectratio: "preserveAspectRatio",
  textlength: "textLength",
  lengthadjust: "lengthAdjust",
  gradientunits: "gradientUnits",
  gradienttransform: "gradientTransform",
  spreadmethod: "spreadMethod",
  patternunits: "patternUnits",
  patterncontentunits: "patternContentUnits",
  patterntransform: "patternTransform",
  clippathunits: "clipPathUnits",
  maskunits: "maskUnits",
  maskcontentunits: "maskContentUnits",
  lineargradient: "linearGradient",
  radialgradient: "radialGradient",
  clippath: "clipPath",
};

const MAX_INPUT = 200_000;
const MAX_ELEMENTS = 1500;

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16) % 0x110000))
    .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Number(d) % 0x110000))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, "&quot;");

/** A value is kept only if it cannot point outside the drawing or run anything. */
function safeValue(name: string, raw: string): string | null {
  const v = decodeEntities(raw).replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (v.length > 20_000) return null;
  if (name === "href" || name === "xlink:href") return /^#[A-Za-z_][\w.-]{0,80}$/.test(v) ? v : null;
  const compact = v.toLowerCase().replace(/\s+/g, "");
  if (compact.includes("javascript:") || compact.includes("data:") || compact.includes("expression(")) return null;
  // url() only to something inside the drawing: url(#shadow)
  const urls = compact.match(/url\(([^)]*)\)/g) ?? [];
  if (urls.some((u) => !/^url\(['"]?#[a-z_][\w.-]*['"]?\)$/.test(u))) return null;
  return v;
}

const ATTR_RE = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function cleanAttributes(tag: string, raw: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of raw.matchAll(ATTR_RE)) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4];
    if (value === undefined || seen.has(name) || !ATTRIBUTES.has(name)) continue;
    if (name.startsWith("on")) continue;
    if (tag === "svg" && (name === "width" || name === "height" || name === "viewbox")) continue; // set by the caller
    const v = safeValue(name, value);
    if (v === null) continue;
    seen.add(name);
    out.push(`${SPELLING[name] ?? name}="${escapeAttr(v)}"`);
  }
  return out;
}

export interface SvgFrame {
  /** e.g. "0 0 160 100" */
  viewBox: string;
  /** e.g. "210mm" for a print template; the viewBox's own size otherwise. */
  width?: string;
  height?: string;
}

const TOKEN_RE =
  /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<![^>]*>?|<\?[\s\S]*?(?:\?>|$)|<\/?([A-Za-z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</g;

/**
 * The cleaned drawing, or null when the reply holds no usable drawing.
 * The outer <svg> always gets the given viewBox and size and the SVG namespace.
 */
export function sanitizeSvg(input: string, frame: SvgFrame): string | null {
  if (typeof input !== "string" || input.length > MAX_INPUT) return null;
  const start = input.search(/<svg[\s>]/i);
  if (start < 0) return null;
  const src = input.slice(start);

  const out: string[] = [];
  const stack: string[] = [];
  let skipping: { tag: string; depth: number } | null = null;
  let elements = 0;
  let rootClosed = false;

  for (const m of src.matchAll(TOKEN_RE)) {
    if (rootClosed) break;
    const token = m[0];
    const name = m[1]?.toLowerCase();

    if (!name) {
      // Text, comments, CDATA, doctypes, processing instructions, a stray "<".
      if (skipping || token.startsWith("<")) continue;
      const parent = stack.at(-1);
      if (parent && TEXT_ELEMENTS.has(parent)) {
        const text = decodeEntities(token).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
        if (text) out.push(escapeText(text));
      }
      continue;
    }

    const closing = token.startsWith("</");
    const selfClosing = !closing && /\/\s*>$/.test(token);

    if (skipping) {
      if (name === skipping.tag) {
        if (closing) skipping.depth--;
        else if (!selfClosing) skipping.depth++;
        if (skipping.depth === 0) skipping = null;
      }
      continue;
    }

    if (!ELEMENTS.has(name)) {
      // Drop the element and everything inside it (script, style, foreignObject, image ...).
      if (!closing && !selfClosing) skipping = { tag: name, depth: 1 };
      continue;
    }

    if (closing) {
      const at = stack.lastIndexOf(name);
      if (at < 0) continue;
      while (stack.length > at) {
        const t = stack.pop()!;
        out.push(`</${SPELLING[t] ?? t}>`);
      }
      if (stack.length === 0) rootClosed = true;
      continue;
    }

    if (stack.length === 0 && name !== "svg") continue;
    if (++elements > MAX_ELEMENTS) return null;

    const attrs = cleanAttributes(name, (m[2] ?? "").replace(/\/\s*$/, ""));
    if (stack.length === 0) {
      attrs.unshift(
        'xmlns="http://www.w3.org/2000/svg"',
        `viewBox="${escapeAttr(frame.viewBox)}"`,
        `width="${escapeAttr(frame.width ?? frame.viewBox.split(/\s+/)[2])}"`,
        `height="${escapeAttr(frame.height ?? frame.viewBox.split(/\s+/)[3])}"`,
      );
    }
    const tag = SPELLING[name] ?? name;
    if (selfClosing) {
      out.push(`<${tag}${attrs.length ? " " + attrs.join(" ") : ""}/>`);
      if (stack.length === 0) rootClosed = true;
    } else {
      out.push(`<${tag}${attrs.length ? " " + attrs.join(" ") : ""}>`);
      stack.push(name);
    }
  }

  while (stack.length) {
    const t = stack.pop()!;
    out.push(`</${SPELLING[t] ?? t}>`);
  }
  if (elements < 2) return null; // an empty frame is not a drawing
  return out.join("");
}

/** Put her price and similar values into a drawing's {price} placeholders. */
export function fillPlaceholders(svg: string, values: Record<string, string>): string {
  return svg.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? escapeText(values[key]) : whole));
}

/** The same for plain text, such as a caption to copy: nothing is escaped. */
export function fillText(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? values[key] : whole));
}

/** A drawing as an <img> source. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
