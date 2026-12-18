// Static server for the BUILT Vue 3 dist that applies the EXACT production Content-Security-Policy
// as a real response header (SEC-01, D-02). Used by scripts/run-csp-smoke.sh; Node http only, no
// dependency.
//
// The policy is not copied here: it is read from the nginx conf the console image ships
// (vue/default.conf, `add_header "Content-Security-Policy" "<policy>" always;`) with the same parse
// tests/security/csp.cjs uses, so the smoke can never drift from what nginx sends. The conf's
// script-src omits 'unsafe-eval' and sets script-src-attr 'none'. The one build placeholder in the
// conf, __NGINX_HOST__, is replaced by http://127.0.0.1 (as the frozen Vue 2 harness does); the
// policy's 'self' covers the loopback port this server listens on.
//
// usage: node scripts/serve-dist-csp.mjs [--dist <dir>] [--port <n>]
//   CSP_CONF  nginx conf override, resolved against cwd (same convention as tests/security/csp.cjs)
//   CSP_SMOKE_PORT / --port  listen port (default 4173)
// Binds 127.0.0.1 only and never prints the environment. Ctrl-C / SIGTERM stops it.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NEXT_ROOT = path.resolve(HERE, '..');
const HOST = '127.0.0.1';

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

const distDir = path.resolve(argValue('--dist') || path.join(NEXT_ROOT, 'dist'));
const port = Number(argValue('--port') || process.env.CSP_SMOKE_PORT || 4173);
const confPath = process.env.CSP_CONF
  ? path.resolve(process.cwd(), process.env.CSP_CONF)
  : path.resolve(NEXT_ROOT, '..', 'default.conf');

function readPolicy(conf) {
  const match = fs.readFileSync(conf, 'utf8').match(/add_header\s+"Content-Security-Policy"\s+"([^"]+)"/);
  if (!match) throw new Error('no Content-Security-Policy add_header found in ' + conf);
  const policy = match[1].replaceAll('__NGINX_HOST__', 'http://127.0.0.1');
  // Fail closed on any placeholder this script does not know how to substitute.
  if (/__[A-Z0-9_]+__/.test(policy)) throw new Error('unsubstituted placeholder left in the CSP');
  // The whole point of the smoke: the served policy must be the strict one.
  if (/'unsafe-eval'/.test(policy)) throw new Error("the policy under test contains 'unsafe-eval'");
  return policy;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
};

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  process.stderr.write('serve-dist-csp: ' + distDir + '/index.html missing, build first\n');
  process.exit(1);
}
const policy = readPolicy(confPath);

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  let file = path.resolve(distDir, '.' + (pathname === '/' ? '/index.html' : pathname));
  const inside = file === distDir || file.startsWith(distDir + path.sep);
  const exists = inside && fs.existsSync(file) && fs.statSync(file).isFile();
  if (!exists) {
    // Hash-router SPA fallback: extensionless unknown paths get index.html; a missing asset is a
    // real 404 so a broken chunk URL is loud instead of answering HTML.
    if (inside && path.extname(pathname) === '') file = path.join(distDir, 'index.html');
    else {
      res.writeHead(404).end();
      return;
    }
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    'Content-Security-Policy': policy,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(file).pipe(res);
});

server.listen(port, HOST, () => {
  process.stdout.write('serve-dist-csp: http://' + HOST + ':' + port + ' (dist ' + path.relative(process.cwd(), distDir) + ', CSP from ' + path.basename(confPath) + ')\n');
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
