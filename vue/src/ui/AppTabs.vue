<script>
import { Comment, Fragment, h, withCtx } from 'vue';
import { BTabs, BTab } from 'bootstrap-vue-next';
import { toBTabProps } from './AppTab.vue';

// Tabs wrapper (UI-03, C4). bootstrap-vue-next splits the Vue 2 `v-model` of b-tabs in two:
// plain v-model is the active tab ID (a string) and `v-model:index` is the NUMERIC index. A page
// that binds plain v-model to a number breaks silently, so the wrapper never exposes plain
// v-model: bind `v-model:index` (number, Vue 2 History parity) or `v-model:id` (string, the
// HIST-01 "bound by id, not index" rule), or both. Both stay in sync inside BTabs.
//
// Neither prop is required: the wrapper keeps its own copy of both, so tabs switch with no
// v-model at all and with only one of them. The tabs element's own `id` is therefore not
// available (`id` is the active tab id here).
//
// Every AppTab child is rewritten to a BTab vnode (see AppTab.vue for why); v-if / v-for
// fragments in the slot are flattened first, and a falsy v-if comment is dropped.
function flatten(nodes, out) {
  (Array.isArray(nodes) ? nodes : [nodes]).forEach((node) => {
    if (Array.isArray(node)) flatten(node, out);
    else if (node && node.type === Fragment) flatten(node.children || [], out);
    else if (node && node.type !== Comment) out.push(node);
  });
  return out;
}

function toBTab(node) {
  if (!node || !node.type || node.type.name !== 'AppTab') return node;
  const props = toBTabProps(node.props);
  if (props.id === undefined || props.id === '') {
    console.warn('[AppTabs] <AppTab> needs an explicit, stable id (title: ' + String(props.title) + ')');
  }
  const children = node.children;
  let slots;
  if (children && typeof children === 'object' && !Array.isArray(children)) slots = children;
  else if (children !== null && children !== undefined) slots = { default: () => children };
  return h(BTab, props, slots);
}

export default {
  name: 'AppTabs',
  props: {
    index: { type: Number, default: undefined },
    id: { type: String, default: undefined },
  },
  emits: ['update:index', 'update:id'],
  data() {
    return {
      localIndex: this.index === undefined ? -1 : this.index,
      localId: this.id,
    };
  },
  watch: {
    index(value) {
      this.localIndex = value === undefined ? -1 : value;
    },
    id(value) {
      this.localId = value;
    },
  },
  methods: {
    onIndex(value) {
      this.localIndex = value;
      this.$emit('update:index', value);
    },
    onId(value) {
      this.localId = value;
      this.$emit('update:id', value);
    },
  },
  render() {
    const slots = this.$slots;
    // withCtx marks each forwarded slot as render-owned: BTabs calls its default slot from a watcher
    // as well as from render, and a bare function would raise a "invoked outside of the render
    // function" warning on every such call.
    const forwarded = {};
    Object.keys(slots).forEach((name) => {
      if (name !== 'default') forwarded[name] = withCtx((scope) => slots[name](scope));
    });
    forwarded.default = withCtx(() => flatten(slots.default ? slots.default() : [], []).map(toBTab));
    return h(BTabs, {
      index: this.localIndex,
      'onUpdate:index': this.onIndex,
      modelValue: this.localId,
      'onUpdate:modelValue': this.onId,
    }, forwarded);
  },
};
</script>
