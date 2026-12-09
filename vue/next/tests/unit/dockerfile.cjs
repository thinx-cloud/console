'use strict';
// Static Dockerfile-shape gate for vue/Dockerfile and vue/.dockerignore (TOOL-05).
//
// Fails on the first violation of:
//   - named stages env, build-vue2, build-vue3 exist
//   - NODE_ENV=production occurs exactly once, on the same line as `yarn build`, inside build-vue3
//   - NODE_ENV=development occurs exactly once, inside the env stage (never ENV NODE_ENV=production)
//   - --openssl-legacy-provider occurs only inside build-vue2
//   - COPY --from=build-vue2 and COPY --from=build-vue3 ... /usr/share/nginx/html-next exist
//   - vue/.dockerignore contains **/node_modules (and **/dist)
//
// Blank and comment lines are stripped before counting. Node built-ins only.
// Exit 0 on a full pass, 1 on the first failure.

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const VUE_DIR = path.resolve(__dirname, '..', '..', '..');
const dockerfile = fs.readFileSync(path.join(VUE_DIR, 'Dockerfile'), 'utf8');
const dockerignore = fs.readFileSync(path.join(VUE_DIR, '.dockerignore'), 'utf8');

// Strip blank and comment lines; fold `\` continuations so one instruction is one logical line.
function logicalLines(text) {
  const out = [];
  let acc = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (acc === '' && (line === '' || line.startsWith('#'))) continue;
    if (line.endsWith('\\')) { acc += line.slice(0, -1) + ' '; continue; }
    out.push(acc + line);
    acc = '';
  }
  if (acc) out.push(acc);
  return out;
}

// Split into { name: [logical lines] } by `FROM ... AS name` (unnamed stages are keyed stage-<n>).
function stages(lines) {
  const map = {};
  let current = null;
  let n = 0;
  for (const l of lines) {
    const m = /^FROM\s+\S+(?:\s+AS\s+(\S+))?\s*$/i.exec(l);
    if (m) { current = m[1] || `stage-${n}`; n += 1; map[current] = [l]; continue; }
    if (current) map[current].push(l);
  }
  return map;
}

const lines = logicalLines(dockerfile);
const st = stages(lines);

for (const name of ['env', 'build-vue2', 'build-vue3']) {
  assert.ok(st[name], `stage "${name}" must exist (expected: env, build-vue2, build-vue3 all present)`);
}

const count = (arr, re) => arr.filter((l) => re.test(l)).length;

// NODE_ENV=production: exactly once in the whole file, on the build-vue3 `yarn build` line.
const prodAll = count(lines, /NODE_ENV=production/);
assert.strictEqual(prodAll, 1, `NODE_ENV=production must occur exactly once in the Dockerfile (expected 1, got ${prodAll})`);
const prodV3 = st['build-vue3'].filter((l) => /NODE_ENV=production/.test(l));
assert.strictEqual(prodV3.length, 1, `NODE_ENV=production must occur exactly once inside build-vue3 (expected 1, got ${prodV3.length})`);
assert.ok(/\byarn build\b/.test(prodV3[0]) && !/^ENV\s/i.test(prodV3[0]),
  'NODE_ENV=production must be on the same RUN line as `yarn build`, never an ENV instruction');

// NODE_ENV=development: exactly once, in the shared env stage.
const devAll = count(lines, /NODE_ENV=development/);
assert.strictEqual(devAll, 1, `NODE_ENV=development must occur exactly once in the Dockerfile (expected 1, got ${devAll})`);
const devEnv = count(st.env, /^ENV\s+NODE_ENV=development\s*$/);
assert.strictEqual(devEnv, 1, `ENV NODE_ENV=development must occur exactly once inside the env stage (expected 1, got ${devEnv})`);

// --openssl-legacy-provider only in build-vue2.
for (const name of Object.keys(st)) {
  const n = count(st[name], /--openssl-legacy-provider/);
  const expected = name === 'build-vue2' ? 1 : 0;
  assert.strictEqual(n, expected, `--openssl-legacy-provider in stage "${name}" (expected ${expected}, got ${n})`);
}

// Runtime COPY --from wiring.
assert.ok(lines.some((l) => /^COPY\s+--from=build-vue2\s+\/home\/node\/build\/dist\s+\.\s*$/.test(l)),
  'COPY --from=build-vue2 /home/node/build/dist . must exist (Vue 2 root /usr/share/nginx/html)');
assert.ok(lines.some((l) => /^COPY\s+--from=build-vue3\s+\S+\s+\/usr\/share\/nginx\/html-next\s*$/.test(l)),
  'COPY --from=build-vue3 ... /usr/share/nginx/html-next must exist (Vue 3 root)');
assert.strictEqual(count(lines, /^COPY\s+--from=0\b/), 0, 'no COPY --from=0 (stage index) may remain; use named stages');

// In-image nginx -t must run before USER nginx.
const iNginxT = lines.findIndex((l) => /^RUN\s+nginx -t\b/.test(l));
const iUser = lines.findIndex((l) => /^USER\s+nginx\s*$/.test(l));
assert.ok(iNginxT >= 0 && iUser > iNginxT, 'RUN nginx -t must exist and precede USER nginx');

// .dockerignore.
const ignores = dockerignore.split('\n').map((l) => l.trim()).filter(Boolean);
assert.ok(ignores.includes('**/node_modules'), '.dockerignore must contain **/node_modules (Pitfall 4)');
assert.ok(ignores.includes('**/dist'), '.dockerignore must contain **/dist');
assert.ok(!ignores.includes('node_modules/'), '.dockerignore must not keep the root-only node_modules/ token');

console.log('dockerfile OK: stages env/build-vue2/build-vue3, NODE_ENV=production x1 (build-vue3 yarn build), '
  + 'NODE_ENV=development x1 (env), --openssl-legacy-provider only in build-vue2, .dockerignore **/node_modules');
