import Rollbar from 'rollbar';
import { createRollbarPlugin } from './rollbar-config.js';

// Hand-written Vue 3 Rollbar plugin (OBS-01): `app.use(rollbarPlugin, { accessToken, environment,
// codeVersion })`. The logic and the scrub contract live in rollbar-config.js so they are
// unit-tested without the package.
export default createRollbarPlugin(Rollbar);
