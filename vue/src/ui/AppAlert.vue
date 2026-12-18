<template>
  <BAlert
    v-model="visible"
    :variant="variant"
    :dismissible="dismissible"
    @close="onClose"
  >
    <!-- default, title and close slots are forwarded with their scope. -->
    <template v-for="(_slot, name) in $slots" #[name]="scope">
      <slot :name="name" v-bind="scope || {}" />
    </template>
  </BAlert>
</template>

<script>
// Alert wrapper (UI-03, C3). bootstrap-vue-next has no `dismissed` event, and BAlert's
// visibility is a v-model (`modelValue`), not the Vue 2 `show` prop. The wrapper keeps the
// Vue 2 public API so pages port unchanged:
//  - `show` (boolean) controls visibility; a false -> true change re-shows the alert after a
//    dismissal (the parent resets its message to a truthy string);
//  - `dismissible` draws the close control, nothing is drawn without it;
//  - `variant` defaults to info, like b-alert;
//  - `dismissed` is emitted exactly once per click on the close control. It comes from BAlert's
//    cancelable `close` event, which fires for that click only (the show-prop and model-value
//    hide paths do not fire it), so a parent that clears `show` itself never loops;
//  - class, data-cy and every other attribute fall through to BAlert's root element.
// `emits` lists `dismissed` only: declaring `close` here would swallow a parent's own @close.
export default {
  name: 'AppAlert',
  props: {
    show: { type: Boolean, default: false },
    variant: { type: String, default: 'info' },
    dismissible: { type: Boolean, default: false },
  },
  emits: ['dismissed'],
  data() {
    return { visible: this.show };
  },
  watch: {
    show(value) {
      this.visible = value;
    },
  },
  methods: {
    onClose() {
      this.visible = false;
      this.$emit('dismissed');
    },
  },
};
</script>
