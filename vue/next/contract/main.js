// Contract harness (03-05): the shared fixture for the confirm / notify / app-modal /
// rollbar-redaction specs. DEV SERVER ONLY, loaded from /contract/index.html; the production
// build never sees it.
//
// It boots exactly like src/main.js (createBootstrap -> Rollbar plugin -> installUi -> router ->
// mount) around a tiny app, and exposes window.__harness so a spec can drive the primitives
// from outside a component the way a route guard or an Options-API handler would.
import { createApp, h, reactive } from 'vue';
import { createRouter, createWebHashHistory, RouterLink, RouterView } from 'vue-router';
import { BApp, createBootstrap } from 'bootstrap-vue-next';
import Rollbar from 'rollbar';
import '../src/styles/theme.scss';
import rollbarPlugin from '../src/plugins/rollbar.js';
import { buildRollbarConfig } from '../src/plugins/rollbar-config.js';
import { installUi } from '../src/ui/install.js';
import { confirm, confirmLeave } from '../src/ui/confirm.js';
import { notify, copied } from '../src/ui/notify.js';
import { showModal, hideModal } from '../src/ui/modal.js';
import AppModal from '../src/ui/AppModal.vue';

const params = new URLSearchParams(window.location.search);

// What the specs read back. A reactive object, so the page also renders it.
const state = reactive({
  confirmResults: [],
  notifyResults: [],
  okCount: 0,
  dismissedCount: 0,
  blockOk: false,
  boom: false,
});

const button = (hook, label, onClick) => h('button', { type: 'button', 'data-cy': hook, onClick }, label);

// A page with an unsaved-changes guard, as an Options-API component outside setup().
const FormPage = {
  name: 'FormPage',
  data() {
    return { dirty: true };
  },
  beforeRouteLeave() {
    return this.dirty ? confirmLeave() : true;
  },
  render() {
    return h('div', { 'data-cy': 'form-page' }, [
      h('h2', 'Form page'),
      h('button', { type: 'button', 'data-cy': 'toggle-dirty', onClick: () => { this.dirty = !this.dirty; } },
        this.dirty ? 'dirty' : 'clean'),
      h(RouterLink, { to: '/', 'data-cy': 'leave-link' }, () => 'Leave'),
    ]);
  },
};

// Throws on mount: the Vue errorHandler the Rollbar plugin installs must report it with vueInfo.
const Boom = {
  name: 'BoomComponent',
  mounted() {
    throw new Error('harness component error');
  },
  render() {
    return h('div', { 'data-cy': 'boom' }, 'boom');
  },
};

const record = (list, promise) => promise.then((value) => { list.push(value); return value; });

const Home = {
  name: 'HarnessHome',
  render() {
    return h('div', { 'data-cy': 'home' }, [
      h('h2', 'Primitives'),
      h('div', [
        button('confirm-open', 'confirm', () => record(state.confirmResults, confirm('Really delete?', { title: 'Delete', okVariant: 'danger', okTitle: 'Delete', cancelTitle: 'Cancel' }))),
        button('confirmleave-open', 'confirmLeave', () => record(state.confirmResults, confirmLeave())),
        h(RouterLink, { to: '/form', 'data-cy': 'goto-form' }, () => 'Form page'),
      ]),
      h('div', [
        button('notify-default', 'notify', () => notify('Default toast')),
        button('notify-error', 'error', () => notify('Error toast', { type: 'error' })),
        button('notify-info', 'info', () => notify('Info toast', { type: 'info' })),
        button('notify-warning', 'warning', () => notify('Warning toast', { type: 'warning' })),
        button('copied-open', 'copied', () => copied()),
      ]),
      h('div', [
        button('modal-show', 'showModal', () => showModal('decl-modal')),
        button('modal-hide', 'hideModal', () => hideModal('decl-modal')),
        button('eager-show', 'show eager', () => showModal('decl-eager')),
        button('ref-show', 'show via ref', () => this.$refs.refModal.show()),
        button('ref-hide', 'hide via ref', () => this.$refs.refModal.hide()),
        button('block-ok', 'block ok', () => { state.blockOk = !state.blockOk; }),
      ]),
      h('div', [
        h('input', { 'data-cy': 'typed-input', type: 'text', autocomplete: 'off' }),
        button('boom-open', 'throw on mount', () => { state.boom = true; }),
      ]),
      h('p', { 'data-cy': 'confirm-results' }, state.confirmResults.join(',')),
      h('p', { 'data-cy': 'ok-count' }, String(state.okCount)),
      h('p', { 'data-cy': 'dismissed-count' }, String(state.dismissedCount)),
      state.boom ? h(Boom) : null,
      // Lazy + unmount-lazy by default.
      h(AppModal, {
        id: 'decl-modal',
        title: 'Declarative',
        okTitle: 'Create',
        onOk: (event) => {
          state.okCount += 1;
          if (state.blockOk) event.preventDefault();
        },
        onDismissed: () => { state.dismissedCount += 1; },
      }, { default: () => h('p', { 'data-cy': 'decl-body' }, 'Declarative body') }),
      // Both defaults switched off: rendered (hidden) from the start. Only on ?eager=1, so the
      // confirm specs can assert that no .modal node is left over.
      params.has('eager')
        ? h(AppModal, { id: 'decl-eager', title: 'Eager', lazy: false, unmountLazy: false },
          { default: () => 'Eager body' })
        : null,
      h(AppModal, { id: 'ref-modal', ref: 'refModal', title: 'By ref' },
        { default: () => 'Ref body' }),
    ]);
  },
};

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: Home },
    { path: '/form', component: FormPage },
  ],
});

const Root = {
  name: 'HarnessRoot',
  render() {
    return h(BApp, null, () => h(RouterView));
  },
};

const app = createApp(Root);
app.use(createBootstrap());

// The Rollbar access token is a spec-supplied dummy (the spec builds it at runtime), never a
// literal in the repo. With no token the plugin disables itself, which is what the confirm, notify
// and app-modal specs want (nothing reaches Rollbar).
const accessToken = window.__HARNESS_ROLLBAR_TOKEN || '';
const rollbarOptions = { accessToken, environment: 'contract', codeVersion: 'harness' };

let rollbar = null;
if (params.has('control') && accessToken) {
  // The negative control: the same config with every scrub switch off. A spec that sees the 15
  // sentinels leak here knows the redaction assertions on the live plugin are not vacuous.
  rollbar = new Rollbar({
    ...buildRollbarConfig(rollbarOptions),
    scrubFields: [],
    scrubTelemetryInputs: false,
  });
} else {
  app.use(rollbarPlugin, rollbarOptions);
  rollbar = app.config.globalProperties.$rollbar;
}

installUi(app);
app.use(router);
app.mount('#app');

// Raise one error that carries every sentinel, through whichever Rollbar instance is live.
function reportSentinels(s) {
  rollbar.error('redaction probe', {
    token: s.token,
    jwt: s.jwt,
    api_key: s.api_key,
    apikey: s.apikey,
    authorization: s.authorization,
    owner_api_key: s.owner_api_key,
    refresh_token: s.refresh_token,
    session_key: s.session_key,
    nested: { token: s.nested_token, deep: { jwt: s.nested_deep_jwt, api_key: s.nested_deep_api_key } },
    Token: s.Token_upper,
    // Near-misses: not in the scrub list, so they must reach Rollbar untouched.
    access_token_x: s.near_access_token_x,
    token_x: s.near_token_x,
    x_token: s.near_x_token,
  });
}

window.__harness = {
  state,
  router,
  confirm,
  confirmLeave,
  notify,
  copied,
  showModal,
  hideModal,
  rollbar,
  reportSentinels,
  // A request whose URL carries a sentinel query: Rollbar's network telemetry sees it.
  fetchWithQuery: (path) => fetch(path).then((response) => response.status, () => 0),
};
