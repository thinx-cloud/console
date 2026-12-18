// Browser computed-style contrast gate for History's flagged audit rows (Phase 7, D-03c, TEST-03).
//
// This replaces the ROLE of the frozen Vue 2 test vue/tests/unit/table-row-contrast.cjs, which compiles
// theme.scss with sass and hand-parses the cascade. That is a static re-implementation of the browser:
// it cannot see Bootstrap 5.3 striping, which paints odd rows with an inset box-shadow
// (`box-shadow: inset 0 0 0 9999px var(--bs-table-bg-state, var(--bs-table-bg-type, ...))`) ABOVE the
// cell background-color. This spec renders the real Vue 3 page and reads getComputedStyle, so it sees
// the stack the user sees: html/body gradient -> ancestors' backgrounds -> the cell's background-color
// -> the cell's inset box-shadow -> the text.
//
// Method (mirrors the frozen test's compositing, from live computed values instead of parsed SCSS):
//   * backdrop: the lightest stop of the body's radial gradient, the worst case for light text (the
//     frozen test composites over the gradient's start colour for the same reason);
//   * ancestors' background-color are alpha-blended from the outside in, then the cell's own
//     background-color, then every inset box-shadow that spans the cell (a stripe or a row variant);
//   * the text colour (it can carry alpha) is blended over that, and the WCAG 2.x contrast ratio is
//     compared with MIN_CONTRAST = 4.5 (AA body text), the frozen test's bar.
// An unparseable colour or an unhandled paint layer is a failure, never a skip.
//
// Guards carried over from the frozen test:
//   * info and unflagged rows keep Bootstrap's own variant rules (the narrow-fix guard). Not held to the
//     flagged-row bar; they are asserted to be governed by Bootstrap, not by the theme's tr.table-* tint.
//   * the Flags badges keep the theme's $orange / $red backgrounds (read from --bs-orange / --bs-red,
//     which Bootstrap compiles from those Sass variables) and their rendered text must clear AA on that
//     background (read from the live computed colours). Nothing is hardcoded.
//
// There is no known-defect map any more. The two striped-row failures the first version of this spec
// surfaced (07-05 F1) were fixed in the theme (07-05-FIX, _overrides.scss resets --bs-table-bg-type on
// flagged cells), so every case here asserts normally and nothing is silently suppressed.
//
// The fail-on-[Vue warn] and securitypolicyviolation hooks (support/e2e.js) run after every test.
// Run: bash scripts/run-oracle.sh --spec cypress/integration/contrast.spec.js --expose grep='contrast'

const MIN_CONTRAST = 4.5;
const AUDIT_ROUTE = '/app/history/audit';

// ------------------------------------------------------------------ colour maths

// Returns {r,g,b,a} (0..255, alpha 0..1) or null. Chrome serialises computed colours as rgb()/rgba(),
// and as color(srgb r g b / a) for colour-mix() results.
function parseColour(raw) {
  const value = String(raw).trim().toLowerCase();
  if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  let m = value.match(/^#([0-9a-f]{6})$/);
  if (m) {
    const n = parseInt(m[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  m = value.match(/^rgba?\(([^)]*)\)$/);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if ((parts.length !== 3 && parts.length !== 4) || parts.some((p) => !Number.isFinite(p))) return null;
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length === 4 ? parts[3] : 1 };
  }
  m = value.match(/^color\(srgb ([^)]*)\)$/);
  if (m) {
    const parts = m[1].split(/[\s/]+/).filter(Boolean).map(Number);
    if ((parts.length !== 3 && parts.length !== 4) || parts.some((p) => !Number.isFinite(p))) return null;
    return { r: parts[0] * 255, g: parts[1] * 255, b: parts[2] * 255, a: parts.length === 4 ? parts[3] : 1 };
  }
  return null;
}

function mustParse(raw, where) {
  const c = parseColour(raw);
  expect(c, `parseable colour in ${where} (got "${raw}")`).to.not.equal(null);
  return c;
}

// Source-over onto an opaque backdrop.
function over(top, bottom) {
  return {
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
    a: 1,
  };
}

function luminance(c) {
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function same(a, b) {
  return Math.abs(a.r - b.r) <= 1 && Math.abs(a.g - b.g) <= 1 && Math.abs(a.b - b.b) <= 1 && Math.abs(a.a - b.a) <= 0.01;
}

function hex(c) {
  const h = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}

// Split on a separator at paren depth 0.
function splitTop(text, sep) {
  const parts = [];
  let depth = 0;
  let last = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && text[i] === sep) { parts.push(text.slice(last, i)); last = i + 1; }
  }
  parts.push(text.slice(last));
  return parts.map((p) => p.trim()).filter(Boolean);
}

// ------------------------------------------------------------------ computed-style paint stack

// The colour of the lightest stop of a gradient background-image (worst case for light text).
function gradientBackdrop(image, where) {
  const stops = (image.match(/rgba?\([^)]*\)/g) || []).map((s) => mustParse(s, where));
  expect(stops.length, `gradient colour stops in ${where} ("${image}")`).to.be.greaterThan(0);
  expect(stops.every((s) => s.a === 1), `opaque gradient stops in ${where}`).to.equal(true);
  return stops.reduce((best, s) => (luminance(s) > luminance(best) ? s : best));
}

// The opaque colour actually painted behind `el`'s text, from live computed style.
function effectiveBackground(el) {
  const win = el.ownerDocument.defaultView;
  const chain = [];
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) chain.push(n);

  // Outermost backdrop: the first ancestor that paints an opaque colour or a gradient.
  let backdrop = null;
  let from = chain.length; // chain index of the first layer above the backdrop
  for (let i = chain.length - 1; i >= 0; i--) {
    const cs = win.getComputedStyle(chain[i]);
    const image = cs.backgroundImage;
    if (image && image !== 'none') {
      expect(image, `background-image of <${chain[i].tagName.toLowerCase()}> is a gradient`).to.match(/gradient\(/);
      backdrop = gradientBackdrop(image, `<${chain[i].tagName.toLowerCase()}> background-image`);
      from = i;
      break;
    }
  }
  expect(backdrop, 'a gradient or opaque backdrop exists behind the table').to.not.equal(null);

  // Blend every background-colour from the backdrop element inward to the cell.
  let colour = backdrop;
  for (let i = from; i >= 0; i--) {
    const cs = win.getComputedStyle(chain[i]);
    const bg = mustParse(cs.backgroundColor, `<${chain[i].tagName.toLowerCase()}> background-color`);
    if (bg.a > 0) colour = over(bg, colour);
  }

  // The cell's inset box-shadows paint above its background-color; the first one listed is on top.
  const cs = win.getComputedStyle(el);
  if (cs.boxShadow && cs.boxShadow !== 'none') {
    const box = el.getBoundingClientRect();
    splitTop(cs.boxShadow, ',').reverse().forEach((layer) => {
      expect(layer, `box-shadow layer "${layer}" is an inset spread`).to.match(/\binset\b/);
      const colourToken = layer.match(/(rgba?\([^)]*\)|color\([^)]*\))/);
      expect(colourToken, `colour in box-shadow layer "${layer}"`).to.not.equal(null);
      const lengths = layer.replace(colourToken[0], '').replace('inset', '').trim().split(/\s+/).map(parseFloat);
      // x y blur spread: the spread must reach every edge of the cell or this model is not valid.
      expect(lengths.length, `length tokens in box-shadow layer "${layer}"`).to.equal(4);
      expect(lengths[3], `box-shadow spread covers the whole cell in "${layer}"`).to.be.at.least(Math.max(box.width, box.height));
      const shadow = mustParse(colourToken[0], 'box-shadow colour');
      if (shadow.a > 0) colour = over(shadow, colour);
    });
  }
  return colour;
}

// Contrast of `el`'s computed text colour on its effective background. Returns {ratio, text, bg}.
function textContrast(el) {
  const win = el.ownerDocument.defaultView;
  const bg = effectiveBackground(el);
  const fg = mustParse(win.getComputedStyle(el).color, 'text colour');
  const text = over(fg, bg);
  return { ratio: contrast(text, bg), text, bg };
}

// Every case must clear the bar; there are no expected failures.
function assertAA(id, measured) {
  const detail = `${id}: text ${hex(measured.text)} on ${hex(measured.bg)} = ${measured.ratio.toFixed(2)}:1`;
  expect(measured.ratio, `${detail} must be >= ${MIN_CONTRAST}:1`).to.be.at.least(MIN_CONTRAST);
}

// ------------------------------------------------------------------ fixture

// Striped rows alternate by DOM position (tr:nth-of-type(odd) is the 1st, 3rd, 5th row), so a flagged
// variant needs one row at an odd position and one at an even position. Row 5 is an info row (rowClass
// gives it no variant) and row 6 has no flags at all.
const AUDIT_ROWS = [
  { date: '2026-09-18T09:00:00.000Z', message: 'danger odd', flags: ['danger'] },
  { date: '2026-09-17T09:00:00.000Z', message: 'danger even', flags: ['danger'] },
  { date: '2026-09-16T09:00:00.000Z', message: 'warning odd', flags: ['warning'] },
  { date: '2026-09-15T09:00:00.000Z', message: 'warning even', flags: ['warning'] },
  { date: '2026-09-14T09:00:00.000Z', message: 'info odd', flags: ['info'] },
  { date: '2026-09-13T09:00:00.000Z', message: 'unflagged even', flags: [] },
];

function rowCell(message) {
  // The message cell (2nd td) of the audit row with that message.
  return cy.contains('[data-cy=audit-row]', message).find('td').eq(1);
}

describe('History flagged-row contrast, browser computed style (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
    // Registered after stubThinxApi's catch-all, so it outranks the shared audit-log fixture.
    cy.intercept({ method: 'GET', pathname: '/api/v2/logs/audit' }, { success: true, response: AUDIT_ROWS }).as('getAuditRows');
    cy.visitAppRoute(AUDIT_ROUTE, { session: true });
    cy.get('.page-title').should('contain', 'History');
    cy.get('[data-cy=audit-row]').should('have.length', AUDIT_ROWS.length);
  });

  describe('flagged rows clear WCAG AA body-text contrast', function() {

    [
      ['table-danger', 'odd', 'danger odd'],
      ['table-danger', 'even', 'danger even'],
      ['table-warning', 'odd', 'warning odd'],
      ['table-warning', 'even', 'warning even'],
    ].forEach(([variant, parity, message]) => {
      it(`${variant} on a striped ${parity} row is >= ${MIN_CONTRAST}:1`, function() {
        const id = `${variant} ${parity}`;
        rowCell(message).then(($td) => {
          // The row really is the variant and the position really is the parity under test.
          const tr = $td[0].parentElement;
          expect(tr.classList.contains(variant), `${message} row carries ${variant}`).to.equal(true);
          const position = Array.from(tr.parentElement.children).indexOf(tr) + 1;
          expect(position % 2 === 1, `${message} row is at an ${parity} position (${position})`).to.equal(parity === 'odd');
          assertAA(id, textContrast($td[0]));
        });
      });
    });
  });

  describe('guards carried from the frozen test', function() {

    it('info and unflagged rows keep Bootstrap\'s own variant rules (the tint stays narrow)', function() {
      // 1. Real rows with no flagged variant carry no theme tint: transparent cell background.
      ['info odd', 'unflagged even'].forEach((message) => {
        rowCell(message).then(($td) => {
          const tr = $td[0].parentElement;
          expect(/\btable-(warning|danger)\b/.test(tr.className), `${message} row has no warning/danger variant`).to.equal(false);
          const cs = getComputedStyle($td[0]);
          expect(parseColour(cs.backgroundColor).a, `${message} cell background-color is untinted (${cs.backgroundColor})`).to.equal(0);
        });
      });

      // 2. Bootstrap's other row variants (table-info, table-default) are governed by Bootstrap's own
      //    rule (cell bg = --bs-table-bg, text = --bs-table-color), not by the theme's tr.table-warning /
      //    tr.table-danger override. The probes are live rows in the real table; they are removed again.
      cy.get('[data-cy=audit-row]').first().then(($tr) => {
        const tbody = $tr[0].parentElement;
        const probes = ['table-info', 'table-default'].map((variant) => {
          const tr = document.createElement('tr');
          tr.className = variant;
          tr.setAttribute('data-contrast-probe', variant);
          tr.innerHTML = '<td>probe</td>';
          tbody.appendChild(tr);
          return { variant, tr, td: tr.firstChild };
        });
        try {
          probes.forEach(({ variant, tr, td }) => {
            const trCs = getComputedStyle(tr);
            const tdCs = getComputedStyle(td);
            const tableBg = trCs.getPropertyValue('--bs-table-bg').trim();
            const tableColor = trCs.getPropertyValue('--bs-table-color').trim();
            expect(tableBg, `${variant} sets Bootstrap's --bs-table-bg`).to.not.equal('');
            // Compare as colours so serialisation differences (hex vs rgb()) cannot matter.
            const probeBg = document.createElement('i');
            const probeFg = document.createElement('i');
            probeBg.style.backgroundColor = tableBg;
            probeFg.style.color = tableColor;
            tbody.appendChild(probeBg);
            tbody.appendChild(probeFg);
            const wantBg = mustParse(getComputedStyle(probeBg).backgroundColor, `${variant} --bs-table-bg`);
            const wantFg = mustParse(getComputedStyle(probeFg).color, `${variant} --bs-table-color`);
            probeBg.remove();
            probeFg.remove();
            expect(same(mustParse(tdCs.backgroundColor, `${variant} td background-color`), wantBg),
              `${variant} td background ${tdCs.backgroundColor} equals Bootstrap's --bs-table-bg ${tableBg}`).to.equal(true);
            expect(same(mustParse(tdCs.color, `${variant} td color`), wantFg),
              `${variant} td colour ${tdCs.color} equals Bootstrap's --bs-table-color ${tableColor}`).to.equal(true);
          });
        } finally {
          probes.forEach(({ tr }) => tr.remove());
        }
      });
    });

    it('the Flags badges keep the theme $orange / $red backgrounds and render AA-readable text', function() {
      cy.document().then((doc) => {
        const root = getComputedStyle(doc.documentElement);
        const orange = mustParse(root.getPropertyValue('--bs-orange').trim(), '--bs-orange ($orange)');
        const red = mustParse(root.getPropertyValue('--bs-red').trim(), '--bs-red ($red)');
        [['danger odd', red, '$red'], ['warning odd', orange, '$orange']].forEach(([message, expectedBg, name]) => {
          const badge = Cypress.$(`[data-cy=audit-row]:contains("${message}") .badge`)[0];
          expect(badge, `${message} row renders a Flags badge`).to.not.equal(undefined);
          const cs = getComputedStyle(badge);
          expect(same(mustParse(cs.backgroundColor, `${message} badge background`), expectedBg),
            `${message} badge background ${cs.backgroundColor} is the theme ${name} (${hex(expectedBg)})`).to.equal(true);
          assertBadgeText(message, badge);
        });
      });
    });
  });

  // Positive control: the harness must be able to see a low-contrast row. A pale fill is forced onto
  // the flagged cell the way a cascade regression would, and the measured ratio must fall below the
  // bar. If this ever passes without reddening, the gate above has gone blind.
  describe('positive control', function() {
    it('detects a deliberately low-contrast flagged cell (mutation sanity)', function() {
      cy.document().then((doc) => {
        const style = doc.createElement('style');
        style.setAttribute('data-contrast-mutation', '1');
        style.textContent = 'tr.table-warning > td { background-color: #ffe08a !important; box-shadow: none !important; }';
        doc.head.appendChild(style);
      });
      rowCell('warning even').then(($td) => {
        const measured = textContrast($td[0]);
        expect(measured.ratio, `mutated cell ${hex(measured.text)} on ${hex(measured.bg)}`).to.be.lessThan(MIN_CONTRAST);
        // And the real assertion path agrees: a case with no known defect would fail on this value.
        let message = '';
        try { assertAA('table-warning even', measured); } catch (err) { message = String(err.message); }
        expect(message, 'assertAA rejects the mutated ratio').to.contain(`must be >= ${MIN_CONTRAST}:1`);
      });
    });
  });
});

// The badge text guard (permanent). Bootstrap 5.3 `.text-bg-*` sets `color` with !important (white on
// $red, black on $orange), which beats the theme's `.badge { color: $header-color }`; _overrides.scss only
// re-points .text-bg-light and .text-bg-secondary. So the colour VALUE of a danger/warning badge differs
// from $header-color BY BOOTSTRAP 5 DESIGN, and that is accepted as parity-faithful (operator decision
// 2026-12-13, 07-05-FIX). What must hold is readability: the rendered text on the rendered background
// clears AA, read from the live computed colours (measured: white on $red 5.01:1, black on $orange 8.53:1).
function assertBadgeText(message, badge) {
  const cs = getComputedStyle(badge);
  const bg = mustParse(cs.backgroundColor, `${message} badge background`);
  expect(bg.a, `${message} badge background is opaque (${cs.backgroundColor})`).to.equal(1);
  const text = over(mustParse(cs.color, `${message} badge text colour`), bg);
  const ratio = contrast(text, bg);
  const shown = `badge text ${hex(text)} on ${hex(bg)} = ${ratio.toFixed(2)}:1`;
  Cypress.log({ name: 'badge', message: `${message}: ${shown}` });
  expect(ratio, `${message} ${shown} must be >= ${MIN_CONTRAST}:1`).to.be.at.least(MIN_CONTRAST);
}
