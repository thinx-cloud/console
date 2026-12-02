// The real src/utils/confirmDialog.js, evaluated for the unit tests that run a component's
// script (or utils/confirmLeave.js) with the import lines stripped. A bare-object vm has no
// $createElement, so the helper hands plain-text titles to the stand-in $bvModal.
const fs = require('fs');
const path = require('path');

let cached = null;
module.exports = function confirmDialogDep() {
  if (!cached) {
    const code = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'utils', 'confirmDialog.js'), 'utf8')
      .replace(/^import .*;?$/gm, '')
      .replace(/^export (const|function) (\w+)/gm, '$1 $2');
    cached = new Function(code + '\nreturn { confirmDialog };')();
  }
  return cached;
};
