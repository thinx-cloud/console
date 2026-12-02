// The failing path of the fail-on-[Vue warn] gate, kept pure (no Cypress, no browser, no node-only
// APIs at load time) so the same module is required by cypress/support/vue-warn.js in the browser
// bundle AND exercised from node by `node cypress/support/vue-warn-assert.js --selftest`
// (chained into `yarn test:unit`). A gate that cannot fail proves nothing: the selftest proves
// assertNoVueWarnings throws on a non-empty list.

function assertNoVueWarnings(warnings, title) {
  if (warnings.length > 0) {
    throw new Error(
      `${warnings.length} [Vue warn] message(s) during "${title}":\n  ${warnings.join('\n  ')}`,
    );
  }
}

module.exports = { assertNoVueWarnings };

function selftest() {
  let passed = 0;
  const failures = [];
  const check = (name, condition) => {
    if (condition) passed += 1;
    else failures.push(name);
  };
  const throws = (fn) => {
    try {
      fn();
      return null;
    } catch (error) {
      return error;
    }
  };

  const seeded = throws(() => assertNoVueWarnings(['[Vue warn]: x'], 'seeded test'));
  check('throws on a non-empty warnings array', seeded instanceof Error);
  check('the error names the test title', Boolean(seeded) && seeded.message.includes('seeded test'));
  check('the error carries the warning text', Boolean(seeded) && seeded.message.includes('[Vue warn]: x'));
  check('does not throw on an empty array', throws(() => assertNoVueWarnings([], 'clean test')) === null);

  if (failures.length > 0) {
    failures.forEach((f) => console.log(`selftest FAIL: ${f}`));
    console.log(`selftest: ${passed} passed, ${failures.length} failed`);
    return 1;
  }
  console.log(`selftest: ${passed} passed, 0 failed`);
  return 0;
}

// Only under node, never inside the webpack bundle that Cypress builds for the support file.
if (
  typeof process !== 'undefined'
  && Array.isArray(process.argv)
  && process.argv.includes('--selftest')
  && typeof require !== 'undefined'
  && require.main === module
) {
  process.exitCode = selftest();
}
