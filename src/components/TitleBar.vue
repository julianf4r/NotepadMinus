<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  Plus,
  X,
  Minus,
  Square,
  Copy,
  Sun,
  Moon,
  Settings,
  NotebookPen,
  FilePlus2,
  FolderOpen,
  Save,
  FileOutput,
} from '@lucide/vue'
import {
  store,
  activateTab,
  closeTab,
  newScratch,
  openFileDialog,
  saveTab,
  reorderTabs,
  getTabDisplayTitle,
} from '../stores/tabs'
import { resolvedTheme, toggleTheme } from '../stores/settings'

defineEmits<{ (e: 'open-settings'): void }>()

const win = getCurrentWindow()
const maximized = ref(false)
const tabsEl = ref<HTMLElement>()
const appMenuOpen = ref(false)
let unlisten: (() => void) | undefined

onMounted(async () => {
  maximized.value = await win.isMaximized().catch(() => false)
  unlisten = await win.onResized(async () => {
    maximized.value = await win.isMaximized().catch(() => false)
  })
})
onBeforeUnmount(() => unlisten?.())

/* 指针式标签排序：按住拖动，越过其他标签即交换位置 */
let draggingId: string | null = null

function onTabPointerDown(e: PointerEvent, id: string) {
  if (e.button !== 0) return
  draggingId = id
  activateTab(id)
}

function onTabPointerEnter(e: PointerEvent, overId: string) {
  if (!draggingId || draggingId === overId || e.buttons !== 1) return
  const from = store.tabs.findIndex((t) => t.id === draggingId)
  const to = store.tabs.findIndex((t) => t.id === overId)
  reorderTabs(from, to)
}

function clearDragging() {
  draggingId = null
}

function onDocumentMouseDown(e: MouseEvent) {
  if (!(e.target as HTMLElement).closest('.app-menu-wrap')) appMenuOpen.value = false
}

function onDocumentKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') appMenuOpen.value = false
}

onMounted(() => {
  window.addEventListener('pointerup', clearDragging)
  document.addEventListener('mousedown', onDocumentMouseDown)
  document.addEventListener('keydown', onDocumentKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('pointerup', clearDragging)
  document.removeEventListener('mousedown', onDocumentMouseDown)
  document.removeEventListener('keydown', onDocumentKeydown)
})

function onMiddleClick(e: MouseEvent, id: string) {
  if (e.button === 1) {
    e.preventDefault()
    void closeTab(id)
  }
}

function onTabsWheel(e: WheelEvent) {
  const el = e.currentTarget as HTMLElement
  if (el.scrollWidth <= el.clientWidth) return

  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
  if (delta === 0) return
  e.preventDefault()
  el.scrollLeft += delta
}

function createNoteFromMenu() {
  appMenuOpen.value = false
  newScratch()
}

function openFileFromMenu() {
  appMenuOpen.value = false
  void openFileDialog()
}

function saveFromMenu(saveAs = false) {
  appMenuOpen.value = false
  if (store.activeId) void saveTab(store.activeId, saveAs)
}

function closeFromMenu() {
  appMenuOpen.value = false
  if (store.activeId) void closeTab(store.activeId)
}

watch(
  () => store.activeId,
  async () => {
    await nextTick()
    tabsEl.value
      ?.querySelector<HTMLElement>('.tab.active')
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
  }
)
</script>

<template>
  <header class="titlebar">
    <div class="app-menu-wrap">
      <button
        class="app-icon"
        :class="{ active: appMenuOpen }"
        title="文件菜单"
        :aria-expanded="appMenuOpen"
        @click="appMenuOpen = !appMenuOpen"
      >
        <NotebookPen :size="15" />
      </button>
      <div v-if="appMenuOpen" class="app-menu">
        <button class="app-menu-item" @click="createNoteFromMenu">
          <FilePlus2 :size="15" />
          <span>新建笔记</span>
          <kbd>Ctrl+T</kbd>
        </button>
        <button class="app-menu-item" @click="openFileFromMenu">
          <FolderOpen :size="15" />
          <span>打开文件</span>
          <kbd>Ctrl+O</kbd>
        </button>
        <div class="app-menu-separator" />
        <button class="app-menu-item" :disabled="!store.activeId" @click="saveFromMenu()">
          <Save :size="15" />
          <span>保存</span>
          <kbd>Ctrl+S</kbd>
        </button>
        <button class="app-menu-item" :disabled="!store.activeId" @click="saveFromMenu(true)">
          <FileOutput :size="15" />
          <span>另存为</span>
          <kbd>Ctrl+Shift+S</kbd>
        </button>
        <div class="app-menu-separator" />
        <button class="app-menu-item" :disabled="!store.activeId" @click="closeFromMenu">
          <X :size="15" />
          <span>关闭当前标签</span>
          <kbd>Ctrl+W</kbd>
        </button>
      </div>
    </div>
    <div ref="tabsEl" class="tabs" data-tauri-drag-region @wheel="onTabsWheel">
      <div
        v-for="tab in store.tabs"
        :key="tab.id"
        class="tab"
        :class="{ active: tab.id === store.activeId }"
        :title="tab.path ?? getTabDisplayTitle(tab)"
        @pointerdown="onTabPointerDown($event, tab.id)"
        @pointerenter="onTabPointerEnter($event, tab.id)"
        @mousedown="onMiddleClick($event, tab.id)"
      >
        <span class="tab-title">{{ getTabDisplayTitle(tab) }}</span>
        <span v-if="tab.kind === 'file' && tab.dirty" class="dirty-dot" />
        <button class="tab-close" title="关闭 (Ctrl+W)" @click.stop="closeTab(tab.id)" @pointerdown.stop>
          <X :size="13" />
        </button>
      </div>
      <button class="icon-btn new-tab" title="新建笔记 (Ctrl+T)" @click="newScratch()">
        <Plus :size="16" />
      </button>
    </div>
    <div class="drag-space" data-tauri-drag-region />
    <div class="actions">
      <button
        class="icon-btn"
        :title="resolvedTheme === 'dark' ? '切换到亮色主题' : '切换到暗色主题'"
        @click="toggleTheme"
      >
        <Sun v-if="resolvedTheme === 'dark'" :size="15" />
        <Moon v-else :size="15" />
      </button>
      <button class="icon-btn" title="设置" @click="$emit('open-settings')">
        <Settings :size="15" />
      </button>
    </div>
    <div class="win-controls">
      <button class="win-btn" title="最小化" @click="win.minimize()"><Minus :size="15" /></button>
      <button class="win-btn" :title="maximized ? '还原' : '最大化'" @click="win.toggleMaximize()">
        <Copy v-if="maximized" :size="12" />
        <Square v-else :size="11" />
      </button>
      <button class="win-btn close" title="关闭" @click="win.close()"><X :size="16" /></button>
    </div>
  </header>
</template>

<style scoped>
.titlebar {
  height: var(--titlebar-h);
  display: flex;
  align-items: stretch;
  background: var(--bg);
  flex-shrink: 0;
  position: relative;
  z-index: 50;
}
.app-menu-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}
.app-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 30px;
  margin: 0 5px 0 7px;
  border-radius: 7px;
  color: var(--accent);
}
.app-icon:hover,
.app-icon.active {
  background: var(--bg-hover);
}
.app-menu {
  position: absolute;
  top: 38px;
  left: 7px;
  width: 230px;
  padding: 5px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-radius: 9px;
  box-shadow: var(--popup-shadow);
}
.app-menu-item {
  width: 100%;
  height: 32px;
  display: grid;
  grid-template-columns: 20px 1fr auto;
  align-items: center;
  gap: 7px;
  padding: 0 9px;
  border-radius: 6px;
  color: var(--fg);
  text-align: left;
  font-size: 12.5px;
}
.app-menu-item:hover:not(:disabled) {
  background: var(--bg-hover);
}
.app-menu-item:disabled {
  color: var(--fg-faint);
  cursor: default;
}
.app-menu-item kbd {
  color: var(--fg-faint);
  font: inherit;
  font-size: 11px;
}
.app-menu-separator {
  height: 1px;
  margin: 4px 7px;
  background: var(--border);
}
.tabs {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
}
.tabs::-webkit-scrollbar {
  display: none;
}
.tab {
  height: 34px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px 0 14px;
  border-radius: 8px 8px 0 0;
  color: var(--fg-muted);
  max-width: 240px;
  min-width: 120px;
  flex: 1 1 180px;
  position: relative;
}
.tab:hover {
  background: var(--bg-hover);
  color: var(--fg);
}
.tab.active {
  background: var(--bg-editor);
  color: var(--fg);
}
.tab-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
}
.dirty-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
  flex-shrink: 0;
}
.tab-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  color: var(--fg-faint);
  opacity: 0;
  flex-shrink: 0;
}
.tab:hover .tab-close,
.tab.active .tab-close {
  opacity: 1;
}
.tab-close:hover {
  background: var(--bg-active);
  color: var(--fg);
}
.icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 7px;
  color: var(--fg-muted);
  align-self: center;
  flex-shrink: 0;
  margin: 0 2px;
}
.icon-btn:hover {
  background: var(--bg-hover);
  color: var(--fg);
}
/* 加号和标签同高、贴底，图标与标签文字/叉号水平对齐 */
.new-tab {
  height: 34px;
  width: 32px;
  align-self: flex-end;
  margin: 0 0 0 2px;
  border-radius: 8px 8px 0 0;
}
.drag-space {
  flex: 0 0 24px;
}
.actions {
  display: flex;
  align-items: center;
  padding-right: 6px;
}
.win-controls {
  display: flex;
  align-items: stretch;
}
.win-btn {
  width: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--fg-muted);
  border-radius: 0;
}
.win-btn:hover {
  background: var(--bg-hover);
  color: var(--fg);
}
.win-btn.close:hover {
  background: var(--danger);
  color: #fff;
}
</style>
