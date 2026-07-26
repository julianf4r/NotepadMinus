<script setup lang="ts">
import { computed, ref } from 'vue'
import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import { openUrl } from '@tauri-apps/plugin-opener'

const props = defineProps<{ text: string }>()

const md = new MarkdownIt({ html: false, linkify: true }).use(taskLists)
const html = computed(() => md.render(props.text))

const el = ref<HTMLElement>()
defineExpose({ el })

function onClick(e: MouseEvent) {
  const a = (e.target as HTMLElement).closest('a')
  if (!a) return
  e.preventDefault()
  const href = a.getAttribute('href') ?? ''
  if (/^https?:\/\//i.test(href)) void openUrl(href).catch(() => {})
}
</script>

<template>
  <div ref="el" class="markdown-body" @click="onClick" v-html="html" />
</template>

<style>
.markdown-body {
  overflow-y: auto;
  padding: 24px 32px 40vh;
  font-family: 'Segoe UI Variable', 'Segoe UI', 'Microsoft YaHei UI', system-ui, sans-serif;
  font-size: 14.5px;
  line-height: 1.75;
  color: var(--fg);
  user-select: text;
  cursor: auto;
  word-wrap: break-word;
}
.markdown-body h1,
.markdown-body h2,
.markdown-body h3,
.markdown-body h4,
.markdown-body h5,
.markdown-body h6 {
  margin: 1.2em 0 0.5em;
  line-height: 1.35;
  font-weight: 600;
}
.markdown-body h1:first-child,
.markdown-body h2:first-child,
.markdown-body p:first-child {
  margin-top: 0;
}
.markdown-body h1 {
  font-size: 1.7em;
  padding-bottom: 0.3em;
  border-bottom: 1px solid var(--border);
}
.markdown-body h2 {
  font-size: 1.4em;
  padding-bottom: 0.25em;
  border-bottom: 1px solid var(--border);
}
.markdown-body h3 {
  font-size: 1.2em;
}
.markdown-body p,
.markdown-body ul,
.markdown-body ol,
.markdown-body blockquote,
.markdown-body pre,
.markdown-body table {
  margin: 0.6em 0;
}
.markdown-body ul,
.markdown-body ol {
  padding-left: 1.8em;
}
.markdown-body li + li {
  margin-top: 0.2em;
}
.markdown-body code {
  font-family: var(--editor-font, Consolas, monospace);
  font-size: 0.9em;
  background: var(--bg-hover);
  padding: 0.15em 0.4em;
  border-radius: 4px;
}
.markdown-body pre {
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px 16px;
  overflow-x: auto;
}
.markdown-body pre code {
  background: none;
  padding: 0;
  font-size: 0.92em;
}
.markdown-body blockquote {
  border-left: 3px solid var(--accent);
  padding: 0.1em 1em;
  color: var(--fg-muted);
  background: var(--bg-hover);
  border-radius: 0 6px 6px 0;
}
.markdown-body table {
  border-collapse: collapse;
  display: block;
  max-width: 100%;
  overflow-x: auto;
}
.markdown-body th,
.markdown-body td {
  border: 1px solid var(--border);
  padding: 6px 13px;
}
.markdown-body th {
  background: var(--bg-hover);
  font-weight: 600;
}
.markdown-body hr {
  border: none;
  border-top: 1px solid var(--border);
  margin: 1.5em 0;
}
.markdown-body img {
  max-width: 100%;
  border-radius: 6px;
}
.markdown-body a {
  color: var(--accent);
  text-decoration: none;
}
.markdown-body a:hover {
  text-decoration: underline;
}
.markdown-body input[type='checkbox'] {
  accent-color: var(--accent);
  margin-right: 0.4em;
}
.markdown-body .task-list-item {
  list-style: none;
  margin-left: -1.4em;
}
</style>
