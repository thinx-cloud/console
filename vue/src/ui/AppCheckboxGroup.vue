<template>
  <BFormCheckboxGroup
    :model-value="localValue"
    @update:model-value="onUpdate"
    @change="onNativeChange"
  >
    <template v-for="(_slot, name) in $slots" #[name]="scope">
      <slot :name="name" v-bind="scope || {}" />
    </template>
  </BFormCheckboxGroup>
</template>

<script>
// Checkbox-group wrapper (UI-03, C5): the group counterpart of AppCheckbox. `change` carries the
// array of selected values (never an Event), the DOM event (it bubbles to the group element) is
// re-emitted as `native-change`, and `update:modelValue` plumbs v-model. options, value-field,
// text-field, stacked, switches, disabled, data-cy (on the group element) and the first / option /
// default slots pass straight through to BFormCheckboxGroup.
export default {
  name: 'AppCheckboxGroup',
  props: {
    modelValue: { type: Array, default: () => [] },
  },
  emits: ['update:modelValue', 'change', 'native-change'],
  data() {
    return { localValue: this.modelValue };
  },
  watch: {
    modelValue(value) {
      this.localValue = value;
    },
  },
  methods: {
    onUpdate(value) {
      this.localValue = value;
      this.$emit('update:modelValue', value);
      this.$emit('change', value);
    },
    onNativeChange(event) {
      this.$emit('native-change', event);
    },
  },
};
</script>
