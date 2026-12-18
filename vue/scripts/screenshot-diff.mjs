// D-04 per-route screenshot diff (07-07). REPORT-ONLY: it measures, the operator judges (07-08).
//
// ESM on purpose: pixelmatch@8 is ESM-only, so this cannot be required from a .cjs file.
//
//   node scripts/screenshot-diff.mjs --v3 <dir> --v2 <dir> --out <dir> [--threshold 0.1]
//                                    [--crop-to-min] [--fail-above <ratio>]
//   node scripts/screenshot-diff.mjs --selftest        # synthetic PNGs; the harness's own mutation sanity
//
// Inputs: two screenshot trees written by cypress/integration/screenshot-capture.spec.js (one per app).
// Each holds <spec folder>/<route>.png plus _regions/<route>.json (the mask rectangles the capture
// recorded, in CSS px, with the viewport width used to scale them to the PNG's pixel grid).
//
// Per route: read both PNGs; if the dimensions differ the route FAILS loudly (BS5 reflow may change the
// page size; nothing is silently resized to hide it, unless --crop-to-min is given, which crops both to
// the common box and records that it did so); blank the UNION of both legs' mask rectangles in BOTH
// images with one constant; run pixelmatch(threshold 0.1, includeAA false); write the diff PNG and the
// changed-pixel count. Output: report.json + report.md in --out, and one human line per route on stdout.
//
// Masked regions are the dynamic canvases (chart.js, amCharts), toast area and relative-time text. A
// masked region is NOT a parity claim about that region. Expected BS4 -> BS5 deltas are EXPECTED: a
// non-zero changed-pixel count is input to the review, not a failure. Exit status is non-zero only for
// a harness error, a dimension-guard FAIL, a route missing on one leg, or (opt-in) --fail-above.
//
// Never prints the environment; reads and writes only the directories it is given.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

export const DEFAULT_THRESHOLD = 0.1;
// Constant written over every masked pixel in both images, so a mask can never create a diff.
const BLANK = [128, 128, 128, 255];

// ---- discovery -------------------------------------------------------------------------------

function walkPngs(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '_regions') continue;
      walkPngs(full, out);
    } else if (entry.name.endsWith('.png') && !entry.name.includes('(failed)')) {
      out.push(full);
    }
  }
  return out;
}

/** route name -> png path for one screenshot tree. */
export function listShots(dir) {
  const map = new Map();
  for (const file of walkPngs(dir)) map.set(path.basename(file, '.png'), file);
  return map;
}

function readRegions(dir, name) {
  const file = path.join(dir, '_regions', `${name}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// ---- masking ---------------------------------------------------------------------------------

/** CSS-px rectangles -> pixel rectangles clipped to the image, scaled by png.width / viewportWidth. */
export function scaleRects(regions, png) {
  if (!regions || !Array.isArray(regions.masks)) return [];
  const scale = png.width / (regions.viewport && regions.viewport[0] ? regions.viewport[0] : png.width);
  return regions.masks.map((m) => {
    const x0 = Math.max(0, Math.floor(m.x * scale));
    const y0 = Math.max(0, Math.floor(m.y * scale));
    const x1 = Math.min(png.width, Math.ceil((m.x + m.w) * scale));
    const y1 = Math.min(png.height, Math.ceil((m.y + m.h) * scale));
    return { kind: m.kind, x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
  }).filter((r) => r.w > 0 && r.h > 0);
}

/** Fill every rectangle with the constant; returns the number of distinct masked pixels. */
export function blankRects(png, rects) {
  const covered = new Uint8Array(png.width * png.height);
  let masked = 0;
  for (const r of rects) {
    for (let y = r.y; y < r.y + r.h; y += 1) {
      for (let x = r.x; x < r.x + r.w; x += 1) {
        const p = y * png.width + x;
        if (!covered[p]) { covered[p] = 1; masked += 1; }
        const i = p * 4;
        png.data[i] = BLANK[0]; png.data[i + 1] = BLANK[1]; png.data[i + 2] = BLANK[2]; png.data[i + 3] = BLANK[3];
      }
    }
  }
  return masked;
}

function crop(png, width, height) {
  if (png.width === width && png.height === height) return png;
  const out = new PNG({ width, height });
  PNG.bitblt(png, out, 0, 0, width, height, 0, 0);
  return out;
}

// ---- one pair --------------------------------------------------------------------------------

/**
 * Diff one pair of PNG buffers. Returns a result object and (when diffable) the diff PNG.
 * regionsV3 / regionsV2 are the capture sidecars (or null). Never resizes unless cropToMin.
 */
export function diffPair(bufV3, bufV2, { regionsV3 = null, regionsV2 = null, threshold = DEFAULT_THRESHOLD, cropToMin = false } = {}) {
  let a = PNG.sync.read(bufV3);
  let b = PNG.sync.read(bufV2);
  const dims = { v3: `${a.width}x${a.height}`, v2: `${b.width}x${b.height}` };
  let cropped = false;
  if (a.width !== b.width || a.height !== b.height) {
    if (!cropToMin) {
      return {
        status: 'FAIL-dimensions',
        message: `dimension mismatch: Vue 3 is ${dims.v3}, Vue 2 is ${dims.v2} (BS5 reflow? not resized; rerun with --crop-to-min to compare the common box)`,
        dims,
      };
    }
    const w = Math.min(a.width, b.width);
    const h = Math.min(a.height, b.height);
    a = crop(a, w, h);
    b = crop(b, w, h);
    cropped = true;
  }
  // Union of both legs' rectangles, applied to both images. Rectangles are scaled per leg (each
  // sidecar carries its own viewport width) and are the same grid after the dimension check.
  const rects = scaleRects(regionsV3, a).concat(scaleRects(regionsV2, b));
  const maskedPixels = blankRects(a, rects);
  blankRects(b, rects);

  const diff = new PNG({ width: a.width, height: a.height });
  const changedPixels = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold, includeAA: false });
  const totalPixels = a.width * a.height;
  return {
    status: 'diffed',
    width: a.width,
    height: a.height,
    dims,
    cropped,
    changedPixels,
    totalPixels,
    ratio: changedPixels / totalPixels,
    maskedPixels,
    maskKinds: [...new Set(rects.map((r) => r.kind))].sort(),
    diffPng: PNG.sync.write(diff),
  };
}

// ---- a whole run -----------------------------------------------------------------------------

export function run({ v3, v2, out, threshold = DEFAULT_THRESHOLD, cropToMin = false, failAbove = null }) {
  fs.mkdirSync(out, { recursive: true });
  const shots3 = listShots(v3);
  const shots2 = listShots(v2);
  const names = [...new Set([...shots3.keys(), ...shots2.keys()])].sort();
  const routes = [];
  let hardFail = 0;

  for (const name of names) {
    const f3 = shots3.get(name);
    const f2 = shots2.get(name);
    if (!f3 || !f2) {
      routes.push({ name, status: `FAIL-missing-${f3 ? 'vue2' : 'vue3'}`, message: `no ${f3 ? 'Vue 2' : 'Vue 3'} screenshot for this route` });
      hardFail += 1;
      continue;
    }
    let result;
    try {
      result = diffPair(fs.readFileSync(f3), fs.readFileSync(f2), {
        regionsV3: readRegions(v3, name),
        regionsV2: readRegions(v2, name),
        threshold,
        cropToMin,
      });
    } catch (error) {
      result = { status: 'FAIL-error', message: String(error && error.message ? error.message : error) };
    }
    const row = { name };
    if (result.status === 'diffed') {
      const diffPath = path.join(out, `${name}.diff.png`);
      fs.writeFileSync(diffPath, result.diffPng);
      const { diffPng, ...rest } = result;
      Object.assign(row, rest, { diffImage: diffPath });
      if (failAbove !== null && result.ratio > failAbove) { row.status = 'FAIL-above-threshold'; hardFail += 1; }
    } else {
      Object.assign(row, result);
      hardFail += 1;
    }
    routes.push(row);
  }

  const report = {
    generated: new Date().toISOString(),
    note: 'REPORT-ONLY. A non-zero changed-pixel count is input to the operator review (D-04, 07-08), not a failure. Masked regions are not a parity claim.',
    options: { threshold, includeAA: false, cropToMin, failAbove },
    inputs: { v3, v2 },
    routes,
  };
  fs.writeFileSync(path.join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(path.join(out, 'report.md'), renderMarkdown(report));
  return { report, hardFail };
}

export function renderMarkdown(report) {
  const lines = [
    '| route | status | size | changed px | ratio | masked px | masked kinds |',
    '|-------|--------|------|-----------:|------:|----------:|--------------|',
  ];
  for (const r of report.routes) {
    if (r.status === 'diffed' || r.status === 'FAIL-above-threshold') {
      lines.push(`| ${r.name} | ${r.status}${r.cropped ? ' (cropped)' : ''} | ${r.width}x${r.height} | ${r.changedPixels} | ${(r.ratio * 100).toFixed(2)}% | ${r.maskedPixels} | ${r.maskKinds.join(', ') || '-'} |`);
    } else {
      lines.push(`| ${r.name} | ${r.status} | ${r.dims ? `v3 ${r.dims.v3} / v2 ${r.dims.v2}` : '-'} | - | - | - | ${String(r.message || '').replace(/\|/g, '/')} |`);
    }
  }
  return `${lines.join('\n')}\n`;
}

function humanLines(report) {
  return report.routes.map((r) => {
    if (r.status === 'diffed' || r.status === 'FAIL-above-threshold') {
      return `${r.name.padEnd(30)} ${String(r.changedPixels).padStart(8)} changed px  ${(r.ratio * 100).toFixed(2).padStart(6)}%  masked ${String(r.maskedPixels).padStart(7)}  ${r.status}  ${r.diffImage}`;
    }
    return `${r.name.padEnd(30)} ${r.status}: ${r.message}`;
  });
}

// ---- self-test (mutation sanity on synthetic PNGs) -------------------------------------------

function solid(width, height, rgb) {
  const png = new PNG({ width, height });
  for (let i = 0; i < width * height; i += 1) {
    png.data[i * 4] = rgb[0]; png.data[i * 4 + 1] = rgb[1]; png.data[i * 4 + 2] = rgb[2]; png.data[i * 4 + 3] = 255;
  }
  return png;
}
function paint(png, x0, y0, w, h, rgb) {
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      const i = (y * png.width + x) * 4;
      png.data[i] = rgb[0]; png.data[i + 1] = rgb[1]; png.data[i + 2] = rgb[2];
    }
  }
}

export function selftest() {
  const results = [];
  const check = (label, ok, detail) => { results.push({ label, ok, detail }); };
  const W = 200; const H = 100;
  const base = PNG.sync.write(solid(W, H, [30, 40, 90]));

  const same = diffPair(base, base);
  check('identical inputs -> 0 changed px', same.status === 'diffed' && same.changedPixels === 0, same.changedPixels);

  const altered = solid(W, H, [30, 40, 90]);
  paint(altered, 20, 20, 50, 30, [250, 250, 250]); // 1500 px
  const alteredBuf = PNG.sync.write(altered);
  const mutated = diffPair(base, alteredBuf);
  check('deliberately altered copy -> high diff (1500 px)', mutated.status === 'diffed' && mutated.changedPixels === 1500, mutated.changedPixels);

  const masked = diffPair(base, alteredBuf, { regionsV3: { viewport: [W, H], masks: [{ kind: 'selftest', x: 10, y: 10, w: 80, h: 60 }] } });
  check('mask covering the alteration -> 0 changed px, 4800 masked px', masked.status === 'diffed' && masked.changedPixels === 0 && masked.maskedPixels === 4800, `${masked.changedPixels}/${masked.maskedPixels}`);

  const partial = diffPair(base, alteredBuf, { regionsV2: { viewport: [W, H], masks: [{ kind: 'selftest', x: 20, y: 20, w: 25, h: 30 }] } });
  check('mask covering half the alteration -> 750 changed px (mask from either leg applies to both)', partial.status === 'diffed' && partial.changedPixels === 750, partial.changedPixels);

  const scaled = diffPair(base, alteredBuf, { regionsV3: { viewport: [W / 2, H / 2], masks: [{ kind: 'selftest', x: 5, y: 5, w: 40, h: 30 }] } });
  check('rectangles scale by png width / viewport width (DPR 2) -> 0 changed px', scaled.status === 'diffed' && scaled.changedPixels === 0, scaled.changedPixels);

  const taller = PNG.sync.write(solid(W, H + 10, [30, 40, 90]));
  const guard = diffPair(base, taller);
  check('dimension mismatch -> FAIL-dimensions naming both sizes', guard.status === 'FAIL-dimensions' && guard.message.includes('200x100') && guard.message.includes('200x110'), guard.message);

  const cropped = diffPair(base, taller, { cropToMin: true });
  check('--crop-to-min records the crop and compares the common box', cropped.status === 'diffed' && cropped.cropped === true && cropped.changedPixels === 0, `${cropped.cropped}/${cropped.changedPixels}`);

  // run() end to end on temp trees: one identical, one altered, one dimension mismatch, one missing.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thinx-shotdiff-'));
  try {
    const put = (leg, name, buf) => {
      const dir = path.join(tmp, leg, 'spec.js');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${name}.png`), buf);
    };
    put('v3', 'same', base); put('v2', 'same', base);
    put('v3', 'changed', base); put('v2', 'changed', alteredBuf);
    put('v3', 'sized', base); put('v2', 'sized', taller);
    put('v3', 'only3', base);
    const { report, hardFail } = run({ v3: path.join(tmp, 'v3'), v2: path.join(tmp, 'v2'), out: path.join(tmp, 'out') });
    const by = Object.fromEntries(report.routes.map((r) => [r.name, r]));
    check('run(): same=0, changed=1500, sized=FAIL-dimensions, only3=FAIL-missing-vue2',
      by.same.changedPixels === 0 && by.changed.changedPixels === 1500
      && by.sized.status === 'FAIL-dimensions' && by.only3.status === 'FAIL-missing-vue2' && hardFail === 2
      && fs.existsSync(path.join(tmp, 'out', 'changed.diff.png')) && fs.existsSync(path.join(tmp, 'out', 'report.json')),
      JSON.stringify(report.routes.map((r) => [r.name, r.status, r.changedPixels])));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  results.forEach((r) => console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.label}  [${r.detail}]`));
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed === 0 ? `screenshot-diff selftest: OK (${results.length} checks)` : `screenshot-diff selftest: ${failed} FAILED`);
  return failed === 0;
}

// ---- CLI -------------------------------------------------------------------------------------

function parseArgs(argv) {
  const args = { threshold: DEFAULT_THRESHOLD, cropToMin: false, failAbove: null, selftest: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--selftest') args.selftest = true;
    else if (a === '--crop-to-min') args.cropToMin = true;
    else if (a === '--v3') args.v3 = argv[++i];
    else if (a === '--v2') args.v2 = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--threshold') args.threshold = Number(argv[++i]);
    else if (a === '--fail-above') args.failAbove = Number(argv[++i]);
    else throw new Error(`unknown argument '${a}'`);
  }
  return args;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.selftest) {
      process.exit(selftest() ? 0 : 1);
    }
    if (!args.v3 || !args.v2 || !args.out) throw new Error('usage: screenshot-diff.mjs --v3 <dir> --v2 <dir> --out <dir> [--threshold n] [--crop-to-min] [--fail-above ratio] | --selftest');
    if (!Number.isFinite(args.threshold)) throw new Error('--threshold must be a number');
    const { report, hardFail } = run(args);
    console.log('== screenshot-diff (REPORT-ONLY: the visual review is the operator gate, D-04 / 07-08) ==');
    humanLines(report).forEach((l) => console.log(l));
    console.log(`report: ${path.join(args.out, 'report.md')}  (${report.routes.length} routes, ${hardFail} hard failure(s))`);
    process.exit(hardFail === 0 ? 0 : 1);
  } catch (error) {
    console.error(`screenshot-diff: ${error.message}`);
    process.exit(2);
  }
}
