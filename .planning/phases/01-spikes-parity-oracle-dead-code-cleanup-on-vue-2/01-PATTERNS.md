# Phase 1: Spikes, Parity Oracle & Dead-Code Cleanup (on Vue 2) - Pattern Map

**Mapped:** 2026-11-30
**Files analyzed:** 16 (all paths under `services/console/vue` unless noted)
**Analogs found:** 15 / 16 (all analogs are git-tracked)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `scripts/check-vue2-constructs.cjs` | utility (CLI checker) | batch / file-I/O | `scripts/check-bundle-symbols.cjs` | exact |
| `scripts/fixtures/vue2-constructs-seed.vue` | fixture | file-I/O | selftest fixtures in `check-bundle-symbols.cjs` (FIXTURE_INDEX, L248-257) | role-match |
| `scripts/check-vue2-freeze.cjs` | utility (CLI checker) | batch / file-I/O | `scripts/check-bundle-symbols.cjs` | exact |
| `tests/unit/dead-code-guard.cjs` | test | file-I/O | `tests/unit/device-geo.cjs` | exact |
| `tests/unit/filter-removal.cjs` | test | file-I/O (SFC compile) | `tests/unit/device-geo.cjs` (uses `vue-template-compiler`) | exact |
| `cypress.config.js` (replaces `cypress.json`) | config | n/a | `cypress.json` | exact (key mapping) |
| `cypress/support/e2e.js` (from `support/index.ts`) | config | n/a | `cypress/support/index.ts` | exact |
| `cypress/support/commands.js` (from `commands.ts`) | utility | request-response | `cypress/support/commands.ts` | exact |
| `cypress/support/vue-warn.js` | utility | event-driven | `cypress/support/session.js` + device-map.spec `onBeforeLoad` console stub | role-match |
| `cypress/integration/_gate-selftest.spec.js` | test | request-response | `cypress/integration/device-map.spec.js` | role-match |
| `FREEZE.md` (vue/FREEZE.md) | doc | n/a | none | no analog |
| `../.husky/pre-push` (NOTE: hooks live at `services/console/.husky/`, not `vue/.husky`) | config | event-driven | `services/console/.husky/commit-msg` | role-match |
| `src/main.js` (mod) | config | n/a | self | n/a |
| `src/pages/{Devices,DeviceDetail,History,Visits}.vue` (mod) | component | CRUD | self; guard via `device-geo.cjs` | n/a |
| `package.json` (mod) | config | n/a | `test:unit` chain, L17 | exact |
| `tests/security/csp-browser.cjs` (mod) | test | request-response | self (Playwright + local http server) | n/a |

## Pattern Assignments

### `scripts/check-vue2-constructs.cjs` and `scripts/check-vue2-freeze.cjs` (utility, batch)

**Analog:** `vue/scripts/check-bundle-symbols.cjs` (408 lines)

**Header / usage / exit-code doc** (L1-23): shebang, `'use strict'`, block comment with Usage and `Exit codes: 0 all hold, 1 assertion failed, 2 usage/IO error`, "Output: one line per item and a one-line verdict. Never content."
```js
#!/usr/bin/env node
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
```
Zero-dependency, Node core only. Structure in sections with `// ----` banners: core, selftest, main.

**Selftest** (L245-380): `async function selftest()` builds a tmp dir with `fs.mkdtempSync(path.join(os.tmpdir(), '...-selftest-'))`, uses a local `check(name, condition, detail)` accumulating `failures`, ends with `selftest: N passed, M failed`, returning an exit code.

**Main dispatch** (L388-408), copy verbatim, swap `run`:
```js
if (process.argv.includes('--selftest')) {
  selftest().then((code) => { process.exitCode = code; },
    (error) => { console.log(`selftest error: ${error.message}`); process.exitCode = 1; });
} else {
  run(process.argv.slice(2), (line) => console.log(line)).then(
    (code) => { process.exitCode = code; },
    (error) => { console.log(`error: ${error.message}`); process.exitCode = 2; });
}
```
Arg parsing (L29-60): `VALUE_FLAGS` allow-list, `{ error: ... }` return on unknown arg, `USAGE` constant.
Chain into `test:unit` as `&& node scripts/check-vue2-constructs.cjs --selftest` (existing tail at package.json L17: `... && node scripts/check-bundle-symbols.cjs --selftest`).

**Fixture** `scripts/fixtures/vue2-constructs-seed.vue`: a deliberately violating SFC the checker must flag, consumed by `--selftest` (analog: inline fixture constants in selftest). Keep it out of `src/` so lint/build ignore it.

---

### `tests/unit/dead-code-guard.cjs` and `tests/unit/filter-removal.cjs` (test, file-I/O)

**Analog:** `vue/tests/unit/device-geo.cjs` (header L1-20)
```js
// Unit test for ... Plain node, offline, no browser: npm run test:unit
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const compiler = require('vue-template-compiler');   // filter-removal: compile SFC templates, scan AST for `|` filters

const SRC = path.join(__dirname, '..', '..', 'src');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log('ok   ' + name); } catch (err) { failures++; console.log('FAIL ' + name + ' (' + String(err && err.message).split('\n')[0] + ')'); }
}
```
Test-file convention: `check('name', () => { assert... })` blocks; the file must set a non-zero exit when `failures > 0` (check the tail of device-geo.cjs for the exact `process.exit`/`exitCode` line before copying). Add each new file to the `&&` chain in `test:unit`.

---

### `cypress.config.js` (config)

**Analog:** `vue/cypress.json` (Cypress 9 style; package.json pins `^9.5.4`, so the `defineConfig` move implies a Cypress 10+ bump, per RESEARCH). Map keys 1:1 into `e2e: {...}`:
```
baseUrl http://localhost:3000; defaultCommandTimeout 10000; execTimeout 60000; taskTimeout 60000;
pageLoadTimeout 60000; requestTimeout 10000; responseTimeout 30000; slowTestThreshold 10000;
chromeWebSecurity false; blockHosts [fonts.googleapis.com, fonts.gstatic.com, *.gvt1.com]
```
Cypress 10+ defaults: `specPattern` must be set to `cypress/integration/**/*.spec.js` (existing specs live in `integration/`, and the default is `cypress/e2e`), `supportFile: 'cypress/support/e2e.js'`. The old `component.testFiles` block moves to `component.specPattern`. `cy:test:ci` passes `--config video=false` and a custom reporter `cypress/reporters/junit.js`; keep working.

### `cypress/support/e2e.js` (from `support/index.ts`)
Keep only the imports (L15-17 of index.ts), converted to `.js`:
```js
import './commands';
import './session';
import './api-stubs';
import './vue-warn';   // new
```
### `cypress/support/commands.js` (from `commands.ts`, 109 lines)
Strip TS types and `declare global namespace Cypress` blocks; behavior unchanged. Remove `cypress/plugins/index.ts` and `tsconfig.json` as part of the move (plugins become `setupNodeEvents` in the config).

### `cypress/support/vue-warn.js` (utility, event-driven)
**Analog:** console-error spying in `cypress/integration/device-map.spec.js` L11-18:
```js
cy.visitApp('/#/app/dashboard', { session: true,
  onBeforeLoad(win) { cy.stub(win.console, 'error').as('consoleError'); } });
```
Global version: in a `Cypress.on('window:before:load', win => {...})` hook in the support file (style: plain top-level hooks as in `session.js`/`api-stubs.js`, which are side-effect modules with a header comment explaining the mechanism). Collect `[Vue warn]` messages and fail on them. `src/main.js` may need `Vue.config.warnHandler` to be observable.

### `cypress/integration/_gate-selftest.spec.js` (test)
**Analog:** `device-map.spec.js` structure:
```js
describe('...', function() {
  beforeEach(function() { cy.viewport(1536, 754); });
  it('...', function() {
    cy.stubThinxApi({ devices: 'api/devices-geo.json' });
    cy.visitApp('/#/app/dashboard', { session: true });
    cy.wait('@getDevices');
```
Use `function()` (not arrows), `data-cy` selectors, `cy.stubThinxApi` + `cy.visitApp` from `api-stubs.js` / `session.js` (stub catch-all returns 500; visitApp's session stub outranks it by registration order). Leading underscore sorts it first.

---

### `.husky/pre-push` (config)
**Analog:** `services/console/.husky/commit-msg` (one line, no shebang/husky.sh):
```
npx --no -- commitlint --edit "$1"
```
New file mirrors that style: `npm --prefix vue run <script>` or `node vue/scripts/check-vue2-freeze.cjs`. Must be `chmod +x`. Tracked hooks dir is `services/console/.husky/` (`git ls-files .husky` shows only commit-msg); `vue/.husky` does not exist, so RESEARCH's `vue/.husky/pre-push` location is wrong unless husky is reconfigured.

### `vue/FREEZE.md`
No analog; use RESEARCH.md. Reference it from the freeze checker's usage comment.

### Modified files
- `package.json`: scripts at L13-21; append new checks to `test:unit` with `&&`; add `cy:*` flags only if Cypress CLI changes.
- `tests/security/csp-browser.cjs`: header comment L1-6, Playwright `chromium`, local `http.createServer` serving `dist/` with CSP lifted from `default.conf`. Extend by following its `assert` + route-fulfil style.
- `src/main.js` / `src/pages/*`: grep for `filters`/`|` filter usage; `filter-removal.cjs` is the regression guard.

## Shared Patterns

### Zero-dep Node `.cjs` with exit codes
**Source:** `vue/scripts/check-bundle-symbols.cjs` L1-23, L388-408. Apply to all new scripts/tests. Output is one status line per item; never print file/bundle contents.

### Unit-test chaining
**Source:** `vue/package.json` L17. Every new `.cjs` is appended with `&&`; `--selftest` for scripts.

### Cypress stub-backed specs
**Source:** `cypress/support/{api-stubs,session,credentials}.js`; tokens are in-memory only, session seeded by stubbing `POST /api/v2/session/token`.

### Logging safety
Per AGENTS.md: never log tokens or request bodies in scripts or specs.

## No Analog Found

| File | Reason |
|---|---|
| `vue/FREEZE.md` | Documentation, use RESEARCH.md |
| `cypress.config.js` | No existing Cypress 10+ config; map from `cypress.json` |

## Metadata

**Analog search scope:** `vue/scripts`, `vue/tests`, `vue/cypress`, `services/console/.husky`, `vue/package.json`
**Pattern extraction date:** 2026-11-30
