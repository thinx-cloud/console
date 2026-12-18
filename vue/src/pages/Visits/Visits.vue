<template>
  <div>
    <h1 class="page-title">Dashboard</h1>

    <div v-if="loading" class="text-center py-5">Loading...</div>
    <div v-else>
      <!-- 6 Metric cards (DASH-02) -->
      <b-row class="mb-4">
        <b-col md="4" sm="6" class="mb-3" v-for="card in metricCards" :key="card.label">
          <b-card :class="'text-white bg-' + card.variant" data-cy="metric-card">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <div class="fw-bold">{{ card.label }}</div>
              <i :class="'fa fa-2x ' + card.icon" style="opacity:0.4" aria-hidden="true" />
            </div>
            <div class="small">
              <div>Today: <strong>{{ card.today }}</strong></div>
              <div>Week: <strong>{{ card.week }}</strong></div>
              <div>Month: <strong>{{ card.month }}</strong></div>
            </div>
          </b-card>
        </b-col>
      </b-row>

      <!-- Timeline chart section (DASH-03) -->
      <b-row class="mb-4">
        <b-col cols="12">
          <b-card title="Device Check-ins" data-cy="checkins-card">
            <div class="mb-3">
              <b-button
                size="sm"
                class="me-1"
                data-cy="chart-range-7"
                :variant="chartRange === 7 ? 'primary' : 'outline-secondary'"
                @click="chartRange = 7"
              >7 days</b-button>
              <b-button
                size="sm"
                class="me-1"
                data-cy="chart-range-31"
                :variant="chartRange === 31 ? 'primary' : 'outline-secondary'"
                @click="chartRange = 31"
              >31 days</b-button>
              <b-button
                size="sm"
                class="me-1"
                data-cy="chart-range-365"
                :variant="chartRange === 365 ? 'primary' : 'outline-secondary'"
                @click="chartRange = 365"
              >365 days</b-button>
            </div>
            <checkins-timeline :checkins="timelineCheckins" :range="chartRange" />
          </b-card>
        </b-col>
      </b-row>

      <!-- Device map: one pin per device with a usable reported location (utils/deviceGeo.js). -->
      <b-row class="mb-4">
        <b-col cols="12">
          <b-card title="Device map" data-cy="dashboard-device-map">
            <div v-if="!mapPins.length" class="text-muted" data-cy="device-map-empty">No device has reported a location yet.</div>
            <device-map v-else :pins="mapPins" :height="380" clickable @select="openDevice" />
          </b-card>
        </b-col>
      </b-row>

      <!-- Recent audit events (DASH-05) and Recent builds (DASH-04) -->
      <b-row>
        <b-col md="6" class="mb-4">
          <b-card title="Recent Audit Events" data-cy="recent-audit">
            <div v-if="!auditItems.length" class="text-muted">No audit events yet.</div>
            <table v-else class="table table-sm mb-0">
              <thead><tr><th>Time</th><th>Event</th></tr></thead>
              <tbody>
                <tr v-for="(item, i) in auditItems.slice(0, 10)" :key="i">
                  <td class="text-muted" style="white-space:nowrap">{{ shortDate(item.date) }}</td>
                  <td>{{ item.message }}</td>
                </tr>
              </tbody>
            </table>
            <router-link to="/app/history" class="mt-2 d-block">View all →</router-link>
          </b-card>
        </b-col>

        <b-col md="6" class="mb-4">
          <b-card title="Recent Builds" data-cy="recent-builds">
            <div v-if="!buildItems.length">No builds yet.</div>
            <table v-else class="table table-sm mb-0">
              <thead><tr><th>Time</th><th>Device</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                <tr v-for="(item, i) in buildItems.slice(0, 10)" :key="i">
                  <td class="text-nowrap">{{ shortDate(item.date) }}</td>
                  <td>{{ formatBuildName(item) }}</td>
                  <td>
                    <b-badge :variant="badgeVariant(item.status)">{{ item.status || '—' }}</b-badge>
                  </td>
                  <td class="actions-cell">
                    <span v-if="hasBuildLog(item)" class="build-actions">
                      <b-button size="sm" variant="link" class="p-0" data-cy="build-open-log" :aria-label="'View build log ' + item.build_id" @click="openBuildLog(item)"><i class="la la-eye" aria-hidden="true"></i> View</b-button>
                      <b-button
                        size="sm"
                        variant="primary"
                        data-cy="build-download"
                        @click="downloadArtifact(item)"
                      >Download</b-button>
                    </span>
                    <span v-else data-cy="build-no-log"><span aria-hidden="true">—</span><span class="visually-hidden">No build log</span></span>
                  </td>
                </tr>
              </tbody>
            </table>
            <router-link to="/app/history" class="mt-2 d-block">View all →</router-link>
          </b-card>
        </b-col>
      </b-row>
    </div>
    <!-- No BuildLogDialog here: the app hosts exactly one (Notifications.vue). "View" asks for it
         through openBuildLog() from @/ui/buildLogDialog.js, as History does. -->
  </div>
</template>

<script>
import { mapState, mapActions } from 'pinia';
import { useStatsStore } from '@/stores/stats.js';
import { useAuditlogStore } from '@/stores/auditlog.js';
import { useBuildlogStore } from '@/stores/buildlog.js';
import { useDevicesStore } from '@/stores/devices.js';
import { useProfileStore } from '@/stores/profile.js';
import { useAuthStore } from '@/stores/auth.js';
import { buildStatusVariant, hasBuildLog } from '@/utils/buildLog.js';
import { openBuildLog as requestBuildLog } from '@/ui/buildLogDialog.js';
import { devicePins } from '@/utils/deviceGeo.js';
import DeviceMap from '@/components/DeviceMap/DeviceMap.vue';
import CheckinsTimeline from './components/CheckinsTimeline/CheckinsTimeline.vue';

// Dashboard (DASH-01..05), ported from vue/src/pages/Visits/Visits.vue (D-01, D-06): Options API,
// store getters and actions mapped inside methods:. The timeline is the chart.js 4 rewrite.
//
// The shared BuildLogDialog is NOT mounted here: Notifications.vue hosts the one dialog in the app
// (the frozen parity check asserts a single dialog per page).
export default {
  name: 'Dashboard',
  components: { CheckinsTimeline, DeviceMap },
  data() {
    return {
      loading: true,
      statsData: null,
      todayData: null,
      auditItems: [],
      buildItems: [],
      deviceCount: 0,
      chartRange: 7,
    };
  },
  computed: {
    metricCards() {
      const s = this.statsData || {};
      const t = this.todayData || {};
      return [
        {
          label: 'Devices Checked In',
          icon: 'fa-check-circle',
          variant: 'info',
          today: this.extractMetric(t, 'DEVICE_CHECKIN'),
          week: this.extractMetric(s, 'DEVICE_CHECKIN'),
          month: this.extractMetric(s, 'DEVICE_CHECKIN'),
        },
        {
          label: 'New Devices',
          icon: 'fa-plus-circle',
          variant: 'success',
          today: this.extractMetric(t, 'DEVICE_NEW'),
          week: this.extractMetric(s, 'DEVICE_NEW'),
          month: this.extractMetric(s, 'DEVICE_NEW'),
        },
        {
          label: 'Active Devices',
          icon: 'fa-microchip',
          variant: 'primary',
          today: this.deviceCount,
          week: this.deviceCount,
          month: this.deviceCount,
        },
        {
          label: 'Errors',
          icon: 'fa-exclamation-triangle',
          variant: 'danger',
          today: this.extractMetric(t, 'DEVICE_REVOCATION'),
          week: this.extractMetric(s, 'DEVICE_REVOCATION'),
          month: this.extractMetric(s, 'DEVICE_REVOCATION'),
        },
        {
          label: 'Updates Deployed',
          icon: 'fa-cloud-upload',
          variant: 'warning',
          today: this.extractMetric(t, 'BUILD_STARTED'),
          week: this.extractMetric(s, 'BUILD_STARTED'),
          month: this.extractMetric(s, 'BUILD_STARTED'),
        },
        {
          label: 'Build Successes',
          icon: 'fa-check',
          variant: 'secondary',
          today: this.extractMetric(t, 'BUILD_SUCCESS'),
          week: this.extractMetric(s, 'BUILD_SUCCESS'),
          month: this.extractMetric(s, 'BUILD_SUCCESS'),
        },
      ];
    },
    // Read through the store getter (not the one-off count in loadData), so the pins follow
    // every later device list refresh.
    mapPins() {
      return devicePins(this.getDevices());
    },
    // getTimeline() is null when the stats carry no timeline: guard before reading CHECKINS.
    timelineCheckins() {
      const timeline = this.getTimeline();
      return (timeline && timeline.CHECKINS) || [];
    },
  },
  created() {
    this.loadData();
  },
  methods: {
    shortDate(val) {
      if (!val) return '—';
      return new Date(val).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    },
    ...mapState(useStatsStore, { getStats: 'getStats', getToday: 'getToday', getTimeline: 'getTimeline' }),
    ...mapState(useDevicesStore, { getDevices: 'getItems' }),
    ...mapState(useAuditlogStore, { getAudit: 'getItems' }),
    ...mapState(useBuildlogStore, { getBuildLog: 'getItems' }),
    ...mapState(useProfileStore, { getProfile: 'getProfile' }),
    ...mapState(useAuthStore, { getAccessToken: 'getAccessToken' }),
    ...mapActions(useStatsStore, ['fetchDashboard', 'fetchToday']),
    ...mapActions(useDevicesStore, { fetchDevices: 'fetchItems' }),
    extractMetric(data, key) {
      if (!data) return 0;
      // InfluxDB v2 series format: [{series:[{name,columns,values}]}]
      if (Array.isArray(data)) {
        for (const result of data) {
          if (result && result.series) {
            for (const series of result.series) {
              const idx = series.columns && series.columns.indexOf(key);
              if (idx > -1 && series.values && series.values.length) {
                return series.values.reduce((sum, row) => sum + (row[idx] || 0), 0);
              }
            }
          }
        }
      }
      // owner_template format: { KEY: [count] }
      if (data[key] && Array.isArray(data[key])) return data[key][0] || 0;
      if (typeof data[key] === 'number') return data[key];
      return 0;
    },
    shortUdid(value) {
      if (!value) return '—';
      return `${value.substring(0, 8)}...`;
    },
    formatBuildName(item) {
      return item.name || this.shortUdid(item.udid);
    },
    badgeVariant(status) {
      return buildStatusVariant(status);
    },
    hasBuildLog,
    openDevice(udid) {
      if (udid) this.$router.push({ name: 'DeviceDetail', params: { udid } });
    },
    // Opens the one shared dialog on this build (a build without a build_id changes nothing).
    openBuildLog(build) {
      requestBuildLog(build);
    },
    async loadData() {
      this.loading = true;
      await Promise.allSettled([
        this.fetchDashboard(),
        this.fetchToday(),
        this.fetchDevices(),
      ]);
      this.statsData = this.getStats();
      this.todayData = this.getToday();
      this.deviceCount = (this.getDevices() || []).length;
      this.auditItems = this.getAudit() || [];
      this.buildItems = this.getBuildLog() || [];
      this.loading = false;
    },
    // DASH-04, ported as-is for parity: the button and this handler exist so the frozen oracle
    // finds [data-cy=build-download]. The path stays non-functional exactly as in Vue 2
    // (OPS-builder-broken); this is NOT new download capability and the builder is not fixed here.
    // Only the Vuex-isms are rewired: the access token comes from the Pinia auth store and the API
    // host from the installed $hostnames. Nothing here logs the token.
    async downloadArtifact(item) {
      if (!item.build_id) return;
      const profile = this.getProfile() || {};
      const owner = profile.owner || '';
      const headers = {
        'Content-Type': 'application/json',
      };
      const accessToken = this.getAccessToken();
      if (accessToken) {
        headers.Authorization = 'Bearer ' + accessToken;
      }
      let response;
      try {
        response = await fetch(this.$hostnames.API + '/build/artifacts', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ owner, udid: item.udid, build_id: item.build_id }),
        });
      } catch (networkError) {
        console.error('Download failed (network):', networkError);
        return;
      }
      if (!response.ok) {
        console.error('Download failed:', response.status, response.statusText);
        return;
      }
      // The API returns a JSON `{ success: false, response }` envelope (HTTP 200)
      // when no artifact exists for the build — guard against saving it as a .zip.
      const contentType = response.headers.get('content-type') || '';
      if (contentType.indexOf('application/json') !== -1) {
        const envelope = await response.json().catch(() => ({}));
        console.error('Download failed:', (envelope && envelope.response) || 'no artifact available');
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.build_id + '.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },
  },
};
</script>
