<script setup lang="ts">
import { NotebookPen } from '@lucide/vue'
</script>

<template>
  <div class="empty">
    <div class="card">
      <NotebookPen :size="42" class="logo" />
      <h1>NotepadMinus</h1>
      <div class="hints">
        <div class="hint"><span>新建临时笔记</span><span class="keys"><kbd>Ctrl</kbd><kbd>T</kbd></span></div>
        <div class="hint"><span>打开文件</span><span class="keys"><kbd>Ctrl</kbd><kbd>O</kbd></span></div>
        <div class="hint"><span>保存</span><span class="keys"><kbd>Ctrl</kbd><kbd>S</kbd></span></div>
        <div class="hint"><span>查找替换</span><span class="keys"><kbd>Ctrl</kbd><kbd>F</kbd></span></div>
      </div>
      <p class="drop-hint">也可以把文件拖进窗口直接打开</p>
    </div>
  </div>
</template>

<style scoped>
.empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-editor);
}
.card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding-bottom: 6vh;
}
.logo {
  color: var(--accent);
  opacity: 0.9;
}
h1 {
  font-size: 19px;
  font-weight: 600;
  letter-spacing: 0.5px;
  color: var(--fg);
  margin-bottom: 10px;
}
.hints {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 230px;
}
.hint {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--fg-muted);
  font-size: 13px;
}
.keys {
  display: flex;
  gap: 4px;
}
kbd {
  font-family: inherit;
  font-size: 11px;
  color: var(--fg-muted);
  background: var(--bg-hover);
  border: 1px solid var(--border);
  border-radius: 5px;
  padding: 2px 7px;
}
.drop-hint {
  margin-top: 18px;
  font-size: 12px;
  color: var(--fg-faint);
}
</style>
