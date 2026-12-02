<template>
  <div class="auth-page">
    <b-container>
      <img class="auth-logo" src="/assets/thinx/img/logo_white_200.png" alt="THiNX" width="200" height="100">
      <Widget
        class="widget-auth mx-auto"
        title="Welcome to THiNX Management Console."
      >
        <p class="widget-auth-info">Use your username to sign in.</p>
        <form class="mt" @submit.prevent="login">
          <b-alert class="alert-sm" variant="danger" :show="!!errorMessage" data-cy="login-error">
            {{ errorMessage }}
          </b-alert>

          <!--
          <b-form-group label="Email" label-for="email">
            <b-input-group>
              <b-input-group-text slot="prepend"><i class="la la-user text-white"></i></b-input-group-text>
              <input id="email"
                     ref="email"
                     class="form-control input-transparent pl-3"
                     type="email"
                     required
                     placeholder="Email"/>
            </b-input-group>
          </b-form-group>
-->
          <b-form-group label="Username" label-for="username">
            <b-input-group>
              <b-input-group-text slot="prepend"
                ><i class="la la-user text-white"></i
              ></b-input-group-text>
              <input
                id="username"
                ref="username"
                class="form-control input-transparent pl-3"
                type="text"
                autocomplete="username"
                required
                placeholder="Username"
              />
            </b-input-group>
          </b-form-group>
          <b-form-group label="Password" label-for="password">
            <b-input-group>
              <b-input-group-text slot="prepend"
                ><i class="la la-lock text-white"></i
              ></b-input-group-text>
              <input
                id="password"
                ref="password"
                class="form-control input-transparent pl-3"
                type="password"
                autocomplete="current-password"
                required
                placeholder="Password"
              />
            </b-input-group>
          </b-form-group>
          <router-link class="d-block text-center mb-2" to="/password-reset">Forgot password?</router-link>
          <div class="bg-widget auth-widget-footer">
            <b-button type="submit" variant="success" class="auth-btn" size="sm">
              Login
            </b-button>
            <div class="social-buttons">
              <b-button
                size="sm"
                variant="light"
                class="social-button social-button--google"
                :href="this.$hostnames.API + '/oauth/google' + oauthReturnQuery"
              >
                <i class="fa fa-google"></i> Login with Google
              </b-button>
              <b-button
                size="sm"
                variant="dark"
                class="social-button social-button--github"
                :href="this.$hostnames.API + '/oauth/github' + oauthReturnQuery"
              >
                <i class="fa fa-github"></i> Login with GitHub
              </b-button>
            </div>
            <p class="widget-auth-info mt-4">Don't have an account? Sign up now!</p>
            <router-link class="d-block text-center mb-4" to="login"
              >Create an Account</router-link
            >
          </div>
        </form>
      </Widget>
    </b-container>
    <AppFooter variant="auth" />
  </div>
</template>

<script>
import Widget from "@/components/Widget/Widget";
import AppFooter from "@/components/AppFooter/AppFooter";
import { mapGetters, mapActions } from "vuex";
import hostnameMixin from "@/mixins/hostnames";
import { fetchWithCsrf, isCsrfRejection, reportCsrfRejection, CSRF_REJECTED_MESSAGE } from "@/utils/cookies";

export default {
  name: "LoginPage",
  components: { Widget, AppFooter },
  mixins: [hostnameMixin],
  data() {
    return {
      errorMessage: null,
    };
  },
  computed: {
    // Tell the API where to return after OAuth so it lands back on THIS console
    // (the backend allowlists the origin). Without it the callback falls back to
    // the legacy auth.html on the API host.
    oauthReturnQuery() {
      const origin = (typeof window !== 'undefined' && window.location && window.location.origin)
        ? window.location.origin : '';
      return origin ? ('?return=' + encodeURIComponent(origin)) : '';
    },
  },
  methods: {
    ...mapActions({
      persistSession: "auth/persistSession",
      hydrateSession: "auth/hydrateSession",
      fetchProfile: "profile/fetchProfile",
      isTokenValid: "auth/isTokenValid",
    }),
    ...mapGetters({
      isAuthenticated: "auth/isAuthenticated",
      getProfile: "profile/getProfile",
    }),
    async pushIfNeeded(location) {
      if (this.$route.fullPath === location) {
        return;
      }

      try {
        await this.$router.push(location);
      } catch (error) {
        if (!error || error.name !== "NavigationDuplicated") {
          throw error;
        }
      }
    },
    async login(e) {
      e.preventDefault();
      this.errorMessage = null;
      const usernameValue = this.$refs.username.value;
      const passwordValue = this.$refs.password.value;
      
      if (usernameValue.length === 0 || passwordValue.length === 0) {
        this.errorMessage = "Enter both username and password.";
        return;
      }

      let response;
      try {
        // Awaits the shared XSRF prime and retries once on csrf_token_invalid.
        response = await fetchWithCsrf(this.$hostnames.API, this.$hostnames.API + "/login", {
          method: "POST",
          // mode: 'no-cors', // no-cors, *cors, same-origin
          redirect: "manual",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            username: usernameValue,
            password: passwordValue,
          }),
        });
      } catch (networkError) {
        this.errorMessage = "Cannot reach the server. Check your connection and try again.";
        return;
      }

      // The server returns JSON for both success and credential failures
      // (403). A non-JSON body means a 5xx / gateway HTML error page — parse
      // defensively so the page shows a message instead of throwing.
      let payload;
      try {
        payload = await response.json();
      } catch (parseError) {
        this.errorMessage = response.status >= 500
          ? "Server error during login. Please try again in a moment."
          : "Unexpected response from the server. Please try again.";
        return;
      }

      const { success, access_token, refresh_token } = payload || {};

      // A CSRF rejection that survived fetchWithCsrf's one retry is not a
      // credentials problem; say so instead of "Invalid username or password".
      if (isCsrfRejection(response.status, payload)) {
        reportCsrfRejection(this.$rollbar, "POST /login");
        this.errorMessage = CSRF_REJECTED_MESSAGE;
        return;
      }

      if (!success) {
        this.errorMessage = (payload && payload.message)
          ? "Login failed: " + payload.message
          : "Invalid username or password";
        return;
      }

      if (
        (await this.isTokenValid(access_token)) &&
        (await this.isTokenValid(refresh_token))
      ) {
        await this.persistSession({ accessToken: access_token, refreshToken: refresh_token });
      }

      if (this.isAuthenticated()) {
        // Drop whatever account the store still holds first: a failed read below then
        // leaves {}, never a previous account's admin flag (48.1-REVIEW WR-01).
        this.$store.commit("profile/saveProfile", {});
        try {
          await this.fetchProfile();
        } catch (profileError) {
          // A failed profile read must not block sign-in; the Header retries (audit W2).
        }
        this.$store.commit("auth/setUser", this.getProfile());
        await this.pushIfNeeded("/app/dashboard");
      } else {
        this.errorMessage = "Token expired";
      }
    },
  },
  async created() {
    // No separate XSRF prime here: App.vue's hydrateSession already runs the shared
    // single-flight prime (utils/cookies.js ensureCsrfToken), and a second cookieless
    // GET racing it would mint a divergent token (21-REVIEW CR-01). login() awaits
    // the same prime before it POSTs.
    if (await this.hydrateSession()) {
      void this.pushIfNeeded("/app/dashboard");
    }
  },
};
</script>
