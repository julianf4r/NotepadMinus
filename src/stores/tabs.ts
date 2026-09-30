import { computed, reactive } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { open as openDialog, save as saveDialog, ask, message } from '@tauri-apps/plugin-dialog'
import type {
  FileReadResult,
  LineEnding,
  SessionData,
  SessionTab,
  TabInfo,
  WriteResult,
} from '../core/types'
import { detectLanguage } from '../core/languages'
import { encodingLabel } from '../core/encodings'
import { settings } from './settings'
import type { EditorManager } from '../core/cm'

const LARGE_FILE_READONLY = 50 * 1024 * 1024
const SCRATCH_TITLE_MAX_LENGTH = 40

export const store = reactive({
  tabs: [] as TabInfo[],
  activeId: null as string | null,
  scratchCounter: 0,
  contentRevision: 0,
  ready: false,
})

export const activeTab = computed<TabInfo | null>(
  () => store.tabs.find((t) => t.id === store.activeId) ?? null
)

export const cursor = reactive({ line: 1, col: 1, total: 0, selected: 0 })

let editor: EditorManager | null = null

export function registerEditor(mgr: EditorManager) {
  editor = mgr
}

export function getEditor() {
  return editor
}

/** 临时笔记使用正文开头作为显示标题，空白笔记仍使用原来的“笔记 n”。 */
export function getTabDisplayTitle(tab: TabInfo): string {
  // CodeMirror 的文档状态不属于 Vue 响应式数据，以修订号触发标签重新计算。
  void store.contentRevision
  if (tab.kind === 'file' || !editor) return tab.title

  const preview = editor.getText(tab.id).trim().replace(/\s+/g, ' ')
  return Array.from(preview).slice(0, SCRATCH_TITLE_MAX_LENGTH).join('') || tab.title
}

export function updateCursor() {
  if (!editor) return
  Object.assign(cursor, editor.selectionInfo())
}

function updateWindowTitle() {
  const tab = activeTab.value
  getCurrentWindow()
    .setTitle(tab ? `${tab.title} - NotepadMinus` : 'NotepadMinus')
    .catch(() => {})
}

function basename(path: string): string {
  return path.split(/[\\/]/).pop() || path
}

function applyTabConfig(tab: TabInfo) {
  editor?.applyConfig({
    tabSize: settings.tabSize,
    insertSpaces: settings.insertSpaces,
    wrap: settings.wordWrap,
    readOnly: tab.readOnly,
  })
}

export function activateTab(id: string) {
  const tab = store.tabs.find((t) => t.id === id)
  if (!tab || !editor) return
  store.activeId = id
  editor.switchTo(id)
  applyTabConfig(tab)
  void editor.setLanguage(tab.language)
  updateCursor()
  updateWindowTitle()
  schedulePersist()
}

export function newScratch(): TabInfo {
  store.scratchCounter++
  const tab: TabInfo = {
    id: crypto.randomUUID(),
    kind: 'scratch',
    path: null,
    title: `笔记 ${store.scratchCounter}`,
    dirty: false,
    encoding: settings.defaultEncoding,
    lineEnding: settings.defaultLineEnding,
    language: null,
    langManual: false,
    viewMode: 'source',
    readOnly: false,
  }
  store.tabs.push(tab)
  editor?.openTab(tab.id, '')
  activateTab(tab.id)
  editor?.focus()
  return tab
}

export async function openPath(path: string, encoding?: string): Promise<boolean> {
  const existing = store.tabs.find((t) => t.path === path)
  if (existing) {
    activateTab(existing.id)
    return true
  }
  try {
    const res = await invoke<FileReadResult>('read_file', { path, encoding })
    const name = basename(path)
    const tab: TabInfo = {
      id: crypto.randomUUID(),
      kind: 'file',
      path,
      title: name,
      dirty: false,
      encoding: res.encoding,
      lineEnding: res.lineEnding as LineEnding,
      language: detectLanguage(name)?.name ?? null,
      langManual: false,
      viewMode: name.toLowerCase().endsWith('.md') ? 'split' : 'source',
      readOnly: res.size > LARGE_FILE_READONLY,
      mtime: await invoke<number | null>('file_mtime', { path }).catch(() => null),
    }
    store.tabs.push(tab)
    editor?.openTab(tab.id, res.text)
    activateTab(tab.id)
    editor?.focus()
    return true
  } catch (e) {
    await message(String(e), { title: 'NotepadMinus', kind: 'error' })
    return false
  }
}

export async function openPaths(paths: string[]) {
  for (const p of paths) await openPath(p)
}

export async function openFileDialog() {
  const picked = await openDialog({ multiple: true, title: '打开文件' })
  if (!picked) return
  await openPaths(Array.isArray(picked) ? picked : [picked])
}

export async function saveTab(id: string, saveAs = false): Promise<boolean> {
  const tab = store.tabs.find((t) => t.id === id)
  if (!tab || !editor) return false
  const text = editor.getText(id)

  let path = tab.path
  if (!path || saveAs) {
    const suggested = tab.kind === 'scratch' ? `${tab.title}.txt` : tab.title
    const picked = await saveDialog({ defaultPath: suggested, title: '保存文件' })
    if (!picked) return false
    path = picked
  }

  try {
    const res = await invoke<WriteResult>('write_file', {
      path,
      text,
      encoding: tab.encoding,
      lineEnding: tab.lineEnding,
    })
    if (res.unmappable > 0) {
      await message(
        `有 ${res.unmappable} 个字符无法用 ${encodingLabel(tab.encoding)} 表示，已替换为 "?"。`,
        { title: 'NotepadMinus', kind: 'warning' }
      )
    }
  } catch (e) {
    await message(String(e), { title: 'NotepadMinus', kind: 'error' })
    return false
  }

  if (tab.kind === 'scratch') {
    void invoke('storage_delete', { name: `scratch-${tab.id}.txt` }).catch(() => {})
    tab.kind = 'file'
  }
  void invoke('storage_delete', { name: `snap-${tab.id}.txt` }).catch(() => {})
  tab.path = path
  const name = basename(path)
  if (tab.title !== name) tab.title = name
  if (!tab.langManual) {
    const lang = detectLanguage(name)?.name ?? tab.language
    if (lang !== tab.language) {
      tab.language = lang
      if (store.activeId === id) void editor.setLanguage(lang)
    }
  }
  tab.dirty = false
  tab.mtime = await invoke<number | null>('file_mtime', { path }).catch(() => null)
  updateWindowTitle()
  schedulePersist()
  return true
}

export async function closeTab(id: string): Promise<boolean> {
  const idx = store.tabs.findIndex((t) => t.id === id)
  if (idx < 0 || !editor) return false
  const tab = store.tabs[idx]

  if (tab.kind === 'scratch') {
    const text = editor.getText(id)
    if (text.trim().length > 0) {
      const ok = await ask('这条临时笔记尚未保存为文件，关闭后内容将被丢弃。', {
        title: '丢弃笔记？',
        kind: 'warning',
        okLabel: '丢弃',
        cancelLabel: '取消',
      })
      if (!ok) return false
    }
  } else if (tab.dirty) {
    const save = await ask(`是否保存对 "${tab.title}" 的修改？`, {
      title: 'NotepadMinus',
      okLabel: '保存',
      cancelLabel: '不保存',
    })
    if (save) {
      const saved = await saveTab(id)
      if (!saved) return false
    }
  }

  store.tabs.splice(idx, 1)
  editor.closeTab(id)
  void invoke('storage_delete', { name: `scratch-${id}.txt` }).catch(() => {})
  void invoke('storage_delete', { name: `snap-${id}.txt` }).catch(() => {})

  if (store.activeId === id) {
    store.activeId = null
    const next = store.tabs[Math.min(idx, store.tabs.length - 1)]
    if (next) activateTab(next.id)
    else updateWindowTitle()
  }
  schedulePersist()
  return true
}

export function markDirty(id: string) {
  const tab = store.tabs.find((t) => t.id === id)
  if (!tab) return
  store.contentRevision++
  if (!tab.dirty) tab.dirty = true
  schedulePersist()
}

export function cycleTab(dir: 1 | -1) {
  if (store.tabs.length < 2 || !store.activeId) return
  const idx = store.tabs.findIndex((t) => t.id === store.activeId)
  const next = (idx + dir + store.tabs.length) % store.tabs.length
  activateTab(store.tabs[next].id)
}

export function reorderTabs(from: number, to: number) {
  if (from === to || from < 0 || to < 0) return
  const [moved] = store.tabs.splice(from, 1)
  store.tabs.splice(to, 0, moved)
  schedulePersist()
}

/* ---------- 编码 / 换行符 / 语言 ---------- */

export async function reopenWithEncoding(id: string, enc: string) {
  const tab = store.tabs.find((t) => t.id === id)
  if (!tab || !editor) return
  if (tab.kind !== 'file' || !tab.path) {
    tab.encoding = enc
    schedulePersist()
    return
  }
  if (tab.dirty) {
    const ok = await ask('重新打开将丢弃未保存的修改，继续吗？', {
      title: 'NotepadMinus',
      kind: 'warning',
      okLabel: '继续',
      cancelLabel: '取消',
    })
    if (!ok) return
  }
  try {
    const res = await invoke<FileReadResult>('read_file', { path: tab.path, encoding: enc })
    editor.replaceText(id, res.text)
    tab.encoding = enc
    tab.lineEnding = res.lineEnding as LineEnding
    tab.dirty = false
    tab.mtime = await invoke<number | null>('file_mtime', { path: tab.path }).catch(() => null)
    void invoke('storage_delete', { name: `snap-${id}.txt` }).catch(() => {})
    schedulePersist()
  } catch (e) {
    await message(String(e), { title: 'NotepadMinus', kind: 'error' })
  }
}

export async function saveWithEncoding(id: string, enc: string) {
  const tab = store.tabs.find((t) => t.id === id)
  if (!tab) return
  tab.encoding = enc
  if (tab.kind === 'file' && tab.path) {
    await saveTab(id)
  } else {
    schedulePersist()
  }
}

export function setLineEnding(id: string, le: LineEnding) {
  const tab = store.tabs.find((t) => t.id === id)
  if (!tab || tab.lineEnding === le) return
  tab.lineEnding = le
  if (tab.kind === 'file') tab.dirty = true
  schedulePersist()
}

export function setLanguage(id: string, name: string | null) {
  const tab = store.tabs.find((t) => t.id === id)
  if (!tab) return
  tab.language = name
  tab.langManual = true
  if (store.activeId === id) void editor?.setLanguage(name)
  schedulePersist()
}

export function setViewMode(id: string, mode: TabInfo['viewMode']) {
  const tab = store.tabs.find((t) => t.id === id)
  if (!tab) return
  tab.viewMode = mode
  schedulePersist()
}

/* ---------- 外部修改检测 ---------- */

let checking = false

/** 检查所有文件标签是否被外部程序修改：干净标签静默重载，脏标签询问 */
export async function checkExternalChanges() {
  if (checking || !editor) return
  checking = true
  try {
    for (const tab of [...store.tabs]) {
      if (tab.kind !== 'file' || !tab.path) continue
      const mt = await invoke<number | null>('file_mtime', { path: tab.path }).catch(() => null)
      if (mt == null || tab.mtime == null || mt <= tab.mtime) continue
      if (tab.dirty) {
        tab.mtime = mt // 先记录，避免对话框期间重复询问
        const ok = await ask(
          `"${tab.title}" 已被其他程序修改。重新加载将丢弃你未保存的修改，要重新加载吗？`,
          { title: 'NotepadMinus', kind: 'warning', okLabel: '重新加载', cancelLabel: '保留我的修改' }
        )
        if (!ok) continue
      }
      try {
        const res = await invoke<FileReadResult>('read_file', {
          path: tab.path,
          encoding: tab.encoding,
        })
        editor.replaceText(tab.id, res.text)
        tab.lineEnding = res.lineEnding as LineEnding
        tab.dirty = false
        tab.mtime = mt
        void invoke('storage_delete', { name: `snap-${tab.id}.txt` }).catch(() => {})
      } catch {
        // 文件可能被删除/占用，下次再试
      }
    }
  } finally {
    checking = false
  }
}

/* ---------- 会话持久化（临时笔记与未保存修改的保命机制） ---------- */

let persistTimer: number | undefined

export function schedulePersist() {
  if (!store.ready) return
  clearTimeout(persistTimer)
  persistTimer = window.setTimeout(() => {
    void persistNow().catch((e) => console.error('自动保存会话失败', e))
  }, 800)
}

export async function persistNow() {
  if (!store.ready || !editor) return
  clearTimeout(persistTimer)
  const session: SessionData = {
    tabs: store.tabs.map<SessionTab>((t) => ({
      id: t.id,
      kind: t.kind,
      path: t.path,
      title: t.title,
      encoding: t.encoding,
      lineEnding: t.lineEnding,
      language: t.language,
      langManual: t.langManual,
      viewMode: t.viewMode,
      hasSnapshot: t.kind === 'file' && t.dirty,
    })),
    activeId: store.activeId,
    scratchCounter: store.scratchCounter,
  }
  const ops: Promise<unknown>[] = [
    invoke('storage_write', { name: 'session.json', content: JSON.stringify(session) }),
  ]
  for (const t of store.tabs) {
    if (t.kind === 'scratch') {
      ops.push(
        invoke('storage_write', { name: `scratch-${t.id}.txt`, content: editor.getText(t.id) })
      )
    } else if (t.dirty) {
      ops.push(
        invoke('storage_write', { name: `snap-${t.id}.txt`, content: editor.getText(t.id) })
      )
    } else {
      ops.push(invoke('storage_delete', { name: `snap-${t.id}.txt` }).catch(() => {}))
    }
  }
  await Promise.all(ops)
}

function addRestoredTab(st: SessionTab, text: string, dirty: boolean) {
  const tab: TabInfo = {
    id: st.id,
    kind: st.kind,
    path: st.path,
    title: st.title,
    dirty,
    encoding: st.encoding,
    lineEnding: st.lineEnding,
    language: st.language,
    langManual: st.langManual,
    viewMode: st.viewMode ?? 'source',
    readOnly: false,
  }
  store.tabs.push(tab)
  editor?.openTab(tab.id, text)
}

export async function restoreSession() {
  try {
    const raw = await invoke<string | null>('storage_read', { name: 'session.json' })
    if (raw) {
      const session: SessionData = JSON.parse(raw)
      store.scratchCounter = session.scratchCounter ?? 0
      const errors: string[] = []
      for (const st of session.tabs ?? []) {
        try {
          if (st.kind === 'scratch') {
            const text =
              (await invoke<string | null>('storage_read', { name: `scratch-${st.id}.txt` })) ?? ''
            addRestoredTab(st, text, false)
          } else {
            const snap = st.hasSnapshot
              ? await invoke<string | null>('storage_read', { name: `snap-${st.id}.txt` })
              : null
            if (snap != null) {
              addRestoredTab(st, snap, true)
            } else if (st.path && settings.restoreFileTabs) {
              const res = await invoke<FileReadResult>('read_file', {
                path: st.path,
                encoding: st.encoding,
              })
              addRestoredTab(st, res.text, false)
            }
          }
        } catch (e) {
          // 文件可能已被移动或删除；记录原因便于排查
          errors.push(`${st.title} (${st.path ?? 'scratch'}): ${String(e)}`)
        }
      }
      if (errors.length > 0) {
        console.error('部分标签恢复失败:', errors)
        void invoke('storage_write', {
          name: 'restore-errors.json',
          content: JSON.stringify({ time: new Date().toISOString(), errors }, null, 2),
        }).catch(() => {})
      }
      if (store.tabs.length > 0) {
        const activeOk = session.activeId && store.tabs.some((t) => t.id === session.activeId)
        activateTab(activeOk ? session.activeId! : store.tabs[store.tabs.length - 1].id)
      }
    }
  } catch (e) {
    console.error('恢复会话失败', e)
  }

  // 清理已不存在标签的孤儿快照
  try {
    const ids = new Set(store.tabs.map((t) => t.id))
    for (const prefix of ['scratch-', 'snap-']) {
      const names = await invoke<string[]>('storage_list', { prefix })
      for (const name of names) {
        const id = name.slice(prefix.length).replace(/\.txt$/, '')
        if (!ids.has(id)) void invoke('storage_delete', { name }).catch(() => {})
      }
    }
  } catch {
    // 清理失败无伤大雅
  }

  // 补齐文件标签的 mtime 基准
  for (const t of store.tabs) {
    if (t.kind === 'file' && t.path) {
      t.mtime = await invoke<number | null>('file_mtime', { path: t.path }).catch(() => null)
    }
  }

  if (store.tabs.length === 0) newScratch()
  store.ready = true
}
