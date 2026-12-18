import { defineStore } from 'pinia';

// GET /device rows: the id is forced AFTER the spread, so it is always the udid even when the
// backend sends its own id (the Vuex saveDevices mutation, kept inline).
function deviceRows(items) {
  const flatItems = [];
  for (const item of items) {
    flatItems.push({ ...item, id: item.udid });
  }
  return flatItems;
}

// Mechanical Vuex -> Pinia options-store port of vue/src/store/devices.js. `this.$api` is the
// Api instance injected by the Pinia plugin in main.js.
export const useDevicesStore = defineStore('devices', {
  state: () => ({
    items: [],
    headers: [
      { title: 'alias', prop: 'alias', pos: 0 },
      { title: 'platform', prop: 'platform', pos: 1 },
      { title: 'firmware', prop: 'firmware', pos: 2 },
      { title: 'status', prop: 'status', pos: 3 },
    ],
  }),
  getters: {
    getItems: (state) => state.items,
    getHeaders: (state) => state.headers,
    // Function-returning getter: pages call store.getByUdid(udid).
    getByUdid: (state) => (udid) => {
      return state.items.find((d) => d.udid === udid);
    },
  },
  actions: {
    // A refused or empty reply keeps the current list. A request that never got a
    // response (result.networkError) throws, so Devices.vue shows its load error instead
    // of an empty fleet (48-REVIEW CR-01). Visits.vue reads it through allSettled.
    async fetchItems() {
      const result = await this.$api.$get('/device');
      if (result.success) {
        this.items = deviceRows(result.response || []);
      } else if (result.networkError) {
        throw new Error('Could not reach the server.');
      }
      return this.items;
    },
    // Phase 46 (UI-T09): the same GET /device, but any failure is reported, so a page can
    // tell "no device uses it" from "the list could not be loaded". fetchItems throws only
    // on a network failure.
    async loadDevices() {
      const result = await this.$api.$get('/device');
      if (!result || !result.success || !Array.isArray(result.response)) {
        throw new Error('Could not load devices.');
      }
      this.items = deviceRows(result.response);
      return this.items;
    },
    // A revoke the server stored stays a success when only the follow-up list read fails
    // (the refreshAfter pattern in enviros.js); the page's own reload reports that. Inline on
    // purpose: it is not the shared refreshAfter helper.
    async revokeDevices(udids) {
      const result = await this.$api.$delete('/device', JSON.stringify({ udids }));
      if (result.success) {
        try {
          await this.fetchItems();
        } catch (e) {
          return Object.assign({}, result, { refreshed: false });
        }
      }
      return result;
    },
    async pushConfiguration({ udids, enviros, reset_devices }) {
      const result = await this.$api.$post('/device/configuration', JSON.stringify({ udids, enviros, reset_devices }));
      return result;
    },
    async buildFirmware({ udid, source_id }) {
      const result = await this.$api.$post('/build', JSON.stringify({ build: { udid, source_id, dryrun: false } }));
      return result;
    },
    async transferDevices({ udids, to, mig_sources, mig_apikeys }) {
      const result = await this.$api.$post('/transfer/request', JSON.stringify({ udids, to, mig_sources, mig_apikeys }));
      return result;
    },
    // The devices list masks `ssid` and `pass` (lib/thinx/devices.js
    // maskedEnvironment), so anything that edits the environment has to read it
    // from here first. POST /device -> getDeviceDetail returns the stored
    // document as-is; editing the masked copy would write "*****" over the real
    // values on the next save.
    async fetchDeviceDetail({ udid }) {
      const result = await this.$api.$post('/device', JSON.stringify({ udid }));
      return result;
    },
    async updateDevice({ udid, changes }) {
      // PUT /api/v2/device -> editDevice. POST is getDeviceDetail (read).
      // editDevice reads req.body.changes and requires changes.udid.
      const result = await this.$api.$put('/device', JSON.stringify({ changes: { udid, ...changes } }));
      return result;
    },
    // Legacy parity (device.html Source / Mesh Channels): the v2 routes in lib/router.device.js.
    async attachSource({ udid, source_id }) {
      return this.$api.$put('/source/attach', JSON.stringify({ udid, source_id }));
    },
    async detachSource({ udid }) {
      return this.$api.$put('/source/detach', JSON.stringify({ udid }));
    },
    async attachMesh({ udid, mesh_id }) {
      return this.$api.$put('/mesh/attach', JSON.stringify({ udid, mesh_id }));
    },
    async detachMesh({ udid, mesh_id }) {
      return this.$api.$put('/mesh/detach', JSON.stringify({ udid, mesh_id }));
    },
  },
});
