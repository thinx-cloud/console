import { defineStore } from 'pinia';
import { decode } from '../lib/jwt.js';
import { clearLegacyAuthStorage } from './auth-storage.js';
import { ensureCsrfToken } from '../utils/cookies.js';
import { useProfileStore } from './profile.js';

// Module-private setTimeout id for the session-expiry watcher (AUTH-03).
// Kept outside store state so we can clear/replace it across action calls
// without triggering reactivity overhead.
let expiryTimerId = null;

// In-flight cookie -> token exchange, shared so the router guard, App.vue and
// Login.vue hitting it at once on a cold reload issue a single request.
let hydratePromise = null;

function isJwtValid(token) {
  if (!token) return false;
  try {
    const nowUnixtime = Math.floor(Date.now() / 1000);
    const decoded = decode(token);
    return decoded.exp > nowUnixtime;
  } catch (error) {
    return false;
  }
}

// Mechanical Vuex -> Pinia options-store port of vue/src/store/auth.js: mutations are folded
// into plain actions, dispatch/commit become this.x(), and `this.$api` is the Api instance the
// Pinia plugin in main.js injects. Tokens live in memory only (T-03-04).
export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null,
    accessToken: null,
    refreshToken: null,
  }),
  getters: {
    isAuthenticated: (state) => !!state.accessToken,
    getAccessToken: (state) => state.accessToken,
  },
  actions: {
    setUser(user) {
      this.user = user;
    },
    setAccessToken(token) {
      // TODO use validation
      this.accessToken = token || null;
      this.$api.setAccessToken(this.accessToken);
    },
    setRefreshToken(token) {
      // TODO use validation
      this.refreshToken = token || null;
      this.$api.setRefreshToken(this.refreshToken);
    },
    removeAccessToken() {
      this.setAccessToken(null);
    },
    removeRefreshToken() {
      this.setRefreshToken(null);
    },
    isTokenValid(token) {
      return isJwtValid(token);
    },
    persistSession({ accessToken, refreshToken = null }) {
      if (!accessToken) {
        this.clearSession();
        return false;
      }
      // Memory only — see auth-storage.js. Scrub anything an older build left.
      clearLegacyAuthStorage();
      this.setAccessToken(accessToken);
      this.setRefreshToken(refreshToken);
      this.scheduleExpiry(accessToken);
      return true;
    },
    // Restore the in-memory access token after a reload by exchanging the
    // httpOnly session cookie for a fresh one. Resolves true when authenticated.
    // `forcePrime` re-primes even when an XSRF-TOKEN cookie exists: on
    // /oauth-return that cookie is bound to the session GET /oauth/* destroyed.
    hydrateSession({ forcePrime = false } = {}) {
      clearLegacyAuthStorage();
      if (isJwtValid(this.accessToken)) return Promise.resolve(true);
      if (!hydratePromise) {
        hydratePromise = (async () => {
          try {
            // Shared single-flight prime (no-op when the cookie exists); $post
            // also retries once on csrf_token_invalid. See utils/cookies.js.
            await ensureCsrfToken(this.$api.csrfBase(), { force: forcePrime });
            const result = await this.$api.$post('/session/token');
            const accessToken = result && result.success ? result.response : null;
            if (!isJwtValid(accessToken)) return false;
            return await this.persistSession({ accessToken });
          } catch (_error) {
            return false;
          } finally {
            hydratePromise = null;
          }
        })();
      }
      return hydratePromise;
    },
    clearSession() {
      if (expiryTimerId) {
        clearTimeout(expiryTimerId);
        expiryTimerId = null;
      }
      clearLegacyAuthStorage();
      this.setAccessToken(null);
      this.setRefreshToken(null);
      this.setUser(null);
    },
    // Explicit sign-out: also destroy the server session cookie, otherwise the
    // next hydrateSession would silently sign the user back in.
    async logout() {
      try {
        await fetch(this.$api.composePath('/logout'), {
          method: 'GET',
          credentials: 'include',
          redirect: 'manual',
        });
      } catch (_error) {
        // Server unreachable — still drop the local session.
      }
      await this.clearSession();
      // The next account must not inherit this one's profile (admin flag, name, avatar):
      // the router admin guard and the Sidebar decide from a non-empty store without a
      // request (48.1-REVIEW WR-01). Reset here, not in clearSession: scheduleExpiry's
      // expire path calls clearSession and then silently re-hydrates the same account, and
      // the Header does not refetch, so wiping there would blank the admin menu.
      useProfileStore().saveProfile({});
    },
    scheduleExpiry(token) {
      if (expiryTimerId) {
        clearTimeout(expiryTimerId);
        expiryTimerId = null;
      }
      if (!token) return;
      try {
        const decoded = decode(token);
        if (!decoded || typeof decoded.exp !== 'number') return;
        const msUntilExpiry = decoded.exp * 1000 - Date.now();
        const expire = async () => {
          this.clearSession();
          // The session cookie usually outlives the 1h token: renew silently.
          if (await this.hydrateSession()) return;
          if (typeof window !== 'undefined') window.location.hash = '#/login';
        };
        if (msUntilExpiry <= 0) {
          expire();
          return;
        }
        expiryTimerId = setTimeout(expire, msUntilExpiry);
      } catch (e) {
        // Bad token shape — let the normal auth flow (next API call → 401) handle it.
        // No need to clear the session here; the user has not yet logged in or the rehydrate
        // path is about to bail anyway.
        // eslint-disable-next-line no-console
        console.warn('[auth] scheduleExpiry decode failed', e);
      }
    },
    async requestPasswordReset({ email }) {
      // AUTH-RESET-ORIGIN: tag the request so the API redirects the reset link
      // back to the Vue console hash route (/#/password-reset) rather than the
      // legacy /password.html page. Both consoles share the same host.
      return await this.$api.$post('/password/reset', JSON.stringify({ email, client: 'vue' }));
    },
    async confirmPasswordReset({ owner, reset_key, activation, password, rpassword }) {
      const body = { password, rpassword, owner };
      if (reset_key) body.reset_key = reset_key;
      if (activation) body.activation = activation;
      return await this.$api.$post('/password/set', JSON.stringify(body));
    },
  },
});
