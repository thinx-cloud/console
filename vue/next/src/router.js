import { createRouter, createWebHashHistory } from 'vue-router';

// Hash history: nginx only ever sees GET / plus assets and the API paths.
// Placeholder routes; the catch-all is formally verified in Phase 3.
// A render function (not a template string) so no runtime compiler is needed under the CSP.
const Placeholder = { render: () => null };

const routes = [
  { path: '/', name: 'home', component: Placeholder },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: Placeholder },
];

export default createRouter({
  history: createWebHashHistory(),
  routes,
});
