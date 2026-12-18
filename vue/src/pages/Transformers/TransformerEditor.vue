<template>
  <div>
    <b-breadcrumb>
      <b-breadcrumb-item to="/app/transformers">Transformers</b-breadcrumb-item>
      <b-breadcrumb-item active>{{ form.alias || 'Editor' }}</b-breadcrumb-item>
    </b-breadcrumb>
    <h1 class="page-title">
      Transformer - <span class="fw-semi-bold">{{ form.alias }}</span>
    </h1>

    <AppAlert v-if="error" variant="danger" show dismissible data-cy="transformer-editor-error" @dismissed="error = null">{{ error }}</AppAlert>
    <AppAlert v-if="hasChanges" variant="warning" show data-cy="transformer-editor-unsaved">You have unsaved changes.</AppAlert>

    <b-form-group label="Name" label-for="transformer-alias" class="mb-3" style="max-width:400px">
      <b-form-input id="transformer-alias" v-model="form.alias" data-cy="transformer-editor-alias" @input="hasChanges = true" />
    </b-form-group>

    <CodeEditor
      v-model="form.body"
      class="mb-3"
      data-cy="transformer-editor-body"
      @user-change="hasChanges = true"
    />

    <b-button variant="success" data-cy="transformer-editor-save" :disabled="saving || !loaded || !form.alias.trim()" @click="save">
      {{ saving ? 'Saving…' : 'Save Transformer' }}
    </b-button>
    <b-button variant="default" class="ms-2" data-cy="transformer-editor-back" @click="cancel">Back to Transformers</b-button>
  </div>
</template>

<script>
import { mapState, mapActions } from 'pinia';
import AppAlert from '@/ui/AppAlert.vue';
import CodeEditor from '@/components/CodeEditor/CodeEditor.vue';
import { confirmLeave } from '@/ui/confirm.js';
import { useTransformersStore } from '@/stores/transformers.js';

// XFORM-01/02, ported at strict parity from vue/src/pages/Transformers/TransformerEditor.vue (D-01,
// D-02). The body is stored base64-encoded: it is decoded here on load and encoded by the store's
// updateItem on save, and it is only ever edited as text, never evaluated (T-06-11).
export default {
  name: 'TransformerEditor',
  components: { AppAlert, CodeEditor },
  data() {
    return {
      form: { alias: '', body: '' },
      // True only after the transformer was fetched and copied into the form. Save stays disabled
      // otherwise, so a failed load cannot blank the record.
      loaded: false,
      // Set by a user edit only (CodeEditor user-change, the alias input), never by the load.
      hasChanges: false,
      leavePrompting: false,
      saving: false,
      error: null,
    };
  },
  computed: {
    // The getter is a lookup function: this.getByUtid(utid). (mapState under methods: would hand
    // back the function itself, not the transformer.)
    ...mapState(useTransformersStore, ['getByUtid']),
  },
  created() {
    this.loadTransformer();
  },
  // The shared unsaved-changes confirm, one dialog per leave attempt (D-10). vue-router 4: the
  // resolved value is the answer, false cancels the navigation.
  async beforeRouteLeave() {
    if (!this.hasChanges) return true;
    if (this.leavePrompting) return false;
    this.leavePrompting = true;
    try {
      return await confirmLeave();
    } finally {
      this.leavePrompting = false;
    }
  },
  methods: {
    ...mapActions(useTransformersStore, { fetchItems: 'fetchItems', updateItem: 'updateItem' }),
    async loadTransformer() {
      this.loaded = false;
      try { await this.fetchItems(); }
      catch (e) { this.error = 'Could not load transformers.'; return; }
      const transformer = this.getByUtid(this.$route.params.utid);
      if (!transformer) {
        this.error = 'Transformer not found.';
        return;
      }
      this.form.alias = transformer.alias || '';
      // body is stored base64-encoded (UTF-8 bytes); an undecodable body is shown as stored
      try {
        this.form.body = transformer.body ? decodeURIComponent(escape(atob(transformer.body))) : '';
      } catch {
        this.form.body = transformer.body || '';
      }
      this.hasChanges = false;
      this.loaded = true;
    },
    async save() {
      if (this.saving) return;
      if (!this.loaded) {
        this.error = 'The transformer did not load. Reload the page before saving.';
        return;
      }
      if (!this.form.alias || !this.form.alias.trim()) {
        this.error = 'Enter a transformer name.';
        return;
      }
      this.saving = true;
      try {
        const result = await this.updateItem({
          utid: this.$route.params.utid,
          alias: this.form.alias,
          body: this.form.body,
        });
        if (result.success) {
          // Cleared before navigating, or the leave guard would ask about the changes just saved.
          this.hasChanges = false;
          this.$router.push('/app/transformers');
        } else {
          this.error = result.message || 'Failed to save transformer.';
        }
      } catch (e) { this.error = 'Could not save transformer.'; }
      finally { this.saving = false; }
    },
    cancel() {
      this.$router.push('/app/transformers');
    },
  },
};
</script>
