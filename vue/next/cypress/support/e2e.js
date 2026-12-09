// Vue 3 oracle support file.
//
// Importing the frozen shared support pulls in cy.stubThinxApi, cy.visitApp,
// cy.confirmOk/confirmCancel and the fail-on-[Vue warn] hook (vue-warn.js), so every spec
// run through this wrapper fails on a Vue warning. The frozen files are never edited.
import '../../../cypress/support/e2e';
import { register as registerCypressGrep } from '@cypress/grep';

registerCypressGrep();
