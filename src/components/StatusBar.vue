<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Lock, WrapText, ChevronRight } from '@lucide/vue'
import {
  activeTab,
  cursor,
  setLanguage,
  setLineEnding,
  reopenWithEncoding,
  saveWithEncoding,
} from '../stores/tabs'
import { settings } from '../stores/settings'
import { encodings, encodingLabel } from '../core/encodings'
import { allLanguageNames } from '../core/languages'
import type { LineEnding } from '../core/types'

type MenuName = 'lang' | 'enc' | 'le' | 'tab'
const menu = ref<MenuName | null>(null)
const encStage = ref<'actions' | 'reopen' | 'save'>('actions')
const langFilter = ref('')

function toggleMenu(m: MenuName) {
  menu.value = menu.value === m ? null : m
  encStage.value = 'actions'
  langFilter.value = ''
}

function onDocMouseDown(e: MouseEvent) {
  if (!(e.target as HTMLElement).closest('.sb-menu-wrap')) menu.value = null
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') menu.value = null
}
onMounted(() => {
  document.addEventListener('mousedown', onDocMouseDown)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocMouseDown)
  document.removeEventListener('keydown', onKey)
})

const filteredLangs = computed(() => {
  const q = langFilter.value.trim().toLowerCase()
  if (!q) return allLanguageNames
  return allLanguageNames.filter((n) => n.toLowerCase().includes(q))
})

function pickLang(name: string | null) {
  if (activeTab.value) setLanguage(activeTab.value.id, name)
  menu.value = null
}

function pickEncoding(id: string) {
  const tab = activeTab.value
  if (tab) {
    if (encStage.value === 'reopen') void reopenWithEncoding(tab.id, id)
    else void saveWithEncoding(tab.id, id)
  }
  menu.value = null
}

function pickLineEnding(le: LineEnding) {
  if (activeTab.value) setLineEnding(activeTab.value.id, le)
  menu.value = null
}

function pickTabSize(n: number) {
  settings.tabSize = n
  menu.value = null
}
</script>

<template>
  <footer class="statusbar">
    <div class="left">
      <span class="sb-item plain">行 {{ cursor.line }}，列 {{ cursor.col }}</span>
      <span class="sb-item plain">
        {{ cursor.selected > 0 ? `选中 ${cursor.selected} 字符` : `${cursor.total} 字符` }}
      </span>
      <span v-if="activeTab?.readOnly" class="sb-item plain readonly">
        <Lock :size="11" /> 只读
      </span>
    </div>
    <div class="right">
      <button
        class="sb-item"
        :class="{ on: settings.wordWrap }"
        title="自动换行"
        @click="settings.wordWrap = !settings.wordWrap"
      >
        <WrapText :size="13" />
      </button>

      <div class="sb-menu-wrap">
        <button class="sb-item" title="Tab 宽度" @click="toggleMenu('tab')">
          Tab: {{ settings.tabSize }}
        </button>
        <div v-if="menu === 'tab'" class="sb-menu">
          <button
            v-for="n in [2, 4, 8]"
            :key="n"
            class="sb-menu-item"
            :class="{ current: settings.tabSize === n }"
            @click="pickTabSize(n)"
          >
            Tab 宽度: {{ n }}
          </button>
        </div>
      </div>

      <div class="sb-menu-wrap">
        <button class="sb-item" title="换行符" @click="toggleMenu('le')">
          {{ activeTab?.lineEnding }}
        </button>
        <div v-if="menu === 'le'" class="sb-menu">
          <button
            v-for="le in (['CRLF', 'LF'] as LineEnding[])"
            :key="le"
            class="sb-menu-item"
            :class="{ current: activeTab?.lineEnding === le }"
            @click="pickLineEnding(le)"
          >
            {{ le }} {{ le === 'CRLF' ? '(Windows)' : '(Unix)' }}
          </button>
        </div>
      </div>

      <div class="sb-menu-wrap">
        <button class="sb-item" title="编码" @click="toggleMenu('enc')">
          {{ encodingLabel(activeTab?.encoding ?? 'utf-8') }}
        </button>
        <div v-if="menu === 'enc'" class="sb-menu wide">
          <template v-if="encStage === 'actions'">
            <button
              v-if="activeTab?.kind === 'file'"
              class="sb-menu-item"
              @click="encStage = 'reopen'"
            >
              使用编码重新打开<ChevronRight :size="13" />
            </button>
            <button class="sb-menu-item" @click="encStage = 'save'">
              使用编码保存<ChevronRight :size="13" />
            </button>
          </template>
          <template v-else>
            <div class="sb-menu-title">
              {{ encStage === 'reopen' ? '使用编码重新打开' : '使用编码保存' }}
            </div>
            <button
              v-for="enc in encodings"
              :key="enc.id"
              class="sb-menu-item"
              :class="{ current: activeTab?.encoding.toLowerCase() === enc.id }"
              @click="pickEncoding(enc.id)"
            >
              {{ enc.label }}
            </button>
          </template>
        </div>
      </div>

      <div class="sb-menu-wrap">
        <button class="sb-item" title="语法高亮语言" @click="toggleMenu('lang')">
          {{ activeTab?.language ?? '纯文本' }}
        </button>
        <div v-if="menu === 'lang'" class="sb-menu wide">
          <input
            v-model="langFilter"
            class="sb-filter"
            placeholder="搜索语言…"
            @mousedown.stop
          />
          <div class="sb-menu-scroll">
            <button
              class="sb-menu-item"
              :class="{ current: !activeTab?.language }"
              @click="pickLang(null)"
            >
              纯文本
            </button>
            <button
              v-for="name in filteredLangs"
              :key="name"
              class="sb-menu-item"
              :class="{ current: activeTab?.language === name }"
              @click="pickLang(name)"
            >
              {{ name }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.statusbar {
  height: var(--statusbar-h);
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--bg);
  border-top: 1px solid var(--border);
  padding: 0 8px;
  flex-shrink: 0;
  font-size: 11.5px;
  color: var(--fg-muted);
}
.left,
.right {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 100%;
}
.sb-item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  height: 20px;
  border-radius: 5px;
  color: var(--fg-muted);
  font-size: 11.5px;
  white-space: nowrap;
}
button.sb-item:hover {
  background: var(--bg-hover);
  color: var(--fg);
}
.sb-item.on {
  color: var(--accent);
}
.sb-item.plain {
  cursor: default;
}
.readonly {
  color: var(--syn-number);
}
.sb-menu-wrap {
  position: relative;
  height: 100%;
  display: flex;
  align-items: center;
}
.sb-menu {
  position: absolute;
  bottom: calc(100% + 6px);
  right: 0;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-radius: 9px;
  box-shadow: var(--popup-shadow);
  min-width: 180px;
  padding: 4px;
  z-index: 100;
}
.sb-menu.wide {
  min-width: 220px;
}
.sb-menu-scroll {
  max-height: 290px;
  overflow-y: auto;
}
.sb-menu-title {
  padding: 6px 10px 4px;
  font-size: 11px;
  color: var(--fg-faint);
}
.sb-menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  text-align: left;
  padding: 5px 10px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--fg);
  white-space: nowrap;
}
.sb-menu-item:hover {
  background: var(--bg-hover);
}
.sb-menu-item.current {
  color: var(--accent);
  background: var(--accent-soft);
}
.sb-filter {
  width: calc(100% - 8px);
  margin: 4px;
  padding: 5px 9px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-editor);
  color: var(--fg);
  font-size: 12px;
  outline: none;
}
.sb-filter:focus {
  border-color: var(--accent);
}
</style>
