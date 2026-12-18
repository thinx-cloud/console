<template>
  <b-navbar toggleable="md" class="app-header d-print-none">
    <b-navbar-nav class="navbar-nav-mobile ms-auto">
      <b-nav-form class="d-sm-down-none me-3">
        <b-input-group class="input-group-transparent search-group">
          <b-input-group-text><i class="fi flaticon-search-2"></i></b-input-group-text>
          <b-form-input
            class="input-transparent"
            id="search-input"
            placeholder="Search Dashboard"
          />
        </b-input-group>
      </b-nav-form>
      <b-nav-item-dropdown placement="bottom-end" class="avatar-toggle" menu-class="py-0">
        <template #button-content>
          <span class="avatar rounded-circle thumb-sm-1 float-start me-2">
            <img
              class="rounded-circle"
              :src="avatarFallback"
              alt="..."
            />
          </span>
          <span class="text-white">{{ profile.first_name }} {{ profile.last_name }}</span>
          <span
            v-if="recentBuildCount > 0"
            class="mx-2 circle bg-danger text-dark fs-sm fw-bold"
          >{{ recentBuildCount }}</span>
          <i class="fi flaticon-arrow-down" />
        </template>
        <Notifications />
      </b-nav-item-dropdown>
      <b-nav-item class="divider d-md-down-none"></b-nav-item>
      <b-nav-item-dropdown
        data-cy="settings-dropdown"
        no-caret
        placement="bottom-end"
        class="me-2"
        toggle-class="settings-dropdown-toggle"
        menu-class="dropdown-menu-settings"
      >
        <!-- D-16: the toggle's accessible name is a visually-hidden label (bootstrap-vue-next has
             no toggle-attr prop for a dropdown toggle). -->
        <template #button-content>
          <i class="la la-user-circle account-menu-icon" title="Account" aria-hidden="true"></i>
          <span class="visually-hidden">Account menu</span>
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
import { mapState, mapActions } from 'pinia';
import Notifications from '@/components/Notifications/Notifications.vue';
import { useLayoutStore } from '@/stores/layout.js';
import { useProfileStore } from '@/stores/profile.js';
import { useAuthStore } from '@/stores/auth.js';
import { useBuildlogStore } from '@/stores/buildlog.js';
import { avatarDataUri } from '@/utils/avatar.js';

// Mechanical Vue 2 -> Vue 3 port of vue/src/components/Header/Header.vue (D3-06, F6), replacing the
// 03-08 stub. Both dropdowns are end-aligned via the placement prop (bootstrap-vue-next has no
// dropdown-align prop; the Vue 2 alignment attribute was a silent no-op, F6). The name/avatar read
// the profile store
// reactively (Pattern 2: mapState in methods returns the getter value), so an impersonation start
// or a Profile save updates them without a Header remount. One profile read per Layout mount; a
// failed read is swallowed with the empty name kept (the next mount retries).
export default {
  name: 'Header',
  components: { Notifications },
  computed: {
    ...mapState(useLayoutStore, {
      sidebarClose: (state) => state.sidebarClose,
    }),
    // Reactive to the buildlog store; the badge is hidden when 0 (never a hard-coded number).
    ...mapState(useBuildlogStore, { buildItems: 'getItems' }),
    profile() {
      return this.getProfile() || {};
    },
    recentBuildCount() {
      return (this.buildItems || []).length;
    },
    avatarFallback() {
      return (
        avatarDataUri(this.profile && this.profile.avatar) ||
        new URL('../../assets/thinx/default_avatar_sm.png', import.meta.url).href
      );
    },
  },
  methods: {
    ...mapState(useProfileStore, ['getProfile']),
    ...mapActions(useProfileStore, ['fetchProfile']),
    ...mapActions(useLayoutStore, ['switchSidebar', 'changeSidebarActive']),
    ...mapActions(useBuildlogStore, ['fetchBuildLog']),
    ...mapActions(useAuthStore, { authLogout: 'logout' }),
    switchSidebarMethod() {
      if (!this.sidebarClose) {
        this.switchSidebar(true);
        this.changeSidebarActive(null);
      } else {
        this.switchSidebar(false);
        const paths = this.$route.fullPath.split('/');
        paths.pop();
        this.changeSidebarActive(paths.join('/'));
      }
    },
    async logout() {
      await this.authLogout();
      this.$router.push('/login');
    },
  },
  mounted() {
    // One profile read per Layout mount (the header spec counts it); the result reaches the name
    // through the store, see the `profile` computed.
    this.fetchProfile().catch(() => {
      // A profile read that failed in the network leaves the store (and so the name) as it is; the
      // next mount retries. Without this catch the rejection was unhandled (48-08, audit W2).
    });
    // Populate the buildlog store so the recent-builds badge reflects reality.
    this.fetchBuildLog();
  },
};
</script>

<style src="./Header.scss" lang="scss" />
