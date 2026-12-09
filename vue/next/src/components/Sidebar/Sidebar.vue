<template>
  <b-collapse class="sidebar-collapse" id="sidebar-collapse" :visible="sidebarOpened">
    <nav :class="{ sidebar: true }">
      <header class="logo">
        <router-link to="/app" data-cy="sidebar-logo">THiNX <span class="fw-bold">Console</span></router-link>
      </header>

      <ul class="nav">
        <h5 class="navTitle" data-cy="nav-section-summary">SUMMARY</h5>
        <NavLink
          :activeItem="activeItem"
          header="Dashboard"
          link="/app/dashboard"
          iconName="flaticon-home-3"
          index="dashboard"
          dataCy="nav-dashboard"
          isHeader
        />
        <h5 class="navTitle" data-cy="nav-section-management">MANAGEMENT</h5>
        <NavLink
          header="Devices"
          link="/app/devices"
          iconName="flaticon-list-3"
          index="devices"
          dataCy="nav-devices"
          isHeader
        />
        <NavLink
          header="API Keys"
          link="/app/apikeys"
          iconName="flaticon-list-3"
          index="api keys"
          dataCy="nav-apikeys"
          isHeader
        />
        <NavLink
          header="Repositories"
          link="/app/repositories"
          iconName="flaticon-list-3"
          index="repositories"
          dataCy="nav-repositories"
          isHeader
        />
        <NavLink
          header="History"
          link="/app/history"
          iconName="flaticon-list-3"
          index="History"
          dataCy="nav-history"
          isHeader
        />
        <NavLink
          :activeItem="activeItem"
          header="Settings"
          iconName="flaticon-network-1"
          index="settings"
          dataCy="nav-settings"
          :childrenLinks="[
            { header: 'Deploy Keys', link: '/app/rsakeys', dataCy: 'nav-rsakeys' },
            { header: 'Transformers', link: '/app/transformers', dataCy: 'nav-transformers' },
            { header: 'Environment Globals', link: '/app/enviros', dataCy: 'nav-enviros' },
            { header: 'Mesh Channels', link: '/app/channels', dataCy: 'nav-channels' },
            { header: 'My Profile', link: '/app/profile', dataCy: 'nav-profile' },
          ]"
        />
        <template v-if="isAdmin">
          <h5 class="navTitle" data-cy="nav-section-admin">ADMIN</h5>
          <NavLink
            header="Admin Users"
            link="/app/admin/users"
            iconName="flaticon-list-3"
            index="admin users"
            dataCy="nav-admin-users"
            isHeader
          />
        </template>

      </ul>
    </nav>
  </b-collapse>
</template>

<script>
import { mapState, mapActions } from "pinia";
import { useLayoutStore } from "@/stores/layout.js";
import { useProfileStore } from "@/stores/profile.js";
import NavLink from "./NavLink.vue";

export default {
  name: "Sidebar",
  components: { NavLink },
  data() {
    return {
      // Desktop = always-open sidebar. bootstrap-vue-next's <b-collapse> UNMOUNTS its slot when
      // hidden (unlike Vue 2's bootstrap-vue, which kept it and let `.sidebar-collapse` CSS force
      // it visible at md+). So the md+ "always show" behaviour must drive `visible` reactively
      // (03-08 deviation, Rule 3 — framework difference), not rely on a CSS !important override on
      // removed DOM. Mobile keeps the store toggle. 768px === breakpoint-min('md').
      isDesktop: false,
      mediaQuery: null,
    };
  },
  methods: {
    ...mapActions(useLayoutStore, ["changeSidebarActive", "switchSidebar"]),
    // Pinia's mapState wrapper, placed in methods (v1.999 convention), reads the store through
    // this.$pinia and returns the getter VALUE, so this.getProfile() returns the profile object
    // just as the Vuex mapGetters-in-methods did (research Pattern 2 / A3).
    ...mapState(useProfileStore, ["getProfile"]),
    setActiveByRoute() {
      const paths = this.$route.fullPath.split("/");
      paths.pop();
      this.changeSidebarActive(paths.join("/"));
    },
    onMediaChange(event) {
      this.isDesktop = event.matches;
    },
  },
  created() {
    this.setActiveByRoute();
  },
  mounted() {
    this.mediaQuery = window.matchMedia("(min-width: 768px)");
    this.isDesktop = this.mediaQuery.matches;
    this.mediaQuery.addEventListener("change", this.onMediaChange);
  },
  beforeUnmount() {
    if (this.mediaQuery) {
      this.mediaQuery.removeEventListener("change", this.onMediaChange);
    }
  },
  computed: {
    ...mapState(useLayoutStore, {
      sidebarClose: (state) => state.sidebarClose,
      activeItem: (state) => state.sidebarActiveElement,
    }),
    // Open on desktop regardless of the store toggle; on mobile honour the store (Header toggle).
    sidebarOpened() {
      return this.isDesktop || !this.sidebarClose;
    },
    isAdmin() {
      // Fail closed: the ADMIN section shows only when the loaded profile is strictly
      // admin === true; the store's {} sentinel (profile not fetched) and a loaded non-admin
      // both hide it (AUTH-03, T-03-14). The API re-enforces admin on every /admin route.
      const p = this.getProfile();
      return !!(p && p.admin === true);
    },
  },
};
</script>

<!-- Sidebar styles should be scoped -->
<style src="./Sidebar.scss" lang="scss" scoped />
