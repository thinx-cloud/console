// Compiled-CSS gate for the Bootstrap 5.3.8 theme port (UI-04, D3-12, ROADMAP SC3).
//
// A Sass compile that exits 0 proves almost nothing here: BS4 functions that BS5 removed (theme-color,
// and the like) are passed through to the CSS as literal text, BS4 breakpoint helpers compile fine with
// a changed meaning, and BS5 swaps silent defaults (underlined links, black table text, invisible
// checkbox borders). So this gate compiles src/styles/theme.scss with the Sass JS API and asserts on
// the COMPILED CSS as text. It reports pass/fail per assertion and never dumps the CSS.
//
//   1  zero Sass warnings beyond the five silenced deprecation categories (catches the real
//      "gray in interpolation" WARNING, which is not a deprecation)
//   2  the selector list the shell and the later pages depend on is present
//   3  no literal `theme-color(` text survived
//   4  the two BS4 breakpoint boundaries (.d-sm-down-none 767.98px, .d-md-down-none 991.98px)
//   5  .btn-default renders: --bs-btn-bg #474D84 (variant="default"), and $info is teal not cyan
//   6  links are not underlined; tables carry the theme text colour, not emphasis-black
//   7  the checkbox border is a real colour, not var(--bs-border-color) (a11y pin)
//   8  no un-compiled breakpoint-max( / breakpoint-min( / breakpoint-infix( call survived
//   +  BS4 z-index pins, the re-pointed badge colours, and the cascade order Bootstrap -> bootstrap-vue-next -> theme
//
// Exit 0 on a full pass, 1 otherwise.

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(path.join(root, 'package.json'));
const sass = require('sass');

// The same list as vite.config.js css.preprocessorOptions.scss.silenceDeprecations. Bootstrap 5.3.8's
// own SCSS and the (unmodified-from-Vue-2) theme trigger exactly these five; migrating off them is
// DEFER-04. Anything else is a real problem and fails assertion 1.
const SILENCED = ['import', 'global-builtin', 'color-functions', 'if-function', 'slash-div'];

const warnings = [];
const { css } = sass.compile(path.join(root, 'src', 'styles', 'theme.scss'), {
  // bootstrap-vue-next/src/styles/styles.scss imports bare `bootstrap/scss/*` specifiers; Vite
  // resolves those on its own, the plain Sass JS API needs the load path.
  loadPaths: [path.join(root, 'node_modules')],
  silenceDeprecations: SILENCED,
  logger: {
    warn(message, options) {
      const where = options && options.span && options.span.url ? ` (${path.basename(String(options.span.url))})` : '';
      warnings.push(`${message.split('\n')[0]}${where}`);
    },
    debug() {},
  },
});

const results = [];
function check(id, description, fn) {
  let ok = false;
  let detail = '';
  try {
    const out = fn();
    ok = out === true || out === undefined;
    if (!ok) detail = String(out);
  } catch (e) {
    detail = e.message;
  }
  results.push({ id, description, ok, detail });
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// All declaration blocks of a plain (single-selector, un-nested) rule `sel { ... }` in the output.
const blocks = (sel) => [...css.matchAll(new RegExp(`(?:^|\\n)${esc(sel)} \\{([^}]*)\\}`, 'g'))].map((m) => m[1]);
const hasSelector = (sel) => new RegExp(`(^|[\\s,>+~{}])${esc(sel)}(?![\\w-])`).test(css);

check('1', 'zero Sass warnings beyond the five silenced deprecation categories', () =>
  warnings.length === 0 || `${warnings.length} warning(s): ${warnings.slice(0, 3).join(' | ')}`);

const SELECTORS = [
  '.btn-default', '.alert-default', '.bg-default', '.text-default', '.mr-xs', '.d-md-down-none',
  '.abc-checkbox', '.router-animation-enter-active', '.btn-close', '.input-transparent', '.widget-auth',
];
check('2', `selector list present (${SELECTORS.length})`, () => {
  const missing = SELECTORS.filter((s) => !hasSelector(s));
  return missing.length === 0 || `missing: ${missing.join(' ')}`;
});

check('3', 'no literal theme-color( text in the compiled CSS', () => {
  const n = css.split('theme-color(').length - 1;
  return n === 0 || `${n} occurrence(s)`;
});

check('4', 'BS4 breakpoint boundaries: d-sm-down-none 767.98px, d-md-down-none 991.98px', () => {
  const sm = /@media \(max-width: 767\.98px\) \{\s*\.d-sm-down-none \{/.test(css);
  const md = /@media \(max-width: 991\.98px\) \{\s*\.d-md-down-none \{/.test(css);
  return (sm && md) || `d-sm-down-none@767.98px=${sm} d-md-down-none@991.98px=${md}`;
});

check('5', '.btn-default sets --bs-btn-bg #474D84 and .btn-info is teal #4179CF, not cyan', () => {
  const def = blocks('.btn-default').some((b) => /--bs-btn-bg:\s*#474D84\s*;/i.test(b));
  const info = blocks('.btn-info').some((b) => /--bs-btn-bg:\s*#4179CF\s*;/i.test(b));
  return (def && info) || `btn-default=${def} btn-info-teal=${info}`;
});

check('6', 'links not underlined; .table uses --bs-table-color rgba(244, 244, 245, 0.6)', () => {
  const link = blocks('a').some((b) => /text-decoration:\s*none\s*;/.test(b));
  const table = blocks('.table').some((b) => /--bs-table-color:\s*rgba\(244, 244, 245, 0\.6\)\s*;/.test(b));
  return (link && table) || `a{text-decoration:none}=${link} .table-color=${table}`;
});

check('7', '.form-check-input border is a real colour, not var(--bs-border-color)', () => {
  const borders = blocks('.form-check-input').flatMap((b) => [...b.matchAll(/(?:^|\s)border:\s*([^;]+);/g)].map((m) => m[1]));
  if (borders.length === 0) return 'no border declaration found';
  const bad = borders.filter((v) => /var\(--bs-border-color\)/.test(v));
  const visible = borders.some((v) => /#c1ccd3/i.test(v));
  return (bad.length === 0 && visible) || `borders=${borders.join(' | ')}`;
});

check('8', 'no un-compiled breakpoint-max( / breakpoint-min( / breakpoint-infix( in the CSS', () => {
  const left = ['breakpoint-max(', 'breakpoint-min(', 'breakpoint-infix('].filter((t) => css.includes(t));
  return left.length === 0 || `left: ${left.join(' ')}`;
});

check('+z', 'BS4 z-index pins: modal 1050, backdrop 1040, popover 1060, tooltip 1070', () => {
  const want = ['--bs-modal-zindex: 1050', '--bs-backdrop-zindex: 1040', '--bs-popover-zindex: 1060', '--bs-tooltip-zindex: 1070'];
  const missing = want.filter((w) => !css.includes(w));
  return missing.length === 0 || `missing: ${missing.join(', ')}`;
});

check('+b', 're-pointed badge colours win over BS5 .text-bg-* (!important)', () => {
  const light = blocks('.text-bg-light').some((b) => /color:\s*#595D78 !important;/.test(b));
  const secondary = blocks('.text-bg-secondary').some((b) => /color:\s*rgba\(244, 244, 245, 0\.9\) !important;/.test(b));
  return (light && secondary) || `text-bg-light=${light} text-bg-secondary=${secondary}`;
});

check('+o', 'cascade order: Bootstrap .btn-default < bootstrap-vue-next .b-avatar < theme .input-transparent', () => {
  const bs = css.indexOf('\n.btn-default {');
  const bvn = css.indexOf('.b-avatar');
  const theme = css.indexOf('\n.input-transparent');
  return (bs >= 0 && bvn > bs && theme > bvn) || `bootstrap=${bs} bvn=${bvn} theme=${theme}`;
});

let failed = 0;
for (const r of results) {
  if (!r.ok) failed += 1;
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  [${r.id}] ${r.description}${r.ok ? '' : `\n        ${r.detail}`}`);
}
console.log(`theme-compile: ${results.length - failed}/${results.length} assertions passed (css ${css.length} bytes, ${warnings.length} non-silenced warnings)`);
process.exit(failed === 0 ? 0 : 1);
