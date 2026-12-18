<template>
  <div class="auth-page">
    <b-container>
      <Widget
        class="widget-auth mx-auto"
        title="Password Reset"
      >
        <!-- Initiate form -->
        <form v-if="!hasResetToken" @submit.prevent="submitInitiate">
          <AppAlert variant="success" :show="!!successMessage">{{ successMessage }}</AppAlert>
          <AppAlert variant="danger" :show="!!errorMessage">{{ errorMessage }}</AppAlert>
          <p class="widget-auth-info">Enter your account email to receive a password reset link.</p>
          <b-form-group label="Email" label-for="reset-email">
            <b-input-group>
              <b-input-group-text><i class="la la-envelope text-white"></i></b-input-group-text>
              <input
                id="reset-email"
                v-model="email"
                class="form-control input-transparent ps-3"
                type="email"
                autocomplete="email"
                required
                placeholder="Email"
              />
            </b-input-group>
          </b-form-group>
          <b-button
            type="submit"
            variant="danger"
            class="auth-btn"
            size="sm"
            :disabled="submitting"
          >
            Send reset email
          </b-button>
          <router-link class="d-block text-center mt-3" to="/login"
            >Back to login</router-link
          >
        </form>

        <!-- Confirm form -->
        <form v-else @submit.prevent="submitConfirm">
          <AppAlert variant="success" :show="!!successMessage">{{ successMessage }}</AppAlert>
          <AppAlert variant="danger" :show="!!errorMessage">{{ errorMessage }}</AppAlert>
          <template v-if="!successMessage">
            <p class="widget-auth-info">Choose a new password for your account.</p>
            <!-- Hidden-in-plain-sight username field: the reset link carries &username=
                 (AUTH-RESET-ORIGIN, lib/thinx/password_reset_url.js) so a password manager
                 can map the newly chosen password to the account login. Readonly and present
                 (not display:none) because managers ignore display:none username fields. -->
            <b-form-group v-if="username" label="Username" label-for="reset-username">
              <b-input-group>
                <b-input-group-text><i class="la la-user text-white"></i></b-input-group-text>
                <input
                  id="reset-username"
                  :value="username"
                  class="form-control input-transparent ps-3"
                  type="text"
                  name="username"
                  autocomplete="username"
                  readonly
                />
              </b-input-group>
            </b-form-group>
            <b-form-group label="New password" label-for="reset-password">
              <b-input-group>
                <b-input-group-text><i class="la la-lock text-white"></i></b-input-group-text>
                <input
                  id="reset-password"
                  v-model="password"
                  class="form-control input-transparent ps-3"
                  type="password"
                  autocomplete="new-password"
                  required
                />
              </b-input-group>
            </b-form-group>
            <b-form-group label="Repeat password" label-for="reset-rpassword">
              <b-input-group>
                <b-input-group-text><i class="la la-lock text-white"></i></b-input-group-text>
                <input
                  id="reset-rpassword"
                  v-model="rpassword"
                  class="form-control input-transparent ps-3"
                  type="password"
                  autocomplete="new-password"
                  required
                />
              </b-input-group>
            </b-form-group>
            <b-button
              type="submit"
              variant="danger"
              class="auth-btn"
              size="sm"
              :disabled="submitting"
            >
              Set password
            </b-button>
          </template>
          <router-link v-else class="d-block text-center mt-3" to="/login"
            >Go to login</router-link
          >
        </form>
      </Widget>
    </b-container>
    <AppFooter variant="auth" />
  </div>
</template>

<script>
import Widget from "@/components/Widget/Widget.vue";
import AppFooter from "@/components/AppFooter/AppFooter.vue";
import AppAlert from "@/ui/AppAlert.vue";
import { mapActions } from "pinia";
import { useAuthStore } from "@/stores/auth.js";
import { ensureCsrfToken, isCsrfRejectedPayload, reportCsrfRejection, CSRF_REJECTED_MESSAGE } from "@/utils/cookies.js";

export default {
  name: "PasswordReset",
  components: { Widget, AppFooter, AppAlert },
  data() {
    return {
      email: "",
      password: "",
      rpassword: "",
      errorMessage: "",
      successMessage: "",
      submitting: false,
    };
  },
  computed: {
    hasResetToken() {
      return !!this.$route.query.reset_key || !!this.$route.query.activation;
    },
    // The account login identifier, passed through by the API reset redirect
    // (&username=). Empty when absent (older links); the field is then hidden.
    username() {
      return this.$route.query.username || "";
    },
  },
  methods: {
    ...mapActions(useAuthStore, ["requestPasswordReset", "confirmPasswordReset"]),
    async submitInitiate() {
      this.submitting = true;
      this.errorMessage = "";
      this.successMessage = "";
      try {
        const result = await this.requestPasswordReset({ email: this.email });
        if (result && result.success === true) {
          this.successMessage = "Reset email sent. Check your inbox.";
          this.email = "";
        } else if (result && result.networkError) {
          // The request never got a response (48-REVIEW CR-01).
          this.errorMessage = "Network error. Please try again.";
        } else if (isCsrfRejectedPayload(result)) {
          reportCsrfRejection(this.$rollbar, "POST /password/reset");
          this.errorMessage = CSRF_REJECTED_MESSAGE;
        } else {
          this.errorMessage =
            (result && result.response) || "Could not initiate reset.";
        }
      } catch (e) {
        this.errorMessage = "Network error. Please try again.";
      } finally {
        this.submitting = false;
      }
    },
    async submitConfirm() {
      // Client-side guards — port of legacy password.js:13-15 (min-length 4)
      // and password.js:17-20 (equalTo). Run BEFORE any backend call so the
      // user gets immediate feedback and no traffic is wasted on validation
      // the backend will reject anyway.
      if (this.password.length < 4) {
        this.errorMessage = "Password must be at least 4 characters.";
        return;
      }
      if (this.password !== this.rpassword) {
        this.errorMessage = "Passwords do not match.";
        return;
      }
      this.submitting = true;
      this.errorMessage = "";
      this.successMessage = "";
      try {
        const result = await this.confirmPasswordReset({
          owner: this.$route.query.owner,
          reset_key: this.$route.query.reset_key,
          activation: this.$route.query.activation,
          password: this.password,
          rpassword: this.rpassword,
        });
        if (result && result.success === true) {
          this.successMessage = "Password set. You can now log in.";
          this.password = "";
          this.rpassword = "";
        } else if (result && result.networkError) {
          this.errorMessage = "Network error. Please try again.";
        } else if (isCsrfRejectedPayload(result)) {
          reportCsrfRejection(this.$rollbar, "POST /password/set");
          this.errorMessage = CSRF_REJECTED_MESSAGE;
        } else {
          this.errorMessage =
            (result && result.response) || "Could not set password.";
        }
      } catch (e) {
        this.errorMessage = "Network error. Please try again.";
      } finally {
        this.submitting = false;
      }
    },
  },
  created() {
    // Reached directly via the /#/password-reset?reset_key=... email link. Joins the
    // shared single-flight XSRF prime that App.vue's hydrateSession has already
    // started, instead of racing it with a second cookieless GET (21-REVIEW CR-01).
    // The submit handlers go through $api.$post, which awaits the same prime and
    // retries once on csrf_token_invalid.
    void ensureCsrfToken(this.$hostnames.API);
  },
};
</script>
