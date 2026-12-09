<script>
import { h } from 'vue';
import { BTab } from 'bootstrap-vue-next';

// One tab of AppTabs (UI-03, C4). Always give it a stable explicit `id`: a conditional tab
// (v-if on the Admin tab) must not shift the ids of the others, and v-model:id binds by id.
//
// BTabs finds its tabs by scanning its slot for BTab vnodes, so a wrapper component in that slot
// is invisible to it (the first tab would never activate). AppTabs therefore rewrites every
// AppTab vnode it finds into a BTab vnode with `toBTabProps`; this component is the fallback
// that renders the same BTab when an AppTab sits somewhere AppTabs did not rewrite.
//
// Vue 2 spells the tab-button attributes `title-link-attributes`; bootstrap-vue-next spells
// them `title-link-attrs`. Both are accepted here. Everything else (title, active, disabled,
// lazy, data-cy for the pane, title-link-class, ...) passes straight through.
const VUE2_TITLE_LINK = new Set(['title-link-attributes', 'titleLinkAttributes']);
const DROPPED = new Set(['ref', 'ref_for', 'ref_key']);

export function toBTabProps(raw) {
  const out = {};
  Object.keys(raw || {}).forEach((key) => {
    if (DROPPED.has(key)) return;
    out[VUE2_TITLE_LINK.has(key) ? 'titleLinkAttrs' : key] = raw[key];
  });
  return out;
}

export default {
  name: 'AppTab',
  inheritAttrs: false,
  props: {
    id: { type: String, required: true },
  },
  render() {
    return h(BTab, toBTabProps({ ...this.$attrs, id: this.id }), this.$slots);
  },
};
</script>
