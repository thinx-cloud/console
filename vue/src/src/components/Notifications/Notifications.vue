<template>
  <section class="notifications navbar-notifications">
    <header class="header">
      <h6 class="my-3 text-center">Recent Builds</h6>
    </header>
    <div v-if="loading" class="px-4 py-3 text-center text-muted">Loading...</div>
    <b-list-group v-else class="listGroup thin-scroll">
      <b-list-group-item v-if="!recentBuilds.length" class="listGroupItem">
        <p class="m-0 text-muted">No recent builds.</p>
      </b-list-group-item>
      <!-- A row is a button only with a build log (hasBuildLog); without one it is static text (D-14). -->
      <b-list-group-item
        v-for="build in recentBuilds"
        :key="build.id || `${build.date}-${build.name || build.udid}`"
        :class="['listGroupItem', { 'listGroupItem--static': !hasBuildLog(build) }]"
        :button="hasBuildLog(build)"
        data-cy="recent-build"
        v-on="rowListeners(build)"
      >
        <span class="notificationIcon thumb-sm">
          <span :class="statusIconClass(build)">
            <i :class="statusGlyph(build)" />
          </span>
        </span>
        <time class="text-link help float-end">{{ formatDate(build.date) }}</time>
        <span class="notification-title text-ellipsis">{{ build.name || shortUdid(build.udid) }}</span>
        <span class="notification-meta deemphasize text-ellipsis">
          <span :class="statusTextClass(build)">{{ build.status || '—' }}</span>
          <span v-if="build.udid"> · {{ shortUdid(build.udid) }}</span>
        </span>
      </b-list-group-item>
    </b-list-group>
    <BuildLogDialog ref="buildLogDialog" />
    <footer class="text-sm footer px-4 py-2">
      <router-link to="/app/history/builds" class="fs-mini">See all builds</router-link>
      <IconButton
        class="float-end"
        :icon="isLoad ? 'la la-refresh la-spin' : 'la la-refresh'"
        label="Refresh"
        variant="link"
        :disabled="isLoad"
        @click="loadNotifications"
      />
    </footer>
  </section>
</template>

<script>
import { mapState, mapActions } from 'pinia';
import BuildLogDialog from '@/components/BuildLogDialog/BuildLogDialog.vue';
import IconButton from '@/components/IconButton/IconButton.vue';
import { useBuildlogStore } from '@/stores/buildlog.js';
import { buildStatusVariant, hasBuildLog } from '@/utils/buildLog.js';
import { buildLogRequest } from '@/ui/buildLogDialog.js';

// Mechanical Vue 2 -> Vue 3 port of vue/src/components/Notifications/Notifications.vue (D3-10):
// the store getters and actions come from Pinia mapState/mapActions kept in methods (Pattern 2, so
// this.getBuildLog() still returns the items value), and direct assignment replaces the former
// reactive-set call. The
// dropdown body shows "Loading..." then up to 10 recent builds (slice(0, 10)) or the muted
// "No recent builds." line, and a row-click opens BuildLogDialog (the first real AppModal consumer).
export default {
  name: 'Notification',
  components: { BuildLogDialog, IconButton },
  data() {
    return {
      isLoad: false,
      loading: true,
      buildItems: [],
    };
  },
  computed: {
    openRequest() { return buildLogRequest; },
    recentBuilds() {
      return (this.buildItems || [])
        .slice()
        .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
        .slice(0, 10);
    },
  },
  watch: {
    // This is the one BuildLogDialog in the app. Pages (Devices, Device Detail) ask for it through
    // openBuildLog() in @/ui/buildLogDialog.js; each request opens the dialog on that build.
    'openRequest.seq'() {
      const build = this.openRequest.build;
      if (build) this.openBuildLog(build);
    },
  },
  created() {
    this.loadNotifications();
  },
  methods: {
    hasBuildLog,
    ...mapState(useBuildlogStore, { getBuildLog: 'getItems' }),
    ...mapActions(useBuildlogStore, ['fetchBuildLog']),
    openBuildLog(build) { this.$refs.buildLogDialog.open(build); },
    // Only a row with a build log gets a click listener; a row without one sends no request.
    rowListeners(build) {
      return hasBuildLog(build) ? { click: () => this.openBuildLog(build) } : {};
    },
    async loadNotifications() {
      this.isLoad = true;
      this.loading = true;
      try {
        await this.fetchBuildLog();
        this.buildItems = this.getBuildLog() || [];
      } finally {
        this.loading = false;
        this.isLoad = false;
      }
    },
    formatDate(value) {
      if (!value) return '—';
      return new Date(value).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    },
    shortUdid(value) {
      if (!value) return '—';
      return `${value.substring(0, 8)}...`;
    },
    statusGlyph(build) {
      const glyph = { success: 'fa-check', warning: 'fa-clock-o', info: 'fa-circle-o-notch' }[buildStatusVariant(build.status)];
      return 'fa ' + (glyph || 'fa-times') + ' text-white';
    },
    statusIconClass(build) {
      return 'circle circle-lg bg-' + buildStatusVariant(build.status);
    },
    statusTextClass(build) {
      return 'text-' + buildStatusVariant(build.status);
    },
  },
};
</script>
