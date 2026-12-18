// Unit test for the Rollbar scrub/config contract (OBS-01, D3-07, T-03-07). Plain Node: the config
// module has no imports. The plugin is exercised with a stub app; Rollbar itself is never
// constructed here, so nothing leaves the machine. Dummy tokens are built at runtime, never
// written as literals (secret scanners).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TOKEN_GUARD, SCRUB_FIELDS, buildRollbarConfig, createRollbarPlugin } from '../../src/plugins/rollbar-config.js';

const dummy32 = 'ab'.repeat(16);
const dummy96 = 'Cd'.repeat(48);
const dummy31 = 'ab'.repeat(15) + 'a';

// The guard accepts both token widths in use (32 and 96 hex), case-insensitively, and nothing else.
assert.equal(dummy32.length, 32);
assert.equal(dummy96.length, 96);
assert.equal(TOKEN_GUARD.test(dummy32), true, '32 hex');
assert.equal(TOKEN_GUARD.test(dummy96), true, '96 hex, mixed case');
assert.equal(TOKEN_GUARD.test(dummy31), false, '31 hex rejected');
assert.equal(TOKEN_GUARD.test('zz'.repeat(16)), false, 'non-hex rejected');
assert.equal(TOKEN_GUARD.test(''), false);
assert.equal(TOKEN_GUARD.test(dummy32 + '\n'), false, 'no trailing garbage');
assert.equal(TOKEN_GUARD.source, '^[0-9a-f]{32,}$');
assert.equal(TOKEN_GUARD.flags, 'i');

// Exactly the eight fields, appended to Rollbar's defaults (never overwriteScrubFields).
assert.deepEqual(
  [...SCRUB_FIELDS].sort(),
  ['api_key', 'apikey', 'authorization', 'jwt', 'owner_api_key', 'refresh_token', 'session_key', 'token'],
);
assert.equal(SCRUB_FIELDS.length, 8);

const cfg = buildRollbarConfig({ accessToken: dummy32, environment: 'production', codeVersion: 'abc1234' });
assert.equal(cfg.accessToken, dummy32);
assert.equal(cfg.captureUncaught, true);
assert.equal(cfg.captureUnhandledRejections, true);
assert.equal(cfg.scrubTelemetryInputs, true);
assert.deepEqual(cfg.scrubFields, SCRUB_FIELDS);
assert.notEqual(cfg.scrubFields, SCRUB_FIELDS, 'a copy, so Rollbar cannot mutate the constant');
assert.ok(!('overwriteScrubFields' in cfg), 'overwriteScrubFields must never be set');
assert.equal(cfg.payload.environment, 'production');
assert.equal(cfg.payload.client.javascript.code_version, 'abc1234');
assert.equal(cfg.payload.client.javascript.source_map_enabled, false);

// Source-level guards: not length-pinned, no overwrite, no import in the config module.
const here = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const configSrc = here('../../src/plugins/rollbar-config.js');
assert.ok(!/overwriteScrubFields/.test(configSrc.replace(/\/\/.*$/gm, '')), 'config must not set overwriteScrubFields');
assert.ok(!/^\s*import\s/m.test(configSrc), 'config module has no imports');
assert.ok(!new RegExp(dummy32).test(here('./rollbar-config.mjs')), 'no 32-hex literal in this test');

// The real plugin is just the factory bound to the rollbar package.
assert.match(here('../../src/plugins/rollbar.js'), /import Rollbar from 'rollbar'[\s\S]*createRollbarPlugin\(Rollbar\)/);

// Plugin behaviour with a stub app, via a fake Rollbar injected through the seam.
function stubApp() {
  const provided = {};
  return { config: { globalProperties: {}, errorHandler: undefined }, provide: (k, v) => { provided[k] = v; }, provided };
}
const constructed = [];
const errors = [];
class FakeRollbar {
  constructor(c) { constructed.push(c); }
  error(...a) { errors.push(a); }
}
const plugin = createRollbarPlugin(FakeRollbar);

// Disabled: $rollbar is null, no handler, nothing constructed, loud warning.
{
  const warns = [];
  const realWarn = console.warn;
  console.warn = (...a) => warns.push(a.join(' '));
  const app = stubApp();
  try {
    plugin.install(app, { accessToken: dummy31, environment: 'x', codeVersion: 'y' });
    plugin.install(stubApp(), {});
  } finally {
    console.warn = realWarn;
  }
  assert.equal(app.config.globalProperties.$rollbar, null);
  assert.equal(app.config.errorHandler, undefined);
  assert.equal(constructed.length, 0);
  assert.equal(Object.keys(app.provided).length, 0);
  assert.ok(warns[0] && warns[0].startsWith('[rollbar] disabled, VUE_APP_ROLLBAR_ACCESS_TOKEN was not injected'));
}

// Enabled: client built from the config, $rollbar + provide('rollbar') + errorHandler reporting.
{
  const realErr = console.error;
  console.error = () => {};
  const app = stubApp();
  try {
    plugin.install(app, { accessToken: dummy96, environment: 'production', codeVersion: 'abc1234' });
    assert.equal(constructed.length, 1);
    assert.deepEqual(constructed[0].scrubFields, SCRUB_FIELDS);
    assert.ok(app.config.globalProperties.$rollbar instanceof FakeRollbar);
    assert.equal(app.provided.rollbar, app.config.globalProperties.$rollbar);
    assert.equal(typeof app.config.errorHandler, 'function');
    const boom = new Error('boom');
    app.config.errorHandler(boom, { $options: { name: 'Widget' } }, 'render function');
    app.config.errorHandler(boom, null, 'watcher');
  } finally {
    console.error = realErr;
  }
  assert.equal(errors.length, 2);
  assert.deepEqual(errors[0], [errors[0][0], { vueInfo: 'render function', component: 'Widget' }]);
  assert.equal(errors[1][1].component, null);
}

// The real redaction: Rollbar's own scrub() (the package's browser build uses this exact function)
// over the browser defaults plus our eight fields, which is how the library merges them (append,
// since overwriteScrubFields is unset). Secrets are runtime-built; nothing here is a credential.
{
  const nm = (rel) => new URL('../../node_modules/rollbar/src/' + rel, import.meta.url).href;
  const { default: scrub } = await import(nm('scrub.js'));
  const { scrubFields: libDefaults } = await import(nm('browser/defaults.js'));
  const fields = libDefaults.concat(cfg.scrubFields);
  const secret = 'S' + 'e'.repeat(12) + Date.now();
  const payload = {
    body: {
      message: 'render failed',
      extra: {
        jwt: secret,
        api_key: secret,
        apikey: secret,
        owner_api_key: secret,
        authorization: 'Bearer ' + secret,
        refresh_token: secret,
        session_key: secret,
        token: secret,
        deep: { nested: { token: secret, harmless: 'keep-me' } },
      },
    },
    request: { url: 'https://console.example.test/cb?token=' + secret + '&page=2', query_string: 'jwt=' + secret + '&keep=1' },
    username: 'plain-name',
  };
  const out = scrub(JSON.parse(JSON.stringify(payload)), fields);
  const dumped = JSON.stringify(out);
  assert.ok(!dumped.includes(secret), 'no secret value survives scrubbing');
  for (const f of SCRUB_FIELDS) assert.match(String(out.body.extra[f]), /^\*+$/, f + ' is redacted');
  assert.match(out.body.extra.deep.nested.token, /^\*+$/, 'nested token redacted');
  assert.equal(out.body.extra.deep.nested.harmless, 'keep-me', 'near-miss survives');
  assert.equal(out.username, 'plain-name');
  assert.ok(out.request.url.includes('page=2') && out.request.query_string.includes('keep=1'), 'other query params survive');
  // Negative control: without our fields the same payload leaks (proves the assertions bite).
  const leaked = JSON.stringify(scrub(JSON.parse(JSON.stringify(payload)), ['password']));
  assert.ok(leaked.includes(secret), 'control: scrubbing with no relevant fields leaks');
}

console.log('OK: rollbar config + plugin contract');
