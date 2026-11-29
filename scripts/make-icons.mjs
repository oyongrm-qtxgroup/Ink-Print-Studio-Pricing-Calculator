import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
// Regenerates the PWA icons in public/icons. Run: node scripts/make-icons.mjs
const root = process.cwd();
const font = fs.readFileSync(path.join(root, "node_modules/@fontsource/archivo/files/archivo-latin-ext-800-normal.woff2")).toString("base64");
const html = (size, maskable) => {
  const pad = maskable ? size * 0.18 : size * 0.1;
  const inner = size - pad * 2;
  const r = maskable ? 0 : size * 0.22;
  const bw = inner / 4.6, bh = inner * 0.085, gap = inner * 0.035;
  const stripW = bw * 4 + gap * 3;
  const x0 = (size - stripW) / 2, y0 = pad + inner * 0.12;
  const colors = ["#007FA8", "#C01466", "#F2C200", "#FFFFFF"];
  const bars = colors.map((c, i) => `<rect x="${x0 + i * (bw + gap)}" y="${y0}" width="${bw}" height="${bh}" fill="${c}"/>`).join("");
  return `<!doctype html><html><head><style>@font-face{font-family:A;src:url(data:font/woff2;base64,${font})}html,body{margin:0;background:transparent}</style></head><body>
  <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" rx="${r}" fill="#131820"/>
    ${bars}
    <text x="${size / 2}" y="${pad + inner * 0.86}" text-anchor="middle" font-family="A" font-weight="800" font-size="${inner * 0.68}" fill="#FFFFFF">₱</text>
  </svg></body></html>`;
};
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
const out = path.join(root, "public/icons");
for (const [name, size, maskable] of [["icon-192", 192, false], ["icon-512", 512, false], ["maskable-512", 512, true], ["apple-touch-icon", 180, true]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html(size, maskable));
  await page.evaluate(() => document.fonts.ready);
  await page.locator("svg").screenshot({ path: path.join(out, `${name}.png`), omitBackground: !maskable });
}
await browser.close();
console.log("icons written");
