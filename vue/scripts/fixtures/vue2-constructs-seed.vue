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
    <child-box :title.sync="title" @click.native="noop" @dismissed="noop" slot="header" />
    <child-box slot-scope="props" />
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
