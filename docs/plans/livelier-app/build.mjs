// Writes the board's files into project/. ASSETS maps local names to uploaded addresses (assets.json).
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { PLACES, THINGS, SEASONS, C, catSvg, parol } from './art.mjs';
const LOCAL = process.argv[2] === 'local';
const up = existsSync('assets.json') ? JSON.parse(readFileSync('assets.json', 'utf8')) : {};
mkdirSync('things', { recursive: true });
for (const [k, v] of Object.entries({ ...THINGS, ...Object.fromEntries(Object.entries(SEASONS).map(([k, v]) => ['season-' + k, v])) })) writeFileSync(`things/${k}.svg`, v);
const url = (f) => (LOCAL ? (f.endsWith('.css') ? '../' + f : '../things/' + f) : up[f] || (() => { throw new Error('not uploaded: ' + f); })());

const DISPLAY = "font-family: 'Bricolage Grotesque', 'Helvetica Neue', Arial, sans-serif";
const BODY = "font-family: 'IBM Plex Sans', 'Segoe UI', Helvetica, Arial, sans-serif";
const page = ({ title, w, h, body, logic, props = '', bg = 'transparent' }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="${url('alive.css')}">
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700;800&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
body{margin:0}
</style>
</helmet>
${body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{${props}"$preview":{"width":${w},"height":${h}}}'>
${logic || 'class Component extends DCLogic {\nrenderVals() { return {}; }\n}'}
</script>
</body>
</html>
`;
const out = (name, s) => writeFileSync(`project/${name}.dc.html`, s);

// ---------- Scene ----------
const flag = (k) => 'is' + k[0].toUpperCase() + k.slice(1);
out('Scene', page({
  title: 'The day’s place', w: 390, h: 236,
  props: '"place":{"editor":"enum","options":["parol","fiesta","island","kites","rain","press"],"default":"parol"},',
  body: `<div style="width: 100%; height: 100%; min-height: 40px; overflow: hidden">
${PLACES.map((p) => `<sc-if value="{{${flag(p.key)}}}" hint-placeholder-val="{{${p.key === 'parol'}}}">${p.art}</sc-if>`).join('\n')}
</div>`,
  logic: `class Component extends DCLogic {
renderVals() {
  const p = this.props.place ?? 'parol';
  return { ${PLACES.map((p) => `${flag(p.key)}: p === '${p.key}'`).join(', ')} };
}
}`,
}));

// ---------- shared bits ----------
const ico = (d, s = 24, w = 1.75, x = '') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex: none"${x}><path d="${d}"/></svg>`;
const BACK = 'M15 18l-6-6 6-6', PLUS = 'M12 5v14M5 12h14';
const B = 'border: 0; background: none; color: inherit; font: inherit; cursor: pointer; padding: 0; text-align: left';
const PRIMARY = 'display: flex; align-items: center; justify-content: center; min-height: 52px; width: 100%; border: 0; border-radius: 14px; background: #00739F; color: #FFFFFF; font: inherit; font-size: 17px; font-weight: 600; cursor: pointer';
const H2 = `margin: 0; ${DISPLAY}; font-size: 20px; font-weight: 700; letter-spacing: -0.01em; line-height: 1.15`;
const chips = (list) => `<div role="group" aria-label="Show" style="display: flex; gap: 8px; overflow-x: auto; margin: 0 -16px; padding: 2px 16px; scrollbar-width: none"><sc-for list="{{${list}}}" as="c" hint-placeholder-count="3"><button type="button" aria-pressed="{{c.on}}" onClick="{{c.pick}}" style="flex: none; min-height: 44px; padding: 0 15px; border-radius: 999px; border: 1.5px solid {{c.line}}; background: {{c.bg}}; color: {{c.fg}}; font: inherit; font-size: 15.5px; font-weight: 600; white-space: nowrap; cursor: pointer">{{c.label}}</button></sc-for></div>`;

// The studio's heart of tiles, as in the badge. Tiles fly in and lock.
const heart = (w, onDark) => { const t = (cls, d, f) => `<g class="${cls}"><path d="${d}" fill="${f}"/></g>`; const q = (x, y, r = 88) => `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;
  return `<svg width="${w}" height="${Math.round(w * 0.665)}" viewBox="440 590 565 376" role="img" aria-label="The studio's heart" style="display: block; overflow: visible"><g class="al-beat">${onDark ? '<path d="M553 594L509 639L553 688L503 731L728 957L998 688L904 594L816 682L728 594L641 682Z" fill="#FCF1E4" stroke="#FCF1E4" stroke-width="16" stroke-linejoin="round" class="al-pop" style="animation-delay: .95s"/>' : ''}${t('al-t1', 'M553 600L641 688L553 775L509 731L553 688L509 644Z', C.m)}${t('al-t2', q(728, 688), C.b)}${t('al-t2', q(904, 688), C.y)}${t('al-t1', q(641, 775), C.v)}${t('al-t3', q(816, 775), C.o)}${t('al-t3', q(728, 862), '#1D1C1A')}${t('al-t1', q(469, 613, 11), C.m)}${t('al-t1', q(469, 668, 22), C.m)}</g></svg>`; };
const confetti = (n, h, clear) => { const cs = [C.m, C.b, C.y, C.o, C.v]; let s = `<div aria-hidden="true" style="position: absolute; inset: 0; overflow: hidden; pointer-events: none">`; for (let i = 0; i < n; i++) { const x = (i * 61) % 100, y = (i * 37 + 11) % h, r = 6 + (i % 4) * 2.5; if (clear && x > 7 && x < 90 && y > 225 && y < 545) continue; s += `<i class="al-c${(i % 3) + 1}" style="position: absolute; left: ${x}%; top: ${y}px; display: block; width: ${r}px; height: ${r}px; background: ${cs[i % 5]}; rotate: 45deg; animation-delay: ${((i * 7) % 12) / 20}s"></i>`; } return s + '</div>'; };
const receipt = `<div style="position: relative; width: 250px; margin: 0 auto"><div aria-hidden="true" style="position: relative; z-index: 1; height: 16px; border-radius: 8px; background: #3B2C63; box-shadow: inset 0 -5px 0 #0E0C1F"></div><div style="overflow: hidden; margin: -6px 12px 0; position: relative; z-index: 2"><div class="al-print" style="background: #FFFFFF; color: #17191D; padding: 16px 16px 14px; font-size: 14px; line-height: 1.4; clip-path: polygon(0 0, 100% 0, 100% calc(100% - 7px), 93.75% 100%, 87.5% calc(100% - 7px), 81.25% 100%, 75% calc(100% - 7px), 68.75% 100%, 62.5% calc(100% - 7px), 56.25% 100%, 50% calc(100% - 7px), 43.75% 100%, 37.5% calc(100% - 7px), 31.25% 100%, 25% calc(100% - 7px), 18.75% 100%, 12.5% calc(100% - 7px), 6.25% 100%, 0 calc(100% - 7px))"><div style="display: flex; justify-content: space-between; gap: 8px"><b>{{done.who}}</b><span style="color: #505866; white-space: nowrap">24 Dec</span></div><div style="color: #505866">{{done.what}}</div><div style="display: flex; justify-content: space-between; align-items: baseline; margin-top: 8px; padding-top: 8px; border-top: 1.5px dashed #C9CED6"><span>{{done.state}}</span><b style="${DISPLAY}; font-size: 22px; font-variant-numeric: tabular-nums">{{done.amount}}</b></div><div aria-hidden="true" style="height: 8px"></div></div></div></div>`;

// ---------- header with the day's place ----------
const head = `<header style="position: relative; height: 236px; overflow: hidden; background: #3A1B66">
<div style="position: absolute; inset: 0"><dc-import name="Scene" place="{{place}}" hint-size="390px,236px"></dc-import></div>
<button type="button" onClick="{{askCat}}" aria-label="Ask the shop cat" style="${B}; position: absolute; left: 0; right: 0; top: 88px; height: 128px"></button>
<div style="position: absolute; left: 16px; top: 20px; right: 76px; color: {{ink}}; pointer-events: none"><h1 style="margin: 0; ${DISPLAY}; font-size: 32px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.05">{{title}}</h1><div style="margin-top: 5px; font-size: 15px; font-weight: 500; color: {{soft}}">{{aside}}</div></div>
<button type="button" onClick="{{openPlaces}}" aria-label="Choose the place" style="position: absolute; right: 14px; top: 16px; width: 44px; height: 44px; border: 0; border-radius: 50%; background: #17191DD9; color: #FFFFFF; display: flex; align-items: center; justify-content: center; cursor: pointer">${ico('M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15.500 9h.01', 22, 1.9)}</button>
<sc-if value="{{noTip}}" hint-placeholder-val="{{true}}"><span aria-hidden="true" style="position: absolute; left: 14px; bottom: 30px; padding: 4px 12px; border-radius: 14px 14px 14px 3px; background: #FFFFFF; color: #17191D; font-size: 14px; font-weight: 600; box-shadow: 0 2px 8px rgb(0 0 0 / 0.22); pointer-events: none">Ask the cat</span></sc-if><sc-if value="{{hasTip}}" hint-placeholder-val="{{false}}"><div role="status" class="al-pop" style="position: absolute; left: 14px; right: 14px; bottom: 30px; display: flex; align-items: center; gap: 8px; padding: 9px 8px 9px 12px; border-radius: 16px; background: #FFFFFF; color: #17191D; box-shadow: 0 6px 16px rgb(0 0 0 / 0.24)"><span style="flex: none; margin: -14px 0 0 -2px">${catSvg('happy', 38)}</span><span style="flex: 1; min-width: 0; font-size: 14.5px; line-height: 1.35">{{tip}}</span><button type="button" onClick="{{closeTip}}" aria-label="Close" style="${B}; flex: none; width: 44px; height: 44px; margin: -6px 0; display: flex; align-items: center; justify-content: center; color: #505866">${ico('M6 6l12 12M18 6L6 18', 20, 2)}</button></div></sc-if>
</header>`;
const sheetTop = 'position: relative; margin-top: -20px; border-radius: 22px 22px 0 0; background: #FFFFFF; padding: 18px 16px 0; display: flex; flex-direction: column; gap: 14px';

// ---------- screens ----------
const products = `<sc-if value="{{isProducts}}" hint-placeholder-val="{{true}}"><div style="${sheetTop}">
<section aria-label="Average margin" style="background: #F3F5F7; border-radius: 16px; padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 10px"><div style="display: flex; justify-content: space-between; align-items: baseline; gap: 10px"><span style="font-size: 15px; font-weight: 500; color: #505866">Average margin</span><b style="${DISPLAY}; font-size: 32px; font-weight: 700; line-height: 1; color: #187545; font-variant-numeric: tabular-nums">{{avg}}</b></div>
<div aria-hidden="true" style="display: flex; gap: 3px; height: 16px"><sc-for list="{{patches}}" as="p" hint-placeholder-count="24"><i class="al-grow" style="flex: 1; border-radius: 3px; background: {{p.color}}; box-shadow: {{p.edge}}; animation-delay: {{p.delay}}"></i></sc-for></div><small style="font-size: 13.5px; color: #505866">{{stripNote}}</small></section>
${chips('shows')}
<div><sc-for list="{{rows}}" as="p" hint-placeholder-count="8"><button type="button" class="al-rise" onClick="{{p.open}}" style="${B}; display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; gap: 12px; align-items: center; width: 100%; padding: 11px 0; border-bottom: 1px solid #E3E7EC; animation-delay: {{p.delay}}"><img src="{{p.pic}}" alt="" style="width: 56px; height: 56px; border-radius: 14px; display: block"><span style="display: block; min-width: 0"><span style="display: block; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere">{{p.name}}</span><span style="display: block; margin-top: 2px; font-size: 14px; color: {{p.noteColor}}">{{p.note}}</span></span><span style="padding: 4px 11px; border-radius: 999px; font-size: 14px; font-weight: 600; white-space: nowrap; background: {{p.tint}}; color: {{p.tone}}">{{p.pill}}</span></button></sc-for></div>
</div></sc-if>`;

const seasonCard = (s) => `<button type="button" class="al-rise" onClick="{{noIdeas}}" style="${B}; position: relative; display: block; width: 100%; min-height: 132px; border-radius: 18px; overflow: hidden; background: ${s.bg}; color: #FFFFFF; animation-delay: ${s.d}s"><img src="${url(`season-${s.k}.svg`)}" alt="" style="position: absolute; right: 4px; top: 0; width: 132px; height: 132px"><span style="display: block; position: relative; padding: 14px 140px 14px 16px"><span style="display: block; font-weight: 600; font-size: 16px; line-height: 1.25">${s.n}</span><span style="display: block; font-size: 14px; color: ${s.soft}">${s.date}</span><span style="display: flex; align-items: baseline; gap: 6px; margin-top: 8px"><b style="${DISPLAY}; font-size: 36px; font-weight: 800; line-height: 1">${s.left}</b><span style="font-size: 14px">days to go</span></span><span style="display: block; margin-top: 4px; font-size: 14px; color: ${s.soft}">${s.ideas}</span></span></button>`;
const ideas = `<sc-if value="{{isIdeas}}" hint-placeholder-val="{{false}}"><div style="${sheetTop}">
<section style="background: #FFF3C4; border-radius: 18px; padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 12px"><div style="display: flex; gap: 12px; align-items: flex-end"><div style="flex: 1"><h2 style="${H2}">Someone asked for something?</h2><p style="margin: 6px 0 0; font-size: 14.5px; line-height: 1.4; color: #4F4320">Tell the AI what they want. You get ideas with a picture, the recipe, the price and the profit.</p></div><span style="flex: none; margin-bottom: -4px">${catSvg('awake', 66)}</span></div><div style="display: flex; flex-wrap: wrap; gap: 8px">${['Birthday', 'Wedding', 'Baptism', 'Type your own'].map((t, i) => `<button type="button" onClick="{{noAsk}}" style="min-height: 44px; padding: 0 15px; border-radius: 999px; border: 1.5px ${i === 3 ? 'dashed #00739F' : 'solid #8A7A3C'}; background: #FFFFFF; color: ${i === 3 ? '#00739F' : '#17191D'}; font: inherit; font-size: 15px; cursor: pointer">${t}</button>`).join('')}</div></section>
<h2 style="${H2}; margin-top: 6px">Coming up</h2>
${[{ k: 'newyear', n: 'New Year 2027', date: 'Friday, 1 January', left: 8, ideas: '6 ideas ready', bg: '#2A1B5E', soft: '#DCD2FA', d: 0.05 }, { k: 'chinese', n: 'Chinese New Year 2027', date: 'Saturday, 6 February', left: 44, ideas: '4 ideas ready', bg: '#8F1230', soft: '#FFD9D2', d: 0.13 }, { k: 'valentine', n: 'Valentine’s Day 2027', date: 'Sunday, 14 February', left: 52, ideas: 'No ideas yet', bg: '#6A2583', soft: '#F6D9F3', d: 0.21 }].map(seasonCard).join('\n')}
</div></sc-if>`;

const sales = `<sc-if value="{{isSales}}" hint-placeholder-val="{{false}}"><div style="${sheetTop}">
<div role="group" aria-label="Sales or expenses" style="display: flex; background: #F3F5F7; border-radius: 12px; padding: 4px; gap: 4px"><button type="button" aria-pressed="true" style="flex: 1; min-height: 44px; border: 0; border-radius: 9px; background: #FFFFFF; color: #17191D; box-shadow: 0 0 0 1.5px #8A93A0; font: inherit; font-weight: 600; cursor: pointer">Sales</button><button type="button" aria-pressed="false" onClick="{{noExpenses}}" style="flex: 1; min-height: 44px; border: 0; border-radius: 9px; background: transparent; color: #505866; font: inherit; font-weight: 600; cursor: pointer">Expenses</button></div>
<section><h2 style="${H2}">Sales by month</h2><p style="margin: 4px 0 0; font-size: 14px; color: #505866">{{chartNote}}</p>
<div style="position: relative; height: 176px; margin: 14px 0 0 36px">${['₱16K', '₱8K', '₱0'].map((t, i) => `<div style="position: absolute; left: 0; right: 0; top: ${i * 50}%; border-top: 1px solid #E3E7EC"><span style="position: absolute; right: calc(100% + 6px); top: -9px; font-size: 12px; color: #505866">${t}</span></div>`).join('')}<div style="position: absolute; inset: 0; display: flex"><sc-for list="{{months}}" as="m" hint-placeholder-count="12"><button type="button" onClick="{{m.pick}}" aria-label="{{m.say}}" style="${B}; flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: flex-end"><sc-if value="{{m.best}}" hint-placeholder-val="{{false}}"><svg class="al-pop" style="flex: none; overflow: visible; animation-delay: .75s" width="30" height="34" viewBox="-16 -14 32 36" aria-hidden="true">${parol(9.5, C.y, C.m)}</svg></sc-if><i class="al-grow" style="flex: none; display: block; width: 18px; height: {{m.h}}; border-radius: 5px 5px 0 0; background: {{m.color}}; animation-delay: {{m.delay}}"></i></button></sc-for></div></div>
<div aria-hidden="true" style="display: flex; margin-left: 36px"><sc-for list="{{months}}" as="m" hint-placeholder-count="12"><span style="flex: 1; text-align: center; padding-top: 4px; font-size: 12px; font-weight: {{m.weight}}; color: {{m.ink}}">{{m.label}}</span></sc-for></div></section>
<section aria-label="This month" style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px"><sc-for list="{{kpis}}" as="k" hint-placeholder-count="4"><div class="al-rise" style="border-radius: 16px; padding: 12px 14px; background: {{k.bg}}; animation-delay: {{k.delay}}"><span style="display: block; font-size: 14px; font-weight: 500; color: {{k.soft}}">{{k.label}}</span><b style="display: block; margin-top: 2px; ${DISPLAY}; font-size: 23px; font-weight: 700; color: {{k.fg}}; font-variant-numeric: tabular-nums">{{k.value}}</b><small style="display: block; font-size: 13px; color: {{k.soft}}">{{k.note}}</small></div></sc-for></section>
<section style="display: flex; flex-direction: column; gap: 12px"><h2 style="${H2}; margin-top: 6px">Most popular</h2><sc-for list="{{popular}}" as="p" hint-placeholder-count="4"><div style="display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 12px; align-items: center"><img src="{{p.pic}}" alt="" style="width: 48px; height: 48px; border-radius: 12px; display: block"><div><div style="display: flex; justify-content: space-between; gap: 10px; font-size: 15px"><b style="font-weight: 600">{{p.name}}</b><span style="white-space: nowrap">{{p.pieces}}</span></div><span aria-hidden="true" style="display: block; margin-top: 6px; height: 10px; border-radius: 5px; background: #E8EAED; overflow: hidden"><i class="al-fill" style="display: block; height: 100%; width: {{p.w}}; border-radius: 5px; background: {{p.color}}; animation-delay: {{p.delay}}"></i></span></div></div></sc-for></section>
</div></sc-if>`;

const orders = `<sc-if value="{{isOrders}}" hint-placeholder-val="{{false}}"><div style="${sheetTop}">
<sc-if value="{{owes}}" hint-placeholder-val="{{true}}"><div style="background: #FBEFD2; border-radius: 14px; padding: 12px 14px; font-size: 15px"><b>{{owedText}} not paid yet</b>, from {{owedFrom}}.</div></sc-if>
<sc-if value="{{allPaid}}" hint-placeholder-val="{{false}}"><div class="al-pop" style="background: #DDF2E6; border-radius: 14px; padding: 10px 14px; display: flex; align-items: center; gap: 12px; font-size: 15px"><span style="flex: none">${catSvg('happy', 44)}</span><span><b>Everyone has paid.</b> Nothing to follow up.</span></div></sc-if>
${chips('periods')}
<div><sc-for list="{{orderRows}}" as="o" hint-placeholder-count="6"><button type="button" class="al-rise" onClick="{{o.open}}" style="${B}; position: relative; display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; gap: 12px; align-items: start; width: 100%; padding: 12px 0; border-bottom: 1px solid #E3E7EC; animation-delay: {{o.delay}}"><img src="{{o.pic}}" alt="" style="width: 56px; height: 56px; border-radius: 14px; display: block"><span style="display: block; min-width: 0"><span style="display: block; font-weight: 600">{{o.who}}</span><span style="display: block; font-size: 14px; color: #505866">{{o.day}}</span><span style="display: block; font-size: 14px; color: #505866">{{o.what}}</span><sc-if value="{{o.partly}}" hint-placeholder-val="{{false}}"><span style="display: block; font-size: 14px; color: #505866">{{o.balance}}</span></sc-if></span><span style="display: flex; flex-direction: column; align-items: flex-end; gap: 8px"><b style="font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums">{{o.amount}}</b><sc-if value="{{o.paid}}" hint-placeholder-val="{{true}}"><span style="display: block; transform: rotate(-7deg)"><span class="{{o.stamp}}" style="display: block; padding: 1px 8px; border: 2px solid #187545; border-radius: 5px; color: #187545; ${DISPLAY}; font-size: 13px; font-weight: 800">Paid</span></span></sc-if><sc-if value="{{o.unpaid}}" hint-placeholder-val="{{false}}"><span style="padding: 4px 11px; border-radius: 999px; background: #FBEFD2; color: #7A4E00; font-size: 14px; font-weight: 600; white-space: nowrap">{{o.pill}}</span></sc-if></span></button></sc-for></div>
</div></sc-if>`;

const product = `<sc-if value="{{isProduct}}" hint-placeholder-val="{{false}}"><div>
<div style="position: relative; height: 252px; overflow: hidden; background: {{pd.ground}}"><svg width="390" height="252" viewBox="0 0 390 252" aria-hidden="true" style="position: absolute; inset: 0">${Array.from({ length: 26 }, (_, i) => { const x = 22 + (i % 7) * 58 + ((i * 29) % 31) - 15, y = 26 + Math.floor(i / 7) * 62 + ((i * 41) % 37) - 18, r = 4 + ((i * 5) % 4) * 2.5; return `<path class="al-twinkle" style="animation-delay: ${-(i % 7) * 0.7}s" d="M${x} ${y - r}l${r} ${r}l${-r} ${r}l${-r} ${-r}z" fill="#fff" opacity=".6"/>`; }).join('')}</svg>
<button type="button" onClick="{{back}}" aria-label="Back" style="position: absolute; left: 12px; top: 16px; width: 44px; height: 44px; border: 0; border-radius: 50%; background: #FFFFFF; color: #00739F; display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 2">${ico(BACK, 24, 2.25)}</button>
<img class="al-pop" src="{{pd.pic}}" alt="" style="position: absolute; left: 97px; top: 14px; width: 196px; height: 196px; border-radius: 26px">
<div style="position: absolute; right: 14px; bottom: 18px"><sc-if value="{{pd.good}}" hint-placeholder-val="{{true}}"><div class="al-hop">${catSvg('happy', 80)}</div></sc-if><sc-if value="{{pd.thin}}" hint-placeholder-val="{{false}}"><div class="al-hop">${catSvg('awake', 80)}</div></sc-if><sc-if value="{{pd.bad}}" hint-placeholder-val="{{false}}"><div class="al-hop">${catSvg('worry', 80)}</div></sc-if></div></div>
<div style="${sheetTop}"><h1 style="margin: 0; ${DISPLAY}; font-size: 24px; font-weight: 800; letter-spacing: -0.015em; line-height: 1.15; text-wrap: balance">{{pd.name}}</h1>
<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 10px"><div><span style="font-size: 14px; font-weight: 600; color: #505866">Profit per piece</span><b style="display: block; margin-top: 4px; ${DISPLAY}; font-size: 44px; font-weight: 800; letter-spacing: -0.02em; line-height: 1; color: {{pd.tone}}; font-variant-numeric: tabular-nums">{{pd.profit}}</b></div><span style="padding: 4px 11px; border-radius: 999px; font-size: 14px; font-weight: 600; white-space: nowrap; background: {{pd.tint}}; color: {{pd.tone}}">{{pd.margin}}</span></div>
<div aria-hidden="true" style="display: flex; height: 26px; gap: 2px; border-radius: 7px; overflow: hidden"><i style="width: {{pd.costW}}; background: #17191D"></i><i style="flex: 1; background: {{pd.bar}}"></i></div>
<div style="display: flex; gap: 16px; margin-top: -6px; font-size: 14px; color: #505866"><span>Cost {{pd.cost}}</span><span>Price {{pd.price}}</span></div>
<div style="display: flex; flex-direction: column; background: #F3F5F7; border-radius: 16px; padding: 14px 16px 8px"><div style="display: flex; justify-content: space-between; align-items: baseline"><label for="try" style="font-size: 15px; font-weight: 600">Try another price</label><b style="${DISPLAY}; font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums">{{pd.price}}</b></div><input id="try" type="range" min="{{pd.min}}" max="{{pd.max}}" step="{{pd.step}}" value="{{pd.value}}" onChange="{{pd.slide}}" style="width: 100%; height: 44px; margin: 0; accent-color: #00739F"></div>
<div role="status" style="display: flex; gap: 10px; align-items: center; border-radius: 14px; padding: 12px 14px; font-size: 15px; background: {{pd.tint}}">{{pd.says}}</div>
</div></div></sc-if>`;

// ---------- sheets and moments ----------
const over = (inner, label) => `<div style="position: absolute; inset: 0; z-index: 10; background: rgb(0 0 0 / 0.45); display: flex; align-items: flex-end"><section aria-label="${label}" class="al-sheet" style="width: 100%; max-height: 94%; overflow-y: auto; scrollbar-width: none; box-sizing: border-box; background: #FFFFFF; border-radius: 22px 22px 0 0; padding: 16px 16px 18px; display: flex; flex-direction: column; gap: 14px">${inner}</section></div>`;
const sheetHead = (t) => `<div style="display: flex; align-items: center; justify-content: space-between"><h2 style="${H2}; font-size: 22px">${t}</h2><button type="button" onClick="{{close}}" style="${B}; min-height: 44px; padding: 0 4px; color: #00739F; font-weight: 600">Close</button></div>`;
const sw = (label, note, val, fn) => `<button type="button" aria-pressed="{{${val}.on}}" onClick="{{${fn}}}" style="${B}; display: flex; align-items: center; gap: 12px; min-height: 52px; width: 100%"><span style="flex: 1"><span style="display: block; font-weight: 600">${label}</span><span style="display: block; font-size: 14px; color: #505866">${note}</span></span><span aria-hidden="true" style="flex: none; width: 52px; height: 30px; border-radius: 15px; background: {{${val}.bg}}; padding: 3px; box-sizing: border-box; display: flex; justify-content: {{${val}.side}}"><i style="width: 24px; height: 24px; border-radius: 50%; background: #FFFFFF"></i></span></button>`;
const places = `<sc-if value="{{sheetPlaces}}" hint-placeholder-val="{{false}}">${over(`${sheetHead('Today’s place')}
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px"><sc-for list="{{placeCards}}" as="p" hint-placeholder-count="6"><button type="button" aria-pressed="{{p.on}}" onClick="{{p.use}}" style="${B}; display: block; border-radius: 16px; overflow: hidden; box-shadow: {{p.ring}}"><span style="display: block; height: 98px; overflow: hidden"><dc-import name="Scene" place="{{p.key}}" hint-size="173px,98px"></dc-import></span><span style="display: block; padding: 8px 12px 10px; font-size: 15px; font-weight: 600">{{p.name}}</span></button></sc-for></div>
<div style="border-top: 1px solid #E3E7EC; padding-top: 6px">${sw('A new place every day', 'Each morning opens somewhere else', 'daily', 'flipDaily')}${sw('Movement', 'Turn off to keep the pictures still', 'moving', 'flipMove')}</div>`, 'Today’s place')}</sc-if>`;
const log = `<sc-if value="{{sheetLog}}" hint-placeholder-val="{{false}}">${over(`${sheetHead('Log an order')}
<div style="display: flex; flex-direction: column; gap: 7px"><span style="font-size: 14px; font-weight: 600; color: #505866">Product</span><div role="group" aria-label="Product" style="display: flex; gap: 10px; overflow-x: auto; margin: 0 -16px; padding: 3px 16px; scrollbar-width: none"><sc-for list="{{picks}}" as="p" hint-placeholder-count="5"><button type="button" aria-pressed="{{p.on}}" onClick="{{p.pick}}" style="${B}; flex: none; width: 104px; border-radius: 16px; padding: 6px 6px 8px; background: {{p.bg}}; box-shadow: {{p.ring}}"><img src="{{p.pic}}" alt="" style="display: block; width: 92px; height: 84px; object-fit: cover; border-radius: 11px"><span style="display: block; margin-top: 6px; font-size: 13.5px; font-weight: 600; line-height: 1.25">{{p.name}}</span><span style="display: block; font-size: 13.5px; color: #505866">{{p.price}}</span></button></sc-for></div></div>
<div style="display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: end"><label style="display: flex; flex-direction: column; gap: 6px; font-size: 14px; font-weight: 600; color: #505866">Customer<input autocomplete="off" placeholder="Name" value="{{who}}" onChange="{{setWho}}" style="box-sizing: border-box; width: 100%; min-height: 52px; border: 1.5px solid #8A93A0; border-radius: 12px; padding: 0 14px; font: inherit; font-size: 17px; font-weight: 400; color: #17191D"></label><div role="group" aria-label="How many" style="display: flex; border: 1.5px solid #8A93A0; border-radius: 12px; overflow: hidden"><button type="button" onClick="{{less}}" aria-label="Less" style="width: 46px; min-height: 49px; border: 0; background: #F3F5F7; color: #00739F; font: inherit; font-size: 22px; font-weight: 600; cursor: pointer">−</button><span style="width: 44px; display: flex; align-items: center; justify-content: center; font-size: 19px; font-weight: 600">{{qty}}</span><button type="button" onClick="{{more}}" aria-label="More" style="width: 46px; min-height: 49px; border: 0; background: #F3F5F7; color: #00739F; font: inherit; font-size: 22px; font-weight: 600; cursor: pointer">+</button></div></div>
<div role="group" aria-label="Paid" style="display: flex; background: #F3F5F7; border-radius: 12px; padding: 4px; gap: 4px"><sc-for list="{{payWays}}" as="c" hint-placeholder-count="2"><button type="button" aria-pressed="{{c.on}}" onClick="{{c.pick}}" style="flex: 1; min-height: 44px; border: 0; border-radius: 9px; background: {{c.segBg}}; color: {{c.segFg}}; box-shadow: {{c.segRing}}; font: inherit; font-weight: 600; cursor: pointer">{{c.label}}</button></sc-for></div>
<div style="display: flex; justify-content: space-between; align-items: baseline"><span style="color: #505866">Total</span><b style="${DISPLAY}; font-size: 28px; font-weight: 800; font-variant-numeric: tabular-nums">{{logTotal}}</b></div>
<button type="button" onClick="{{saveOrder}}" style="${PRIMARY}">Save order</button>`, 'Log an order')}</sc-if>`;
const open = `<sc-if value="{{sheetOrder}}" hint-placeholder-val="{{false}}">${over(`${sheetHead('{{od.who}}')}
<div style="display: flex; gap: 14px; align-items: center"><img src="{{od.pic}}" alt="" style="width: 84px; height: 84px; border-radius: 18px; display: block"><div style="min-width: 0"><div style="font-weight: 600">{{od.what}}</div><div style="font-size: 14px; color: #505866">{{od.day}}</div><b style="display: block; margin-top: 4px; ${DISPLAY}; font-size: 24px; font-weight: 800; font-variant-numeric: tabular-nums">{{od.amount}}</b></div></div>
<sc-if value="{{od.unpaid}}" hint-placeholder-val="{{true}}"><div style="background: #FBEFD2; border-radius: 14px; padding: 12px 14px; font-size: 15px"><b>{{od.left}}</b> still to pay.</div><button type="button" onClick="{{markPaid}}" style="${PRIMARY}">Mark as paid</button></sc-if>
<sc-if value="{{od.paid}}" hint-placeholder-val="{{false}}"><div style="background: #DDF2E6; border-radius: 14px; padding: 12px 14px; font-size: 15px">Paid in full. Thank you, {{od.who}}!</div></sc-if>`, 'Order')}</sc-if>`;
const best = `<sc-if value="{{party}}" hint-placeholder-val="{{false}}"><div role="dialog" aria-label="Best month" style="position: absolute; inset: 0; z-index: 20; overflow: hidden; background: #0E0C1F; color: #FFFFFF; display: flex; flex-direction: column; align-items: center; box-sizing: border-box; padding: 74px 24px 26px">${confetti(64, 760, true)}
<div style="position: relative">${heart(214, true)}</div>
<h2 class="al-rise" style="position: relative; margin: 34px 0 0; ${DISPLAY}; font-size: 31px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.1; text-align: center; text-wrap: balance; animation-delay: .9s">December is your best month ever!</h2>
<p class="al-rise" style="position: relative; margin: 10px 0 0; font-size: 16px; line-height: 1.45; text-align: center; color: #E2DAF5; text-wrap: balance; animation-delay: 1.05s">{{partyText}}</p>
<div style="position: relative; margin-top: 26px">${receipt}</div>
<div style="flex: 1"></div>
<div style="position: relative; width: 100%; display: flex; align-items: flex-end; gap: 14px"><span style="flex: none" class="al-hop">${catSvg('happy', 76)}</span><button type="button" onClick="{{endParty}}" style="${PRIMARY}; background: #FACD07; color: #17191D">Back to orders</button></div></div></sc-if>`;
const printed = `<sc-if value="{{printing}}" hint-placeholder-val="{{false}}"><div role="status" class="al-sheet" style="position: absolute; left: 0; right: 0; bottom: 71px; z-index: 6; padding: 18px 0 0; background: #0E0C1F; border-radius: 22px 22px 0 0; color: #FFFFFF; overflow: hidden"><div style="display: flex; align-items: flex-end; justify-content: center; gap: 10px; padding: 0 16px"><span class="al-hop" style="flex: none">${catSvg('happy', 74)}</span>${receipt}</div></div></sc-if>`;
const paidBurst = `<sc-if value="{{burst}}" hint-placeholder-val="{{false}}"><div style="position: absolute; inset: 0; z-index: 5; pointer-events: none">${confetti(34, 800)}</div></sc-if>`;
const toast = `<sc-if value="{{hasToast}}" hint-placeholder-val="{{false}}"><div role="status" style="position: absolute; left: 16px; right: 16px; bottom: 156px; z-index: 7; display: flex; justify-content: center"><div class="al-pop" style="padding: 11px 16px; border-radius: 14px; background: #17191D; color: #FFFFFF; box-shadow: 0 6px 16px rgb(0 0 0 / 0.22)">{{toast}}</div></div></sc-if>`;
const nav = `<nav aria-label="Main" style="position: absolute; left: 0; right: 0; bottom: 0; display: flex; background: #FFFFFF; border-top: 1px solid #E3E7EC"><sc-for list="{{tabs}}" as="n" hint-placeholder-count="6"><button type="button" onClick="{{n.pick}}" style="flex: 1; min-width: 0; min-height: 70px; padding: 8px 0 10px; border: 0; background: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; font: inherit; font-size: 13px; font-weight: {{n.weight}}; color: {{n.color}}; cursor: pointer"><sc-if value="{{n.on}}" hint-placeholder-val="{{false}}"><span class="al-pop" style="display: block"><svg width="26" height="26" viewBox="0 0 24 24" fill="#B9E3F7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: block"><path d="{{n.icon}}"/></svg></span></sc-if><sc-if value="{{n.off}}" hint-placeholder-val="{{true}}">${ico('{{n.icon}}', 24)}</sc-if>{{n.label}}</button></sc-for></nav>`;
const fab = `<sc-if value="{{hasFab}}" hint-placeholder-val="{{true}}"><button type="button" onClick="{{fabDo}}" style="position: absolute; right: 16px; bottom: 87px; display: inline-flex; align-items: center; gap: 10px; min-height: 56px; padding: 0 22px 0 18px; border: 0; border-radius: 18px; background: #00739F; color: #FFFFFF; font: inherit; font-weight: 600; font-size: 17px; white-space: nowrap; cursor: pointer; box-shadow: 0 6px 16px rgb(0 0 0 / 0.22), 0 2px 4px rgb(0 0 0 / 0.14)">${ico(PLUS, 22, 2.25)}<span>{{fab}}</span></button></sc-if>`;

const PICS = Object.fromEntries(Object.keys(THINGS).map((k) => [k, url(k + '.svg')]));
const GROUND = { magnet: '#9FD3F2', calendar: '#FFB3D1', sticker: '#FFDC75', tag: '#CDB2E6', frame: '#9BDCC2', candle: '#FFBE94', invitation: '#A9C0F2', photo: '#F5A6C8', idcard: '#9CD8E2', keychain: '#C0B1F0', book: '#FFCF72', angpao: '#FFB08F', topper: '#A2DDB4', bundle: '#B2BAE0' };
const logic = `const PIC = ${JSON.stringify(PICS)};
const GROUND = ${JSON.stringify(GROUND)};
const PLACE = ${JSON.stringify(PLACES.map(({ key, name, ink, soft }) => ({ key, name, ink, soft })))};
// kind, name, cost, price. Sample names and numbers.
const GOODS = [
  ['magnet', 'Ref magnet, number shape with name, 24 pieces', 512.4, 1139], ['magnet', 'Ref magnet, bubble head, 24 pieces', 498, 1139], ['calendar', 'Wall calendar 2027, A3, 12 sheets with wire binding', 208.11, 350],
  ['tag', 'Thank you tags, 50 pieces', 168, 600], ['sticker', 'Vinyl stickers, 2 inch round, 100 pieces', 540, 1200], ['frame', 'Sintra standee, 5 inch, birthday', 188, 240],
  ['invitation', 'Invitation set A3', null, null], ['topper', 'Cake topper with name', 48, 160], ['photo', 'Laminated photo card A3', 28.32, 120], ['book', 'Souvenir program, 8 pages', 44, 38],
  ['candle', 'Personalized candle, regular', 28, 45], ['candle', 'Personalized candle, big main', 160, 350], ['keychain', 'Acrylic photo keychain', 31, 57], ['idcard', 'School ID with lace', 36, 65],
  ['angpao', 'Ang pao, foil stamped, 10 pieces', 62, 150], ['calendar', 'Desk calendar 2027 with stand', 96.4, 180], ['frame', 'Sintra frame, A4', 212, 380], ['tag', 'Christmas gift tags, foil, 24 pieces', 150, 199],
  ['sticker', 'Waterproof name labels for school, 60 pieces', 118, 250], ['magnet', 'Ref magnet, ATM size, 50 pieces', 980, 1650], ['invitation', 'Baptism invitation with envelope, 30 pieces', 690, 990], ['photo', 'Photo strip set, 4R glossy, 10 pieces', 38, 100],
  ['book', 'Recipe notebook, 80 pages, soft cover', 142, 190], ['invitation', 'Thank you card, folded', 14, 25],
].map(([kind, name, cost, price], id) => ({ id, kind, name, cost, price }));
const SETS = [['Candle set: 20 regular, 1 big main', 1150, 210, 0.383], ['Birthday set: magnets, tags and topper', 1750, 149, 0.584], ['Office set: 10 wall and 10 desk calendars', 4900, 400, 0.379]].map(([name, price, saves, margin], i) => ({ id: 'b' + i, name, price, saves, margin }));
const ORDERS = [
  ['Mika Santos', '23 December 2026', 'magnet', '1 Ref magnet, number shape', 1139, 0, false], ['Lea Cruz', '22 December 2026', 'tag', '1 Thank you tags, 50 pieces', 600, 0, true],
  ['Parish office', '21 December 2026', 'calendar', '10 Wall calendar 2027, A3', 3500, 1500, false], ['Jun Reyes', '20 December 2026', 'frame', '2 Sintra frame, A4', 760, 0, true],
  ['Grace Tan', '18 December 2026', 'sticker', '1 Vinyl stickers, 100 pieces', 1200, 0, true], ['Barangay hall', '15 December 2026', 'idcard', '30 School ID with lace', 1950, 0, true],
  ['Ana Lim', '12 December 2026', 'bundle', '1 Candle set', 1150, 0, true], ['Paolo Garcia', '9 December 2026', 'keychain', '33 Acrylic photo keychain', 1881, 0, false], ['Tess Ramos', '4 December 2026', 'topper', '5 Cake topper with name', 800, 0, true],
].map(([who, day, kind, what, amount, down, paid], id) => ({ id, who, day, kind, what, amount, down, paid }));
const MONTHS = [4200, 6800, 5900, 7100, 8300, 6400, 4900, 5600, 6200, 7400, 13510];
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const peso = (n) => (n < 0 ? '−' : '') + '₱' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (m) => (m < 0 ? '−' : '') + Math.abs(m * 100).toFixed(1) + '%';
const level = (m) => (m === null ? 'none' : m >= 0.3 ? 'good' : m >= 0.15 ? 'thin' : 'bad');
const TONE = { good: ['#187545', '#DDF2E6'], thin: ['#7A4E00', '#FBEFD2'], bad: ['#B3261E', '#FBE1DF'], none: ['#505866', '#F3F5F7'] };
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
const start = { place: 'parol', screen: 'products', show: 'all', period: 'month', sheet: null, daily: true, move: true, orders: ORDERS, extra: 0, tipAt: 0, tip: false, item: 0, price: 1139, buy: 0, qty: 1, who: '', pay: true, order: null, n: 1, month: null, fresh: null, party: false, printing: false, burst: false, toast: '', done: { who: 'Carla Diaz', what: '1 Ref magnet, number shape', state: 'Paid', amount: '₱1,139.00' } };

class Component extends DCLogic {
  now() {
    if (!this.base) {
      this.base = { ...start };
      const s = this.props.start ?? 'products';
      if (['products', 'ideas', 'sales', 'orders', 'product'].includes(s)) this.base.screen = s;
      if (s === 'thin') Object.assign(this.base, { screen: 'product', item: 9, price: 38 });
      if (s === 'places') this.base.sheet = 'places';
      if (s === 'log') Object.assign(this.base, { screen: 'orders', sheet: 'log', who: 'Carla Diaz' });
      if (s === 'best') Object.assign(this.base, { screen: 'orders', party: true, extra: 1139 });
    }
    return { ...this.base, place: this.props.place ?? 'parol', ...(this.state ?? {}) };
  }
  still() { return !this.now().move || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  later(key, ms, change) { this.timers = this.timers ?? {}; clearTimeout(this.timers[key]); this.timers[key] = setTimeout(() => this.setState(change), ms); }
  componentWillUnmount() { Object.values(this.timers ?? {}).forEach(clearTimeout); clearInterval(this.counting); }
  // Numbers count up when a screen opens.
  count() {
    clearInterval(this.counting);
    if (this.still()) return this.setState({ n: 1 });
    const from = Date.now();
    this.setState({ n: 0 });
    this.counting = setInterval(() => { const t = Math.min(1, (Date.now() - from) / 700); this.setState({ n: 1 - (1 - t) ** 3 }); if (t === 1) clearInterval(this.counting); }, 40);
  }
  go(screen, more = {}) { this.setState({ screen, sheet: null, tip: false, month: null, printing: false, burst: false, fresh: null, ...more }); this.count(); }
  say(toast) { this.setState({ toast }); this.later('toast', 2600, { toast: '' }); }

  renderVals() {
    const s = this.now();
    const set = (o) => this.setState(o);
    const place = PLACE.find((p) => p.key === s.place);
    const chip = (on) => ({ on, bg: on ? '#17191D' : '#FFFFFF', fg: on ? '#FFFFFF' : '#17191D', line: on ? '#17191D' : '#8A93A0', segBg: on ? '#FFFFFF' : 'transparent', segFg: on ? '#17191D' : '#505866', segRing: on ? '0 0 0 1.5px #8A93A0' : 'none' });
    const goods = GOODS.map((g) => { const m = g.price ? (g.price - g.cost) / g.price : null; return { ...g, m, l: level(m) }; });
    const priced = goods.filter((g) => g.m !== null);
    const avg = priced.reduce((a, g) => a + g.m, 0) / priced.length;
    const december = 12980 + s.extra;
    const months = [...MONTHS, december];
    const top = Math.max(...months);
    const unpaid = s.orders.filter((o) => !o.paid);
    const owed = unpaid.reduce((a, o) => a + o.amount - o.down, 0);
    const tips = [
      unpaid.length ? peso(owed) + ' is still to be paid, from ' + plural(unpaid.length, 'order', 'orders') + '.' : 'Everyone has paid. Nice work!',
      december > 13510 ? 'December is your best month ever: ' + peso(december) + '.' : 'Only ' + peso(13510 - december) + ' more and December passes November, your best month.',
      'Valentine’s Day is 52 days away, and there are no ideas for it yet.',
      'The souvenir program loses ₱6.00 each time. Try another price?',
    ];
    const it = goods[s.item] ?? goods[0];
    const margin = (s.price - it.cost) / s.price;
    const lv = level(margin);
    const fair = Math.ceil(it.cost / 0.7 / 5) * 5;
    const step = Math.max(it.price, it.cost) < 100 ? 1 : 5;
    const buy = goods[s.buy];
    const total = buy.price * s.qty;
    const od = s.orders.find((o) => o.id === s.order) ?? s.orders[0];
    const row = (o, i) => ({ ...o, pic: PIC[o.kind], delay: Math.min(i, 8) * 0.045 + 's', partly: !o.paid && o.down > 0, unpaid: !o.paid, pill: o.down > 0 ? 'Partly paid' : 'Not paid', balance: peso(o.down) + ' paid, ' + peso(o.amount - o.down) + ' left', stamp: s.fresh === o.id ? 'al-stamp' : '', amount: peso(o.amount), left: peso(o.amount - o.down), open: () => set({ order: o.id, sheet: 'order', printing: false }) });
    const list = s.show === 'bundles' ? [] : goods.map((g, i) => ({ name: g.name, pic: PIC[g.kind], delay: Math.min(i, 8) * 0.045 + 's', note: g.m === null ? '1 answer needed' : 'Costs ' + peso(g.cost) + ', sells for ' + peso(g.price), noteColor: g.m === null ? '#7A4E00' : '#505866', pill: g.m === null ? 'No price yet' : pct(g.m), tone: TONE[g.l][0], tint: TONE[g.l][1], open: () => (g.m === null ? this.say('This one still needs an answer') : this.go('product', { item: g.id, price: g.price })) }));
    const sets = s.show === 'products' ? [] : SETS.map((b, i) => ({ name: b.name, pic: PIC.bundle, delay: Math.min(i, 8) * 0.045 + 's', note: peso(b.price) + ', saves ' + peso(b.saves), noteColor: '#505866', pill: pct(b.margin), tone: TONE.good[0], tint: TONE.good[1], open: () => this.say('Bundles open as they do today') }));
    const titles = { products: ['Products', '24 products, 3 bundles'], ideas: ['Ideas', 'for every season'], sales: ['Sales', plural(67 + s.orders.length - 9, 'order', 'orders')], orders: ['Orders', plural(67 + s.orders.length - 9, 'order', 'orders')] };
    const [title, aside] = titles[s.screen] ?? titles.products;
    const tab = s.screen === 'product' ? 'products' : s.screen;
    const listed = s.period === 'unpaid' && unpaid.length ? unpaid : s.orders;
    const collected = s.orders.reduce((a, o) => a + (o.paid ? o.amount : o.down), 0);
    const profit = 5480 + s.orders.filter((o) => o.id > 8).reduce((a, o) => a + (o.profit ?? 0), 0);
    const m = s.month;
    return {
      root: s.move ? 'on' : 'off', place: s.place, ink: place.ink, soft: place.soft, title, aside,
      isProducts: s.screen === 'products', isIdeas: s.screen === 'ideas', isSales: s.screen === 'sales', isOrders: s.screen === 'orders', isProduct: s.screen === 'product', hasHead: s.screen !== 'product',
      hasTip: s.tip, noTip: !s.tip, tip: tips[s.tipAt % tips.length], closeTip: () => set({ tip: false }), askCat: () => set({ tip: true, tipAt: s.tip ? s.tipAt + 1 : s.tipAt }),
      openPlaces: () => set({ sheet: 'places' }), close: () => set({ sheet: null }), sheetPlaces: s.sheet === 'places', sheetLog: s.sheet === 'log', sheetOrder: s.sheet === 'order',
      placeCards: PLACE.map((p) => ({ key: p.key, name: p.name, on: p.key === s.place, ring: p.key === s.place ? 'inset 0 0 0 1px #00739F, 0 0 0 3px #00739F' : '0 0 0 1.5px #C9CED6', use: () => set({ place: p.key }) })),
      daily: { on: s.daily, bg: s.daily ? '#00739F' : '#8A93A0', side: s.daily ? 'flex-end' : 'flex-start' }, flipDaily: () => set({ daily: !s.daily }),
      moving: { on: s.move, bg: s.move ? '#00739F' : '#8A93A0', side: s.move ? 'flex-end' : 'flex-start' }, flipMove: () => set({ move: !s.move }),
      avg: pct(avg * s.n),
      patches: goods.map((g, i) => ({ color: { good: '#187545', thin: '#D9971E', bad: '#B3261E', none: '#FFFFFF' }[g.l], edge: g.l === 'none' ? 'inset 0 0 0 1.5px #8A93A0' : 'none', delay: i * 0.025 + 's' })),
      stripNote: 'One patch per product: ' + goods.filter((g) => g.l === 'good').length + ' at 30% or more, ' + goods.filter((g) => g.l === 'thin' || g.l === 'bad').length + ' under 30%, 1 still waiting for answers',
      shows: [['all', 'All 27'], ['products', 'Products 24'], ['bundles', 'Bundles 3']].map(([k, label]) => ({ label, ...chip(s.show === k), pick: () => set({ show: k }) })),
      rows: [...list, ...sets],
      pd: { name: it.name, pic: PIC[it.kind], ground: GROUND[it.kind], profit: peso(s.price - it.cost), margin: pct(margin) + ' margin', tone: TONE[lv][0], tint: TONE[lv][1], good: lv === 'good', thin: lv === 'thin', bad: lv === 'bad', cost: peso(it.cost), price: peso(s.price), costW: Math.min(100, (it.cost / s.price) * 100) + '%', bar: lv === 'good' ? '#187545' : '#D9971E', min: Math.floor((it.cost * 0.8) / step) * step, max: Math.ceil((it.price * 1.6) / step) * step, step, value: s.price, slide: (e) => set({ price: Number(e.target.value) }),
        says: lv === 'good' ? 'Good price. You keep ' + peso(s.price - it.cost) + ' from every one you sell.' : s.price < it.cost ? 'This loses ' + peso(it.cost - s.price) + ' each time. ' + peso(fair) + ' would bring it to 30%.' : (lv === 'bad' ? 'Too thin. ' : 'A little thin. ') + peso(fair) + ' would bring it to 30%.' },
      back: () => this.go('products'), noIdeas: () => this.say('Season ideas open as they do today'), noAsk: () => this.say('Asking for ideas stays as it is'), noExpenses: () => this.say('Expenses gets the same look'),
      chartNote: m === null ? 'The parol hangs over your best month. Tap a month.' : NAMES[m] + ': ' + peso(months[m]) + ' in sales',
      months: months.map((v, i) => ({ h: (v / 16000) * 100 + '%', best: v === top, color: i === m ? '#17191D' : v === top ? '#E9048C' : '#4493D6', label: NAMES[i][0], weight: v === top || i === m ? 700 : 400, ink: v === top || i === m ? '#17191D' : '#505866', delay: i * 0.045 + 's', say: NAMES[i] + ': ' + peso(v), pick: () => set({ month: i }) })),
      kpis: [['Sales', december, december > 13510 ? 'best month so far' : peso(13510 - december) + ' to pass November', '#0E4F77', '#FFFFFF', '#D3EAF8'], ['Profit', profit, pct(profit / december) + ' margin', '#187545', '#FFFFFF', '#D8F3E3'], ['Collected', collected, pct(collected / december) + ' of sales', '#F3F5F7', '#17191D', '#505866'], ['Still owed', owed, unpaid.length ? 'from ' + plural(unpaid.length, 'order', 'orders') : 'all paid', '#FBEFD2', '#7A4E00', '#6B4A0C']].map(([label, v, note, bg, fg, soft], i) => ({ label, value: peso(v * s.n), note, bg, fg, soft, delay: i * 0.07 + 's' })),
      popular: [['keychain', 'Acrylic photo keychain', 33, '#7A339B'], ['idcard', 'School ID with lace', 30, '#4493D6'], ['calendar', 'Wall calendar 2027, A3', 10, '#E9048C'], ['topper', 'Cake topper with name', 5, '#F58616']].map(([k, name, n, color], i) => ({ pic: PIC[k], name, pieces: n + ' sold', w: (n / 33) * 100 + '%', color, delay: 0.2 + i * 0.1 + 's' })),
      owes: unpaid.length > 0, allPaid: unpaid.length === 0, owedText: peso(owed), owedFrom: plural(unpaid.length, 'order', 'orders'),
      periods: [...(unpaid.length ? [['unpaid', 'Not paid ' + unpaid.length]] : []), ['month', 'This month'], ['year', 'Last 12 months'], ['ever', 'All time']].map(([k, label]) => ({ label, ...chip(s.period === k), pick: () => (k === 'month' || k === 'unpaid' ? set({ period: k }) : this.say('The preview has December only')) })),
      orderRows: listed.map(row), od: row(od, 0),
      markPaid: () => { set({ sheet: null, period: 'month', orders: s.orders.map((o) => (o.id === od.id ? { ...o, paid: true } : o)), fresh: od.id, burst: !this.still(), printing: false }); this.later('burst', 3200, { burst: false }); },
      picks: goods.map((g, i) => ({ g, i })).filter((x) => x.g.price && [0, 2, 3, 4, 7, 12, 16].includes(x.i)).map(({ g, i }) => ({ pic: PIC[g.kind], name: g.name.split(',')[0], price: peso(g.price), on: s.buy === i, bg: s.buy === i ? '#E0F2FA' : '#FFFFFF', ring: s.buy === i ? '0 0 0 2.5px #00739F' : '0 0 0 1.5px #C9CED6', pick: () => set({ buy: i }) })),
      who: s.who, setWho: (e) => set({ who: e.target.value }), qty: s.qty, less: () => set({ qty: Math.max(1, s.qty - 1) }), more: () => set({ qty: s.qty + 1 }),
      payWays: [[true, 'Paid'], [false, 'Not paid yet']].map(([k, label]) => ({ label, ...chip(s.pay === k), pick: () => set({ pay: k }) })),
      logTotal: peso(total),
      saveOrder: () => {
        const who = s.who.trim() || 'No name';
        const what = s.qty + ' ' + buy.name.split(',').slice(0, 2).join(',');
        const extra = s.extra + total;
        const party = 12980 + s.extra <= 13510 && 12980 + extra > 13510;
        this.go('orders', { orders: [{ id: s.orders.length, who, day: '24 December 2026', kind: buy.kind, what, amount: total, down: 0, paid: s.pay, profit: (buy.price - buy.cost) * s.qty }, ...s.orders], extra, period: 'month', party, printing: !party, done: { who, what, state: s.pay ? 'Paid' : 'Not paid yet', amount: peso(total) }, who: '', qty: 1, pay: true });
        this.later('print', 4600, { printing: false });
      },
      party: s.party, endParty: () => set({ party: false }), partyText: peso(12980 + s.extra) + ' so far. That passes November’s ₱13,510.00.', printing: s.printing, burst: s.burst, done: s.done, hasToast: !!s.toast, toast: s.toast,
      hasFab: s.screen !== 'product' && !s.printing, fab: { products: 'New product', ideas: 'Ask for ideas', sales: 'Log an order', orders: 'Log an order' }[s.screen] ?? '', fabDo: () => (s.screen === 'products' ? this.say('Adding a product stays as it is') : s.screen === 'ideas' ? this.say('Asking for ideas stays as it is') : set({ sheet: 'log', tip: false })),
      tabs: [['products', 'Products', 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01'], ['ideas', 'Ideas', 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.9V16h5v-.2c0-.8.4-1.5 1-1.9A6 6 0 0 0 12 3z'], ['sales', 'Sales', 'M3 3v18h18M7 15l4-4 3 3 6-7'], ['orders', 'Orders', 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6'], ['materials', 'Materials', 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z'], ['settings', 'Settings', 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6']].map(([k, label, icon]) => ({ label, icon, on: tab === k, off: tab !== k, color: tab === k ? '#00739F' : '#505866', weight: tab === k ? 600 : 400, pick: () => (titles[k] ? this.go(k) : this.say(label + ' gets the same place on top')) })),
    };
  }
}`;

out('Main', page({
  title: 'Try the shop', w: 390, h: 844, props: '"start":{"editor":null,"default":"products"},"place":{"editor":"enum","options":["parol","fiesta","island","kites","rain","press"],"default":"parol"},',
  body: `<div data-move="{{root}}" style="position: relative; width: 390px; height: 844px; overflow: hidden; background: #FFFFFF; color: #17191D; ${BODY}; font-size: 16px; line-height: 1.45">
<div style="position: absolute; inset: 0; overflow-y: auto; overflow-x: hidden; box-sizing: border-box; padding-bottom: 164px; scrollbar-width: none">
<sc-if value="{{hasHead}}" hint-placeholder-val="{{true}}">${head}</sc-if>
${products}
${ideas}
${sales}
${orders}
${product}
</div>
${fab}
${printed}
${nav}
${paidBurst}
${toast}
${places}
${log}
${open}
${best}
</div>`, logic,
}));

// ---------- the same phone, opened on other screens ----------
const copy = (name, title, start, place) => out(name, page({ title, w: 390, h: 844, body: `<div style="width: 390px; height: 844px; overflow: hidden; background: #FFFFFF"><dc-import name="Main" start="${start}" place="${place}" hint-size="390px,844px"></dc-import></div>` }));
copy('Ideas', 'Ideas, on a kite morning', 'ideas', 'kites');
copy('Sales', 'Sales, on an island day', 'sales', 'island');
copy('Orders', 'Orders, on a fiesta day', 'orders', 'fiesta');
copy('Product', 'A product with a good price', 'product', 'press');
copy('Losing', 'A product that loses money', 'thin', 'press');
copy('Best', 'Your best month', 'best', 'parol');
copy('Choose', 'Choose the place', 'places', 'rain');

// ---------- all places ----------
out('Places', page({ title: 'The six places', w: 1250, h: 640, body: `<div style="width: 1250px; height: 640px; box-sizing: border-box; padding: 0; ${BODY}; color: #17191D; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 28px 40px; background: #F3F5F7">
${PLACES.map((p) => `<figure style="margin: 0; display: flex; flex-direction: column; gap: 10px"><div style="height: 236px; border-radius: 22px; overflow: hidden"><dc-import name="Scene" place="${p.key}" hint-size="390px,236px"></dc-import></div><figcaption style="${DISPLAY}; font-size: 22px; font-weight: 700">${p.name}</figcaption></figure>`).join('\n')}
</div>` }));

// ---------- small moments ----------
const tile = (t) => `<div class="al-c${t[0]}">`;
const card = (bg, fg, art, h, p, btn) => `<section style="position: relative; overflow: hidden; border-radius: 22px; background: ${bg}; color: ${fg}; padding: 22px 22px 24px; display: flex; flex-direction: column; align-items: center; text-align: center"><div style="height: 150px; display: flex; align-items: flex-end; justify-content: center">${art}</div><h2 style="margin: 18px 0 0; ${DISPLAY}; font-size: 23px; font-weight: 700; line-height: 1.15; text-wrap: balance">${h}</h2><p style="margin: 8px 0 0; font-size: 16px; line-height: 1.45; text-wrap: balance">${p}</p>${btn ? `<button type="button" style="margin-top: 16px; min-height: 48px; padding: 0 22px; border: 0; border-radius: 14px; background: #00739F; color: #FFFFFF; font: inherit; font-weight: 600; cursor: pointer">${btn}</button>` : ''}</section>`;
const box = `<svg width="190" height="146" viewBox="0 0 190 146" aria-hidden="true"><ellipse cx="95" cy="138" rx="82" ry="7" fill="#00000022"/><path d="M40 62H150V130a6 6 0 0 1 -6 6H46a6 6 0 0 1 -6 -6Z" fill="#8F5F33"/><g transform="translate(95 118) scale(1.32)">${catSvg('awake', 68).replace(/<\/?svg[^>]*>/g, '')}</g><path d="M40 84H150V130a6 6 0 0 1 -6 6H46a6 6 0 0 1 -6 -6Z" fill="#D9A05F"/><path d="M40 84L20 100L30 72L40 62ZM150 84L170 100L160 72L150 62Z" fill="#C48A4A"/><path d="M95 100l9 9 -9 9 -9 -9z" fill="${C.m}"/><path d="M113 100l9 9 -9 9 -9 -9z" fill="${C.b}"/><path d="M77 100l9 9 -9 9 -9 -9z" fill="${C.v}"/></svg>`;
const lost = `<svg width="190" height="146" viewBox="0 0 190 146" aria-hidden="true"><ellipse cx="95" cy="138" rx="82" ry="7" fill="#00000022"/><path d="M22 116L74 92L150 100L166 134H30Z" fill="#fff"/><path d="M34 132L80 104L158 118L150 138H40Z" fill="#E6F1F8"/><g transform="translate(88 132) scale(1.4)">${catSvg('worry', 68).replace(/<\/?svg[^>]*>/g, '')}</g><path d="M148 60l15 16" stroke="#2F6FA8" stroke-width="8" stroke-linecap="round"/><circle cx="134" cy="45" r="18" fill="#fff" stroke="#2F6FA8" stroke-width="7"/></svg>`;
const load = `<div style="padding-bottom: 14px">${heart(170, false)}</div>`;
const money = `<svg width="200" height="146" viewBox="0 0 200 146" aria-hidden="true"><ellipse cx="100" cy="138" rx="86" ry="7" fill="#00000022"/><g transform="translate(62 134) scale(1.45)">${catSvg('happy', 68).replace(/<\/?svg[^>]*>/g, '')}</g><g transform="rotate(5 146 84)"><path d="M112 30H180V132l-8 -6 -9 6 -8 -6 -9 6 -9 -6 -8 6 -9 -6 -8 6Z" fill="#fff"/><path d="M123 46h46M123 58h34M123 70h40" stroke="#C9CED6" stroke-width="5" stroke-linecap="round"/><g transform="rotate(-12 146 98)"><rect x="118" y="84" width="56" height="27" rx="6" fill="none" stroke="#187545" stroke-width="4"/><text x="146" y="104" text-anchor="middle" font-family="'Bricolage Grotesque', Arial, sans-serif" font-size="19" font-weight="800" fill="#187545">Paid</text></g></g></svg>`;
out('Moments', page({ title: 'Small moments', w: 1250, h: 744, body: `<div style="width: 1250px; height: 744px; box-sizing: border-box; ${BODY}; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: 352px; gap: 40px; background: #F3F5F7">
${card('#FFFFFF', '#17191D', load, 'While it loads', 'The tiles of your logo fly in and make the heart. It replaces the turning circle.', '')}
${card('#FFE3EF', '#17191D', box, 'No bundles yet', 'Put products together at one price, like 20 regular candles and 1 big main candle.', 'New bundle')}
${card('#DDF2E6', '#17191D', money, 'Everyone has paid', 'Nothing to follow up this month.', '')}
${card('#D5ECFA', '#17191D', lost, 'No material called “glosy”', 'Check the spelling, or add it as a new material.', 'Add material')}
${card('#0E0C1F', '#FFFFFF', `<div style="padding-bottom: 4px">${heart(196, true)}</div>`, 'Your best month ever!', 'The heart, the confetti and the receipt come out only when a record is broken.', '')}
${card('#FFF3C4', '#17191D', `<div style="display: flex; align-items: flex-end; gap: 14px">${catSvg('sleep', 104)}<svg width="76" height="120" viewBox="0 0 76 120" aria-hidden="true"><path d="M20 26V44Q6 50 6 64V106a10 10 0 0 0 10 10H60a10 10 0 0 0 10 -10V64Q70 50 56 44V26Z" fill="#fff"/><path d="M6 96q16 -7 32 0t32 0V106a10 10 0 0 1 -10 10H16a10 10 0 0 1 -10 -10Z" fill="${C.m}"/><rect x="16" y="10" width="44" height="18" rx="5" fill="#17191D"/></svg></div>`, 'Magenta ink has no price', 'Three products wait for it before their profit can be worked out.', 'Add the price')}
</div>` }));

// ---------- index ----------
const row = ['Main', 'Orders', 'Best', 'Sales', 'Ideas', 'Product', 'Losing', 'Choose'];
const titles = { Main: 'Try it here: the whole app, on parol night', Orders: 'Orders, on a fiesta day', Best: 'When a record is broken', Sales: 'Sales, on an island day', Ideas: 'Ideas, on a kite morning', Product: 'A product with a good price', Losing: 'A product that loses money', Choose: 'Choose the place, or stop the movement' };
const boards = {};
row.forEach((k, i) => { boards[k + '.dc.html'] = { x: i * 470, y: 0, w: 390, h: 844, title: titles[k], is_interactive: true, radius: 28 }; });
boards['Places.dc.html'] = { x: 0, y: 1270, w: 1250, h: 640, title: 'The six places' };
boards['Moments.dc.html'] = { x: 1330, y: 1270, w: 1250, h: 744, title: 'Small moments' };
boards['Scene.dc.html'] = { x: 2660, y: 1270, w: 390, h: 236, title: 'One place (used by every screen)' };
writeFileSync('project/canvas.json', JSON.stringify({ v: 3, createdOnFiles: { v: 1, at: '2026-12-24T01:20:00Z' }, title: 'Ink Print Studio comes alive', launch: { view: 'canvas' }, pages: [], boards, order: Object.keys(boards), notes: {
  't-app': { x: 0, y: -260, text: 'Your shop, a new place every day', kind: 'title1', maxW: 3680 },
  't-more': { x: 0, y: 1010, text: 'Six places and the small moments', kind: 'title1', maxW: 2580 },
  'n-sample': { x: 3760, y: 0, w: 300, text: 'The names and numbers are made up. Press Play on the first phone, then tap the cat, a tab, a product, or Log an order.', fill: 'orange' },
}, designSystems: [] }));
if (LOCAL) writeFileSync('project/support.js', readFileSync('shim.js'));
