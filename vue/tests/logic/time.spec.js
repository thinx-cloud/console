// Logic spec for the fleet-view helpers (05-03, D-04, D-06): fromNow() is dash-safe, and
// DEVICE_SYMBOLS enumerates exactly the 73 ioticons. No network and no secrets.
import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { fromNow } from '../../src/utils/time.js';
import { DEVICE_SYMBOLS } from '../../src/utils/deviceSymbols.js';

const DASH = '—';

describe('fromNow', () => {
  it('formats an ISO timestamp as relative text', () => {
    expect(fromNow('2026-09-01T00:00:00Z')).toMatch(/ago|in /);
  });

  it('returns dayjs wording for known offsets', () => {
    expect(fromNow(dayjs().subtract(10, 'second').toISOString())).toBe('a few seconds ago');
    expect(fromNow(dayjs().subtract(5, 'minute').toISOString())).toBe('5 minutes ago');
    expect(fromNow(dayjs().subtract(3, 'hour').toISOString())).toBe('3 hours ago');
    expect(fromNow(dayjs().subtract(3, 'day').toISOString())).toBe('3 days ago');
    expect(fromNow(dayjs().add(2, 'hour').toISOString())).toMatch(/^in /);
  });

  it('keeps moment bucket boundaries on the thresholds that match', () => {
    // moment: 45 s -> "a minute", 90 min -> "2 hours", 26 days -> "a month"; dayjs agrees.
    expect(fromNow(dayjs().subtract(50, 'second').toISOString())).toBe('a minute ago');
    expect(fromNow(dayjs().subtract(100, 'minute').toISOString())).toBe('2 hours ago');
    expect(fromNow(dayjs().subtract(30, 'day').toISOString())).toBe('a month ago');
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty string', ''],
    ['numeric 0', 0],
    ['NaN', NaN],
  ])('returns a dash for %s, never a literal 0', (_name, value) => {
    const out = fromNow(value);
    expect(out).toBe(DASH);
    expect(out).not.toBe(0);
    expect(out).not.toBe('0');
  });

  it('returns a dash for unparseable input, never "Invalid date"', () => {
    const out = fromNow('garbage');
    expect(out).toBe(DASH);
    expect(out).not.toMatch(/Invalid/i);
  });
});

describe('DEVICE_SYMBOLS', () => {
  const names = Object.keys(DEVICE_SYMBOLS);

  it('enumerates exactly the 73 b_medium ioticons', () => {
    expect(names).toHaveLength(73);
    expect(names).toContain('b_medium_01.png');
    expect(names).toContain('b_medium_73.png');
  });

  it('maps every file name to a non-empty URL', () => {
    names.forEach((name) => {
      expect(name).toMatch(/^b_medium_\d\d\.png$/);
      expect(typeof DEVICE_SYMBOLS[name]).toBe('string');
      expect(DEVICE_SYMBOLS[name].length).toBeGreaterThan(0);
    });
  });
});
