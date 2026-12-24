// Writes the approved drawings as app files. Run from the project folder: node docs/plans/livelier-app/export-art.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { PLACES, THINGS, SEASONS, MOMENTS, cat } from './art.mjs';
const NOTE = '// Written by docs/plans/livelier-app/export-art.mjs. Change the drawing there.\n';
for (const d of ['components/art/places', 'public/icons/things', 'public/icons/seasons']) mkdirSync(d, { recursive: true });
for (const p of PLACES) writeFileSync(`components/art/places/${p.key}.ts`, `${NOTE}const art = ${JSON.stringify(p.art)};\nexport default art;\n`);
for (const [k, v] of Object.entries(THINGS)) writeFileSync(`public/icons/things/${k}.svg`, v);
for (const [k, v] of Object.entries(SEASONS)) writeFileSync(`public/icons/seasons/${k}.svg`, v);
writeFileSync('components/art/cat.ts', `${NOTE}export type Mood = "awake" | "happy" | "worry" | "sleep";\nexport const CAT: Record<Mood, string> = ${JSON.stringify(Object.fromEntries(['awake', 'happy', 'worry', 'sleep'].map((m) => [m, cat(m)])))};\n`);
writeFileSync('components/art/moments.ts', `${NOTE}export const MOMENTS = ${JSON.stringify(MOMENTS)};\n`);
