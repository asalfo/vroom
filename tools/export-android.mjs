// Converts js/data.js (the single source of truth) into data for the Android app:
//   android/app/src/main/assets/vroom.json
// Run after adding or changing a vehicle:  node tools/export-android.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { console };
vm.createContext(ctx);
vm.runInContext(
  readFileSync('js/fine.js', 'utf8') + readFileSync('js/data.js', 'utf8') + ';this.out = { VEHICLES, PARTS, CATEGORIES, TXT, SOUND_FAMILIES, PAINTS, NUMBERS, LOOKALIKES, JOBS, FINE };',
  ctx,
);
const { VEHICLES, PARTS, CATEGORIES, TXT, SOUND_FAMILIES, PAINTS, NUMBERS, LOOKALIKES, JOBS, FINE } = ctx.out;

// ---- tiny parser for the SVG fragments written with the helpers in data.js ----
const DEFAULT_STROKE = '#2b2b2b', DEFAULT_WIDTH = 4;
const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const num = (v, d = 0) => (v === undefined ? d : +v);
const rotate = (t) => {
  if (!t) return null;
  const m = t.match(/rotate\(([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\)/);
  if (!m) throw new Error(`unsupported transform: ${t}`);
  return [+m[1], +m[2], +m[3]];
};
// colours → '#rrggbb', 'none', or 'hit' (invisible but tappable: rgba(...,0.01) / transparent)
const colour = (c) => {
  if (c === undefined) return undefined;
  if (c === 'none') return 'none';
  if (/^rgba\(.*,\s*0(\.0\d*)?\)$/.test(c) || c === 'transparent') return 'hit';
  if (/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(c)) return c.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + [...c.slice(1)].map((x) => x + x).join('').toLowerCase();
  throw new Error(`unsupported colour: ${c}`);
};

function parseSvg(svg, id) {
  const shapes = [];
  const stack = [{ part: null, rot: [] }];
  const re = /<(\/?)(\w+)((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g;
  let m, pendingText = null;
  while ((m = re.exec(svg))) {
    const [, close, tag, rawAttrs, selfClose, text] = m;
    if (text !== undefined) { if (pendingText) pendingText.text += text; continue; }
    const top = stack[stack.length - 1];
    if (tag === 'g') {
      if (close) { stack.pop(); continue; }
      const a = attrs(rawAttrs);
      const r = rotate(a.transform);
      stack.push({ part: a['data-part'] || top.part, rot: r ? [...top.rot, r] : top.rot });
      continue;
    }
    if (tag === 'text') {
      if (close) { shapes.push(pendingText); pendingText = null; continue; }
      const a = attrs(rawAttrs);
      pendingText = {
        k: 't', x: num(a.x), y: num(a.y), size: num(a['font-size'], 16), text: '',
        fill: colour(a.fill) || DEFAULT_STROKE, anchor: a['text-anchor'] || 'start', part: top.part, rot: top.rot,
      };
      continue;
    }
    if (close) continue;
    const a = attrs(rawAttrs);
    const own = rotate(a.transform);
    const g = a.fill?.match(/^g\((.*)\)$/)?.[1]; // a gradient (js/fine.js)
    const base = {
      ...(g && { g }),
      fill: g ? '#808080' : colour(a.fill) ?? '#000000',
      stroke: colour(a.stroke) ?? DEFAULT_STROKE,
      sw: num(a['stroke-width'], DEFAULT_WIDTH),
      part: top.part,
      rot: own ? [...top.rot, own] : top.rot,
    };
    if (tag === 'rect') shapes.push({ k: 'r', x: num(a.x), y: num(a.y), w: num(a.width), h: num(a.height), rx: num(a.rx), ...base });
    else if (tag === 'circle') shapes.push({ k: 'c', cx: num(a.cx), cy: num(a.cy), r: num(a.r), ...base });
    else if (tag === 'ellipse') shapes.push({ k: 'e', cx: num(a.cx), cy: num(a.cy), rx: num(a.rx), ry: num(a.ry), ...base });
    else if (tag === 'path') shapes.push({ k: 'p', d: a.d, ...base });
    else throw new Error(`${id}: unsupported element <${tag}>`);
    if (!selfClose) throw new Error(`${id}: <${tag}> must be self-closing`);
  }
  // drop empty fields to keep the file small
  for (const s of shapes) { if (!s.part) delete s.part; if (!s.rot.length) delete s.rot; }
  return shapes;
}

const out = {
  generated: 'by tools/export-android.mjs from js/data.js — do not edit by hand',
  texts: TXT,
  categories: CATEGORIES,
  parts: PARTS,
  soundFamilies: SOUND_FAMILIES,
  paints: PAINTS,
  numbers: NUMBERS,
  lookalikes: LOOKALIKES,
  jobs: JOBS,
  props: Object.fromEntries(Object.entries(FINE.props).map(([k, s]) => [k, parseSvg(s, k)])), // things in the jobs' scenes
  vehicles: VEHICLES.map((v) => ({
    id: v.id, cat: v.cat, mine: !!v.mine, sound: v.sound, name: v.name, use: v.use, parts: v.parts, wheels: v.wheels,
    shapes: parseSvg(v.svg, v.id),
    ...(v.fine && { fine: parseSvg(v.fine, v.id) }),
  })),
};

// sanity checks
for (const j of JOBS) {
  if (!VEHICLES.some((v) => v.id === j.id)) throw new Error(`JOBS: no vehicle "${j.id}"`);
  for (const [, , key] of j.steps) if (!TXT[key]) throw new Error(`JOBS: no text "${key}"`);
}
for (const id of LOOKALIKES.flat()) if (!VEHICLES.some((v) => v.id === id)) throw new Error(`LOOKALIKES: no vehicle "${id}"`);
for (const v of out.vehicles) {
  for (const p of v.parts) if (!PARTS[p]) throw new Error(`${v.id}: part "${p}" missing in PARTS`);
  if (!SOUND_FAMILIES[v.sound]) throw new Error(`${v.id}: sound "${v.sound}" missing in SOUND_FAMILIES`);
  if (v.fine) for (const p of v.parts) if (!v.fine.some((s) => s.part === p)) throw new Error(`${v.id}: part "${p}" missing in its detailed drawing`);
  if (!v.shapes.length) throw new Error(`${v.id}: no shapes`);
}

mkdirSync('android/app/src/main/assets', { recursive: true });
writeFileSync('android/app/src/main/assets/vroom.json', JSON.stringify(out));
const nShapes = out.vehicles.reduce((n, v) => n + v.shapes.length, 0);
console.log(`vroom.json: ${out.vehicles.length} vehicles, ${nShapes} shapes, ${Object.keys(PARTS).length} parts`);
