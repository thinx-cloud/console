import { defineStore } from 'pinia';

// Mechanical Vuex -> Pinia options-store port of vue/src/store/layout.js: the mutation and its
// wrapping action are one action here.
//
// `sidebarStatic` is read by Header but was never defined in Vue 2 (always undefined); it is
// deliberately NOT invented here.
export const useLayoutStore = defineStore('layout', {
  state: () => ({
    sidebarClose: true,
    sidebarActiveElement: null,
  }),
  actions: {
    switchSidebar(value) {
      if (value) {
        this.sidebarClose = value;
      } else {
        this.sidebarClose = !this.sidebarClose;
      }
    },
    changeSidebarActive(index) {
      this.sidebarActiveElement = index;
    },
  },
});
