<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import TitleBar from './components/TitleBar.vue'
import EditorPane from './components/EditorPane.vue'
import StatusBar from './components/StatusBar.vue'
import EmptyState from './components/EmptyState.vue'
import SettingsPanel from './components/SettingsPanel.vue'
import { loadSettings, settings } from './stores/settings'
import {
  store,
  activeTab,
  newScratch,
  closeTab,
  openFileDialog,
  saveTab,
  cycleTab,
  restoreSession,
  openPaths,
  persistNow,
  getEditor,
} from './stores/tabs'

const showSettings = ref(false)
let unlistenDrop: (() => void) | undefined
let unlistenClose: (() => void) | undefined

function onKeydown(e: KeyboardEvent) {
  if (!e.ctrlKey && !e.metaKey) return
  const key = e.key.toLowerCase()
  if (key === 't') {
    e.preventDefault()
    newScratch()
  } else if (key === 'w') {
    e.preventDefault()
    if (store.activeId) void closeTab(store.activeId)
  } else if (key === 'o') {
    e.preventDefault()
    void openFileDialog()
  } else if (key === 's') {
    e.preventDefault()
    if (store.activeId) void saveTab(store.activeId, e.shiftKey)
  } else if (key === 'tab') {
    e.preventDefault()
    cycleTab(e.shiftKey ? -1 : 1)
  } else if (key === 'f') {
    if (store.activeId) getEditor()?.openSearch()
  } else if (key === '=' || key === '+') {
    e.preventDefault()
    settings.fontSize = Math.min(32, settings.fontSize + 1)
  } else if (key === '-') {
    e.preventDefault()
    settings.fontSize = Math.max(9, settings.fontSize - 1)
  } else if (key === '0') {
    e.preventDefault()
    settings.fontSize = 15
  }
}

function onWheel(e: WheelEvent) {
  if (!e.ctrlKey) return
  e.preventDefault()
  const delta = e.deltaY > 0 ? -1 : 1
  settings.fontSize = Math.min(32, Math.max(9, settings.fontSize + delta))
}

onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('wheel', onWheel, { passive: false })

  await loadSettings()
  await restoreSession()
  try {
    const args = await invoke<string[]>('get_cli_args')
    if (args.length) await openPaths(args)
  } catch {
    // 忽略
  }

  unlistenDrop = await getCurrentWebview().onDragDropEvent((e) => {
    if (e.payload.type === 'drop' && e.payload.paths.length) void openPaths(e.payload.paths)
  })

  const win = getCurrentWindow()
  unlistenClose = await win.onCloseRequested(async (e) => {
    // 拦截关闭：先把会话与笔记快照落盘，再真正销毁窗口
    e.preventDefault()
    try {
      await persistNow()
    } catch {
      // 尽力而为
    }
    void win.destroy()
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('wheel', onWheel)
  unlistenDrop?.()
  unlistenClose?.()
})
</script>

<template>
  <div class="app-shell">
    <TitleBar @open-settings="showSettings = true" />
    <main class="main">
      <EditorPane />
      <EmptyState v-if="store.tabs.length === 0" />
    </main>
    <StatusBar v-if="activeTab" />
    <SettingsPanel v-if="showSettings" @close="showSettings = false" />
  </div>
</template>

<style scoped>
.app-shell {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.main {
  flex: 1;
  min-height: 0;
  position: relative;
  background: var(--bg-editor);
}
</style>
