'use strict';
// Predicate test for vite-plugins/ignore-amcharts-export-deps.js (port of the frozen
// webpack.IgnorePlugin in vue/vue.config.js). Plain Node assert, no framework.
//
// The plugin drops pdfmake, xlsx and canvg only when an @amcharts/amcharts4 module imports
// them; the same specifier from an app file must resolve normally (null = defer to Vite).

const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

const PLUGIN = path.resolve(__dirname, '..', '..', 'vite-plugins', 'ignore-amcharts-export-deps.js');

let total = 0;
function check(label, fn) {
  try {
    fn();
  } catch (e) {
    process.stderr.write(`not ok - ${label}\n${e.message}\n`);
    process.exit(1);
  }
  total += 1;
  process.stdout.write(`ok - ${label}\n`);
}

import(pathToFileURL(PLUGIN).href).then((mod) => {
  const plugin = mod.default;
  const importer = '/app/node_modules/@amcharts/amcharts4/.internal/core/export/Export.js';
  const winImporter = 'C:\\app\\node_modules\\@amcharts\\amcharts4\\core.js';
  const appFile = '/app/src/views/DeviceMap.vue';

  check('plugin is a named pre plugin with resolveId and load', () => {
    assert.strictEqual(plugin.name, 'thx:ignore-amcharts-export-deps');
    assert.strictEqual(plugin.enforce, 'pre');
    assert.strictEqual(typeof plugin.resolveId, 'function');
    assert.strictEqual(typeof plugin.load, 'function');
  });

  ['pdfmake', 'xlsx', 'canvg'].forEach((spec) => {
    check(`${spec} from an amCharts importer resolves to a virtual id`, () => {
      const id = plugin.resolveId(spec, importer);
      assert.strictEqual(typeof id, 'string');
      assert.ok(id.startsWith('\0'), 'virtual ids carry the \\0 prefix');
    });
    check(`${spec} from an app file is left to Vite (null)`, () => {
      assert.strictEqual(plugin.resolveId(spec, appFile), null);
    });
  });

  check('subpath specifiers and Windows separators are matched', () => {
    assert.ok(plugin.resolveId('pdfmake/build/pdfmake', importer));
    assert.ok(plugin.resolveId('xlsx', winImporter));
  });

  check('an unrelated specifier from an amCharts importer is left alone', () => {
    assert.strictEqual(plugin.resolveId('./Utils.js', importer), null);
    assert.strictEqual(plugin.resolveId('vue', importer), null);
  });

  check('a look-alike package name is not excluded', () => {
    assert.strictEqual(plugin.resolveId('pdfmake-extra', importer), null);
  });

  check('no importer (entry resolution) returns null', () => {
    assert.strictEqual(plugin.resolveId('pdfmake', undefined), null);
  });

  check('the virtual id loads as an empty module, other ids as null', () => {
    const id = plugin.resolveId('xlsx', importer);
    assert.strictEqual(plugin.load(id), 'export default {};');
    assert.strictEqual(plugin.load('/app/src/main.js'), null);
  });

  process.stdout.write(`ignore-amcharts OK: ${total} checks\n`);
}).catch((e) => {
  process.stderr.write(`ignore-amcharts error: ${e.message}\n`);
  process.exit(1);
});
