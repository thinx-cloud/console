// Vue 3 / Vite perf-regression spotter (07-06, D-03d). Derived from the frozen
// vue/scripts/perf-regression-spotter.js (webpack layout); that file is NOT edited. It reads
// vue/next/perf-budget.json and walks vue/next/dist. Differences from the frozen one:
//   1. "initial" = the assets dist/index.html loads eagerly (entry <script>, <link rel=modulepreload>,
//      <link rel=stylesheet>) UNION initialAssetPatterns. Vite names are assets/<name>-<base64url>.js,
//      and the entry's static imports (shared helper chunk, AppAlert, ...) have arbitrary names, so
//      name patterns alone leave them classified async.
//   2. budgets.totalInitial: gzip/raw ceiling on the summed initial JS+CSS (the page-load transfer).
//   3. "chunks": named per-chunk ceilings (entry, shared helper, each heavy lazy chunk). A chunk
//      entry whose pattern matches no file FAILS, so a layout change cannot silently kill the gate.
//   4. Guard: at least one initial JS and one initial CSS asset must be found.
// Lives as .cjs because vue/next is "type": "module".
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const projectRoot = path.resolve(__dirname, '..');
const budgetPath = path.join(projectRoot, 'perf-budget.json');

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    console.error(`Unable to read performance budget at ${filePath}`);
    console.error(error.message);
    process.exit(1);
  }
}

function walkFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walkFiles(fullPath) : [fullPath];
  });
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;

  const units = ['KiB', 'MiB', 'GiB'];
  let value = bytes / 1024;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value.toFixed(2)} ${units[unitIndex]}`;
}

function formatSizePair(measurement) {
  return `${formatBytes(measurement.rawBytes)} raw / ${formatBytes(measurement.gzipBytes)} gzip`;
}

function totalAssets(assets) {
  return assets.reduce(
    (total, asset) => ({
      rawBytes: total.rawBytes + asset.rawBytes,
      gzipBytes: total.gzipBytes + asset.gzipBytes,
    }),
    { rawBytes: 0, gzipBytes: 0 },
  );
}

function matchesAnyPattern(relativePath, patterns) {
  return patterns.some((pattern) => new RegExp(pattern).test(relativePath));
}

// Asset paths (relative to distDir, no leading slash) that index.html loads eagerly.
function indexHtmlInitialPaths(distDir) {
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) return new Set();

  const html = fs.readFileSync(indexPath, 'utf8');
  const paths = new Set();
  const tagPattern = /<(script|link)\b[^>]*>/gi;
  let tag;

  while ((tag = tagPattern.exec(html)) !== null) {
    const text = tag[0];
    const isScript = tag[1].toLowerCase() === 'script' && /\btype=["']module["']/.test(text);
    const isPreload = /\brel=["']modulepreload["']/.test(text);
    const isStyle = /\brel=["']stylesheet["']/.test(text);
    if (!isScript && !isPreload && !isStyle) continue;

    const ref = /\b(?:src|href)=["']([^"']+)["']/.exec(text);
    if (ref && !/^[a-z]+:\/\//i.test(ref[1])) paths.add(ref[1].replace(/^\/+/, ''));
  }

  return paths;
}

function overBudgetMessages(label, measurement, budget) {
  const messages = [];

  if (!budget) return messages;

  if (Number.isFinite(budget.rawBytes) && measurement.rawBytes > budget.rawBytes) {
    messages.push(
      `${label} raw size ${formatBytes(measurement.rawBytes)} exceeds budget ${formatBytes(
        budget.rawBytes,
      )} by ${formatBytes(measurement.rawBytes - budget.rawBytes)}`,
    );
  }

  if (Number.isFinite(budget.gzipBytes) && measurement.gzipBytes > budget.gzipBytes) {
    messages.push(
      `${label} gzip size ${formatBytes(measurement.gzipBytes)} exceeds budget ${formatBytes(
        budget.gzipBytes,
      )} by ${formatBytes(measurement.gzipBytes - budget.gzipBytes)}`,
    );
  }

  return messages;
}

function printAssetTable(title, assets, limit = 8) {
  console.log(`\n${title}`);

  assets.slice(0, limit).forEach((asset) => {
    const initialTag = asset.initial ? 'initial' : 'async';
    console.log(`  ${asset.relativePath} (${initialTag}) - ${formatSizePair(asset)}`);
  });
}

const budget = readJson(budgetPath);
const budgets = budget.budgets || {};
const warningBudgets = budget.warnings || {};
const distDir = path.resolve(projectRoot, budget.distDir || 'dist');
const initialAssetPatterns = budget.initialAssetPatterns || [];
const namedChunks = budget.chunks || [];

if (!fs.existsSync(distDir)) {
  console.error(`Build output not found at ${distDir}`);
  console.error('Run `yarn build` before running the performance regression spotter.');
  process.exit(1);
}

const htmlInitialPaths = indexHtmlInitialPaths(distDir);

const assets = walkFiles(distDir)
  .filter((filePath) => /\.(js|css)$/.test(filePath))
  .map((filePath) => {
    const contents = fs.readFileSync(filePath);
    const relativePath = path.relative(distDir, filePath).split(path.sep).join('/');
    const type = path.extname(filePath).slice(1);

    return {
      relativePath,
      type,
      rawBytes: contents.length,
      gzipBytes: zlib.gzipSync(contents, { level: 9 }).length,
      initial:
        htmlInitialPaths.has(relativePath) || matchesAnyPattern(relativePath, initialAssetPatterns),
    };
  })
  .sort((a, b) => b.rawBytes - a.rawBytes);

if (assets.length === 0) {
  console.error(`No JS or CSS assets found in ${distDir}`);
  process.exit(1);
}

const jsAssets = assets.filter((asset) => asset.type === 'js');
const cssAssets = assets.filter((asset) => asset.type === 'css');
const initialJsAssets = jsAssets.filter((asset) => asset.initial);
const initialCssAssets = cssAssets.filter((asset) => asset.initial);
// Lazy chunks that carry their own named ceiling ("chunks") are gated there, not by the generic
// route warning, so known-heavy chunks (amCharts, CodeMirror) do not print a permanent WARN.
const namedAssetPaths = new Set(
  namedChunks.flatMap((chunk) =>
    assets.filter((asset) => new RegExp(chunk.pattern).test(asset.relativePath)).map((asset) => asset.relativePath),
  ),
);
const routeJsAssets = jsAssets.filter((asset) => !asset.initial && !namedAssetPaths.has(asset.relativePath));
const routeCssAssets = cssAssets.filter((asset) => !asset.initial && !namedAssetPaths.has(asset.relativePath));
const totals = {
  js: totalAssets(jsAssets),
  css: totalAssets(cssAssets),
};
const failures = [];
const warnings = [];

failures.push(...overBudgetMessages('total JS', totals.js, budgets.totalJs));
failures.push(...overBudgetMessages('total CSS', totals.css, budgets.totalCss));

// Guard: a budget whose patterns/index.html parsing match nothing must not pass silently.
if (initialJsAssets.length === 0) failures.push('no initial JS asset found (index.html parse and initialAssetPatterns both matched nothing)');
if (initialCssAssets.length === 0) failures.push('no initial CSS asset found (index.html parse and initialAssetPatterns both matched nothing)');

const totalInitial = totalAssets([...initialJsAssets, ...initialCssAssets]);
failures.push(...overBudgetMessages('total initial (entry + eager imports + CSS)', totalInitial, budgets.totalInitial));

const chunkReport = namedChunks.map((chunk) => {
  const matched = assets.filter((asset) => new RegExp(chunk.pattern).test(asset.relativePath));
  if (matched.length === 0) {
    failures.push(`chunk "${chunk.name}" pattern ${chunk.pattern} matched no asset (layout drift?)`);
    return { chunk, matched };
  }
  matched.forEach((asset) => {
    failures.push(...overBudgetMessages(`chunk "${chunk.name}" (${asset.relativePath})`, asset, chunk));
  });
  return { chunk, matched };
});

initialJsAssets.forEach((asset) => {
  failures.push(
    ...overBudgetMessages(
      `initial JS asset ${asset.relativePath}`,
      asset,
      budgets.largestInitialJsChunk,
    ),
  );
});

initialCssAssets.forEach((asset) => {
  failures.push(
    ...overBudgetMessages(
      `initial CSS asset ${asset.relativePath}`,
      asset,
      budgets.largestInitialCssChunk,
    ),
  );
});

routeJsAssets.forEach((asset) => {
  warnings.push(...overBudgetMessages(`route JS asset ${asset.relativePath}`, asset, warningBudgets.routeJsChunk));
});

routeCssAssets.forEach((asset) => {
  warnings.push(
    ...overBudgetMessages(`route CSS asset ${asset.relativePath}`, asset, warningBudgets.routeCssChunk),
  );
});

console.log('Performance Regression Spotter');
console.log(`Dist: ${distDir}`);
console.log(`JS total:  ${formatSizePair(totals.js)}`);
console.log(`CSS total: ${formatSizePair(totals.css)}`);
console.log(`Initial assets: ${initialJsAssets.length + initialCssAssets.length}`);
console.log(`Total initial: ${formatSizePair(totalInitial)}`);

if (chunkReport.length > 0) {
  console.log('\nNamed chunks:');
  chunkReport.forEach(({ chunk, matched }) => {
    matched.forEach((asset) => {
      console.log(`  ${chunk.name}: ${asset.relativePath} - ${formatSizePair(asset)}`);
    });
  });
}

printAssetTable('Largest JS/CSS assets:', assets);

if (warnings.length > 0) {
  console.log('\nWarnings:');
  warnings.forEach((warning) => console.log(`  WARN ${warning}`));
}

if (failures.length > 0) {
  console.log('\nBudget failures:');
  failures.forEach((failure) => console.log(`  FAIL ${failure}`));
  process.exit(1);
}

console.log('\nAll performance budgets passed.');
