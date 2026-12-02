---
status: testing
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
source: [01-VERIFICATION.md]
started: 2026-12-02T16:50:00Z
updated: 2026-12-02T16:50:00Z
---

## Current Test

number: 1
name: amCharts device map renders on the live Dashboard and a Device Detail page
expected: |
  On https://console.thinx.cloud (cleaned, frozen Vue 2 build, console e934084), the amCharts
  device map renders on both the Dashboard and a Device Detail page exactly as before CLEAN-01 —
  no blank panel, no console error, no layout break.
awaiting: user response

## Tests

### 1. amCharts device map renders on the live Dashboard and a Device Detail page
expected: The device map renders on both Dashboard and Device Detail exactly as before CLEAN-01; no blank panel, console error, or layout break. (The automated served-bundle symbol proof already passed — amcharts/worldLow/device-map present, apexcharts/v-calendar absent — but a live browser render cannot be asserted programmatically.)
result: [pending]

## Summary

total: 1
passed: 0
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
