// The drawings: six places, the shop cat, the product pictures and the season pictures.
export const C = { m: '#E9048C', b: '#4493D6', y: '#FACD07', o: '#F58616', v: '#7A339B', n: '#0E0C1F', cream: '#FCF1E4', lilac: '#A98CBB', g: '#1FA67A' };
const five = [C.m, C.b, C.y, C.o, C.v];
const r1 = (n) => Math.round(n * 10) / 10;
const rnd = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const dia = (x, y, r, f, x2 = '') => `<path d="M${r1(x)} ${r1(y - r)}L${r1(x + r)} ${r1(y)}L${r1(x)} ${r1(y + r)}L${r1(x - r)} ${r1(y)}Z" fill="${f}"${x2}/>`;
const cloud = (x, y, s, f, o = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-60 10a20 20 0 0 1 8 -38a30 30 0 0 1 54 -12a24 24 0 0 1 42 14a18 18 0 0 1 8 36z" fill="${f}" opacity="${o}"/>`;

// ---------- the shop cat, sitting, base at 0 0, about 62 tall ----------
export function cat(mood = 'awake', extra = '') {
  const eyes = {
    awake: `<g class="al-blink" fill="#17191D"><ellipse cx="-7.5" cy="-43" rx="2.6" ry="3.2"/><ellipse cx="7.5" cy="-43" rx="2.6" ry="3.2"/></g>`,
    happy: `<path d="M-11 -42q3.500 -5 7 0M4 -42q3.500 -5 7 0" fill="none" stroke="#17191D" stroke-width="2.2" stroke-linecap="round"/>`,
    worry: `<g fill="#17191D"><circle cx="-7.5" cy="-42.500" r="3.6"/><circle cx="7.5" cy="-42.500" r="3.6"/></g><g fill="#fff"><circle cx="-6.500" cy="-44" r="1.3"/><circle cx="8.500" cy="-44" r="1.3"/></g><path d="M-12 -49l6 -2M12 -49l-6 -2" stroke="#9A4A05" stroke-width="2" stroke-linecap="round"/>`,
    sleep: `<path d="M-11 -43q3.500 4 7 0M4 -43q3.500 4 7 0" fill="none" stroke="#17191D" stroke-width="2.2" stroke-linecap="round"/>`,
  }[mood];
  const mouth = mood === 'worry' ? '<path d="M-3 -32.500q1.500 -2 3 0q1.500 2 3 0" fill="none" stroke="#17191D" stroke-width="1.5" stroke-linecap="round"/>' : '<path d="M-4 -34q2 3 4 0q2 3 4 0" fill="none" stroke="#17191D" stroke-width="1.5" stroke-linecap="round"/>';
  return `<g><path class="al-tail" d="M12 -5q22 1 20 -18q-1 -9 -8 -7" fill="none" stroke="#F58616" stroke-width="6.500" stroke-linecap="round"/>
<path d="M-17 0Q-21 -31 0 -33Q21 -31 17 0Z" fill="#F58616"/><path d="M-17.500 -14h6M-16.500 -20h5M17.500 -14h-6M16.500 -20h-5" stroke="#CF6206" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="0" cy="-10" rx="8.500" ry="10" fill="#FCE3BF"/><ellipse cx="-7" cy="-1.500" rx="6" ry="3.500" fill="#FCE3BF"/><ellipse cx="7" cy="-1.500" rx="6" ry="3.500" fill="#FCE3BF"/>
<path d="M-18 -42L-17 -62L-4 -54ZM18 -42L17 -62L4 -54Z" fill="#F58616"/><path d="M-15 -48L-14.500 -57L-8 -53ZM15 -48L14.500 -57L8 -53Z" fill="#F9A8C9"/><ellipse cx="0" cy="-42" rx="19.500" ry="15.500" fill="#F58616"/><path d="M0 -57v6M-5 -56v4.500M5 -56v4.500M-19 -41h4M-18.500 -37h4M19 -41h-4M18.500 -37h-4" stroke="#CF6206" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="0" cy="-35.500" rx="8" ry="5.500" fill="#FCE3BF"/><path d="M-2.500 -38.500h5l-2.500 2.800z" fill="#D9367E"/>${mouth}${eyes}${extra}</g>`;
}
const at = (x, y, s, inner) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;
export const catSvg = (mood, w, extra = '') => `<svg width="${w}" height="${Math.round(w * 1.12)}" viewBox="-30 -68 68 72" aria-hidden="true" style="display: block; overflow: visible">${cat(mood, extra)}</svg>`;

const svg = (body) => `<svg viewBox="0 0 390 236" preserveAspectRatio="xMidYMax slice" aria-hidden="true" style="display: block; width: 100%; height: 100%">${body}</svg>`;
const star = (r, k = 0.4) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * k : r; return `${i ? 'L' : 'M'}${r1(q * Math.cos(a))} ${r1(q * Math.sin(a))}`; }).join('') + 'Z';

// ---------- 1. Parol night ----------
export function parol(r, a, b) {
  const tail = (x) => `<g transform="translate(${x} ${r1(r * 0.86)})"><path d="M0 0v${r1(r * 0.3)}" stroke="${b}" stroke-width="1.5"/><path d="M${r1(-r * 0.16)} ${r1(r * 0.95)}L0 ${r1(r * 0.25)}L${r1(r * 0.16)} ${r1(r * 0.95)}Z" fill="${b}"/></g>`;
  return `<circle r="${r * 1.55}" fill="${a}" opacity=".16"/><circle r="${r}" fill="none" stroke="${b}" stroke-width="${r1(r * 0.1)}"/><circle r="${r1(r * 0.86)}" fill="none" stroke="#fff" stroke-width="1" stroke-dasharray="2 3" opacity=".7"/><path d="${star(r)}" fill="${a}"/><path d="${star(r * 0.62)}" fill="#FFF6D6"/><path d="${star(r * 0.34)}" fill="${b}"/>${tail(-r * 0.55)}${tail(r * 0.55)}`;
}
function hung(x, top, y, r, a, b, d) {
  return `<g transform="translate(${x} ${top})"><g class="al-swing" style="animation-delay: ${d}s"><path d="M0 0V${y - top - r}" stroke="#F3D9FF" stroke-width="1.2"/><g transform="translate(0 ${y - top})">${parol(r, a, b)}</g></g></g>`;
}
function house(x, w, y, base, wall, roof, seed) {
  const q = rnd(seed); let s = `<rect x="${x}" y="${y}" width="${w}" height="${base - y}" fill="${wall}"/><path d="M${x - 5} ${y}L${x + w / 2} ${y - 18}L${x + w + 5} ${y}Z" fill="${roof}"/>`;
  for (let i = 0; i < Math.floor(w / 17); i++) for (let j = 0; j < Math.floor((base - y - 10) / 20); j++) { const lit = q() > 0.35; s += `<rect x="${r1(x + 7 + i * 17)}" y="${y + 9 + j * 20}" width="9" height="11" rx="1" fill="${lit ? '#FFD66B' : '#2B1850'}"${lit && q() > 0.6 ? ` class="al-glow" style="animation-delay: ${r1(q() * -5)}s"` : ''}/>`; }
  return s;
}
function shop(x, y) { // the studio, 96 wide, ground at y
  let a = ''; for (let i = 0; i < 8; i++) a += `<path d="M${i * 13} 0h13v12a6.500 6.500 0 0 1 -13 0z" fill="${i % 2 ? '#fff' : C.m}"/>`;
  return `<g transform="translate(${x} ${y})"><rect x="4" y="-78" width="96" height="78" fill="${C.cream}"/><rect x="0" y="-98" width="104" height="24" rx="3" fill="${C.n}"/>${[C.m, C.b, C.y].map((c, i) => dia(12 + i * 8, -88, 4.4, c)).join('')}${[C.v, C.o].map((c, i) => dia(16 + i * 8, -83.6, 4.4, c)).join('')}<text x="67" y="-82.5" text-anchor="middle" font-family="'Bricolage Grotesque', Arial, sans-serif" font-size="10" font-weight="800" fill="#fff">Ink &amp; Print</text>
<rect x="12" y="-52" width="50" height="38" rx="2" fill="#FFE08A"/><rect x="12" y="-52" width="50" height="38" rx="2" fill="none" stroke="${C.v}" stroke-width="3"/><rect x="20" y="-31" width="34" height="13" rx="2" fill="${C.v}"/><rect x="25" y="-39" width="24" height="8" fill="#fff"/><g class="al-feed"><rect x="26" y="-22" width="22" height="7" fill="#fff"/>${dia(33, -18.5, 2.4, C.m)}${dia(41, -18.5, 2.4, C.b)}</g>
<rect x="70" y="-52" width="24" height="52" rx="2" fill="${C.v}"/><rect x="74" y="-47" width="16" height="22" rx="1" fill="#FFE08A"/><circle cx="90" cy="-20" r="1.8" fill="${C.y}"/><g transform="translate(0 -74)">${a}</g></g>`;
}
function parolNight() {
  const q = rnd(77); let s = `<defs><linearGradient id="pn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#170F3A"/><stop offset=".45" stop-color="#3A1B66"/><stop offset=".85" stop-color="#93327F"/></linearGradient></defs><rect width="390" height="236" fill="url(#pn)"/>`;
  for (let i = 0; i < 34; i++) { const x = q() * 390, y = q() * 128, inText = x < 190 && y > 12 && y < 86; s += dia(x, y, inText ? 0.9 : 1.2 + q() * 1.5, '#FFE9B8', ` class="al-twinkle" style="animation-delay: ${r1(q() * -6)}s" opacity="${inText ? 0.4 : 0.9}"`); }
  s += `<path d="M0 168Q60 138 130 158T270 148T390 164V236H0Z" fill="#42195F"/>`;
  s += house(-8, 52, 158, 214, '#6B2B7E', '#3C1757', 5) + house(50, 44, 146, 214, '#8B357F', '#4A1C63', 9) + house(96, 40, 164, 214, '#5E2676', '#3C1757', 12);
  s += house(256, 44, 152, 214, '#6B2B7E', '#3C1757', 21) + house(304, 38, 166, 214, '#8B357F', '#4A1C63', 31) + house(346, 52, 144, 214, '#5E2676', '#3C1757', 44);
  s += shop(145, 214) + at(228, 117, 0.62, cat('awake', '<path d="M-14 -53Q-8 -78 14 -70Q10 -62 13 -54Z" fill="#E9048C"/><circle cx="15" cy="-69" r="4.500" fill="#fff"/><path d="M-15 -53Q0 -59 15 -53" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>'));
  s += `<path d="M0 90Q74 112 146 124" fill="none" stroke="#F3D9FF" stroke-width="1.2" opacity=".7"/><path d="M249 122Q318 96 390 72" fill="none" stroke="#F3D9FF" stroke-width="1.2" opacity=".7"/>`;
  s += hung(28, 97, 124, 13, C.y, C.m, 0) + hung(76, 111, 134, 10, C.b, C.y, -1.4) + hung(116, 119, 139, 8, C.m, C.b, -2.2);
  s += hung(278, 111, 137, 11, C.o, C.b, -0.7) + hung(322, 95, 128, 15, C.m, C.y, -1.9) + hung(368, 80, 106, 11, C.y, C.v, -3);
  s += `<rect y="212" width="390" height="24" fill="#1B0F3B"/>`;
  return svg(s);
}

// ---------- 2. Fiesta street ----------
function swag(x1, y1, x2, y2, sag, n, start) {
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 + sag * 2; const p = (t) => [(1 - t) ** 2 * x1 + 2 * t * (1 - t) * cx + t * t * x2, (1 - t) ** 2 * y1 + 2 * t * (1 - t) * cy + t * t * y2];
  let s = `<path d="M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="#7A5B52" stroke-width="1.3"/>`;
  for (let i = 0; i < n; i++) { const [x, y] = p((i + 0.5) / n); s += `<g transform="translate(${r1(x)} ${r1(y)})"><path class="al-flag" style="animation-delay: ${r1(-i * 0.23)}s" d="M-6.500 0H6.500L0 15Z" fill="${five[(i + start) % 5]}"/></g>`; }
  return s;
}
function jeepney() { // faces right, wheels on y=0, 126 wide
  const wheel = (x) => `<circle cx="${x}" cy="-9" r="9.500" fill="#22203A"/><g transform="translate(${x} -9)"><g class="al-spin"><circle r="5" fill="#E9EDF2"/><path d="M-5 0H5M0 -5V5" stroke="#8A93A0" stroke-width="1.6"/></g></g>`;
  let win = ''; for (let i = 0; i < 4; i++) win += `<rect x="${8 + i * 17}" y="-43" width="14" height="12" rx="2" fill="#CDEBFA"/>`;
  return `<path d="M0 -12V-44Q0 -50 6 -50H84L94 -32H120Q126 -32 126 -26V-12Z" fill="${C.m}"/><path d="M0 -26H126V-19H0Z" fill="${C.y}"/><path d="M0 -19H126V-15H0Z" fill="${C.b}"/>${win}<path d="M78 -44H82L89 -32H78Z" fill="#CDEBFA"/><rect x="-2" y="-54" width="90" height="5" rx="2.500" fill="${C.v}"/><path d="M4 -54V-59H82V-54" fill="none" stroke="#D5DAE1" stroke-width="2"/><rect x="120" y="-24" width="6" height="7" rx="2" fill="#FFF3B0"/><rect x="118" y="-13" width="11" height="4" rx="2" fill="#D5DAE1"/><path d="M104 -32l4 -8 5 2 -2 6z" fill="#D5DAE1"/>${[0, 1, 2, 3, 4].map((i) => dia(14 + i * 15, -22.500, 3.2, five[(i + 1) % 5])).join('')}${wheel(26)}${wheel(102)}`;
}
function fiesta() {
  const wall = (x, w, h, c, roof, win) => { let s = `<rect x="${x}" y="${204 - h}" width="${w}" height="${h}" fill="${c}"/><rect x="${x - 3}" y="${200 - h}" width="${w + 6}" height="7" fill="${roof}"/>`; for (let i = 0; i < Math.floor((w - 6) / 18); i++) s += `<rect x="${x + 7 + i * 18}" y="${216 - h}" width="11" height="15" rx="5.500" fill="${win}"/>`; return s; };
  let s = `<defs><linearGradient id="fi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ADAF7"/><stop offset=".8" stop-color="#E6F7FD"/></linearGradient></defs><rect width="390" height="236" fill="url(#fi)"/><circle cx="300" cy="40" r="22" fill="#FFE27A"/><circle cx="300" cy="40" r="34" fill="#FFE27A" opacity=".35"/>`;
  s += `<g class="al-drift">${cloud(250, 82, 0.42, '#fff', 0.95)}${cloud(40, 112, 0.36, '#fff', 0.9)}</g>`;
  s += `<path d="M0 176Q70 128 150 160T320 146T390 158V210H0Z" fill="#A9D8A0"/>`;
  s += wall(-6, 58, 50, '#FFD9A8', C.o, '#A6603A') + wall(56, 46, 66, '#F9BFD8', C.m, '#8C2C63') + wall(106, 50, 46, '#CFE6FF', C.b, '#2F5E8C');
  s += `<rect x="166" y="138" width="76" height="66" fill="#FFF7E8"/><path d="M160 138L204 112L248 138Z" fill="#E8C79A"/><rect x="190" y="92" width="28" height="48" fill="#FFF7E8"/><path d="M186 92L204 74L222 92Z" fill="${C.v}"/><path d="M204 76V62M199 67H209" stroke="${C.v}" stroke-width="2.4"/><circle cx="204" cy="106" r="7" fill="#F2DDBB"/><g transform="translate(204 100)"><path class="al-swing" d="M-5 10Q-5 0 0 0Q5 0 5 10Z" fill="${C.y}"/></g><path d="M192 204V178A12 12 0 0 1 216 178V204Z" fill="#A6603A"/><circle cx="204" cy="152" r="6" fill="${C.b}"/>`;
  s += wall(254, 44, 58, '#E3D0F2', C.v, '#4F2468') + wall(302, 44, 44, '#FFE9A3', C.y, '#8A6A00') + wall(350, 48, 62, '#BFEBD9', C.g, '#1B6B50');
  s += swag(-8, 88, 210, 100, 16, 15, 0) + swag(196, 100, 398, 66, 20, 14, 2);
  s += `<rect y="202" width="390" height="34" fill="#5A5872"/><rect y="200" width="390" height="4" fill="#D9D4CC"/><path d="M0 214H390" stroke="#F4D98A" stroke-width="2" stroke-dasharray="16 12"/>`;
  s += `<g transform="translate(128 213)"><g class="al-drive">${jeepney()}${at(40, -58, 0.56, cat('happy'))}</g></g>`;
  return svg(s);
}

// ---------- 3. Island sunset ----------
const wave = (y, w, h, c, cls, off) => { let d = `M${-w * 2 + off} 240V${y}`; for (let x = -w * 2; x < 390 + w * 2; x += w) d += `q${w / 4} ${-h} ${w / 2} 0t${w / 2} 0`; return `<path class="${cls}" d="${d}V240Z" fill="${c}"/>`; };
function island() {
  let s = `<defs><linearGradient id="is" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD98C"/><stop offset=".4" stop-color="#FFA766"/><stop offset=".72" stop-color="#F4657F"/></linearGradient></defs><rect width="390" height="236" fill="url(#is)"/><circle cx="238" cy="146" r="64" fill="#FFE7A6" opacity=".3"/><circle cx="238" cy="146" r="44" fill="#FFF0BE"/>`;
  s += `<g class="al-drift">${cloud(70, 116, 0.44, '#FFC9A0', 0.85)}${cloud(318, 98, 0.34, '#FFC08F', 0.9)}</g><path d="M120 92q8 -8 14 0q6 -8 14 0M160 104q6 -6 11 0q5 -6 11 0" fill="none" stroke="#8A2F5E" stroke-width="2.2" stroke-linecap="round"/>`;
  s += `<path d="M0 172Q24 134 62 146Q84 128 112 160L124 172Z" fill="#8C2F6E"/><path d="M52 172Q90 146 134 172Z" fill="#6E2563"/><path d="M296 172Q330 144 390 152V172Z" fill="#8C2F6E"/>`;
  s += `<rect y="168" width="390" height="70" fill="#5B2A7C"/>` + [0, 1, 2, 3, 4, 5].map((i) => `<path class="al-twinkle" style="animation-delay: ${-i * 0.6}s" d="M${238 - 34 + i * 5} ${172 + i * 7}h${68 - i * 10}" stroke="#FFD98C" stroke-width="2.6" stroke-linecap="round" opacity=".85"/>`).join('');
  s += wave(184, 60, 5, '#4A2478', 'al-wave', 0);
  s += `<g transform="translate(150 200)"><g class="al-bob"><path d="M-6 -14V-104" stroke="#5B2E1D" stroke-width="3.500" stroke-linecap="round"/><path d="M-3 -102Q40 -60 44 -18H-3Z" fill="#fff"/><path d="M-3 -102Q14 -86 24 -70H-3Z" fill="${C.m}"/><path d="M-3 -70H24Q34 -56 39 -42H-3Z" fill="${C.y}"/><path d="M-3 -42H39Q43 -30 44 -18H-3Z" fill="${C.b}"/><path d="M-9 -84Q-36 -48 -38 -18H-9Z" fill="${C.cream}"/>${at(-26, -10, 0.66, cat('happy'))}<path d="M-58 -12H60Q50 8 32 8H-34Q-50 6 -58 -12Z" fill="#7C2F24"/><path d="M-58 -12H60L57 -6H-55Z" fill="${C.y}"/><path d="M-64 10H66" stroke="#D99A5B" stroke-width="3" stroke-linecap="round"/><path d="M-30 -8L-40 10M30 -8L42 10" stroke="#D99A5B" stroke-width="2.4"/></g></g>`;
  s += wave(204, 72, 5, '#381C68', 'al-wave al-back', 20) + wave(218, 84, 4, '#2A1558', 'al-wave', 0);
  const leaf = (a, l) => `<path transform="rotate(${a})" d="M0 0Q${l * 0.5} -${l * 0.34} ${l} 4Q${l * 0.5} -${l * 0.1} 0 0Z" fill="#241046"/>`;
  s += `<path d="M396 236Q372 170 340 112" fill="none" stroke="#241046" stroke-width="9" stroke-linecap="round"/><g transform="translate(340 112)"><g class="al-swing">${[-160, -120, -196, -78, -34, 8].map((a, i) => leaf(a, 52 - i * 2)).join('')}<circle cx="2" cy="6" r="5" fill="#241046"/><circle cx="-6" cy="4" r="4.500" fill="#241046"/></g></g>`;
  return svg(s);
}

// ---------- 4. Kite morning ----------
function kite(x, y, r, a, b, d, hx, hy) {
  let t = ''; for (let i = 1; i < 4; i++) t += `<path d="M${-5 + i * 2} ${r + i * 9 - 3}l8 6v-6l-8 6z" fill="${b}"/>`;
  return `<path d="M${x} ${y}Q${(x + hx) / 2 + 14} ${(y + hy) / 2 + 22} ${hx} ${hy}" fill="none" stroke="#fff" stroke-width="1.2" opacity=".9"/><g transform="translate(${x} ${y})"><g class="al-kite" style="animation-delay: ${d}s"><path d="M0 ${r}q-6 10 2 18t2 14" fill="none" stroke="${b}" stroke-width="1.5"/>${t}<path d="M0 ${-r}L${r * 0.8} 0L0 ${r}L${-r * 0.8} 0Z" fill="${a}"/><path d="M0 ${-r}L${r * 0.8} 0H0ZM0 ${r}L${-r * 0.8} 0H0Z" fill="${b}"/></g></g>`;
}
function kites() {
  let s = `<defs><linearGradient id="ki" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B7E4FA"/><stop offset=".75" stop-color="#F3FBFF"/></linearGradient></defs><rect width="390" height="236" fill="url(#ki)"/>`;
  s += `<path d="M96 182Q176 160 222 88Q230 80 240 88Q288 160 372 182Z" fill="#8791D6"/><path d="M231 82Q236 82 240 88Q288 160 372 182H262Q244 130 231 82Z" fill="#6F79C4"/><path d="M222 88Q230 80 240 88Q247 100 254 110L244 105L236 113L227 104L212 108Q218 96 222 88Z" fill="#59619F"/><g class="al-drift">${cloud(252, 82, 0.34, '#fff', 1)}${cloud(120, 136, 0.4, '#fff', 0.9)}${cloud(352, 142, 0.36, '#fff', 0.9)}</g>`;
  s += `<path d="M0 180Q80 156 180 172T390 164V236H0Z" fill="#9BD37C"/><path d="M0 194Q90 170 200 186T390 178V236H0Z" fill="#73BE63"/><path d="M0 200Q90 178 200 194T390 186" fill="none" stroke="#C9EFA6" stroke-width="2"/><path d="M0 208Q110 186 210 200T390 196V236H0Z" fill="#4DA55A"/><path d="M0 214Q110 193 210 207T390 203" fill="none" stroke="#A9E08E" stroke-width="2"/>`;
  s += `<g transform="translate(306 180)"><path d="M-14 8V18M14 8V18M0 8V18" stroke="#6B4226" stroke-width="3"/><rect x="-18" y="-10" width="36" height="19" fill="#C98B4E"/><path d="M-26 -8L0 -30L26 -8Z" fill="#8A5A2B"/><path d="M-20 -10L0 -26L20 -10" fill="none" stroke="#B98146" stroke-width="2"/><rect x="-5" y="-5" width="10" height="14" fill="#5B3517"/></g>`;
  s += `<path d="M22 206v-34" stroke="#6B4226" stroke-width="5"/><g transform="translate(22 172)"><g class="al-sway"><circle r="17" fill="#3B8F4C"/><circle cx="-11" cy="9" r="11" fill="#4DA55A"/><circle cx="12" cy="8" r="12" fill="#2F7D41"/></g></g>`;
  s += kite(70, 112, 15, C.m, C.y, 0, 166, 182) + kite(118, 100, 12, C.b, '#fff', -1.2, 166, 182) + kite(292, 112, 17, C.o, C.v, -2.1, 172, 182) + kite(350, 92, 13, C.y, C.m, -0.6, 172, 182);
  s += at(168, 210, 0.72, cat('happy'));
  return svg(s);
}

// ---------- 5. Rainy day ----------
function rainy() {
  const q = rnd(31); let s = `<rect width="390" height="236" fill="#1C3D4E"/>`;
  for (let y = 8; y < 90; y += 26) for (let x = (y / 26) % 2 < 1 ? 10 : 30; x < 390; x += 40) s += dia(x, y, 3, '#25495B');
  s += `<rect x="14" y="94" width="362" height="106" rx="4" fill="#F2E6D3"/><svg x="21" y="100" width="348" height="94" viewBox="0 0 348 94"><rect width="348" height="94" fill="#7FA6B8"/><path d="M0 94V58H30V44H62V60H92V36H124V62H156V48H196V60H222V34H258V58H290V46H322V60H348V94Z" fill="#54798C"/><path d="M0 94V74H40V64H84V76H136V66H180V78H240V68H284V76H348V94Z" fill="#3E6072"/>`;
  for (let i = 0; i < 14; i++) s += `<rect x="${r1(q() * 330)}" y="${r1(66 + q() * 18)}" width="5" height="6" fill="#FFD66B" opacity=".9"/>`;
  s += `<g class="al-rain">`; for (let i = 0; i < 90; i++) { const x = q() * 360, y = q() * 188 - 94; s += `<path d="M${r1(x)} ${r1(y)}l-2.500 9" stroke="#E6F4FA" stroke-width="1.4" stroke-linecap="round" opacity="${r1(0.35 + q() * 0.5)}"/>`; } s += `</g></svg>`;
  s += `<path d="M134 97V197M256 97V197" stroke="#F2E6D3" stroke-width="7"/>`;
  s += `<path d="M286 0V44" stroke="#0F2733" stroke-width="2.5"/><path d="M262 66Q264 42 286 42Q308 42 310 66Z" fill="${C.y}"/><ellipse cx="286" cy="67" rx="9" ry="5" fill="#FFF6D6"/><path class="al-glow" d="M262 66H310L352 200H220Z" fill="#FFE27A" opacity=".2"/>`;
  s += `<rect y="196" width="390" height="42" fill="#A5683C"/><rect y="196" width="390" height="6" fill="#C98954"/>`;
  s += `<g transform="translate(66 198)"><rect x="-28" y="-54" width="56" height="26" fill="#fff"/>${dia(-10, -44, 5, C.m)}${dia(2, -44, 5, C.b)}${dia(14, -44, 5, C.y)}<rect x="-42" y="-34" width="84" height="30" rx="7" fill="${C.v}"/><rect x="-42" y="-34" width="84" height="9" rx="4.500" fill="#93509F"/><circle class="al-glow" cx="31" cy="-18" r="3" fill="#7CF0B8"/><rect x="-26" y="-16" width="46" height="4" rx="2" fill="${C.n}"/><g class="al-feed"><rect x="-23" y="-13" width="40" height="15" fill="#fff"/>${dia(-12, -5, 4, C.o)}${dia(-2, -5, 4, C.v)}${dia(8, -5, 4, C.b)}</g></g>`;
  s += [C.b, C.m, C.y, '#2B2A33'].map((c, i) => `<g transform="translate(${142 + i * 19} 199)"><rect x="-7" y="-23" width="14" height="23" rx="3" fill="#F6FAFC"/><path d="M-7 -14h14v11a3 3 0 0 1 -3 3h-8a3 3 0 0 1 -3 -3z" fill="${c}"/><rect x="-4" y="-28" width="8" height="6" rx="1.500" fill="#2B2A33"/></g>`).join('');
  // asleep, curled up
  s += `<g transform="translate(278 199)"><g class="al-breathe"><path d="M-34 0Q-40 -30 0 -32Q40 -30 36 0Z" fill="#F58616"/><path d="M-6 -31q-2 7 0 11M6 -31q-1 7 1 11M18 -28q-1 6 1 9" fill="none" stroke="#CF6206" stroke-width="3" stroke-linecap="round"/></g><path d="M34 -4Q20 4 -6 -1" fill="none" stroke="#F58616" stroke-width="8" stroke-linecap="round"/><path d="M-4 -1h4" stroke="#FCE3BF" stroke-width="8" stroke-linecap="round"/><g transform="translate(-24 26) scale(.92)"><path d="M-18 -42L-17 -62L-4 -54ZM18 -42L17 -62L4 -54Z" fill="#F58616"/><path d="M-15 -48L-14.500 -57L-8 -53ZM15 -48L14.500 -57L8 -53Z" fill="#F9A8C9"/><ellipse cy="-42" rx="19.500" ry="14" fill="#F58616"/><path d="M0 -55v5M-5 -54v4M5 -54v4" stroke="#CF6206" stroke-width="2.6" stroke-linecap="round"/><ellipse cy="-35.500" rx="8" ry="5" fill="#FCE3BF"/><path d="M-2.500 -38.500h5l-2.500 2.800z" fill="#D9367E"/><path d="M-12 -43q3.500 4 7 0M5 -43q3.500 4 7 0" fill="none" stroke="#17191D" stroke-width="2.2" stroke-linecap="round"/></g></g>`;
  s += `<g fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path class="al-zed" d="M268 146h8l-8 9h8"/><path class="al-zed" style="animation-delay: -1.6s" d="M284 128h10l-10 11h10"/></g>`;
  s += `<g transform="translate(348 199)"><path class="al-steam" d="M-4 -30q-5 -6 0 -12t0 -12M5 -30q-5 -6 0 -12t0 -12" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".75"/><rect x="-12" y="-25" width="24" height="25" rx="5" fill="${C.m}"/><path d="M12 -20q10 0 10 7t-10 7" fill="none" stroke="${C.m}" stroke-width="4"/>${dia(0, -12, 5, '#fff')}</g>`;
  return svg(s);
}

// ---------- 6. The big press ----------
function press() {
  let s = `<rect width="390" height="236" fill="#FFE9C9"/><path d="M0 0H390V236H0Z" fill="none"/>`;
  s += `<g opacity=".9"><rect x="8" y="118" width="150" height="6" rx="3" fill="#D9A978"/>${[C.b, C.y, C.m, C.g].map((c, i) => `<g transform="translate(${28 + i * 34} 118)"><rect x="-13" y="-24" width="26" height="24" rx="4" fill="${c}"/><circle cy="-12" r="7" fill="#fff"/><circle cy="-12" r="3" fill="${c}"/></g>`).join('')}</g>`;
  // the sheet, running from the press to the left
  s += `<svg x="0" y="164" width="236" height="26" viewBox="0 0 236 26"><rect width="236" height="26" fill="#fff"/><g class="al-run">${Array.from({ length: 14 }, (_, i) => dia(i * 24 + 6, 13, 9, five[i % 5]) + dia(i * 24 + 18, 13, 3, '#F0D9C0')).join('')}</g></svg><rect y="190" width="236" height="4" fill="#E2C39C"/>`;
  s += [30, 90, 150].map((x) => `<rect x="${x - 3}" y="194" width="6" height="26" fill="#B98A5C"/><g transform="translate(${x} 198)"><g class="al-spin al-rev"><circle r="8" fill="#6E3A22"/><path d="M-8 0H8M0 -8V8" stroke="#D9A978" stroke-width="2"/></g></g>`).join('');
  s += `<rect x="206" y="112" width="178" height="104" rx="12" fill="${C.v}"/><rect x="206" y="112" width="178" height="24" rx="12" fill="#93509F"/><rect x="196" y="156" width="26" height="42" rx="6" fill="${C.n}"/>`;
  s += [C.b, C.m, C.y, '#2B2A33'].map((c, i) => `<g transform="translate(${234 + i * 38} 112)"><rect x="-14" y="-38" width="28" height="40" rx="6" fill="#fff" opacity=".9"/><svg x="-11" y="-35" width="22" height="34" viewBox="0 0 22 34"><g class="al-level" style="animation-delay: ${-i * 0.9}s"><path d="M-22 12q5.500 -5 11 0t11 0t11 0t11 0t11 0V48H-22Z" fill="${c}"/></g></svg><rect x="-8" y="-44" width="16" height="7" rx="2" fill="${C.n}"/></g>`).join('');
  const gear = (x, y, r, c, cls) => `<g transform="translate(${x} ${y})"><g class="al-spin ${cls}">${Array.from({ length: 8 }, (_, i) => `<rect x="-3.500" y="${-r - 5}" width="7" height="9" rx="1.500" fill="${c}" transform="rotate(${i * 45})"/>`).join('')}<circle r="${r}" fill="${c}"/><circle r="${r * 0.42}" fill="${C.v}"/></g></g>`;
  s += gear(262, 172, 18, C.y, '') + gear(298, 180, 11, C.o, 'al-rev') + `<rect x="326" y="150" width="46" height="34" rx="5" fill="${C.n}"/><path d="M333 174l7 -8 6 5 8 -12 9 8" fill="none" stroke="#7CF0B8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle class="al-glow" cx="334" cy="196" r="4" fill="${C.m}"/><circle class="al-glow" style="animation-delay: -1s" cx="348" cy="196" r="4" fill="${C.y}"/><circle class="al-glow" style="animation-delay: -2s" cx="362" cy="196" r="4" fill="#7CF0B8"/>`;
  s += `<g transform="translate(180 165)"><g class="al-jog">${cat('happy').replace(/^/, '<g transform="scale(.74)">')}</g></g></g>`;
  s += `<rect y="212" width="390" height="24" fill="#D9A978"/>`;
  return svg(s);
}

export const PLACES = [
  { key: 'parol', name: 'Parol night', ink: '#FFFFFF', soft: '#F1DDF8', art: parolNight() },
  { key: 'fiesta', name: 'Fiesta street', ink: '#17191D', soft: '#2F3744', art: fiesta() },
  { key: 'island', name: 'Island sunset', ink: '#2B1250', soft: '#4A2355', art: island() },
  { key: 'kites', name: 'Kite morning', ink: '#17191D', soft: '#2F3744', art: kites() },
  { key: 'rain', name: 'Rainy day', ink: '#FFFFFF', soft: '#D5E8F0', art: rainy() },
  { key: 'press', name: 'The big press', ink: '#17191D', soft: '#54402B', art: press() },
];

// ---------- product pictures, 64 x 64 ----------
const pic = (bg, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64"><rect width="64" height="64" fill="${bg}"/>${body}</svg>`;
const heart = (x, y, s, f) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 6C-9 0 -8 -8 -3.500 -8C-1 -8 0 -6 0 -5C0 -6 1 -8 3.500 -8C8 -8 9 0 0 6Z" fill="${f}"/>`;
export const THINGS = {
  magnet: pic('#D5ECFA', `<rect x="9" y="17" width="28" height="36" rx="5" transform="rotate(-9 23 35)" fill="#2B5F8F" opacity=".25"/><g transform="rotate(-9 23 33)"><rect x="9" y="14" width="28" height="36" rx="5" fill="#fff"/><rect x="12" y="17" width="22" height="22" rx="3" fill="${C.y}"/><circle cx="23" cy="27" r="5" fill="#8A4B2A"/><path d="M14 39Q23 28 32 39Z" fill="${C.b}"/><rect x="14" y="43" width="18" height="3" rx="1.500" fill="${C.m}"/></g><path d="M41 16V32a7 7 0 0 0 14 0V16h-5V32a2 2 0 0 1 -4 0V16Z" fill="${C.m}"/><path d="M41 16h5v5h-5zM50 16h5v5h-5z" fill="#fff"/>`),
  calendar: pic('#FFE3EF', `<rect x="12" y="14" width="40" height="42" rx="3" fill="${C.v}" opacity=".18"/><rect x="11" y="11" width="42" height="42" rx="3" fill="#fff"/><path d="M11 14a3 3 0 0 1 3 -3H50a3 3 0 0 1 3 3V29H11Z" fill="${C.m}"/>${dia(24, 20, 5, C.y)}${dia(33, 20, 5, '#fff')}${dia(42, 20, 5, C.b)}${Array.from({ length: 15 }, (_, i) => `<rect x="${15 + (i % 5) * 7.2}" y="${33 + Math.floor(i / 5) * 6.3}" width="4.500" height="3.600" rx="1" fill="${i === 9 ? C.o : '#D9D4E3'}"/>`).join('')}<path d="M18 8v6M27 8v6M37 8v6M46 8v6" stroke="#2B2A33" stroke-width="2.4" stroke-linecap="round"/>`),
  sticker: pic('#FFF0BF', `<circle cx="24" cy="25" r="14" fill="#fff"/><circle cx="24" cy="25" r="11.500" fill="${C.m}"/>${heart(24, 26, 0.85, '#fff')}<circle cx="43" cy="40" r="14" fill="#fff"/><circle cx="43" cy="40" r="11.500" fill="${C.b}"/><path transform="translate(43 40)" d="${star(8, 0.5)}" fill="${C.y}"/><path d="M52 48a14 14 0 0 1 -9 6q6 -2 5 -8z" fill="#E4D5A0"/><circle cx="17" cy="48" r="7" fill="#fff"/><circle cx="17" cy="48" r="5.200" fill="${C.o}"/>`),
  tag: pic('#EADDF5', `<path d="M30 8Q42 4 40 18" fill="none" stroke="${C.o}" stroke-width="2.4" stroke-linecap="round"/><g transform="rotate(12 32 36)"><path d="M18 24L32 12L46 24V54a3 3 0 0 1 -3 3H21a3 3 0 0 1 -3 -3Z" fill="#fff"/><path d="M18 44H46V54a3 3 0 0 1 -3 3H21a3 3 0 0 1 -3 -3Z" fill="${C.v}"/><circle cx="32" cy="22" r="3" fill="#EADDF5"/>${heart(32, 35, 0.9, C.m)}<path d="M24 50h16" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>`),
  frame: pic('#D9F3E8', `<rect x="13" y="11" width="40" height="46" rx="3" fill="#0F6B4D" opacity=".18"/><rect x="11" y="8" width="40" height="46" rx="3" fill="${C.o}"/><rect x="15" y="12" width="32" height="38" fill="#fff"/><rect x="18" y="15" width="26" height="25" fill="#BEE4F7"/><circle cx="26" cy="24" r="4" fill="${C.y}"/><path d="M18 40L29 28L36 35L40 31L44 36V40Z" fill="${C.g}"/><path d="M24 45h14" stroke="${C.v}" stroke-width="2.4" stroke-linecap="round"/>`),
  candle: pic('#FFE2CC', `<ellipse cx="32" cy="55" rx="19" ry="3" fill="#C9824F" opacity=".4"/><rect x="13" y="32" width="13" height="23" rx="2" fill="#fff"/><path d="M13 40h13v7H13z" fill="${C.b}"/><rect x="28" y="24" width="20" height="31" rx="2.500" fill="#fff"/><path d="M28 34h20v12H28z" fill="${C.m}"/>${heart(38, 41, 0.6, '#fff')}<path d="M19.500 32v-4M38 24v-5" stroke="#5B3517" stroke-width="2"/><path d="M19.500 17q5 6 0 11q-5 -5 0 -11zM38 7q6 7 0 13q-6 -6 0 -13z" fill="${C.y}"/><path d="M38 12q3 4 0 7q-3 -3 0 -7z" fill="${C.o}"/>`),
  invitation: pic('#DDE6FB', `<path d="M10 30L32 15L54 30V54a3 3 0 0 1 -3 3H13a3 3 0 0 1 -3 -3Z" fill="#A9BEE8"/><rect x="16" y="9" width="32" height="38" rx="2" fill="#fff"/>${dia(32, 19, 5, C.m)}${dia(26, 25, 3, C.y)}${dia(38, 25, 3, C.b)}<path d="M23 32h18M26 37h12" stroke="${C.v}" stroke-width="2" stroke-linecap="round"/><path d="M10 31L32 47L54 31V54a3 3 0 0 1 -3 3H13a3 3 0 0 1 -3 -3Z" fill="${C.b}"/><path d="M11 56L28 44M53 56L36 44" stroke="#2F6FA8" stroke-width="1.6"/>`),
  photo: pic('#FBD9E8', `<g transform="rotate(-10 26 32)"><rect x="11" y="13" width="28" height="36" rx="2" fill="#fff"/><rect x="14" y="16" width="22" height="22" fill="${C.v}"/><circle cx="25" cy="25" r="4.500" fill="#FCE3BF"/><path d="M16 38Q25 27 34 38Z" fill="${C.y}"/></g><g transform="rotate(8 40 36)"><rect x="27" y="17" width="27" height="35" rx="2" fill="#E3A9C4"/><rect x="26" y="15" width="27" height="35" rx="2" fill="#fff"/><rect x="29" y="18" width="21" height="21" fill="${C.b}"/><path d="M29 39L37 28L42 34L46 30L50 35V39Z" fill="#fff"/><circle cx="45" cy="23" r="2.600" fill="${C.y}"/></g>`),
  idcard: pic('#D8F0F4', `<path d="M22 4L32 18L42 4" fill="none" stroke="${C.m}" stroke-width="4.500"/><rect x="29" y="15" width="6" height="7" rx="1.500" fill="#8A93A0"/><rect x="17" y="21" width="30" height="37" rx="4" fill="#fff"/><path d="M17 25a4 4 0 0 1 4 -4H43a4 4 0 0 1 4 4v3H17Z" fill="${C.v}"/><rect x="24" y="31" width="16" height="14" rx="2" fill="${C.y}"/><circle cx="32" cy="36" r="3" fill="#8A4B2A"/><path d="M26 45Q32 37 38 45Z" fill="${C.b}"/><path d="M24 49.500h16M27 53.500h10" stroke="#B9B3C9" stroke-width="2" stroke-linecap="round"/>`),
  keychain: pic('#E7E0FA', `<circle cx="24" cy="15" r="8" fill="none" stroke="#8A93A0" stroke-width="3"/><path d="M28 22l4 6" stroke="#8A93A0" stroke-width="3" stroke-linecap="round"/><g transform="rotate(10 38 42)"><rect x="24" y="27" width="27" height="29" rx="6" fill="${C.b}" opacity=".35"/><rect x="26" y="29" width="23" height="25" rx="4" fill="#fff"/>${heart(37.5, 42, 1.05, C.m)}</g>`),
  book: pic('#FFE9B8', `<path d="M14 12H46a4 4 0 0 1 4 4V56H18a4 4 0 0 1 -4 -4Z" fill="#C79A2B" opacity=".3"/><path d="M12 9H44a4 4 0 0 1 4 4V53H16a4 4 0 0 1 -4 -4Z" fill="${C.b}"/><path d="M16 47H48V53H16a3 3 0 0 1 0 -6Z" fill="#fff"/><rect x="20" y="17" width="20" height="13" rx="2" fill="#fff"/><path d="M24 22h12M26 26h8" stroke="${C.m}" stroke-width="2" stroke-linecap="round"/>${dia(30, 38, 4, C.y)}`),
  angpao: pic('#FFDCC8', `<g transform="rotate(-8 28 34)"><rect x="12" y="13" width="27" height="42" rx="3" fill="#B0125A"/></g><g transform="rotate(7 38 34)"><rect x="25" y="11" width="27" height="42" rx="3" fill="#E3203F"/><path d="M25 14a3 3 0 0 1 3 -3H49a3 3 0 0 1 3 3v4L38.500 27L25 18Z" fill="#C2122F"/><circle cx="38.500" cy="27" r="6" fill="${C.y}"/><path d="M38.500 23.500v7M35 27h7" stroke="#C2122F" stroke-width="1.600"/><path d="M31 43h15M34 47h9" stroke="${C.y}" stroke-width="2" stroke-linecap="round"/></g>`),
  topper: pic('#D7F1DF', `<path d="M24 34V48M40 34V48" stroke="#C9A36B" stroke-width="2.400"/><rect x="10" y="13" width="44" height="22" rx="9" fill="${C.v}"/><text x="32" y="29" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="${C.y}">Mia 1</text><path d="M12 48H52V58H12Z" fill="#fff"/><path d="M12 46a4 4 0 0 1 4 -3H48a4 4 0 0 1 4 3v4q-3 4 -6.500 0q-3.500 4 -7 0q-3 4 -6.500 0q-3.500 4 -7 0q-3 4 -6.500 0q-3.500 4 -6.500 0Z" fill="${C.m}"/>`),
  print: pic('#E9EEF3', `<rect x="17" y="9" width="32" height="44" rx="3" transform="rotate(6 33 31)" fill="#C9D3DE"/><rect x="14" y="9" width="32" height="44" rx="3" fill="#fff"/>${dia(23, 23, 6, C.m)}${dia(30, 30, 6, C.b)}${dia(37, 23, 6, C.y)}<path d="M20 42h20M20 47h12" stroke="#8A93A0" stroke-width="2.400" stroke-linecap="round"/>`),
  bundle: pic('#E4E7F5', `<rect x="11" y="27" width="42" height="29" rx="3" fill="${C.b}"/><rect x="8" y="19" width="48" height="11" rx="3" fill="#5FA8E6"/><path d="M28 19h8v37h-8z" fill="${C.y}"/><path d="M32 19Q18 18 20 10Q26 4 32 19Q38 4 44 10Q46 18 32 19Z" fill="${C.m}"/>`),
};

// ---------- season pictures, 132 x 132, right side of a card ----------
const sea = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="264" height="264" viewBox="0 0 132 132">${body}</svg>`;
export const SEASONS = {
  christmas: sea(`<path d="M66 0V20" stroke="#F3D9FF" stroke-width="2"/><g transform="translate(66 62)">${parol(40, C.y, C.m)}</g>${dia(16, 30, 5, '#fff')}${dia(116, 26, 6, C.y)}${dia(112, 104, 5, '#fff')}${dia(18, 100, 6, C.o)}`),
  school: sea(`<rect x="24" y="84" width="84" height="18" rx="4" fill="${C.b}"/><path d="M34 88H108V98H34a5 5 0 0 1 0 -10Z" fill="#fff"/><rect x="32" y="104" width="78" height="18" rx="4" fill="${C.o}"/><path d="M42 108H110V118H42a5 5 0 0 1 0 -10Z" fill="#fff"/><path d="M40 50V70Q66 86 92 70V50Z" fill="#17191D"/><path d="M66 24L118 46L66 68L14 46Z" fill="#2B2A44"/><path d="M66 46L104 54V76" fill="none" stroke="${C.y}" stroke-width="3"/><path d="M99 74h10l2 14h-14z" fill="${C.y}"/>`),
  flag: sea(`<path d="M22 14V124" stroke="#E9EDF2" stroke-width="6" stroke-linecap="round"/><path d="M25 22Q50 10 74 22T122 20V60Q98 70 74 60T25 60Z" fill="#2F6FD0"/><path d="M25 60Q50 50 74 60T122 60V98Q98 108 74 98T25 98Z" fill="#D7263D"/><path d="M25 22L68 60L25 98Z" fill="#fff"/><g transform="translate(40 60)">${Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45})" d="M-1.500 -6L0 -14L1.500 -6Z" fill="${C.y}"/>`).join('')}<circle r="6" fill="${C.y}"/></g>${[[29.500, 34], [29.500, 86], [60, 60]].map(([x, y]) => `<path transform="translate(${x} ${y})" d="${star(3.6)}" fill="${C.y}"/>`).join('')}`),
  pumpkin: sea(`<circle cx="98" cy="30" r="20" fill="#FFF1C2"/><path d="M62 44Q60 30 72 26" fill="none" stroke="#3E8E57" stroke-width="7" stroke-linecap="round"/><ellipse cx="40" cy="82" rx="25" ry="33" fill="#E0700B"/><ellipse cx="90" cy="82" rx="25" ry="33" fill="#E0700B"/><ellipse cx="65" cy="82" rx="28" ry="37" fill="${C.o}"/><path d="M42 74l8 -12 8 12zM72 74l8 -12 8 12z" fill="#2A1238"/><path d="M38 90q27 26 54 0l-9 1 -4 7 -7 -5 -7 6 -7 -6 -7 5 -4 -7z" fill="#2A1238"/>`),
  gift: sea(`<rect x="24" y="62" width="84" height="56" rx="6" fill="${C.b}"/><rect x="18" y="46" width="96" height="22" rx="5" fill="#6FB0E8"/><path d="M58 46h16v72h-16z" fill="${C.y}"/><path d="M66 46Q32 44 36 24Q50 8 66 46Q82 8 96 24Q100 44 66 46Z" fill="${C.m}"/>${heart(66, 90, 1.3, '#fff')}${dia(16, 28, 5, C.y)}${dia(118, 18, 6, '#fff')}`),
  newyear: sea([[40, 46, 30, C.y, C.m], [94, 36, 22, C.b, '#fff'], [84, 92, 32, C.o, C.y]].map(([x, y, r, a, b]) => `<g transform="translate(${x} ${y})">${Array.from({ length: 12 }, (_, i) => `<g transform="rotate(${i * 30})"><path d="M0 ${-r * 0.35}V${-r * 0.75}" stroke="${i % 2 ? a : b}" stroke-width="3" stroke-linecap="round"/>${dia(0, -r, 3.4, i % 2 ? b : a)}</g>`).join('')}<circle r="3" fill="#fff"/></g>`).join('')),
  chinese: sea([[38, 60, 1], [92, 46, 1.2]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 -60V-24" stroke="${C.y}" stroke-width="2"/><rect x="-10" y="-27" width="20" height="6" rx="2" fill="${C.y}"/><ellipse rx="26" ry="21" fill="#FF5A4D"/><path d="M0 -21V21M-13 -18Q-20 0 -13 18M13 -18Q20 0 13 18" fill="none" stroke="#C2122F" stroke-width="2"/><rect x="-10" y="20" width="20" height="6" rx="2" fill="${C.y}"/><path d="M-6 26V44M0 26V50M6 26V44" stroke="${C.y}" stroke-width="2.400" stroke-linecap="round"/>${dia(0, 0, 8, C.y)}</g>`).join('')),
  valentine: sea(`<g transform="rotate(-10 60 74)"><rect x="18" y="50" width="86" height="58" rx="6" fill="#fff"/><path d="M18 56L61 88L104 56" fill="none" stroke="#F3A9CB" stroke-width="3"/>${heart(61, 86, 1.7, C.m)}</g>${heart(96, 34, 2.1, '#fff')}${heart(52, 26, 1.4, C.y)}${heart(114, 66, 1.1, C.y)}`),
};

// ---------- the studio's heart and the small moments ----------
const studioHeart = (w, onDark) => { const t = (cls, d, f) => `<g class="${cls}"><path d="${d}" fill="${f}"/></g>`; const q = (x, y, r = 88) => `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;
  return `<svg width="${w}" height="${Math.round(w * 0.665)}" viewBox="440 590 565 376" role="img" aria-label="The studio's heart" style="display: block; overflow: visible"><g class="al-beat">${onDark ? '<path d="M553 594L509 639L553 688L503 731L728 957L998 688L904 594L816 682L728 594L641 682Z" fill="#FCF1E4" stroke="#FCF1E4" stroke-width="16" stroke-linejoin="round" class="al-pop" style="animation-delay: .95s"/>' : ''}${t('al-t1', 'M553 600L641 688L553 775L509 731L553 688L509 644Z', C.m)}${t('al-t2', q(728, 688), C.b)}${t('al-t2', q(904, 688), C.y)}${t('al-t1', q(641, 775), C.v)}${t('al-t3', q(816, 775), C.o)}${t('al-t3', q(728, 862), '#1D1C1A')}${t('al-t1', q(469, 613, 11), C.m)}${t('al-t1', q(469, 668, 22), C.m)}</g></svg>`; };
const box = `<svg width="190" height="146" viewBox="0 0 190 146" aria-hidden="true"><ellipse cx="95" cy="138" rx="82" ry="7" fill="#00000022"/><path d="M40 62H150V130a6 6 0 0 1 -6 6H46a6 6 0 0 1 -6 -6Z" fill="#8F5F33"/><g transform="translate(95 118) scale(1.32)">${catSvg('awake', 68).replace(/<\/?svg[^>]*>/g, '')}</g><path d="M40 84H150V130a6 6 0 0 1 -6 6H46a6 6 0 0 1 -6 -6Z" fill="#D9A05F"/><path d="M40 84L20 100L30 72L40 62ZM150 84L170 100L160 72L150 62Z" fill="#C48A4A"/><path d="M95 100l9 9 -9 9 -9 -9z" fill="${C.m}"/><path d="M113 100l9 9 -9 9 -9 -9z" fill="${C.b}"/><path d="M77 100l9 9 -9 9 -9 -9z" fill="${C.v}"/></svg>`;
const lost = `<svg width="190" height="146" viewBox="0 0 190 146" aria-hidden="true"><ellipse cx="95" cy="138" rx="82" ry="7" fill="#00000022"/><path d="M22 116L74 92L150 100L166 134H30Z" fill="#fff"/><path d="M34 132L80 104L158 118L150 138H40Z" fill="#E6F1F8"/><g transform="translate(88 132) scale(1.4)">${catSvg('worry', 68).replace(/<\/?svg[^>]*>/g, '')}</g><path d="M148 60l15 16" stroke="#2F6FA8" stroke-width="8" stroke-linecap="round"/><circle cx="134" cy="45" r="18" fill="#fff" stroke="#2F6FA8" stroke-width="7"/></svg>`;
const waiting = `<svg viewBox="0 0 190 120" aria-hidden="true">${at(48, 114, 1.55, cat('sleep'))}<g transform="translate(108 0)"><path d="M20 26V44Q6 50 6 64V106a10 10 0 0 0 10 10H60a10 10 0 0 0 10 -10V64Q70 50 56 44V26Z" fill="#fff" stroke="#D9D4E3" stroke-width="1.5"/><path d="M6 96q16 -7 32 0t32 0V106a10 10 0 0 1 -10 10H16a10 10 0 0 1 -10 -10Z" fill="${C.m}"/><rect x="16" y="10" width="44" height="18" rx="5" fill="#17191D"/></g></svg>`;
// Hangs over the best month on the sales chart.
const parolSmall = `<svg width="30" height="34" viewBox="-16 -14 32 36" aria-hidden="true" style="display: block; overflow: visible">${parol(9.5, C.y, C.m)}</svg>`;
export const MOMENTS = { box, lost, waiting, heart: studioHeart(170, false), heartNight: studioHeart(214, true), parol: parolSmall };
