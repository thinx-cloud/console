/* Check deployed HTML, not .vue templates: Vue compiles @click/@submit to JS.
 *
 * Vue 3 copy of vue/tests/security/csp.cjs (SEC-01 groundwork). Differences from the Vue 2 gate:
 *   - paths are relative to vue/next (index.html, public/, dist/)
 *   - the nginx conf defaults to ../default.conf (vue/default.conf); override with CSP_CONF
 *     (resolved against the current directory). It reads a conf file, not the live gluster file.
 *   - the entry script must be type="module" and no script may carry `nomodule`
 *     (an ESM-only build has no legacy fallback, and a nomodule shim would be an inline-script risk)
 *
 * Usage: node tests/security/csp.cjs [--dist]     |     node tests/security/csp.cjs --selftest
 * Output names the failed assertion and the file, never source text.
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const root = path.resolve(__dirname, '../..');

function readConf() {
  const confPath = process.env.CSP_CONF
    ? path.resolve(process.cwd(), process.env.CSP_CONF)
    : path.resolve(root, '..', 'default.conf');
  assert(fs.existsSync(confPath), 'nginx conf not found (set CSP_CONF)');
  return fs.readFileSync(confPath, 'utf8');
}

function checkPolicy() {
  const config = readConf();
  const match = config.match(/add_header\s+"Content-Security-Policy"\s+"([^"]+)"\s+always/);
  assert(match, 'nginx must enforce CSP on all responses');
  const directives = Object.fromEntries(match[1].split(';').map(part => part.trim().split(/\s+/)).filter(parts => parts[0]).map(([key, ...values]) => [key, values]));
  assert(directives['script-src'], 'explicit script-src must override the permissive resource fallback');
  assert(directives['script-src'].includes("'self'"), 'local application bundles must be allowed');
  for (const name of ['script-src', 'script-src-elem']) {
    for (const value of directives[name] || []) {
      assert(!["'unsafe-inline'", "'unsafe-eval'", 'data:', 'blob:', '*', 'https:'].includes(value), name + ' must not allow ' + value);
    }
  }
  assert.deepStrictEqual(directives['script-src-attr'], ["'none'"], 'HTML event handlers must be blocked');
  assert(directives['style-src'], 'explicit style-src must preserve UI styles');
  assert(directives['style-src'].includes("'unsafe-inline'"), 'Vue and UI dependency inline styles must remain supported');
}

// requireModule: the file is an app entry document, so it must carry a type="module" script.
function checkHtml(file, requireModule) {
  const name = path.relative(root, file) || file;
  const html = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  let moduleScripts = 0;
  for (const script of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = script[1];
    if (/\btype\s*=\s*["']application\/(?:ld\+)?json["']/i.test(attrs)) continue;
    assert(/(?:^|\s)src\s*=\s*["'][^"']+["']/i.test(attrs), name + ': executable script must have an external src');
    assert(!script[2].trim(), name + ': external script must not contain an inline body');
    assert(!/(?:^|\s)nomodule(?=[\s=>]|$)/i.test(attrs), name + ': nomodule script is not allowed (ESM-only build)');
    if (/\btype\s*=\s*["']module["']/i.test(attrs)) moduleScripts += 1;
    else if (requireModule) assert.fail(name + ': entry script must be type="module"');
  }
  if (requireModule) assert(moduleScripts >= 1, name + ': entry document must load a type="module" script');
  for (const tag of html.matchAll(/<[a-z][^>]*>/gi)) {
    assert(!/\s+on[a-z]+\s*=/i.test(tag[0]), name + ': inline event handler');
    assert(!/\s+(?:href|src|action|formaction)\s*=\s*["']\s*javascript:/i.test(tag[0]), name + ': javascript URL');
  }
  console.log('PASS no inline JavaScript: ' + name);
}

function walk(dir, entryIndex) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file, entryIndex);
    else if (/\.html?$/i.test(entry.name)) checkHtml(file, file === entryIndex);
  }
}

function main() {
  checkPolicy();
  checkHtml(path.join(root, 'index.html'), true);
  if (fs.existsSync(path.join(root, 'public'))) walk(path.join(root, 'public'), null);
  if (process.argv.includes('--dist')) {
    const distIndex = path.join(root, 'dist/index.html');
    assert(fs.existsSync(distIndex), 'build dist before testing generated HTML');
    walk(path.join(root, 'dist'), distIndex);
  }
  console.log('PASS enforced script policy (inline styles retained)');
}

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'csp-selftest-'));
  let passed = 0;
  const failures = [];
  const attempt = (html, requireModule) => {
    const file = path.join(tmp, `${passed + failures.length}.html`);
    fs.writeFileSync(file, html);
    const quiet = console.log;
    console.log = () => {};
    try {
      checkHtml(file, requireModule);
      return false;
    } catch (e) {
      return true;
    } finally {
      console.log = quiet;
    }
  };
  const rejects = (label, html, requireModule) => {
    if (attempt(html, requireModule)) passed += 1; else failures.push(label);
  };
  const accepts = (label, html, requireModule) => {
    if (!attempt(html, requireModule)) passed += 1; else failures.push(label);
  };
  try {
    const ok = '<html><body><script type="module" crossorigin src="/assets/a.js"></script></body></html>';
    accepts('clean module entry', ok, true);
    rejects('inline script body', '<script type="module" src="/a.js">alert(1)</script>', true);
    rejects('script without src', '<script type="module">x()</script>', true);
    rejects('inline event handler', '<body onload="x()"><script type="module" src="/a.js"></script></body>', true);
    rejects('javascript: URL', '<a href="javascript:x()">x</a><script type="module" src="/a.js"></script>', true);
    rejects('nomodule attribute', '<script type="module" src="/a.js"></script><script nomodule src="/legacy.js"></script>', true);
    rejects('classic entry script', '<script src="/a.js"></script>', true);
    rejects('entry without any module script', '<p>nothing</p>', true);
    accepts('non-entry html needs no module script', '<p>nothing</p>', false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (failures.length) {
    failures.forEach(f => console.log('selftest FAIL: ' + f));
    return 1;
  }
  console.log('selftest: ' + passed + ' passed, 0 failed');
  return 0;
}

if (process.argv.includes('--selftest')) {
  process.exitCode = selftest();
} else {
  main();
}
