// Renders three synthetic photos of an A3 wire-bound wall calendar
// (cover, one inside page, the binding) for browser tests and the scan
// cost measurement. Run: node scripts/make-test-photos.mjs
import { chromium } from "playwright";
import path from "node:path";

const out = path.join(process.cwd(), "e2e/fixtures");
const page = `
<style>
  body{margin:0;width:1600px;height:1200px;background:linear-gradient(135deg,#8a6f55,#5d4a39);display:flex;align-items:center;justify-content:center;font-family:Georgia,serif}
  .sheet{background:#fbfbf8;box-shadow:0 30px 60px rgba(0,0,0,.45);transform:rotate(-3deg);position:relative}
  .wire{height:34px;background:repeating-linear-gradient(90deg,#222 0 9px,transparent 9px 26px);position:absolute;top:-16px;left:30px;right:30px}
  .hanger{position:absolute;top:-60px;left:50%;width:120px;height:60px;margin-left:-60px;border:6px solid #222;border-bottom:0;border-radius:60px 60px 0 0}
</style>`;
const shots = {
  "calendar-cover": `${page}<body><div class="sheet" style="width:760px;height:1060px">
    <div class="hanger"></div><div class="wire"></div>
    <div style="margin:60px 40px 0;height:720px;background:linear-gradient(160deg,#0b7fa8 0 40%,#f2c200 40% 66%,#c01466 66%)"></div>
    <div style="text-align:center;font-size:96px;font-weight:700;color:#131820;margin-top:40px;letter-spacing:4px">2027</div>
    <div style="text-align:center;font-size:30px;color:#4a5462">Ink Print Studio · Wall Calendar</div></div></body>`,
  "calendar-inside-page": `${page}<body><div class="sheet" style="width:760px;height:1060px">
    <div class="wire"></div>
    <div style="margin:50px 40px 0;height:430px;background:linear-gradient(200deg,#3a7d44,#9fc5a8 60%,#e9e4c8)"></div>
    <div style="text-align:center;font-size:52px;font-weight:700;margin:24px 0 10px">JANUARY 2027</div>
    <div style="margin:0 40px;display:grid;grid-template-columns:repeat(7,1fr);border-top:2px solid #999;border-left:2px solid #999">
      ${Array.from({ length: 35 }, (_, i) => `<div style="height:84px;border-right:2px solid #999;border-bottom:2px solid #999;font-size:22px;padding:4px 6px">${i > 4 && i < 37 ? i - 4 : ""}</div>`).join("")}
    </div></div></body>`,
  "calendar-binding": `${page}<body style="background:linear-gradient(135deg,#7a634d,#4d3d2f)"><div class="sheet" style="width:1400px;height:700px;transform:rotate(-2deg)">
    <div style="position:absolute;top:-40px;left:60px;right:60px;height:110px;background:repeating-linear-gradient(90deg,#d9d9d9 0 18px,#8c8c8c 18px 24px,transparent 24px 58px);border-radius:30px"></div>
    <div style="position:absolute;top:-150px;left:50%;width:240px;height:150px;margin-left:-120px;border:12px solid #c9c9c9;border-bottom:0;border-radius:120px 120px 0 0"></div>
    <div style="margin:110px 50px 0;height:520px;background:linear-gradient(160deg,#0b7fa8 0 40%,#f2c200 40% 66%,#c01466 66%)"></div>
    <div style="position:absolute;bottom:-26px;left:20px;right:-20px;height:26px;background:#bfb7a6"></div></div></body>`,
};

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 1 });
for (const [name, html] of Object.entries(shots)) {
  await p.setContent(html);
  await p.screenshot({ path: path.join(out, `${name}.jpg`), type: "jpeg", quality: 88 });
}
await browser.close();
console.log("photos written to", out);
