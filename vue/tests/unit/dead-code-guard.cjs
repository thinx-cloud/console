// Dead-code guard (CLEAN-01): the Visits demo files and four unused dependencies stay deleted,
// while the live amCharts 4 device map (DeviceMap.vue, utils/deviceGeo.js, both @amcharts deps)
// stays present. Deleting the device map is what halted Phase 1 once already, so presence of the
// live code is asserted here as firmly as absence of the dead code.
//
// Plain node, offline, no browser: npm run test:unit

const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');

const ROOT = path.join(__dirname, '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log('ok   ' + name); } catch (err) { failures++; console.log('FAIL ' + name + ' (' + String(err && err.message).split('\n')[0] + ')'); }
}

const GONE = [
  'src/pages/Visits/components/Map/Map.vue',
  'src/pages/Visits/components/Map/Map.scss',
  'src/pages/Visits/components/Map/mock.js',
  'src/pages/Visits/components/Calendar/Calendar.vue',
  'src/pages/Visits/components/Calendar/Calendar.scss',
  'src/pages/Visits/components/AreaChart/AreaChart.vue',
  'src/components/Sparklines/Sparklines.vue',
  'src/components/Sparklines/Sparklines.scss',
  'src/mixins/layout.js',
];
const DEAD_DEPS = ['animated-number-vue', 'apexcharts', 'vue-apexcharts', 'v-calendar'];
const LIVE_DEPS = ['@amcharts/amcharts4', '@amcharts/amcharts4-geodata'];
const LIVE_FILES = [
  'src/pages/Visits/Visits.vue',
  'src/pages/Visits/components/CheckinsTimeline/CheckinsTimeline.vue',
  'src/components/DeviceMap/DeviceMap.vue',
  'src/utils/deviceGeo.js',
];

check('gone: the 9 dead demo files are deleted', () => {
  const present = GONE.filter(exists);
  assert.deepEqual(present, [], 'must stay deleted: ' + present.join(', '));
});

check('deps: the 4 dead dependencies are absent from package.json', () => {
  const pkg = JSON.parse(read('package.json'));
  const all = Object.assign({}, pkg.dependencies, pkg.devDependencies);
  const back = DEAD_DEPS.filter((d) => d in all);
  assert.deepEqual(back, [], 'must not return: ' + back.join(', '));
});

check('deps: the 4 dead dependencies are absent from yarn.lock', () => {
  const lock = read('yarn.lock');
  const back = DEAD_DEPS.filter((d) => new RegExp('^"?' + d + '@', 'm').test(lock));
  assert.deepEqual(back, [], 'must not be in yarn.lock: ' + back.join(', '));
});

check('kept: amCharts 4 dependencies are present (live DeviceMap)', () => {
  const pkg = JSON.parse(read('package.json'));
  for (const d of LIVE_DEPS) assert(pkg.dependencies && pkg.dependencies[d], d + ' is LIVE and must stay');
  const lock = read('yarn.lock');
  for (const d of LIVE_DEPS) assert(new RegExp('^"?' + d + '@', 'm').test(lock), d + ' must stay in yarn.lock');
});

check('kept: the d3-color override pin is present', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.overrides && pkg.overrides['d3-color'], '3.1.0');
});

check('main.js: no registration of the removed libraries or layout mixin', () => {
  const main = read('src/main.js');
  assert(!/VCalendar|v-calendar|VueApexCharts|vue-apexcharts|apexchart|layoutMixin|mixins\/layout/.test(main), 'main.js still references a removed library');
});

check('live: Visits page, timeline, DeviceMap and deviceGeo exist', () => {
  const missing = LIVE_FILES.filter((p) => !exists(p));
  assert.deepEqual(missing, [], 'live file missing: ' + missing.join(', '));
});

if (failures) {
  console.log(failures + ' check(s) failed');
  process.exit(1);
}
console.log('dead-code-guard: all ok');
