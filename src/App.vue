<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi'
import { getCurrentWindow, type Window } from '@tauri-apps/api/window'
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
  checkExternalChanges,
} from './stores/tabs'

const showSettings = ref(false)
let unlistenDrop: (() => void) | undefined
let unlistenClose: (() => void) | undefined
let unlistenOpenFiles: (() => void) | undefined
let watchTimer: number | undefined

function onKeydown(e: KeyboardEvent) {
  // F3 是 WebView 原生"查找下一个"，交给编辑器处理
  if (e.key === 'F3') {
    e.preventDefault()
    return
  }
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
    // 阻止 WebView 原生页内查找，只用编辑器自己的搜索面板
    e.preventDefault()
    if (store.activeId) {
      getEditor()?.openSearch()
    }
  } else if (key === 'g' || key === 'p' || key === 'j' || key === 'u') {
    // 拦掉 WebView 原生的查找下一个/打印/下载栏/查看源码
    e.preventDefault()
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

interface WindowState {
  x: number
  y: number
  width: number
  height: number
  maximized: boolean
}

async function restoreWindowState(win: Window) {
  if (!settings.rememberWindowState) return
  try {
    const raw = await invoke<string | null>('storage_read', { name: 'window-state.json' })
    if (!raw) return
    const s: WindowState = JSON.parse(raw)
    if (Number.isFinite(s.x) && Number.isFinite(s.y) && s.width > 200 && s.height > 150) {
      await win.setPosition(new PhysicalPosition(s.x, s.y))
      await win.setSize(new PhysicalSize(s.width, s.height))
    }
    if (s.maximized) await win.maximize()
  } catch {
    // 状态文件损坏就用默认窗口
  }
}

async function saveWindowState(win: Window) {
  if (!settings.rememberWindowState) return
  try {
    const maximized = await win.isMaximized()
    let state: WindowState
    if (maximized) {
      // 最大化时保留上次记录的普通尺寸，只更新最大化标记
      const raw = await invoke<string | null>('storage_read', { name: 'window-state.json' })
      const prev = raw ? (JSON.parse(raw) as WindowState) : null
      state = prev ? { ...prev, maximized: true } : { x: 0, y: 0, width: 0, height: 0, maximized: true }
    } else {
      const pos = await win.outerPosition()
      const size = await win.outerSize()
      state = { x: pos.x, y: pos.y, width: size.width, height: size.height, maximized: false }
    }
    await invoke('storage_write', {
      name: 'window-state.json',
      content: JSON.stringify(state),
    })
  } catch {
    // 尽力而为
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

  const win = getCurrentWindow()
  await loadSettings()
  // 窗口初始保持隐藏，先完成尺寸、会话和启动文件恢复，避免标签逐个出现。
  await restoreWindowState(win)
  await restoreSession()
  try {
    const args = await invoke<string[]>('get_cli_args')
    if (args.length) await openPaths(args)
  } catch {
    // 忽略
  }
  await win.show().catch(() => {})
  await win.setFocus().catch(() => {})

  unlistenDrop = await getCurrentWebview().onDragDropEvent((e) => {
    if (e.payload.type === 'drop' && e.payload.paths.length) void openPaths(e.payload.paths)
  })

  // 第二个实例被启动时（例如双击关联文件），路径由 Rust 侧转发过来
  unlistenOpenFiles = await listen<string[]>('open-files', (e) => {
    if (e.payload?.length) void openPaths(e.payload)
  })

  // 外部修改检测：窗口获得焦点时检查，另每 5 秒轮询一次
  window.addEventListener('focus', onWindowFocus)
  watchTimer = window.setInterval(() => void checkExternalChanges(), 5000)

  unlistenClose = await win.onCloseRequested(async (e) => {
    // 拦截关闭：先把会话、笔记快照、窗口状态落盘，再真正销毁窗口
    e.preventDefault()
    try {
      await saveWindowState(win)
      await persistNow()
    } catch {
      // 尽力而为
    }
    void win.destroy()
  })
})

function onWindowFocus() {
  void checkExternalChanges()
}

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('wheel', onWheel)
  window.removeEventListener('focus', onWindowFocus)
  clearInterval(watchTimer)
  unlistenDrop?.()
  unlistenClose?.()
  unlistenOpenFiles?.()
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
