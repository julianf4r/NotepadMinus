import { computed, reactive, ref, watch, watchEffect } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import type { LineEnding } from '../core/types'

export interface Settings {
  theme: 'system' | 'light' | 'dark'
  fontFamily: string
  fontSize: number
  tabSize: number
  insertSpaces: boolean
  wordWrap: boolean
  defaultEncoding: string
  defaultLineEnding: LineEnding
  /** 重启时是否恢复上次未关闭的本地文件标签（临时笔记始终恢复） */
  restoreFileTabs: boolean
  /** 是否记住用户调整过的窗口大小与位置 */
  rememberWindowState: boolean
}

const DEFAULTS: Settings = {
  theme: 'system',
  fontFamily: `'Sarasa Term SC Nerd', 'Cascadia Code', Consolas, 'Microsoft YaHei UI', monospace`,
  fontSize: 15,
  tabSize: 4,
  insertSpaces: true,
  wordWrap: true,
  defaultEncoding: 'utf-8',
  defaultLineEnding: 'CRLF',
  restoreFileTabs: true,
  rememberWindowState: true,
}

export const settings = reactive<Settings>({ ...DEFAULTS })

const mql = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(mql.matches)
mql.addEventListener('change', (e) => (systemDark.value = e.matches))

export const resolvedTheme = computed<'light' | 'dark'>(() =>
  settings.theme === 'system' ? (systemDark.value ? 'dark' : 'light') : settings.theme
)

watchEffect(() => {
  document.documentElement.dataset.theme = resolvedTheme.value
})

export function toggleTheme() {
  settings.theme = resolvedTheme.value === 'dark' ? 'light' : 'dark'
}

export function resetSettings() {
  Object.assign(settings, DEFAULTS)
}

let saveTimer: number | undefined
let loaded = false

export async function loadSettings() {
  try {
    const raw = await invoke<string | null>('storage_read', { name: 'settings.json' })
    if (raw) {
      const parsed = JSON.parse(raw)
      for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) {
        if (parsed[key] !== undefined) (settings as any)[key] = parsed[key]
      }
    }
  } catch (e) {
    console.error('加载设置失败', e)
  }
  loaded = true
}

watch(settings, () => {
  if (!loaded) return
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    invoke('storage_write', {
      name: 'settings.json',
      content: JSON.stringify({ ...settings }, null, 2),
    }).catch((e) => console.error('保存设置失败', e))
  }, 500)
})
