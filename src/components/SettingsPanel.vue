<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getVersion } from '@tauri-apps/api/app'
import { X } from '@lucide/vue'
import { settings, resetSettings } from '../stores/settings'
import { encodings } from '../core/encodings'
import SelectMenu from './SelectMenu.vue'
import ToggleSwitch from './ToggleSwitch.vue'

defineEmits<{ (e: 'close'): void }>()

const versionLabel = ref('读取中…')

onMounted(async () => {
  versionLabel.value = await getVersion()
    .then((version) => `v${version}`)
    .catch(() => '未知')
})

const themeOptions = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '亮色' },
  { value: 'dark', label: '暗色' },
]
const tabSizeOptions = [
  { value: 2, label: '2' },
  { value: 4, label: '4' },
  { value: 8, label: '8' },
]
const encodingOptions = encodings.map((e) => ({ value: e.id, label: e.label }))
const lineEndingOptions = [
  { value: 'CRLF', label: 'CRLF (Windows)' },
  { value: 'LF', label: 'LF (Unix)' },
]
</script>

<template>
  <div class="overlay" @mousedown.self="$emit('close')">
    <div class="panel">
      <header>
        <h2>设置</h2>
        <button class="close-btn" @click="$emit('close')"><X :size="16" /></button>
      </header>
      <div class="rows">
        <div class="row">
          <span>主题</span>
          <SelectMenu
            :model-value="settings.theme"
            :options="themeOptions"
            @update:model-value="settings.theme = $event as typeof settings.theme"
          />
        </div>
        <label class="row">
          <span>编辑器字体</span>
          <input v-model="settings.fontFamily" type="text" spellcheck="false" />
        </label>
        <label class="row">
          <span>字号</span>
          <input v-model.number="settings.fontSize" type="number" min="9" max="32" />
        </label>
        <div class="row">
          <span>Tab 宽度</span>
          <SelectMenu
            :model-value="settings.tabSize"
            :options="tabSizeOptions"
            @update:model-value="settings.tabSize = Number($event)"
          />
        </div>
        <div class="row">
          <span>自动将 Tab 转为空格</span>
          <ToggleSwitch v-model="settings.insertSpaces" />
        </div>
        <div class="row">
          <span>自动换行</span>
          <ToggleSwitch v-model="settings.wordWrap" />
        </div>
        <div class="row">
          <span>启动时恢复上次打开的文件</span>
          <ToggleSwitch v-model="settings.restoreFileTabs" />
        </div>
        <div class="row">
          <span>记住窗口大小和位置</span>
          <ToggleSwitch v-model="settings.rememberWindowState" />
        </div>
        <div class="row">
          <span>新文件默认编码</span>
          <SelectMenu
            :model-value="settings.defaultEncoding"
            :options="encodingOptions"
            @update:model-value="settings.defaultEncoding = String($event)"
          />
        </div>
        <div class="row">
          <span>新文件默认换行符</span>
          <SelectMenu
            :model-value="settings.defaultLineEnding"
            :options="lineEndingOptions"
            @update:model-value="settings.defaultLineEnding = $event as typeof settings.defaultLineEnding"
          />
        </div>
      </div>
      <footer>
        <span class="version">版本 {{ versionLabel }}</span>
        <button class="reset" @click="resetSettings">恢复默认</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 200;
}
.panel {
  width: 430px;
  max-width: calc(100vw - 40px);
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--popup-shadow);
  overflow: visible;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px 10px;
}
h2 {
  font-size: 15px;
  font-weight: 600;
}
.close-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  color: var(--fg-muted);
}
.close-btn:hover {
  background: var(--bg-hover);
  color: var(--fg);
}
.rows {
  padding: 4px 18px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 7px 0;
  font-size: 13px;
  color: var(--fg);
}
.row > span {
  flex-shrink: 0;
  color: var(--fg-muted);
}
input[type='text'] {
  flex: 1;
  min-width: 0;
}
input[type='text'],
input[type='number'] {
  background: var(--bg-editor);
  border: 1px solid var(--border);
  border-radius: 7px;
  color: var(--fg);
  padding: 5px 9px;
  font-size: 12.5px;
  outline: none;
  font-family: inherit;
}
input[type='number'] {
  width: 64px;
}
input:focus {
  border-color: var(--accent);
}
footer {
  padding: 8px 18px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.version {
  font-size: 12px;
  color: var(--fg-faint);
}
.reset {
  font-size: 12.5px;
  color: var(--fg-muted);
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: 7px;
}
.reset:hover {
  background: var(--bg-hover);
  color: var(--fg);
}
</style>
