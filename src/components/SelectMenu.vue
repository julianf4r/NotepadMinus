<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, ChevronDown } from '@lucide/vue'

export interface SelectOption {
  value: string | number
  label: string
}

const props = defineProps<{
  modelValue: string | number
  options: SelectOption[]
}>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string | number): void }>()

const open = ref(false)
const root = ref<HTMLElement>()

const current = computed(() => props.options.find((o) => o.value === props.modelValue))

function pick(v: string | number) {
  emit('update:modelValue', v)
  open.value = false
}

function onDocMouseDown(e: MouseEvent) {
  if (root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
onMounted(() => {
  document.addEventListener('mousedown', onDocMouseDown)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocMouseDown)
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div ref="root" class="sel">
    <button type="button" class="sel-btn" :class="{ open }" @click="open = !open">
      <span class="sel-label">{{ current?.label ?? modelValue }}</span>
      <ChevronDown :size="14" class="chev" :class="{ up: open }" />
    </button>
    <div v-if="open" class="sel-menu">
      <button
        v-for="o in options"
        :key="o.value"
        type="button"
        class="sel-item"
        :class="{ current: o.value === modelValue }"
        @click="pick(o.value)"
      >
        <span>{{ o.label }}</span>
        <Check v-if="o.value === modelValue" :size="14" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.sel {
  position: relative;
  min-width: 132px;
}
.sel-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 5px 8px 5px 10px;
  background: var(--bg-editor);
  border: 1px solid var(--border);
  border-radius: 7px;
  color: var(--fg);
  font-size: 12.5px;
  text-align: left;
}
.sel-btn:hover {
  border-color: var(--fg-faint);
}
.sel-btn.open {
  border-color: var(--accent);
}
.sel-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chev {
  color: var(--fg-muted);
  flex-shrink: 0;
  transition: transform 0.15s;
}
.chev.up {
  transform: rotate(180deg);
}
.sel-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  min-width: 100%;
  max-height: 260px;
  overflow-y: auto;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-radius: 9px;
  box-shadow: var(--popup-shadow);
  padding: 4px;
  z-index: 300;
}
.sel-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  text-align: left;
  padding: 5px 10px;
  border-radius: 6px;
  font-size: 12.5px;
  color: var(--fg);
  white-space: nowrap;
}
.sel-item:hover {
  background: var(--bg-hover);
}
.sel-item.current {
  color: var(--accent);
  background: var(--accent-soft);
}
</style>
