'use strict';
// Build-time derivation of the three values the console shows in its footer and
// reports to Rollbar: the 7-hex build hash, the raw environment label and the
// UTC build year. A one-to-one port of the logic at the top of the frozen
// vue/vue.config.js (hash precedence, env mapping, build year), written as a
// pure function so it can be unit-tested without a build.
//
// CommonJS (.cjs) because the package is an ES module and the unit tests
// (plain Node) and vite.config.js both load it.

const { execSync } = require('child_process');

function gitShort() {
  return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
}

// Returns only the derived values; never mutates `env`.
//   hash : VUE_APP_BUILD_HASH -> CIRCLE_SHA1 -> git short hash, cut to 7;
//          'dev' when there is no git (the Docker build context has no .git)
//   year : preset VUE_APP_BUILD_YEAR, else the UTC year of the build clock
//   env  : preset VUE_APP_ENVIRONMENT, else the exact string 'production' maps
//          to 'production' and everything else to 'development'
function deriveBuildEnv(env, opts) {
  const o = opts || {};
  const git = o.gitShortHash || gitShort;
  const now = o.now || (() => new Date());
  const out = {};

  try {
    out.VUE_APP_BUILD_HASH = (env.VUE_APP_BUILD_HASH || env.CIRCLE_SHA1 || git()).slice(0, 7);
  } catch (e) {
    out.VUE_APP_BUILD_HASH = 'dev';
  }

  out.VUE_APP_BUILD_YEAR = env.VUE_APP_BUILD_YEAR || String(now().getUTCFullYear());

  out.VUE_APP_ENVIRONMENT = env.VUE_APP_ENVIRONMENT
    || (env.ENVIRONMENT === 'production' ? 'production' : 'development');

  return out;
}

module.exports = { deriveBuildEnv };
