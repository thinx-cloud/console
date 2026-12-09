// Node-only unit test for src/utils/platforms.js (pure; no env, no browser).
// Regression guard for issue #589: the esp-idf platform must collapse to the
// 'esp-idf' key (never 'unknown'/platformio/arduino), and the ':board' suffix of a
// raw value such as "esp-idf:esp32s3" must be dropped in the display label.
import assert from 'node:assert/strict';
import { PLATFORMS, basePlatform, platformInfo, comparePlatformKeys } from '../../src/utils/platforms.js';

// esp-idf is a known platform, vendor-firmware only (no THiNX esp-idf builder,
// matching lib/thinx/deployment.js supportedPlatform()).
assert.ok(Object.prototype.hasOwnProperty.call(PLATFORMS, 'esp-idf'), 'esp-idf must be a known platform');
assert.equal(PLATFORMS['esp-idf'].label, 'ESP-IDF');
assert.equal(PLATFORMS['esp-idf'].build, false);

// #589: "esp-idf:esp32s3" collapses to the esp-idf key, not unknown.
assert.equal(basePlatform('esp-idf:esp32s3'), 'esp-idf');
assert.equal(basePlatform('esp-idf'), 'esp-idf');
// Case and surrounding space do not matter (same rule as every other platform).
assert.equal(basePlatform('  ESP-IDF:ESP32C6  '), 'esp-idf');

// platformInfo drops the board suffix: the label is the fixed display name, never the raw string.
const info = platformInfo('esp-idf:esp32s3');
assert.deepEqual(info, { key: 'esp-idf', label: 'ESP-IDF', build: false });

// A genuinely unknown platform still falls back to unknown (esp-idf did not widen the net).
assert.equal(basePlatform('esp-idf-foo:bar'), 'unknown');
assert.equal(basePlatform('nonsense:esp32s3'), 'unknown');

// Sort: esp-idf orders by its label among the real platforms and never after unknown.
assert.ok(comparePlatformKeys('esp-idf:esp32s3', 'unknown') < 0, 'esp-idf sorts before unknown');
assert.ok(comparePlatformKeys('arduino', 'esp-idf') < 0, 'Arduino sorts before ESP-IDF by label');

console.log('platforms.mjs: ok');
