#!/usr/bin/env node
'use strict';

/*
 * Bundle symbol checker: counts occurrences of substrings across the JavaScript
 * files of a built dist directory (--dir) or a served origin (--url).
 *
 * Usage:
 *   node scripts/check-bundle-symbols.cjs --dir <path> [--present a,b] [--absent a,b] [--report a,b]
 *   node scripts/check-bundle-symbols.cjs --url <origin> [--present a,b] [--absent a,b] [--report a,b]
 *                                         [--timeout 40m] [--interval 30s]
 *   node scripts/check-bundle-symbols.cjs --selftest
 *
 * Exit codes: 0 all assertions hold, 1 an assertion failed, 2 usage or fetch error.
 * Output: one `symbol=count` line per symbol and a one-line verdict. Never bundle
 * content, never response headers.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');

// ---------------------------------------------------------------------------
// core
// ---------------------------------------------------------------------------

async function run() {
  throw new Error('not implemented');
}

// ---------------------------------------------------------------------------
// selftest
// ---------------------------------------------------------------------------

const FIXTURE_INDEX = [
  '<!doctype html><html><head>',
  '<link href="/c.js" rel="preload" as="script">',
  '<link href="/style.css" rel="stylesheet">',
  '<script src="https://cdn.invalid.example/x.js"></script>',
  '</head><body>',
  '<script src="/a.js?v=1"></script>',
  "<script src='/sub/b.js'></script>",
  '</body></html>',
].join('\n');

async function selftest() {
  let passed = 0;
  const failures = [];
  const check = (name, condition, detail) => {
    if (condition) {
      passed += 1;
    } else {
      failures.push(detail ? `${name} (${detail})` : name);
    }
  };

  const requests = [];
  let seeded = false;
  const server = http.createServer((req, res) => {
    requests.push({ url: req.url, headers: req.headers });
    const send = (type, body) => {
      res.writeHead(200, { 'Content-Type': type });
      res.end(body);
    };
    if (req.url === '/' || req.url.startsWith('/index.html')) return send('text/html', FIXTURE_INDEX);
    if (req.url.startsWith('/a.js')) {
      return send('application/javascript', `var x="alphaSymbol";${seeded ? 'var s="seededSymbol";' : ''}`);
    }
    if (req.url.startsWith('/sub/b.js')) return send('application/javascript', 'var y="alphaSymbol";');
    if (req.url.startsWith('/c.js')) return send('application/javascript', 'var z="gammaSymbol gammaSymbol";');
    res.writeHead(404);
    return res.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;

  const exec = async (argv) => {
    const lines = [];
    const code = await run(argv, (line) => lines.push(String(line)));
    return { code, lines };
  };
  const shapeOk = (lines) => lines.every((l) => /^[^\s=]+=\d+$/.test(l) || /^(OK|FAIL|REPORT|error|usage error)/.test(l));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-symbols-selftest-'));
  try {
    // url mode: present symbol, counts across all scripts, shape of the output
    let r = await exec(['--url', origin, '--present', 'alphaSymbol,gammaSymbol']);
    check('url --present passes', r.code === 0, `code=${r.code}`);
    check('url counts alphaSymbol across scripts', r.lines.includes('alphaSymbol=2'), r.lines.join('|'));
    check('url counts repeated occurrences in one script', r.lines.includes('gammaSymbol=2'), r.lines.join('|'));
    check('url output carries only symbol=count lines and a verdict', shapeOk(r.lines), r.lines.join('|'));

    // url mode: absent symbol passes
    r = await exec(['--url', origin, '--absent', 'neverThere']);
    check('url --absent passes when the symbol is missing', r.code === 0, `code=${r.code}`);
    check('url reports a zero count', r.lines.includes('neverThere=0'), r.lines.join('|'));

    // the gate can fail: a seeded symbol makes --absent exit 1
    seeded = true;
    r = await exec(['--url', origin, '--absent', 'seededSymbol']);
    check('url --absent fails when the symbol is seeded', r.code === 1, `code=${r.code}`);
    r = await exec(['--url', origin, '--present', 'neverThere']);
    check('url --present fails when the symbol is missing', r.code === 1, `code=${r.code}`);

    // report mode never fails on counts
    r = await exec(['--url', origin, '--report', 'seededSymbol,neverThere']);
    check('url --report exits 0', r.code === 0, `code=${r.code}`);
    check('url --report prints counts', r.lines.includes('seededSymbol=1') && r.lines.includes('neverThere=0'), r.lines.join('|'));

    // polling: the seeded symbol disappears after a moment, the assertion then holds
    setTimeout(() => {
      seeded = false;
    }, 400);
    const before = requests.length;
    r = await exec(['--url', origin, '--absent', 'seededSymbol', '--timeout', '10s', '--interval', '100ms']);
    check('url polling converges to exit 0', r.code === 0, `code=${r.code}`);
    check('url polling fetched more than once', requests.length - before > 4, `requests=${requests.length - before}`);

    // request hygiene and origin discipline
    check('index requested with a no-cache header', requests.every((q) => /no-cache/.test(String(q.headers['cache-control'] || ''))));
    check('no cookies are sent', requests.every((q) => q.headers.cookie === undefined));
    check('cross-origin scripts are not fetched', requests.every((q) => q.url !== '/x.js'));
    check('non-script links are not fetched', requests.every((q) => !q.url.endsWith('.css')));

    // unreachable origin exits 2
    const dead = http.createServer();
    await new Promise((resolve) => dead.listen(0, '127.0.0.1', resolve));
    const deadPort = dead.address().port;
    await new Promise((resolve) => dead.close(resolve));
    r = await exec(['--url', `http://127.0.0.1:${deadPort}`, '--absent', 'x']);
    check('unreachable origin exits 2', r.code === 2, `code=${r.code}`);

    // usage errors exit 2
    r = await exec(['--absent', 'x']);
    check('missing mode exits 2', r.code === 2, `code=${r.code}`);
    r = await exec(['--url', 'http://example.com', '--absent', 'x']);
    check('plain http to a non-loopback host exits 2', r.code === 2, `code=${r.code}`);
    r = await exec(['--url', origin]);
    check('no symbols exits 2', r.code === 2, `code=${r.code}`);

    // dir mode: same verdicts as url mode
    fs.mkdirSync(path.join(tmp, 'js'));
    fs.writeFileSync(path.join(tmp, 'js', 'app.js'), 'var a="alphaSymbol";var b="alphaSymbol";');
    fs.writeFileSync(path.join(tmp, 'js', 'app.js.map'), 'seededSymbol');
    fs.writeFileSync(path.join(tmp, 'index.html'), 'seededSymbol');
    r = await exec(['--dir', tmp, '--present', 'alphaSymbol']);
    check('dir --present passes', r.code === 0 && r.lines.includes('alphaSymbol=2'), r.lines.join('|'));
    r = await exec(['--dir', tmp, '--absent', 'seededSymbol']);
    check('dir ignores non-js files', r.code === 0 && r.lines.includes('seededSymbol=0'), r.lines.join('|'));
    fs.writeFileSync(path.join(tmp, 'js', 'seed.js'), 'var s="seededSymbol";');
    r = await exec(['--dir', tmp, '--absent', 'seededSymbol']);
    check('dir --absent fails when the symbol is seeded', r.code === 1, `code=${r.code}`);
    const empty = fs.mkdtempSync(path.join(tmp, 'empty-'));
    r = await exec(['--dir', empty, '--absent', 'seededSymbol']);
    check('dir with no scripts exits 2 instead of passing vacuously', r.code === 2, `code=${r.code}`);
  } finally {
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  if (failures.length > 0) {
    failures.forEach((f) => console.log(`selftest FAIL: ${f}`));
    console.log(`selftest: ${passed} passed, ${failures.length} failed`);
    return 1;
  }
  console.log(`selftest: ${passed} passed, 0 failed`);
  return 0;
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

if (process.argv.includes('--selftest')) {
  selftest().then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.log(`selftest error: ${error.message}`);
      process.exitCode = 1;
    },
  );
} else {
  run(process.argv.slice(2), (line) => console.log(line)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.log(`error: ${error.message}`);
      process.exitCode = 2;
    },
  );
}
