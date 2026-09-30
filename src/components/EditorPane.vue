<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Code, Columns2, Eye } from '@lucide/vue'
import { EditorManager } from '../core/cm'
import {
  registerEditor,
  markDirty,
  updateCursor,
  store,
  activeTab,
  setViewMode,
} from '../stores/tabs'
import { settings } from '../stores/settings'
import MarkdownPreview from './MarkdownPreview.vue'

const host = ref<HTMLElement>()
const previewRef = ref<InstanceType<typeof MarkdownPreview>>()
const previewText = ref('')
let mgr: EditorManager | null = null
let previewTimer: number | undefined

const isMarkdown = computed(() => {
  const tab = activeTab.value
  if (!tab) return false
  return tab.language === 'Markdown' || tab.title.toLowerCase().endsWith('.md')
})
const showPreview = computed(
  () => isMarkdown.value && activeTab.value!.viewMode !== 'source'
)
const showSource = computed(
  () => !isMarkdown.value || activeTab.value?.viewMode !== 'preview'
)

const editorVars = computed(() => ({
  '--editor-font-size': `${settings.fontSize}px`,
  '--editor-font': settings.fontFamily,
}))

function refreshPreview(immediate = false) {
  clearTimeout(previewTimer)
  previewTimer = window.setTimeout(
    () => {
      if (mgr && store.activeId && showPreview.value)
        previewText.value = mgr.getText(store.activeId)
    },
    immediate ? 0 : 150
  )
}

function onEditorScroll() {
  if (!mgr || activeTab.value?.viewMode !== 'split' || !isMarkdown.value) return
  const sd = mgr.view.scrollDOM
  const ratio = sd.scrollTop / Math.max(1, sd.scrollHeight - sd.clientHeight)
  const pv = previewRef.value?.el
  if (pv) pv.scrollTop = ratio * (pv.scrollHeight - pv.clientHeight)
}

onMounted(() => {
  mgr = new EditorManager(host.value!, {
    onDocChanged: (id) => {
      markDirty(id)
      if (showPreview.value) refreshPreview()
    },
    onSelectionChanged: () => updateCursor(),
  })
  registerEditor(mgr)
  mgr.applyConfig({
    tabSize: settings.tabSize,
    insertSpaces: settings.insertSpaces,
    wrap: settings.wordWrap,
    readOnly: false,
  })
  mgr.view.scrollDOM.addEventListener('scroll', onEditorScroll)
})

onBeforeUnmount(() => {
  mgr?.destroy()
})

watch(
  () => [store.activeId, activeTab.value?.viewMode, isMarkdown.value] as const,
  () => refreshPreview(true)
)

watch(
  () => [settings.tabSize, settings.insertSpaces, settings.wordWrap] as const,
  () => {
    if (activeTab.value)
      mgr?.applyConfig({
        tabSize: settings.tabSize,
        insertSpaces: settings.insertSpaces,
        wrap: settings.wordWrap,
        readOnly: activeTab.value.readOnly,
      })
  }
)

watch(
  () => [settings.fontSize, settings.fontFamily] as const,
  () => mgr?.requestMeasure()
)
</script>

<template>
  <div class="editor-wrap" :style="editorVars">
    <div v-show="showSource" ref="host" class="cm-host" />
    <MarkdownPreview
      v-if="showPreview"
      ref="previewRef"
      class="preview"
      :class="{ split: activeTab?.viewMode === 'split' }"
      :text="previewText"
    />
    <div v-if="isMarkdown && activeTab" class="view-toggle">
      <button
        :class="{ on: activeTab.viewMode === 'source' }"
        title="仅源码"
        @click="setViewMode(activeTab.id, 'source')"
      >
        <Code :size="14" />
      </button>
      <button
        :class="{ on: activeTab.viewMode === 'split' }"
        title="分屏预览"
        @click="setViewMode(activeTab.id, 'split')"
      >
        <Columns2 :size="14" />
      </button>
      <button
        :class="{ on: activeTab.viewMode === 'preview' }"
        title="仅预览"
        @click="setViewMode(activeTab.id, 'preview')"
      >
        <Eye :size="14" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.editor-wrap {
  height: 100%;
  display: flex;
  background: var(--bg-editor);
  position: relative;
}
.cm-host {
  flex: 1;
  min-width: 0;
  height: 100%;
}
.cm-host :deep(.cm-editor) {
  height: 100%;
}
.preview {
  flex: 1;
  min-width: 0;
  height: 100%;
}
.preview.split {
  border-left: 1px solid var(--border);
}
.view-toggle {
  position: absolute;
  top: 8px;
  right: 16px;
  display: flex;
  gap: 2px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 2px;
  z-index: 10;
  opacity: 0.55;
  transition: opacity 0.15s;
}
.view-toggle:hover {
  opacity: 1;
}
.view-toggle button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 24px;
  border-radius: 6px;
  color: var(--fg-muted);
}
.view-toggle button:hover {
  background: var(--bg-hover);
  color: var(--fg);
}
.view-toggle button.on {
  background: var(--accent-soft);
  color: var(--accent);
}
</style>
