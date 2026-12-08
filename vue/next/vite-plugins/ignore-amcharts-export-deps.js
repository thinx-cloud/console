// Port of the webpack.IgnorePlugin in the frozen vue/vue.config.js.
//
// amCharts 4 loads pdfmake, xlsx and canvg only to export a chart; the device map
// uses it without the export menu, so leaving them out drops about 5.5 MiB of
// never-loaded chunks. Importer-scoped: the same specifier imported from an app
// file is left alone. Inert until an amCharts dependency exists (Phase 5/6).

const EMPTY_ID = '\0thx-empty-amcharts-export-dep';

// The predicate is ported verbatim from vue/vue.config.js (checkResource).
export function isAmchartsExportDep(resource, context) {
  return /[\\/]@amcharts[\\/]amcharts4[\\/]/.test(context || '')
    && /(^|[\\/])(pdfmake|xlsx|canvg)([\\/.]|$)/.test(resource);
}

export default {
  name: 'thx:ignore-amcharts-export-deps',
  enforce: 'pre',
  resolveId(source, importer) {
    if (importer && isAmchartsExportDep(source, importer)) return EMPTY_ID;
    return null;
  },
  load(id) {
    if (id === EMPTY_ID) return 'export default {};';
    return null;
  },
};
