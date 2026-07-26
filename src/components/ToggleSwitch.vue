<script setup lang="ts">
defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: boolean): void }>()
</script>

<template>
  <button
    type="button"
    class="toggle"
    :class="{ on: modelValue }"
    role="switch"
    :aria-checked="modelValue"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="knob" />
  </button>
</template>

<style scoped>
.toggle {
  width: 38px;
  height: 22px;
  border-radius: 11px;
  background: var(--bg-active);
  border: 1px solid var(--border);
  position: relative;
  padding: 0;
  flex-shrink: 0;
  transition: background 0.18s, border-color 0.18s;
}
.toggle:hover {
  border-color: var(--fg-faint);
}
.toggle.on {
  background: var(--accent);
  border-color: var(--accent);
}
.knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  transition: left 0.18s;
}
.toggle.on .knob {
  left: 18px;
}
</style>
