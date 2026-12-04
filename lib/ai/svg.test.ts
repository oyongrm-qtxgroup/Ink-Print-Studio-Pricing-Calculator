import { describe, expect, it } from "vitest";
import { fillPlaceholders, fillText, sanitizeSvg, svgDataUrl } from "./svg";

const frame = { viewBox: "0 0 160 100" };

describe("sanitizeSvg", () => {
  it("keeps a plain drawing and sets its frame", () => {
    const out = sanitizeSvg(
      '<svg viewBox="0 0 999 999" width="5000"><rect x="1" y="2" width="10" height="10" fill="#D7262B"/><circle cx="5" cy="5" r="3"/></svg>',
      frame,
    )!;
    expect(out).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" width="160" height="100"><rect x="1" y="2" width="10" height="10" fill="#D7262B"/><circle cx="5" cy="5" r="3"/></svg>',
    );
  });

  it("finds the drawing inside other text, such as a code fence", () => {
    const out = sanitizeSvg('Here you go:\n```svg\n<svg><path d="M0 0L10 10"/><line x1="0" y1="0" x2="1" y2="1"/></svg>\n```', frame);
    expect(out).toContain('<path d="M0 0L10 10"/>');
    expect(out!.endsWith("</svg>")).toBe(true);
  });

  it("removes scripts, styles, embedded documents and images with everything in them", () => {
    const out = sanitizeSvg(
      '<svg><script>alert(1)</script><style>rect{fill:red}</style><foreignObject><div>hi<svg><rect/></svg></div></foreignObject><image href="https://x.test/a.png"/><rect width="1" height="1"/><g/></svg>',
      frame,
    )!;
    expect(out).not.toMatch(/script|style|alert|foreignObject|image|https/i);
    expect(out).toContain("<rect");
  });

  it("removes event handlers and links outside the drawing", () => {
    const out = sanitizeSvg(
      '<svg onload="alert(1)"><a href="javascript:alert(1)"><rect onclick="x()" width="1" height="1"/></a><use href="https://evil.test/#a"/><use href="#shape"/><use xlink:href="&#106;avascript:alert(1)"/><rect fill="url(https://evil.test/x)" width="2" height="2"/><rect fill="url(#grad)" width="3" height="3"/></svg>',
      frame,
    )!;
    expect(out).not.toMatch(/onload|onclick|javascript|evil|alert/i);
    expect(out).toContain('<use href="#shape"/>');
    expect(out).toContain('fill="url(#grad)"');
    expect(out).toContain('<rect width="2" height="2"/>');
  });

  it("keeps text, escaped, and SVG's camelCase names", () => {
    const out = sanitizeSvg(
      '<svg><defs><linearGradient id="g" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/></linearGradient></defs><text x="1" y="2" text-anchor="middle">Year of the Goat &amp; more &lt;3</text><rect width="1" height="1"/></svg>',
      frame,
    )!;
    expect(out).toContain('<linearGradient id="g" gradientUnits="userSpaceOnUse">');
    expect(out).toContain("</linearGradient>");
    expect(out).toContain(">Year of the Goat &amp; more &lt;3</text>");
  });

  it("closes what the model left open and ignores stray closing tags", () => {
    const out = sanitizeSvg('<svg><g><rect width="1" height="1"></circle><g><path d="M0 0"/>', frame)!;
    expect(out).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" width="160" height="100"><g><rect width="1" height="1"><g><path d="M0 0"/></g></rect></g></svg>',
    );
  });

  it("drops anything after the drawing ends", () => {
    const out = sanitizeSvg('<svg><rect width="1" height="1"/></svg><svg><circle r="9"/></svg><script>x</script>', frame)!;
    expect(out).not.toContain("circle");
    expect(out).not.toContain("script");
  });

  it("returns nothing when there is no drawing", () => {
    expect(sanitizeSvg("I cannot draw that.", frame)).toBeNull();
    expect(sanitizeSvg("<svg></svg>", frame)).toBeNull();
    expect(sanitizeSvg("<div><rect/></div>", frame)).toBeNull();
    expect(sanitizeSvg("x".repeat(300_000), frame)).toBeNull();
  });

  it("sets a print template's real size in millimetres", () => {
    const out = sanitizeSvg('<svg width="100%"><rect width="50" height="50"/><path d="M0 0h210"/></svg>', {
      viewBox: "0 0 210 297",
      width: "210mm",
      height: "297mm",
    })!;
    expect(out).toContain('viewBox="0 0 210 297" width="210mm" height="297mm"');
  });
});

describe("placeholders and data URLs", () => {
  it("fills {price} and leaves unknown placeholders", () => {
    expect(fillPlaceholders("<text>{price} · {shop} · {other}</text>", { price: "₱179", shop: "Ink & Print" })).toBe(
      "<text>₱179 · Ink &amp; Print · {other}</text>",
    );
  });

  it("fills captions as plain text, without escaping", () => {
    expect(fillText("{price} each at {shop}", { price: "₱25", shop: "Ink & Print Studio" })).toBe("₱25 each at Ink & Print Studio");
  });

  it("encodes a drawing for an <img>", () => {
    expect(svgDataUrl("<svg/>")).toBe("data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E");
  });
});
