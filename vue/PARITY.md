# Both-apps parity manifest (TEST-03 / Phase 7, D-01) — HISTORICAL

> **Vue 2 retired (08-04).** The dual-app parity below is the Phase 7 record that proved Vue 3 reached
> parity with Vue 2 before the cutover. There is no longer a Vue 2 app to be at parity with: the once
> "shared" specs, fixtures and support have been merged into the single Vue 3 tree under
> `vue/cypress/`, the `run-parity.sh` / `verify-dark-delivery.sh` / `run-screenshot-diff.sh` scripts
> and `check-vue2-constructs.cjs` were removed, and these specs now run against Vue 3 only. This file
> is kept as the historical parity evidence (the table below), not as a live runbook.

Originally: the SAME unmodified Cypress specs drove the Vue 2 app (`vue/src`, vue-cli) and the Vue 3
app (`vue/next`, Vite), one spec set across two apps, zero `[Vue warn]` (the shared support hook fails
any test that logs one; the Vue 3 wrapper adds the `securitypolicyviolation` hook).

## How to run (current — Vue 3 only)

```
bash vue/scripts/run-oracle.sh                                   # the full merged spec set, Vue 3 (Vite)
bash vue/scripts/run-oracle.sh --spec cypress/integration/devices.spec.js   # one spec
```

The specs and shared support now live under `vue/cypress/` (`integration/`, `fixtures/`, `support/`),
driven by `vue/cypress.config.js` against the Vite dev server on 127.0.0.1:3000. Grep filtering under
Cypress 16 + `@cypress/grep` 7 is `--expose grep='...'` passed through `run-oracle.sh`'s `"$@"`.

## Parity set (18 shared specs, all on both apps)

| # | Spec | Notes |
|---|------|-------|
| 1 | `_gate-selftest.spec.js` | Proves the fail-on-`[Vue warn]` hook fires. Its passing-test titles contain the text `[Vue warn]`; `run-parity.sh`'s log check excludes those title lines. |
| 2 | `admin.spec.js` | Admin-only cases are skipped (pending) without `ADMIN_USER`/`ADMIN_PASS`: 4 pending on both apps |
| 3 | `auth-extras.spec.js` | |
| 4 | `build-log-search.spec.js` | |
| 5 | `dashboard.spec.js` | |
| 6 | `deep-link.spec.js` | |
| 7 | `device-detail.spec.js` | |
| 8 | `device-map.spec.js` | IN the set: the Vue 3 Dashboard and Device Detail render the amCharts4 `DeviceMap` (`vue/next/src/components/DeviceMap/DeviceMap.vue`), so the same map assertions apply to both apps (resolves RESEARCH A1). |
| 9 | `devices.spec.js` | The tracer spec (Task 1). |
| 10 | `enviros.spec.js` | |
| 11 | `history.spec.js` | |
| 12 | `login.spec.js` | The live-login cases are skipped (pending) without credentials: 6 pending on both apps |
| 13 | `oauth-return.spec.js` | |
| 14 | `profile.spec.js` | |
| 15 | `repositories.spec.js` | |
| 16 | `rsakeys.spec.js` | |
| 17 | `support-smoke.spec.js` | |
| 18 | `transformers.spec.js` | |

## Excluded from the parity set (Vue 3 only, never run on Vue 2)

The 23 specs under `vue/next/cypress/integration/` (plus the `contract/` harness) exercise Vue 3
wrapper internals and the `__vue_app__` global (for example `wrappers`, `app-modal`, `confirm`,
`session`, `impersonation`, `header`, `rollbar-redaction`, `shell`, `transformer-editor`, ...). Vue 2
has neither, so they are Vue-3-only coverage. The Vue 3 leg's `--spec` glob reaches only
`../cypress/integration/*.spec.js`, so they are not part of this run; they run in the Vue 3 oracle
job as before. No shared spec is excluded: nothing in the shared folder is Vue-2-only.

## Evidence (local run, 2026-12-13, Cypress 16.3.0)

Full set via `run-parity.sh`, both legs: **18/18 specs green on each app, 105 tests per app, 95 passing,
10 pending (live-login / admin-credential cases that need real credentials), 0 failing**, zero
`[Vue warn]` (hook active and self-tested on both legs), construct gate `OK: 0 Vue 2 construct(s),
enforcing`.

| Spec | Tests | Passing | Pending | Vue 3 | Vue 2 |
|------|------:|--------:|--------:|:-----:|:-----:|
| `_gate-selftest` | 4 | 4 | 0 | green | green |
| `admin` | 4 | 0 | 4 | green | green |
| `auth-extras` | 4 | 4 | 0 | green | green |
| `build-log-search` | 3 | 3 | 0 | green | green |
| `dashboard` | 8 | 8 | 0 | green | green |
| `deep-link` | 8 | 8 | 0 | green | green |
| `device-detail` | 14 | 14 | 0 | green | green |
| `device-map` | 4 | 4 | 0 | green | green |
| `devices` | 12 | 12 | 0 | green | green |
| `enviros` | 3 | 3 | 0 | green | green |
| `history` | 15 | 15 | 0 | green | green |
| `login` | 8 | 2 | 6 | green | green |
| `oauth-return` | 1 | 1 | 0 | green | green |
| `profile` | 7 | 7 | 0 | green | green |
| `repositories` | 2 | 2 | 0 | green | green |
| `rsakeys` | 3 | 3 | 0 | green | green |
| `support-smoke` | 3 | 3 | 0 | green | green |
| `transformers` | 2 | 2 | 0 | green | green |
| **Total** | **105** | **95** | **10** | 4m53s | 2m36s |

The pending counts are identical on both apps (the same environment-gated skips), so the two legs
executed the same assertions.

## Deferred operator step (not done here)

The authoritative `oracle_vue_next` CI run needs a `thinx-staging` push, and a `thinx-staging` push
IS the production deploy (D-05). It is NOT performed by this plan and the parent `.circleci/config.yml`
was not edited. Plan 07-08 enumerates it: add a both-apps step to the CI oracle job, then push
to `thinx-staging` at the end-of-phase operator checkpoint.
