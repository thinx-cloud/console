// Password-reset username field (AUTH-RESET-ORIGIN, Bug-fix 2026-12-17).
//
// The Vue reset-confirm form must expose a username field so the browser's password
// manager can map the newly chosen password to the account login. The username arrives
// as the `username` query param on the reset link (appended by the API reset redirect —
// lib/thinx/password_reset_url.js). Without the field, a strong-password suggestion is
// saved with no login to match. This spec guards the computed binding and the template
// contract (full SSR mount of this auth page is avoided: it needs pinia, $hostnames and a
// created() network call — the computed + template assertions cover the regression).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import PasswordReset from '../../src/pages/PasswordReset/PasswordReset.vue';

const SFC = readFileSync(
  fileURLToPath(new URL('../../src/pages/PasswordReset/PasswordReset.vue', import.meta.url)),
  'utf8'
);

describe('PasswordReset username (password-manager mapping)', () => {
  it('computed.username reads $route.query.username', () => {
    const v = PasswordReset.computed.username.call({ $route: { query: { username: 'alice' } } });
    expect(v).toBe('alice');
  });

  it('computed.username is empty when the query param is absent', () => {
    expect(PasswordReset.computed.username.call({ $route: { query: {} } })).toBe('');
  });

  it('template exposes a readonly autocomplete="username" field bound to the username', () => {
    expect(SFC).toMatch(/autocomplete="username"/);
    expect(SFC).toMatch(/:value="username"/);
    expect(SFC).toMatch(/v-if="username"/);
    expect(SFC).toMatch(/id="reset-username"[\s\S]*?readonly/);
  });

  it('the username field sits before the new-password field (so managers associate it)', () => {
    const u = SFC.indexOf('autocomplete="username"');
    const p = SFC.indexOf('autocomplete="new-password"');
    expect(u).toBeGreaterThan(-1);
    expect(p).toBeGreaterThan(-1);
    expect(u).toBeLessThan(p);
  });
});
