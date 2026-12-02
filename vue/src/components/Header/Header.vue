<template>
  <b-navbar toggleable="md" class="app-header d-print-none">
    <b-navbar-nav class="navbar-nav-mobile ml-auto">
      <b-nav-form class="d-sm-down-none mr-3">
        <b-input-group class="input-group-transparent search-group">
          <b-input-group-text slot="prepend"
            ><i class="fi flaticon-search-2"></i
          ></b-input-group-text>
          <b-input
            class="input-transparent"
            id="search-input"
            placeholder="Search Dashboard"
          />
        </b-input-group>
      </b-nav-form>
      <b-nav-item-dropdown right class="avatar-toggle" menu-class="py-0">
        <template slot="button-content">
          <span class="avatar rounded-circle thumb-sm-1 float-left mr-2">
            <img
              class="rounded-circle"
              :src="avatarFallback"
              alt="..."
            />
          </span>
          <span class="text-white"
            >{{ this.profile.first_name }} {{ this.profile.last_name }}</span
          >
          <span
            v-if="recentBuildCount > 0"
            class="mx-2 circle bg-danger text-dark fs-sm fw-bold"
            >{{ recentBuildCount }}</span
          >
          <i class="fi flaticon-arrow-down" />
        </template>
        <notifications />
      </b-nav-item-dropdown>
      <b-nav-item class="divider d-md-down-none"></b-nav-item>
      <b-nav-item-dropdown
        data-cy="settings-dropdown"
        no-caret
        right
        class="mr-2"
        toggle-class="settings-dropdown-toggle"
        menu-class="dropdown-menu-settings"
      >
        <!-- D-16: bootstrap-vue 2.21.2 has no toggle attrs, so the toggle's accessible name is its link text. -->
        <template slot="button-content">
          <i class="la la-user-circle account-menu-icon" title="Account" aria-hidden="true"></i>
          <span class="sr-only">Account menu</span>
        </template>
        <b-dropdown-item to="/app/profile" data-cy="header-profile"><i class="la la-user" /> My Profile</b-dropdown-item>
        <b-dropdown-divider />
        <b-dropdown-item-button @click="logout">
          <i class="la la-sign-out" /> Log Out
        </b-dropdown-item-button>
      </b-nav-item-dropdown>
      <b-nav-item class="d-md-none" @click="switchSidebarMethod">
        <i class="la la-navicon px-2" />
      </b-nav-item>
    </b-navbar-nav>
  </b-navbar>
</template>

<script>
import { mapState, mapActions, mapGetters } from "vuex";
import Notifications from "@/components/Notifications/Notifications";
import { avatarDataUri } from "@/utils/avatar";

export default {
  name: "Header",
  components: { Notifications },
  data() {
    return {};
  },
  computed: {
    ...mapState("layout", {
      sidebarClose: (state) => state.sidebarClose,
      sidebarStatic: (state) => state.sidebarStatic,
    }),
    // Recent-builds count for the top-bar badge (the dropdown shows "Recent
    // Builds"). Reactive to the buildlog store; the badge is hidden when 0 — the
    // previous hardcoded "9" was a mock placeholder, not a real count.
    ...mapGetters("buildlog", { buildItems: "getItems" }),
    // The name and avatar read the store reactively, not a copy taken once in mounted():
    // the Layout keeps the Header mounted across every /app navigation, so an impersonation
    // start (AdminUsers.confirmImpersonate), a Profile-page save and the Header's own read
    // all land here without a remount (48.1-REVIEW WR-01).
    profile() {
      return this.getProfile() || {};
    },
    recentBuildCount() {
      return (this.buildItems || []).length;
    },
    avatarFallback() {
      const fallbackPath = "thinx/default_avatar_sm.png";
      return (
        avatarDataUri(this.profile && this.profile.avatar) ||
        require(`@/assets/${fallbackPath}`)
      );
    },
  },
  methods: {
    ...mapActions({
      fetchProfile: "profile/fetchProfile",
      switchSidebar: "layout/switchSidebar",
      changeSidebarActive: "layout/changeSidebarActive",
      clearSession: "auth/clearSession",
    }),
    ...mapGetters({ getProfile: "profile/getProfile" }),
    switchSidebarMethod() {
      if (!this.sidebarClose) {
        this.switchSidebar(true);
        this.changeSidebarActive(null);
      } else {
        this.switchSidebar(false);
        const paths = this.$route.fullPath.split("/");
        paths.pop();
        this.changeSidebarActive(paths.join("/"));
      }
    },
    async logout() {
      await this.$store.dispatch('auth/logout');
      this.$router.push("/login");
    },
  },
  created() {},
  mounted() {
    // One profile read per Layout mount (the deep-link spec counts it); the result reaches
    // the name through the store, see the `profile` computed.
    this.fetchProfile().catch(() => {
      // A profile read that failed in the network leaves the store (and so the name) as it
      // is; the next mount retries. Without this catch the rejection was unhandled (48-08,
      // audit W2).
    });
    // Populate the buildlog store so the recent-builds badge reflects reality.
    this.$store.dispatch("buildlog/fetchBuildLog");
  },
};
</script>

<style src="./Header.scss" lang="scss" />
