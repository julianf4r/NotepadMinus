<script setup lang="ts">
import { X } from '@lucide/vue'
import { settings, resetSettings } from '../stores/settings'
import { encodings } from '../core/encodings'

defineEmits<{ (e: 'close'): void }>()
</script>

<template>
  <div class="overlay" @mousedown.self="$emit('close')">
    <div class="panel">
      <header>
        <h2>设置</h2>
        <button class="close-btn" @click="$emit('close')"><X :size="16" /></button>
      </header>
      <div class="rows">
        <label class="row">
          <span>主题</span>
          <select v-model="settings.theme">
            <option value="system">跟随系统</option>
            <option value="light">亮色</option>
            <option value="dark">暗色</option>
          </select>
        </label>
        <label class="row">
          <span>编辑器字体</span>
          <input v-model="settings.fontFamily" type="text" spellcheck="false" />
        </label>
        <label class="row">
          <span>字号</span>
          <input v-model.number="settings.fontSize" type="number" min="9" max="32" />
        </label>
        <label class="row">
          <span>Tab 宽度</span>
          <select v-model.number="settings.tabSize">
            <option :value="2">2</option>
            <option :value="4">4</option>
            <option :value="8">8</option>
          </select>
        </label>
        <label class="row">
          <span>自动换行</span>
          <input v-model="settings.wordWrap" type="checkbox" />
        </label>
        <label class="row">
          <span>新文件默认编码</span>
          <select v-model="settings.defaultEncoding">
            <option v-for="e in encodings" :key="e.id" :value="e.id">{{ e.label }}</option>
          </select>
        </label>
        <label class="row">
          <span>新文件默认换行符</span>
          <select v-model="settings.defaultLineEnding">
            <option value="CRLF">CRLF (Windows)</option>
            <option value="LF">LF (Unix)</option>
          </select>
        </label>
      </div>
      <footer>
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
  width: 420px;
  max-width: calc(100vw - 40px);
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--popup-shadow);
  overflow: hidden;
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
input[type='number'],
select {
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
input:focus,
select:focus {
  border-color: var(--accent);
}
input[type='checkbox'] {
  accent-color: var(--accent);
  width: 16px;
  height: 16px;
}
footer {
  padding: 8px 18px 16px;
  display: flex;
  justify-content: flex-end;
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
