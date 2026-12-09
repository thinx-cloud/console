<template>
<div :class="{root: true, sidebarClose}">
  <Header />
  <Sidebar />
  <ImpersonationBanner />
  <div ref="content" class="content animated fadeInUp">
    <router-view v-slot="{ Component }">
      <transition name="router-animation">
        <component :is="Component" />
      </transition>
    </router-view>
  </div>
  <AppFooter variant="layout" />
</div>
</template>

<script>
import { mapState, mapActions } from 'pinia';
import { useLayoutStore } from '@/stores/layout.js';

import Sidebar from '@/components/Sidebar/Sidebar.vue';
import Header from '@/components/Header/Header.vue';
import ImpersonationBanner from '@/components/ImpersonationBanner/ImpersonationBanner.vue';
import AppFooter from '@/components/AppFooter/AppFooter.vue';
// Removed: Helper (Flatlogic template "Configuration" panel). Not part of THiNX product surface.

export default {
  name: 'Layout',
  components: { Sidebar, Header, ImpersonationBanner, AppFooter },
  methods: {
    ...mapActions(useLayoutStore, ['switchSidebar', 'changeSidebarActive']),
    // Named handler so beforeUnmount can remove the exact listener (Vue 3 hygiene: no leak).
    onAnimationEnd() {
      this.$refs.content.classList.remove('animated');
      this.$refs.content.classList.remove('fadeInUp');
    },
  },
  computed: {
    ...mapState(useLayoutStore, {
      sidebarClose: (state) => state.sidebarClose,
    }),
  },
  mounted() {
    this.$refs.content.addEventListener('animationend', this.onAnimationEnd);
  },
  beforeUnmount() {
    this.$refs.content.removeEventListener('animationend', this.onAnimationEnd);
  },
};
</script>

<style src="./Layout.scss" lang="scss" />
