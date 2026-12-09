<template>
  <BFormCheckbox
    :model-value="localValue"
    :unchecked-value="uncheckedValue"
    @update:model-value="onUpdate"
    @change="onNativeChange"
  >
    <!-- Only the slots the caller fills are forwarded: an empty default slot would still count as a label. -->
    <template v-for="(_slot, name) in $slots" #[name]="scope">
      <slot :name="name" v-bind="scope || {}" />
    </template>
  </BFormCheckbox>
</template>

<script>
// Checkbox wrapper (UI-03, C5). BFormCheckbox declares only update:modelValue and
// update:indeterminate, so a page's `@change` lands on the <input> as a native DOM listener and
// receives an Event; Vue 2 handlers (`@change="onChange('all', $event)"`) expect the new VALUE.
// The wrapper owns that plumbing:
//  - `change` carries the new value: a boolean (or the value / unchecked-value) for a single
//    checkbox, the new array when v-model is an array and `value` marks this box's entry;
//  - the DOM event is re-emitted as `native-change`;
//  - `update:modelValue` is emitted with the same value, so v-model works for booleans, arrays and
//    `value` / `unchecked-value` pairs;
//  - `unchecked-value` defaults to false (Vue 2), so an unchecked box is false, not undefined;
//  - the wrapper keeps its own copy of the model, so a box with no v-model still toggles.
// `value`, `disabled`, `aria-label`, `switch`, `id` and the rest fall through to BFormCheckbox
// (data-cy lands on the <input>, class on its wrapper element). Neither change nor native-change
// fires for a disabled box: the browser does not toggle it.
export default {
  name: 'AppCheckbox',
  props: {
    modelValue: {
      type: [Boolean, Array, Set, String, Number, Object],
      default: undefined,
    },
    uncheckedValue: {
      type: [Boolean, String, Number, Object, Array],
      default: false,
    },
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
