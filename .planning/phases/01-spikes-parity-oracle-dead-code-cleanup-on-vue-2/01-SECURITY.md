---
phase: "01"
slug: "spikes-parity-oracle-dead-code-cleanup-on-vue-2"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-12-03"
---

# Phase 01 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Verified by gsd-security-auditor on 2026-12-03 (ASVS L1 grep-depth + guard-script selftests + a live served-bundle symbol proof). Register authored at plan time (every 01-*-PLAN.md carried a `<threat_model>` block); the auditor verified each mitigation exists rather than scanning for new threats.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| workstation → console repo origin (remote git) | baseline/freeze tags establish the rollback + drift contract later phases trust | git tag objects, commit SHAs |
| stale research list → frozen production tree | a wrong delete list removes live code (the Phase 1 halt / amCharts) | source files |
| npm/yarn registry → repo + scratch spike installs | untrusted package code at install/build time | package tarballs, postinstall scripts |
| browser error payload → Rollbar API (3rd party) | tokens/secrets could ride the telemetry POST | error payloads |
| CI env vars (CYPRESS_*) → test runtime | admin/login secrets must stay out of the non-sensitive expose channel | credentials (booleans only exposed) |
| future vue/ commits → frozen tree | an un-trailered change bypasses the security-only freeze | source diffs |
| workstation → thinx-staging (production deploy) | a push deploys to production (console.thinx.cloud) | built console bundle |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-01-SC | Tampering | npm/yarn installs | high | mitigate | `vue2-baseline..HEAD` package diff = 4 deps removed + cypress exact-pinned; no scratch/node_modules tracked; scratch spikes `--ignore-scripts`, exact pins, outside repo | closed |
| T-01-02 | Denial of Service | CLEAN-01 delete list vs live tree | high | mitigate | Operator `approve-core` (commit `9991d94`); fresh reachability + keep-list grep; `dead-code-guard.cjs` GONE/LIVE assertions pass | closed |
| T-01-04 | Elevation of Privilege | @vitejs/plugin-legacy inline scripts vs prod CSP | high | mitigate | SPIKE-04 rejects plugin-legacy (ESM-only); no `plugin-legacy` anywhere outside `.planning`; no CSP relaxation | closed |
| T-01-05 | Information Disclosure | Rollbar payload scrubbing | high | mitigate | SPIKE-02: 0/15 sentinels leak on rollbar 4.2.0/4.2.1/2.26.5; leaking negative control (`scrubFields: []`) leaks 15/15 → test can fail | closed |
| T-01-07 | Denial of Service | amCharts / DeviceMap live code | high | mitigate | `dead-code-guard.cjs` asserts `@amcharts/*` deps + `DeviceMap.vue`/`deviceGeo.js`/`Visits.vue`/`CheckinsTimeline.vue` PRESENT; chained into `test:unit` | closed |
| T-01-08 | Denial of Service | yarn.lock vs frozen-lockfile build | high | mitigate | Commit `3ece1f2` rewrote package.json+yarn.lock together; `--frozen-lockfile` in Dockerfile, ci-image-run.sh, .circleci/config.yml; prod image built & serving | closed |
| T-01-10 | Tampering | cypress@16.3.0 install (too-new SUS) | high | mitigate | Exact pin; yarn.lock resolves to registry.yarnpkg.com (all 1189 URLs); operator legitimacy checkpoint APPROVED | closed |
| T-01-16 | Tampering | gate integrity (a gate that cannot fail) | high | mitigate | constructs `--selftest` 20/20 (seeded fixture → exit 1 under `--enforce`); vue-warn-assert `--selftest` 4/4; `_gate-selftest.spec.js`; 7 stub→spy conversions; 0 console stubs | closed |
| T-01-18 | Tampering | freeze bypass / missing trailer / moved tag | high | mitigate | `check-vue2-freeze.cjs` enforces `Vue2-Freeze:` trailer on `vue2-frozen..HEAD`; `--selftest` 16/16; `.husky/pre-push --strict`; non-strict in `test:unit`; annotated tag, local==remote. **One disclosed operator-authorized deviation — see Accepted Risks AR-DEV-01** | closed |
| T-01-20 | Spoofing | deploy verification by digest | high | mitigate | `check-bundle-symbols.cjs --url` re-run live 2026-12-03: amcharts=24/worldLow=8/device-map=36/confirm-ok=6, apexcharts/vc-container/v-calendar=0; selftest 24/24. Symbol proof, not digest compare | closed |
| T-01-01 | Tampering | vue2-baseline tag | medium | mitigate | Annotated tag `6c43b3d`→`ff1c41c` (prod anchor), ancestor of HEAD, remote==local (never moved) | closed |
| T-01-03 | Tampering | CSP host identities | low | accept | No CSP/`default.conf` edited in Phase 1; discrepancy recorded — see AR-01 | closed |
| T-01-06 | Information Disclosure | dummy secret in committed evidence | medium | mitigate | 0 strings of ≥32 hex in 01-SPIKES.md; `<32-hex-dummy>` placeholder used; other ≥32-hex hits are SHAs/digests, not creds | closed |
| T-01-09 | Tampering | date filter→method conversion | medium | mitigate | `filter-removal.cjs` asserts empty→'—' and fixed-ISO text equivalence per method; full Cypress suite unchanged | closed |
| T-01-11 | Information Disclosure | CYPRESS_* secrets vs Cypress.expose | medium | mitigate | `cypress.config.js` expose = `LIVE_LOGIN` + `HAS_*_CREDS` booleans only; secrets via `cy.env([...], {log:false})` | closed |
| T-01-12 | Tampering | confirm-dialog / confirm-on-leave test hooks | low | accept | Centralised `confirmDialog.js`/`confirmLeave.js`; test surface only — see AR-02 | closed |
| T-01-13 | Information Disclosure | secrets/tokens in specs | low | accept | In-memory api-stubs session model; no real token logged — see AR-03 | closed |
| T-01-14 | Tampering | history/dashboard test selectors | low | accept | Hardened to app-owned data-cy; test surface only — see AR-04 | closed |
| T-01-15 | Information Disclosure | secrets/tokens in auth specs | low | accept | In-memory session model; no real token logged — see AR-05 | closed |
| T-01-17 | Denial of Service | construct gate vs frozen src | medium | mitigate | `check-vue2-constructs.cjs` report-only on `src` (exit 0, 36 constructs) unless `--enforce`; test chain runs `--selftest` only | closed |
| T-01-19 | Tampering | first thinx-staging push (D13 unrelated commits) | medium | mitigate | `origin/thinx-staging`=`e934084` NOT ancestor of `origin/main` (main untouched); operator-acknowledged, 3 separate pushes, never main | closed |
| T-01-21 | Tampering | CRUD/transformer test selectors | low | accept | Hardened to app-owned data-cy; test surface only — see AR-06 | closed |
| T-01-22 | Information Disclosure | secrets/tokens in specs | low | accept | In-memory api-stubs session model; no real token logged — see AR-07 | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on (high) count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

**Totals:** 23 threats (10 high, 6 medium, 7 low; 16 mitigate, 7 accept) · closed 23 · open 0 · **threats_open (open ≥ high): 0**

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-01 | T-01-03 | Phase 1 changes no CSP; hosts only identified, CHANGELOG discrepancy recorded for a later phase | operator | 2026-12-02 |
| AR-02 | T-01-12 | Test-surface only; hooks centralised so the oracle cannot drift per page | operator | 2026-12-02 |
| AR-03 | T-01-13 | Specs use in-memory api-stubs session model; no real token logged | operator | 2026-12-02 |
| AR-04 | T-01-14 | Test-surface only; selectors hardened to app-owned data-cy; no prod behaviour change | operator | 2026-12-02 |
| AR-05 | T-01-15 | Auth specs use in-memory session model; no real token logged | operator | 2026-12-02 |
| AR-06 | T-01-21 | Test-surface only; reuses 01-08 centralised helper | operator | 2026-12-02 |
| AR-07 | T-01-22 | In-memory api-stubs session model; no real token logged | operator | 2026-12-02 |
| AR-DEV-01 | T-01-18 | **Disclosed deviation from "vue2-frozen never force-pushed".** The tag was force-moved once (`b3f38ee`→`e934084`) to place the freeze boundary on the CI-green guard-fix commit, after the original tag landed on a commit that failed in the `.git`-less CI image. Operator-authorized in-session (AskUserQuestion "Re-tag the fixed commit"); recorded in 01-12-SUMMARY.md:23,56 and 01-VERIFICATION.md:207. The move was within Phase 01, before any later phase measured drift; tag remains annotated, local==remote, drift empty, boundary = production-deployed commit. Forward mitigation (trailer guard + selftest + strict pre-push + CI chain) fully present. **Follow-up (non-blocking):** add a one-line exception-log note to FREEZE.md as a future `Vue2-Freeze: parity-fix` (not done now — would add drift to the frozen baseline). | operator | 2026-12-02 |

*Accepted risks do not resurface in future audit runs.*

### Non-threat backlog note
amCharts 4's `pdfmake` tree pulls deprecated `crypto-js@4.2.0` and `jpeg-exif@1.1.4` into `vue/yarn.lock`. Both are **excluded from the shipped bundle** (confirmed by the served-bundle symbol proof). Recorded as a scanner-backlog item for a later phase — not a Phase 01 open threat.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-03 | 23 | 23 | 0 | gsd-security-auditor (ASVS L1 + selftests + live symbol proof) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-03
