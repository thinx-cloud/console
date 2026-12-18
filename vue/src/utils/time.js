// Relative time for the fleet views ("Last seen"), replacing moment's fromNow() (D-04).
//
// dayjs's default relativeTime thresholds are the moment ones (45 s, 90 s, 45 min, 90 min,
// 22 h, 36 h, 26 d, 45 d, 320 d, 548 d), so none are overridden. A measured comparison of 661
// ages found four month-rounding boundary differences, which are the permitted wording delta
// (D-01).
//
// The relativeTime import carries the `.js` suffix: bare Node ESM needs it, Vite accepts both.
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime.js';

dayjs.extend(relativeTime);

export const NO_TIME = '—';

// Relative text for an API timestamp, or an em dash when there is nothing usable to show.
// dayjs(null), dayjs(0) and dayjs('garbage') all produce plausible-looking text, so the guards
// run first: null, undefined, '', 0 and NaN, plus anything dayjs cannot parse, give the dash.
// The result is never a literal 0 or "Invalid date".
export function fromNow(val) {
  if (!val) return NO_TIME;
  const when = dayjs(val);
  if (!when.isValid()) return NO_TIME;
  return when.fromNow();
}
