<!--
  Seed fixture for scripts/check-vue2-constructs.cjs --selftest.
  One deliberate instance of every banned Vue 2 construct, so the gate has something to fail on.
  It lives outside src/ on purpose: lint, build and the construct gate's own report run never see it.
  Do not "fix" it: the selftest asserts the exact per-pattern counts below.
-->
<template>
  <div>
    <p>{{ message | capitalize }}</p>
    <p>{{ left || right }}</p>
    <child-box :title.sync="title" @click.native="noop" slot="header" />
    <child-box slot-scope="props" />
    <!-- dismissed-event: one on the library tag, one on a tag spanning lines (the bug is the library tag) -->
    <b-alert show dismissible @dismissed="noop">seeded</b-alert>
    <b-modal
      id="seed-modal"
      @dismissed="noop"
    >seeded</b-modal>
    <!-- the Vue 3 wrapper emits dismissed: this must NOT count -->
    <app-alert show dismissible @dismissed="noop">wrapper</app-alert>
    <!-- this commented-out line must NOT count: this.$listeners, Vue.set(a, b, c) -->
  </div>
</template>

<script>
export default {
  filters: { capitalize(v) { return v; } },
  data() { return { message: '', left: '', right: '', title: '' }; },
  beforeDestroy() {
    this.$off('seeded');
  },
  methods: {
    noop() {
      // line comment: this.$once('x') must NOT count
      const listeners = this.$listeners;
      const slots = this.$scopedSlots;
      Vue.set(this.state, 'a', 1);
      this.$delete(this.state, 'a');
      this.$on('seeded', this.noop);
      this.$once('seeded', this.noop);
      // the app's own API method: anchored patterns must NOT flag these
      this.$api.$delete('/x');
      this.$api.$set('/x');
      return [listeners, slots];
    },
  },
};
</script>
