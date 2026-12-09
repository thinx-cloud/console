// Contract harness (03-05): the shared fixture for the confirm / notify / app-modal /
// rollbar-redaction specs. DEV SERVER ONLY, loaded from /contract/index.html; the production
// build never sees it.
//
// It boots exactly like src/main.js (createBootstrap -> Rollbar plugin -> installUi -> router ->
// mount) around a tiny app, and exposes window.__harness so a spec can drive the primitives
// from outside a component the way a route guard or an Options-API handler would.
import { createApp, h, reactive, withCtx } from 'vue';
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
import AppAlert from '../src/ui/AppAlert.vue';
import AppTabs from '../src/ui/AppTabs.vue';
import AppTab from '../src/ui/AppTab.vue';
import AppCheckbox from '../src/ui/AppCheckbox.vue';
import AppCheckboxGroup from '../src/ui/AppCheckboxGroup.vue';

const params = new URLSearchParams(window.location.search);

// What the specs read back. A reactive object, so the page also renders it.
const state = reactive({
  confirmResults: [],
  notifyResults: [],
  okCount: 0,
  dismissedCount: 0,
  blockOk: false,
  boom: false,
  // wrappers page (03-06)
  alertShow: true,
  alertDismissed: 0,
  vifOn: true,
  vifDismissed: 0,
  adminTab: true,
  tabIndex: 0,
  tabId: 't-one',
  checked: false,
  mode: 'off',
  selected: [],
  group: [],
  changes: [],
  nativeChanges: 0,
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
        h(RouterLink, { to: '/wrappers', 'data-cy': 'goto-wrappers' }, () => 'Wrappers'),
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

// What a handler received, in a form the spec can read back (an Event must be recognisable).
const describeValue = (value) => ({
  kind: value instanceof Event ? 'Event' : Array.isArray(value) ? 'array' : typeof value,
  value: value instanceof Event ? null : value,
});
const recordChange = (name) => (value) => {
  state.changes.push({ name, ...describeValue(value) });
};

// Constant objects, as the Vue compiler hoists them out of a template: a fresh object per render would be
// a new BTab prop value every time and loop BTabs.
const TAB_LINK = {
  one: { 'data-cy': 'tab-one' },
  admin: { 'data-cy': 'tab-admin' },
  three: { 'data-cy': 'tab-three' },
};

// AppAlert, AppTabs/AppTab and AppCheckbox/AppCheckboxGroup, mounted the way a Vue 2 page uses
// them: :show / v-if alerts, v-model:index + v-model:id tabs with a conditional tab,
// v-model checkboxes and groups with @change handlers (03-06, UI-03).
const WrappersPage = {
  name: 'WrappersPage',
  render() {
    return h('div', { 'data-cy': 'wrappers' }, [
      h('h2', 'Wrappers'),

      h('section', [
        button('alert-show', 'show alert', () => { state.alertShow = true; }),
        button('alert-hide', 'hide alert', () => { state.alertShow = false; }),
        button('vif-toggle', 'toggle v-if alert', () => { state.vifOn = !state.vifOn; }),
        h(AppAlert, {
          show: state.alertShow,
          variant: 'danger',
          dismissible: true,
          class: 'alert-sm',
          'data-cy': 'alert-a',
          // The parent clears its own state, as the Vue 2 pages do.
          onDismissed: () => { state.alertDismissed += 1; state.alertShow = false; },
        }, { default: () => 'Alert A message' }),
        h(AppAlert, { show: true, variant: 'success', 'data-cy': 'alert-static' },
          { default: () => 'Not dismissible' }),
        state.vifOn
          ? h(AppAlert, {
            show: true,
            variant: 'warning',
            dismissible: true,
            'data-cy': 'alert-vif',
            onDismissed: () => { state.vifDismissed += 1; state.vifOn = false; },
          }, { default: () => 'v-if alert' })
          : null,
        h('p', { 'data-cy': 'alert-dismissed-count' }, String(state.alertDismissed)),
        h('p', { 'data-cy': 'vif-dismissed-count' }, String(state.vifDismissed)),
      ]),

      h('section', [
        button('admin-toggle', 'toggle admin tab', () => { state.adminTab = !state.adminTab; }),
        button('set-index-2', 'index 2', () => { state.tabIndex = 2; }),
        button('set-id-three', 'id t-three', () => { state.tabId = 't-three'; }),
        h(AppTabs, {
          index: state.tabIndex,
          'onUpdate:index': (value) => { state.tabIndex = value; },
          id: state.tabId,
          'onUpdate:id': (value) => { state.tabId = value; },
          contentClass: 'mt-3',
          'data-cy': 'tabs',
        }, {
          // withCtx: what the compiler wraps every template slot in (BTabs calls it from a watcher too)
          default: withCtx(() => [
            h(AppTab, { id: 't-one', title: 'One', titleLinkAttributes: TAB_LINK.one, 'data-cy': 'pane-one', active: '' },
              { default: () => 'Pane one' }),
            state.adminTab
              ? h(AppTab, { id: 't-admin', title: 'Admin', titleLinkAttributes: TAB_LINK.admin, 'data-cy': 'pane-admin' },
                { default: () => 'Pane admin' })
              : null,
            h(AppTab, { id: 't-three', title: 'Three', 'title-link-attributes': TAB_LINK.three, 'data-cy': 'pane-three' },
              { default: () => 'Pane three' }),
          ]),
        }),
        h('p', { 'data-cy': 'tab-index' }, String(state.tabIndex)),
        h('p', { 'data-cy': 'tab-id' }, String(state.tabId)),
      ]),

      h('section', [
        h(AppCheckbox, {
          modelValue: state.checked,
          'onUpdate:modelValue': (value) => { state.checked = value; },
          onChange: recordChange('single'),
          onNativeChange: () => { state.nativeChanges += 1; },
          'data-cy': 'cb-single',
          'aria-label': 'Single',
        }, { default: () => 'Single' }),
        h(AppCheckbox, { disabled: true, onChange: recordChange('disabled'), 'data-cy': 'cb-disabled', 'aria-label': 'Disabled' }),
        h(AppCheckbox, {
          modelValue: state.mode,
          'onUpdate:modelValue': (value) => { state.mode = value; },
          value: 'on',
          uncheckedValue: 'off',
          onChange: recordChange('mode'),
          'data-cy': 'cb-mode',
          'aria-label': 'Mode',
        }),
        // No v-model at all (a Vue 2 page that only listens to @change): it must still toggle.
        h(AppCheckbox, { onChange: recordChange('free'), 'data-cy': 'cb-free', 'aria-label': 'Free' }),
        ['a', 'b'].map((value) => h(AppCheckbox, {
          key: value,
          modelValue: state.selected,
          'onUpdate:modelValue': (next) => { state.selected = next; },
          value,
          onChange: recordChange('array-' + value),
          'data-cy': 'cb-array-' + value,
          'aria-label': 'Select ' + value,
        })),
        h(AppCheckboxGroup, {
          modelValue: state.group,
          'onUpdate:modelValue': (next) => { state.group = next; },
          options: ['x', 'y', 'z'],
          switches: true,
          onChange: recordChange('group'),
          'data-cy': 'cb-group',
        }),
        h('p', { 'data-cy': 'cb-checked' }, JSON.stringify(state.checked)),
        h('p', { 'data-cy': 'cb-mode-value' }, String(state.mode)),
        h('p', { 'data-cy': 'cb-selected' }, JSON.stringify(state.selected)),
        h('p', { 'data-cy': 'cb-group-value' }, JSON.stringify(state.group)),
        h('p', { 'data-cy': 'cb-changes' }, JSON.stringify(state.changes)),
        h('p', { 'data-cy': 'cb-native-count' }, String(state.nativeChanges)),
      ]),
    ]);
  },
};

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: Home },
    { path: '/form', component: FormPage },
    { path: '/wrappers', component: WrappersPage },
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
