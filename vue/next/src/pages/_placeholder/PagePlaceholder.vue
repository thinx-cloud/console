<template>
  <div class="page-placeholder">
    <h1 class="page-title">{{ title }}</h1>
  </div>
</template>

<script>
// Stand-in for every route component until the real pages land (Phases 3-7). It makes no API
// call and renders the route name as the page title, so /app/dashboard shows "Dashboard".
export default {
  name: 'PagePlaceholder',
  computed: {
    title() {
      return String(this.$route.name || '');
    },
  },
};
</script>
