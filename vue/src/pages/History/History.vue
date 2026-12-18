<template>
  <div>
    <b-breadcrumb>
      <b-breadcrumb-item active>History</b-breadcrumb-item>
    </b-breadcrumb>
    <h1 class="page-title">History</h1>

    <div v-if="loading" class="py-4 text-center">Loading...</div>
    <!-- D-02: the tabs are bound BY ID. v-model:id carries a string; plain v-model or v-model:index
         would bind the wrong thing (AppTabs header, research Pitfall 4). -->
    <AppTabs v-else v-model:id="activeTabId" content-class="mt-3">

      <!-- Audit Log Tab -->
      <AppTab id="audit" title="Audit Log" :title-link-attributes="auditTabLink">
        <div data-cy="pane-audit">
          <!-- BForm has no `inline` prop in bootstrap-vue-next (UI-SPEC): the row is a flex container. -->
          <div class="d-flex align-items-center mb-2">
            <label for="history-audit-from" class="me-2 mb-0">From</label>
            <b-form-input id="history-audit-from" type="date" data-cy="date-from" v-model="dateFrom" class="me-3" style="max-width:180px" />
            <label for="history-audit-to" class="me-2 mb-0">To</label>
            <b-form-input id="history-audit-to" type="date" data-cy="date-to" v-model="dateTo" style="max-width:180px" />
          </div>
          <b-form-input v-model="auditSearch" aria-label="Search audit log" placeholder="Search audit log..." class="mb-3" style="max-width:400px" />
          <AppCheckboxGroup
            v-model="auditFlagFilter"
            :options="flagFilterOptions"
            class="mb-3"
            data-cy="flag-filter"
            switches
          />
          <div v-if="!auditlog.length" class="text-muted">No audit events.</div>
          <div v-else-if="!filteredAudit.length">No loaded entries match these filters.</div>
          <table v-else class="table table-striped table-sm" :aria-busy="auditLoadingMore ? 'true' : 'false'">
            <thead>
              <tr>
                <th>Date</th>
                <th>Message</th>
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, i) in filteredAudit" :key="i" :class="rowClass(item)" data-cy="audit-row">
                <td style="white-space:nowrap">{{ formatDate(item.date) }}</td>
                <td>{{ item.message }}</td>
                <td>
                  <b-badge
                    v-for="flag in (item.flags || [])"
                    :key="flag"
                    :variant="flagVariant(flag)"
                    class="me-1"
                  >{{ flag }}</b-badge>
                </td>
              </tr>
            </tbody>
          </table>
          <!-- Paging footer: outside the empty/table branches so a filter can never hide Load more. -->
          <div
            class="log-paging"
            data-cy="audit-paging"
            tabindex="-1"
            ref="auditPaging"
            :aria-busy="auditLoadingMore ? 'true' : 'false'"
          >
            <button
              v-if="auditPaging.has_more"
              ref="auditLoadMore"
              type="button"
              class="btn btn-outline-secondary btn-sm log-paging-more"
              :class="{ disabled: auditLoadingMore }"
              :aria-disabled="auditLoadingMore ? 'true' : null"
              data-cy="audit-load-more"
              aria-label="Load more audit log entries"
              @click="loadMoreAudit"
            ><template v-if="auditLoadingMore"><b-spinner small aria-hidden="true" class="log-paging-icon" />Loading…</template><template v-else>Load more</template></button>
            <span
              v-if="auditPaging.has_more && auditFilterActive"
              class="log-paging-text"
              data-cy="audit-filter-hint"
            ><i class="la la-info-circle log-paging-icon" aria-hidden="true"></i>{{ filterHint(auditlog.length) }}</span>
            <span
              v-if="auditLoadError"
              role="alert"
              class="log-paging-text"
              data-cy="audit-load-more-error"
            ><i class="la la-exclamation-circle text-danger log-paging-icon" aria-hidden="true"></i>Couldn't load older entries. Select Load more to try again.</span>
          </div>
          <div class="visually-hidden" aria-live="polite" aria-atomic="true" data-cy="audit-paging-status">{{ auditStatus }}</div>
        </div>
      </AppTab>

      <!-- Build Log Tab -->
      <AppTab id="builds" title="Build Log" :title-link-attributes="buildTabLink">
        <div data-cy="pane-build">
          <div class="d-flex align-items-center mb-2">
            <label for="history-build-from" class="me-2 mb-0">From</label>
            <b-form-input id="history-build-from" type="date" data-cy="date-from" v-model="dateFrom" class="me-3" style="max-width:180px" />
            <label for="history-build-to" class="me-2 mb-0">To</label>
            <b-form-input id="history-build-to" type="date" data-cy="date-to" v-model="dateTo" style="max-width:180px" />
          </div>
          <b-form-input v-model="buildSearch" aria-label="Search build log" placeholder="Search build log..." class="mb-3" style="max-width:400px" />
          <div v-if="!buildlog.length" class="text-muted">No build logs.</div>
          <div v-else-if="!filteredBuilds.length">No loaded entries match these filters.</div>
          <table v-else class="table table-striped table-sm" :aria-busy="buildLoadingMore ? 'true' : 'false'">
            <thead>
              <tr>
                <th>Date</th>
                <th>Name / Device</th>
                <th>Status</th>
                <th>Log</th>
              </tr>
            </thead>
            <tbody>
              <!-- The row click is a mouse shortcut, only on rows with a build log. Keyboard and
                   screen-reader users get the row's "View" button, so the row keeps its table
                   semantics (35 WR-01). -->
              <tr v-for="(item, i) in filteredBuilds" :key="i" data-cy="build-row" :class="{ 'build-row': hasBuildLog(item) }" v-on="rowListeners(item)">
                <td class="text-nowrap">{{ formatDate(item.date) }}</td>
                <td>{{ item.name }}</td>
                <td>
                  <b-badge :variant="buildStatusVariant(item.status)">{{ item.status || '—' }}</b-badge>
                </td>
                <td style="max-width:600px">
                  <!-- T-06-03: the log is interpolated as text (never v-html) and capped at 400 chars collapsed. -->
                  <pre
                    v-if="hasLog(item)"
                    class="mb-0"
                    data-cy="build-log-pre"
                    :style="logStyle(item)"
                  >{{ logFull(item) }}</pre>
                  <b-button
                    v-if="logIsTruncatable(item)"
                    size="sm"
                    variant="link"
                    class="p-0"
                    data-cy="build-expand"
                    @click="toggleExpand(item)"
                  >{{ isExpanded(item) ? 'Collapse' : 'Expand' }}</b-button>
                  <b-button v-if="hasBuildLog(item)" size="sm" variant="link" class="p-0" data-cy="build-open-log" :aria-label="'View build log ' + item.build_id" @click="viewBuildLog(item)"><i class="la la-eye" aria-hidden="true"></i> View</b-button>
                  <span v-else data-cy="build-no-log"><span aria-hidden="true">—</span><span class="visually-hidden">No build log</span></span>
                </td>
              </tr>
            </tbody>
          </table>
          <!-- Paging footer: outside the empty/table branches so a filter can never hide Load more. -->
          <div
            class="log-paging"
            data-cy="build-paging"
            tabindex="-1"
            ref="buildPaging"
            :aria-busy="buildLoadingMore ? 'true' : 'false'"
          >
            <button
              v-if="buildPaging.has_more"
              ref="buildLoadMore"
              type="button"
              class="btn btn-outline-secondary btn-sm log-paging-more"
              :class="{ disabled: buildLoadingMore }"
              :aria-disabled="buildLoadingMore ? 'true' : null"
              data-cy="build-load-more"
              aria-label="Load more builds"
              @click="loadMoreBuilds"
            ><template v-if="buildLoadingMore"><b-spinner small aria-hidden="true" class="log-paging-icon" />Loading…</template><template v-else>Load more</template></button>
            <span
              v-if="buildPaging.has_more && buildFilterActive"
              class="log-paging-text"
              data-cy="build-filter-hint"
            ><i class="la la-info-circle log-paging-icon" aria-hidden="true"></i>{{ filterHint(buildlog.length) }}</span>
            <span
              v-if="buildLoadError"
              role="alert"
              class="log-paging-text"
              data-cy="build-load-more-error"
            ><i class="la la-exclamation-circle text-danger log-paging-icon" aria-hidden="true"></i>Couldn't load older entries. Select Load more to try again.</span>
          </div>
          <div class="visually-hidden" aria-live="polite" aria-atomic="true" data-cy="build-paging-status">{{ buildStatus }}</div>
        </div>
      </AppTab>

    </AppTabs>
    <!-- No BuildLogDialog here: the app hosts exactly one (Notifications.vue). The row "View" action
         asks for it through openBuildLog() from @/ui/buildLogDialog.js. -->
  </div>
</template>

<script>
import { mapState, mapActions } from 'pinia';
import AppTabs from '@/ui/AppTabs.vue';
import AppTab from '@/ui/AppTab.vue';
import AppCheckboxGroup from '@/ui/AppCheckboxGroup.vue';
import { openBuildLog as requestBuildLog } from '@/ui/buildLogDialog.js';
import { useAuditlogStore } from '@/stores/auditlog.js';
import { useBuildlogStore } from '@/stores/buildlog.js';
import { normPaging } from '@/stores/logPaging.js';
import { buildStatusVariant, hasBuildLog } from '@/utils/buildLog.js';
import {
  buildFiltersQuery,
  filterAudit,
  filterBuilds,
  hydrateFilters,
  logFullText,
  logSnippet,
  LOG_SNIPPET_MAX,
} from './historyFilters.js';

// HIST-01..HIST-05 + LOG-03/04, ported from vue/src/pages/History/History.vue (D-01, D-02):
// Options API, store getters and actions mapped inside methods:, plain <table>. Filters hydrate from
// $route.query on created() and write back with $router.replace; they run over the rows already
// loaded and never request anything. Absolute dates stay toLocaleString (not a dayjs target).
//
// The shared BuildLogDialog is NOT mounted here: Notifications.vue hosts the one dialog in the app
// and pages ask for it through openBuildLog() in @/ui/buildLogDialog.js.
export default {
  name: 'History',
  components: { AppTabs, AppTab, AppCheckboxGroup },
  data() {
    return {
      loading: true,
      // Tab-button attributes live in data, NOT as inline template literals: BTabs re-reads the
      // AppTabs slot on every update and an inline object is a new prop value each time, which
      // makes BTabs recurse ("Maximum recursive updates exceeded in component <BTabs>"). Any
      // object-valued AppTab prop must keep a stable identity (06-01 finding; same for 6b Profile).
      auditTabLink: { 'data-cy': 'tab-audit-log' },
      buildTabLink: { 'data-cy': 'tab-build-log' },
      auditSearch: '',
      buildSearch: '',
      // The date range is shared by both tabs (one state, two inputs), as in the frozen page.
      dateFrom: '',
      dateTo: '',
      auditFlagFilter: ['danger', 'warning', 'info'],
      flagFilterOptions: [
        { text: 'Danger', value: 'danger' },
        { text: 'Warning', value: 'warning' },
        { text: 'Info', value: 'info' },
      ],
      // Build keys (build_id, falling back to id) that are currently expanded. Per-row,
      // component-local state; not persisted across reload.
      expandedBuilds: [],
      // Paging (LOG-03/04). History owns its rows and cursors: it copies the store's first page
      // once and appends only the pages it requested itself, so a first-page refresh from Header /
      // Notifications / DeviceDetail cannot shrink, reset or duplicate a table the user has paged.
      auditlog: [],
      buildlog: [],
      auditPaging: normPaging(null),
      auditLoadingMore: false,
      buildPaging: normPaging(null),
      buildLoadingMore: false,
      auditLoadError: false,
      buildLoadError: false,
      // Live-region text, set only after a successful append (empty at rest).
      auditStatus: '',
      buildStatus: '',
    };
  },
  computed: {
    activeTabId: {
      // The route is the source of truth: $route.name -> getter -> AppTabs `id` -> BTabs.
      // No watcher is needed; the computed dependency on this.$route.name is the whole link.
      get() {
        return this.$route.name === 'HistoryBuilds' ? 'builds' : 'audit';
      },
      set(id) {
        const target = id === 'builds' ? 'HistoryBuilds' : 'HistoryAudit';
        if (this.$route.name !== target) {
          // vue-router 4 rejects a duplicate navigation; it is benign here.
          this.$router.push({ name: target }).catch(() => { /* duplicate navigation */ });
        }
      },
    },
    // Derived from this component's own loaded rows (never a store getter), so a first-page refresh
    // elsewhere cannot change what these tables show.
    filteredAudit() {
      return filterAudit(this.auditlog, {
        from: this.dateFrom,
        to: this.dateTo,
        flags: this.auditFlagFilter,
        search: this.auditSearch,
      });
    },
    filteredBuilds() {
      return filterBuilds(this.buildlog, {
        from: this.dateFrom,
        to: this.dateTo,
        search: this.buildSearch,
      });
    },
    // D-05: filters run over the loaded entries only; with older entries on the server the page says
    // so next to Load more. Text search counts as a filter.
    auditFilterActive() {
      return !!(this.dateFrom || this.dateTo || (this.auditSearch || '').trim() ||
        (this.auditFlagFilter || []).length !== 3);
    },
    buildFilterActive() {
      return !!(this.dateFrom || this.dateTo || (this.buildSearch || '').trim());
    },
  },
  watch: {
    dateFrom() { this.syncFiltersToQuery(); },
    dateTo() { this.syncFiltersToQuery(); },
    auditFlagFilter() { this.syncFiltersToQuery(); },
  },
  created() {
    this.loadData();
    // Hydrate filter state from the URL query (deep link lands with the filters applied).
    Object.assign(this, hydrateFilters(this.$route.query));
  },
  methods: {
    ...mapState(useAuditlogStore, { getAuditItems: 'getItems', getAuditPaging: 'getPaging' }),
    ...mapState(useBuildlogStore, { getBuildItems: 'getItems', getBuildPaging: 'getPaging' }),
    ...mapActions(useAuditlogStore, ['fetchAuditlog', 'fetchAuditPage']),
    ...mapActions(useBuildlogStore, ['fetchBuildLog', 'fetchBuildPage']),
    buildStatusVariant,
    hasBuildLog,
    formatDate(val) {
      if (!val) return '—';
      return new Date(val).toLocaleString();
    },
    rowClass(item) {
      if (!item.flags) return '';
      if (item.flags.includes('danger')) return 'table-danger';
      if (item.flags.includes('warning')) return 'table-warning';
      return '';
    },
    flagVariant(flag) {
      if (flag === 'danger') return 'danger';
      if (flag === 'warning') return 'warning';
      if (flag === 'info') return 'info';
      return 'secondary';
    },
    // Opens the one shared dialog on this build (a build without a build_id changes nothing).
    viewBuildLog(build) { requestBuildLog(build); },
    // Only a row with a build log gets the mouse row-click shortcut (47-REVIEW WR-02, D-14).
    rowListeners(build) {
      return hasBuildLog(build) ? { click: (event) => this.onBuildRowClick(build, event) } : {};
    },
    onBuildRowClick(build, event) {
      // Ignore clicks that land on a control inside the row, and the click that ends a
      // drag-selection of log text, so Expand and text selection keep working.
      const target = event && event.target;
      if (target && typeof target.closest === 'function' && target.closest('button, a, input, select, textarea, [role="button"]')) return;
      const selection = typeof window !== 'undefined' && typeof window.getSelection === 'function' ? String(window.getSelection()) : '';
      if (selection) return;
      this.viewBuildLog(build);
    },
    buildKey(item) {
      // Stable key for the expansion set: build_id, else id; null when neither exists.
      if (item && item.build_id) return item.build_id;
      if (item && item.id) return item.id;
      return null;
    },
    isExpanded(item) {
      const key = this.buildKey(item);
      if (key === null) return false;
      return this.expandedBuilds.indexOf(key) !== -1;
    },
    toggleExpand(item) {
      const key = this.buildKey(item);
      if (key === null) return;
      const idx = this.expandedBuilds.indexOf(key);
      if (idx === -1) {
        this.expandedBuilds.push(key);
      } else {
        this.expandedBuilds.splice(idx, 1);
      }
    },
    hasLog(item) {
      return !!item && logFullText(item.log).length > 0;
    },
    logFull(item) {
      // Collapsed: the 400-char snippet. Expanded: the full text.
      if (!this.hasLog(item)) return '';
      return this.isExpanded(item) ? logFullText(item.log) : logSnippet(item.log);
    },
    logStyle(item) {
      // Inline styles always applied; max-height/overflow added only when collapsed.
      const base = 'white-space:pre-wrap;word-break:break-word;font-size:11px;background:rgba(0,0,0,0.25);color:inherit;padding:6px;border-radius:3px;margin:0;';
      if (this.isExpanded(item)) return base;
      return base + 'max-height:120px;overflow:hidden;';
    },
    logIsTruncatable(item) {
      return !!item && logFullText(item.log).length > LOG_SNIPPET_MAX;
    },
    loadData() {
      this.loading = true;
      // Each table takes its first page independently; a rejected request leaves that table empty
      // (no Load more) and never keeps "Loading..." on screen.
      return Promise.allSettled([this.fetchAuditlog(), this.fetchBuildLog()]).then(([audit, build]) => {
        if (audit.status === 'fulfilled') {
          this.auditlog = (this.getAuditItems() || []).slice();
          this.auditPaging = normPaging(this.getAuditPaging());
        }
        if (build.status === 'fulfilled') {
          this.buildlog = (this.getBuildItems() || []).slice();
          this.buildPaging = normPaging(this.getBuildPaging());
        }
      }).finally(() => {
        this.loading = false;
      });
    },
    filterHint(n) {
      return `Filtering ${n.toLocaleString()} loaded ${n === 1 ? 'entry' : 'entries'}; older entries exist.`;
    },
    appendStatus(added, total, more) {
      const entries = (n) => `${n.toLocaleString()} ${n === 1 ? 'entry' : 'entries'}`;
      const loaded = `Loaded ${added.toLocaleString()} more ${added === 1 ? 'entry' : 'entries'}.`;
      return more ? `${loaded} ${entries(total)} loaded.` : `${loaded} All ${entries(total)} loaded.`;
    },
    hasFocus(refName) {
      const el = this.$refs[refName];
      return !!el && typeof document !== 'undefined' && document.activeElement === el;
    },
    // Load more (D-01): only an explicit activation requests a page, and only for that table, with
    // that table's own cursor (D-03).
    loadMoreAudit() {
      return this.loadMore('audit', this.fetchAuditPage);
    },
    loadMoreBuilds() {
      return this.loadMore('build', this.fetchBuildPage);
    },
    async loadMore(table, fetchPage) {
      const pagingKey = table + 'Paging';
      const loadingKey = table + 'LoadingMore';
      const rowsKey = table + 'log';
      const errorKey = table + 'LoadError';
      // aria-disabled, not disabled: repeat activations while loading are no-ops here.
      if (this[loadingKey] || !this[pagingKey].has_more) return;
      this[errorKey] = false;
      this[loadingKey] = true;
      try {
        const res = await fetchPage({ cursor: this[pagingKey].next_cursor });
        if (res && res.ok) {
          const hadFocus = this.hasFocus(table + 'LoadMore');
          this[rowsKey] = this[rowsKey].concat(res.items);
          this[pagingKey] = res.paging;
          this[table + 'Status'] = this.appendStatus(res.items.length, this[rowsKey].length, res.paging.has_more);
          if (!res.paging.has_more && hadFocus) {
            // The button is about to disappear: keep keyboard users on the footer.
            this.$nextTick(() => {
              const wrapper = this.$refs[pagingKey];
              if (wrapper && typeof wrapper.focus === 'function') wrapper.focus();
            });
          }
        } else {
          // Rows, cursor and has_more stay as they were, so a retry asks for the same page.
          this[errorKey] = true;
        }
      } finally {
        this[loadingKey] = false;
      }
    },
    syncFiltersToQuery() {
      const query = buildFiltersQuery(this.$route.query, {
        dateFrom: this.dateFrom,
        dateTo: this.dateTo,
        auditFlagFilter: this.auditFlagFilter,
      });
      // Skip identical queries (the vue-router 4 duplicate-navigation rejection is swallowed below).
      const current = this.$route.query;
      if (current.from === query.from && current.to === query.to && current.flags === query.flags) return;
      this.$router.replace({ query }).catch(() => { /* duplicate navigation is benign */ });
    },
  },
};
</script>

<style scoped>
.build-row {
  cursor: pointer;
}
.log-paging {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  margin-top: 8px;
  margin-bottom: 16px;
}
.log-paging:empty {
  margin: 0;
}
.log-paging-more {
  min-width: 112px;
}
.log-paging-more:focus-visible {
  outline: 2px solid #2477FF;
  outline-offset: 2px;
}
.log-paging-text {
  font-size: 0.875rem;
  line-height: 1.5;
}
.log-paging-icon {
  margin-right: 4px;
}
</style>
