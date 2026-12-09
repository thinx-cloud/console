import { defineStore } from 'pinia';

// A write the server stored stays a success when only the follow-up profile read fails (the
// Phase 35 IN-02 / 46-02 pattern): it resolves with refreshed: false and the page reloads,
// instead of telling the user the save failed.
async function refreshAfter(store, result) {
  if (!result || !result.success) return result;
  try {
    await store.fetchProfile();
  } catch (e) {
    return Object.assign({}, result, { refreshed: false });
  }
  return result;
}

// Mechanical Vuex -> Pinia options-store port of vue/src/store/profile.js. `this.$api` is the
// Api instance injected by the Pinia plugin in main.js.
export const useProfileStore = defineStore('profile', {
  state: () => ({
    // `{}` until fetched: the sentinel that makes the router's admin guard load the profile
    // first and fail closed when it cannot.
    profile: {},
  }),
  getters: {
    getProfile: (state) => state.profile,
  },
  actions: {
    saveProfile(profile) {
      this.profile = profile;
    },
    // A refused or empty reply keeps the current profile. A request that never got a
    // response (result.networkError) throws, so Profile.vue shows its load error instead of
    // a blank form (audit W2, 48-REVIEW CR-01 pattern). Every caller absorbs the rejection:
    // Header.vue (catch), Login.vue and OAuthReturn.vue (try/catch, sign-in continues),
    // router.js (fails closed), refreshAfter above.
    async fetchProfile() {
      const result = await this.$api.$get('/profile');
      if (result.success) {
        this.saveProfile(result.response || {});
      } else if (result.networkError) {
        throw new Error('Could not reach the server.');
      }
      return this.profile;
    },
    async updateProfile(info) {
      const result = await this.$api.$post('/profile', JSON.stringify({ info }));
      return refreshAfter(this, result);
    },
    async uploadAvatar(base64String) {
      const result = await this.$api.$post('/profile', JSON.stringify({ avatar: base64String }));
      return refreshAfter(this, result);
    },
    async deleteAccount() {
      const owner = this.profile && this.profile.owner;
      return await this.$api.$delete('/user', JSON.stringify({ owner }));
    },
    // Per-user GitHub access token linking (#392 / GH-03 frontend). POSTs to /api/v2/github/token;
    // the backend validates the token with GitHub, stores it on the user doc, ensures an RSA key
    // exists and pushes the public key. The token is NEVER returned and is not part of the
    // /profile payload, so nothing is persisted locally; the raw API result goes back so the
    // Profile UI can surface created_key / key_pushed or the specific error code. The token
    // value is never logged here.
    async linkGitHubToken(token) {
      return await this.$api.$post('/github/token', JSON.stringify({ token }));
    },
  },
});
