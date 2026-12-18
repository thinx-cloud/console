// Cypress config for the D-04 screenshot capture (scripts/run-screenshot-diff.sh, 07-07). It is the
// Vue 3 oracle config (cypress.config.js) plus a deterministic browser window.
//
// Headless Electron opens a 1280x720 window. The capture viewport is 1536x754, so with the default
// window the app under test overflows it and `cy.screenshot({ capture: 'viewport' })` returns a
// cropped, scrollbar-bearing 1280x720 frame. Here the Electron window is made larger than the
// viewport (the runner chrome takes some of it), and the device scale factor is forced to 1 so a
// Retina display and a CI machine produce the same pixel grid.
//
// Only the capture run uses this file (`--config-file cypress.screenshot.config.js`); the CI oracle
// job keeps cypress.config.js.
import base from './cypress.config.js';

export default {
  ...base,
  e2e: {
    ...base.e2e,
    setupNodeEvents(on, config) {
      const resolved = base.e2e.setupNodeEvents(on, config) || config;
      on('before:browser:launch', (browser, launchOptions) => {
        if (browser.name === 'electron') {
          launchOptions.preferences.width = 1800;
          launchOptions.preferences.height = 1200;
          launchOptions.preferences.resizable = true;
          launchOptions.args.push('--force-device-scale-factor=1');
        } else if (browser.family === 'chromium') {
          launchOptions.args.push('--window-size=1800,1200', '--force-device-scale-factor=1');
        }
        return launchOptions;
      });
      return resolved;
    },
  },
};
