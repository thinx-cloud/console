<template>
  <BModal
    ref="modal"
    :lazy="lazy"
    :unmount-lazy="unmountLazy"
    @hidden="onHidden"
  >
    <!-- Every slot the caller fills (default, title, footer, ok, cancel, ...) is forwarded with its scope. -->
    <template v-for="(_slot, name) in $slots" #[name]="scope">
      <slot :name="name" v-bind="scope || {}" />
    </template>
  </BModal>
</template>

<script>
// Declarative-modal wrapper (UI-01, D3-06). The 15 <b-modal> tags of the Phase 5 pages become
// <AppModal> so the Vue 3 / bootstrap-vue-next drift is absorbed here, not in the pages:
//  - lazy and unmount-lazy default to true (Vue 2 pages relied on bootstrap-vue's lazy body);
//  - `dismissed` is re-emitted after the hidden transition, so Vue 2 @hidden/@dismissed
//    handlers port;
//  - every other prop and listener falls through to BModal untouched: ok-only, ok-title,
//    ok-variant, size, title-class, body-class, v-model, and the @ok / @cancel events, whose
//    BvTriggerableEvent payload keeps preventDefault() (the Phase 5 create handlers use it to
//    keep the dialog open);
//  - show() / hide() are exposed on the component ref (this.$refs.modal.show()).
// To open or close by id from a page use showModal(id) / hideModal(id) in ./modal.js; the
// composable's own show(id) / hide(undefined, id) do nothing for a declarative modal.
export default {
  name: 'AppModal',
  props: {
    lazy: { type: Boolean, default: true },
    unmountLazy: { type: Boolean, default: true },
  },
  emits: ['dismissed'],
  methods: {
    onHidden(event) {
      this.$emit('dismissed', event);
    },
    show(...args) {
      return this.$refs.modal.show(...args);
    },
    hide(...args) {
      return this.$refs.modal.hide(...args);
    },
  },
};
</script>
