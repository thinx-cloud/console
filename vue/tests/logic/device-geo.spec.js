// Logic spec for the pure device-geo helpers (DEV-01 map pins, DEV-02 Network RSSI + map host).
// deviceGeo.js is plain JS (no Vue, no amCharts): the frozen map/device-detail oracles exercise
// it only indirectly as a pin feeder, so the legacy 0/0 and junk-coordinate rejection, the
// formatRssi fallback, the amCharts escaping and the pinBounds zoom box were never pinned
// directly. These assertions discriminate those behaviours. No network and no secrets.
import { describe, expect, it } from 'vitest';
import {
  coordinate,
  deviceLocation,
  hasLocation,
  usableRssi,
  formatRssi,
  escapeChartText,
  formatLastUpdate,
  pinTooltip,
  devicePins,
  pinBounds,
  RSSI_MIN,
  RSSI_MAX,
} from '../../src/utils/deviceGeo.js';

describe('coordinate', () => {
  it('accepts a finite number', () => {
    expect(coordinate(12.5)).toBe(12.5);
    expect(coordinate(0)).toBe(0);
    expect(coordinate(-3)).toBe(-3);
  });

  it('accepts a strict decimal string', () => {
    expect(coordinate('12.5')).toBe(12.5);
    expect(coordinate('-3')).toBe(-3);
    expect(coordinate('.5')).toBe(0.5);
    expect(coordinate('-.5')).toBe(-0.5);
  });

  it('rejects non-finite numbers and loose strings Number() would coerce', () => {
    expect(coordinate(NaN)).toBeNull();
    expect(coordinate(Infinity)).toBeNull();
    expect(coordinate(' 12')).toBeNull();
    expect(coordinate('1e3')).toBeNull();
    expect(coordinate('0x10')).toBeNull();
    expect(coordinate('Infinity')).toBeNull();
    expect(coordinate('')).toBeNull();
    expect(coordinate('  ')).toBeNull();
    expect(coordinate(null)).toBeNull();
    expect(coordinate(undefined)).toBeNull();
    expect(coordinate({})).toBeNull();
  });
});

describe('deviceLocation', () => {
  it('returns a usable location for a device that reported one', () => {
    expect(deviceLocation({ lat: 50.1, lon: 14.4 })).toEqual({ latitude: 50.1, longitude: 14.4 });
    expect(deviceLocation({ lat: '50.1', lon: '14.4' })).toEqual({ latitude: 50.1, longitude: 14.4 });
  });

  it('rejects the legacy 0/0 no-fix value', () => {
    expect(deviceLocation({ lat: 0, lon: 0 })).toBeNull();
    expect(deviceLocation({ lat: '0', lon: '0' })).toBeNull();
  });

  it('rejects out-of-range latitude/longitude', () => {
    expect(deviceLocation({ lat: 91, lon: 14 })).toBeNull();
    expect(deviceLocation({ lat: 50, lon: 181 })).toBeNull();
    expect(deviceLocation({ lat: -90.1, lon: 0.5 })).toBeNull();
  });

  it('rejects missing, blank and non-object input', () => {
    expect(deviceLocation(null)).toBeNull();
    expect(deviceLocation('x')).toBeNull();
    expect(deviceLocation({ lat: '', lon: '' })).toBeNull();
    expect(deviceLocation({ lat: ' ', lon: ' ' })).toBeNull();
    expect(deviceLocation({ lat: 50 })).toBeNull();
  });

  it('hasLocation mirrors deviceLocation', () => {
    expect(hasLocation({ lat: 50.1, lon: 14.4 })).toBe(true);
    expect(hasLocation({ lat: 0, lon: 0 })).toBe(false);
  });
});

describe('usableRssi / formatRssi', () => {
  it('accepts an integer dBm inside the band', () => {
    expect(usableRssi(-67)).toBe(-67);
    expect(usableRssi(RSSI_MIN)).toBe(RSSI_MIN);
    expect(usableRssi(RSSI_MAX)).toBe(RSSI_MAX);
  });

  it('rejects out-of-band, non-integer and non-number RSSI', () => {
    expect(usableRssi(RSSI_MIN - 1)).toBeNull();
    expect(usableRssi(RSSI_MAX + 1)).toBeNull();
    expect(usableRssi(-67.5)).toBeNull();
    expect(usableRssi('-67')).toBeNull();
    expect(usableRssi(null)).toBeNull();
  });

  it('formats a usable RSSI and falls back otherwise', () => {
    expect(formatRssi(-67)).toBe('-67 dBm');
    expect(formatRssi(null)).toBe('—');
    expect(formatRssi(undefined)).toBe('—');
    expect(formatRssi(5)).toBe('—');
    expect(formatRssi(null, 'RSSI unknown')).toBe('RSSI unknown');
  });
});

describe('escapeChartText', () => {
  it('doubles amCharts control characters so they print literally', () => {
    expect(escapeChartText('{udid}')).toBe('{{udid}}');
    expect(escapeChartText('[bold]x[/]')).toBe('[[bold]]x[[/]]');
    expect(escapeChartText("it's")).toBe("it''s");
  });

  it('coerces null and undefined to an empty string', () => {
    expect(escapeChartText(null)).toBe('');
    expect(escapeChartText(undefined)).toBe('');
    expect(escapeChartText(42)).toBe('42');
  });
});

describe('formatLastUpdate', () => {
  it('returns null for a missing or unparseable timestamp', () => {
    expect(formatLastUpdate(null)).toBeNull();
    expect(formatLastUpdate(undefined)).toBeNull();
    expect(formatLastUpdate('')).toBeNull();
    expect(formatLastUpdate('not a date')).toBeNull();
  });

  it('formats a real timestamp to a local string', () => {
    expect(formatLastUpdate('2026-09-01T12:00:00Z')).toMatch(/2026/);
  });
});

describe('pinTooltip', () => {
  it('uses the alias and escapes amCharts placeholders', () => {
    const t = pinTooltip({ alias: '{udid} [bold]x[/]', udid: 'u1', rssi: -67, status: 'online', lastupdate: '2026-09-01T12:00:00Z' });
    expect(t).toContain('{{udid}} [[bold]]x[[/]]');
    expect(t).toContain('-67 dBm');
    expect(t).toContain('online');
  });

  it('falls back to the udid then a label, and reports unknown fields', () => {
    expect(pinTooltip({ udid: 'u2' })).toContain('u2');
    expect(pinTooltip({ udid: 'u2' })).toContain('RSSI unknown');
    expect(pinTooltip({ udid: 'u2' })).toContain('status unknown');
    expect(pinTooltip({ udid: 'u2' })).toContain('Last update unknown');
    expect(pinTooltip({})).toContain('Unnamed device');
  });
});

describe('devicePins', () => {
  it('returns [] for a non-array', () => {
    expect(devicePins(null)).toEqual([]);
    expect(devicePins(undefined)).toEqual([]);
    expect(devicePins({})).toEqual([]);
  });

  it('emits one pin per device with a usable location and drops the rest', () => {
    const pins = devicePins([
      { udid: 'ok', alias: 'A', lat: 50.1, lon: 14.4 },
      { udid: 'zero', lat: 0, lon: 0 },
      { udid: 'blank', lat: '', lon: '' },
      { udid: 'oob', lat: 999, lon: 999 },
    ]);
    expect(pins).toHaveLength(1);
    expect(pins[0]).toMatchObject({ udid: 'ok', latitude: 50.1, longitude: 14.4 });
    expect(typeof pins[0].tooltip).toBe('string');
  });
});

describe('pinBounds', () => {
  it('returns null for no pins', () => {
    expect(pinBounds([])).toBeNull();
    expect(pinBounds(null)).toBeNull();
  });

  it('widens a single pin to at least the minimum span and centres on it', () => {
    const b = pinBounds([{ latitude: 10, longitude: 10 }], 4);
    expect(b.center).toEqual({ latitude: 10, longitude: 10 });
    expect(b.north - b.south).toBeGreaterThanOrEqual(4);
    expect(b.east - b.west).toBeGreaterThanOrEqual(4);
  });

  it('clamps the widened box to the valid lat/lon range', () => {
    const b = pinBounds([{ latitude: 89.5, longitude: 179.5 }], 4);
    expect(b.north).toBeLessThanOrEqual(90);
    expect(b.east).toBeLessThanOrEqual(180);
  });

  it('spans the extent of a cluster', () => {
    const b = pinBounds([
      { latitude: 10, longitude: 10 },
      { latitude: 40, longitude: 60 },
    ], 4);
    expect(b.center).toEqual({ latitude: 25, longitude: 35 });
    expect(b.north).toBeGreaterThan(40);
    expect(b.south).toBeLessThan(10);
  });
});
