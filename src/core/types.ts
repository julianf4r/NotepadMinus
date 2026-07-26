export type LineEnding = 'CRLF' | 'LF'
export type ViewMode = 'source' | 'split' | 'preview'
export type TabKind = 'file' | 'scratch'

export interface TabInfo {
  id: string
  kind: TabKind
  path: string | null
  title: string
  dirty: boolean
  encoding: string
  lineEnding: LineEnding
  /** 语言名（@codemirror/language-data 的 name），null 表示纯文本 */
  language: string | null
  /** 用户是否手动指定过语言（手动指定后不再随文件名自动推断） */
  langManual: boolean
  viewMode: ViewMode
  readOnly: boolean
  /** 磁盘文件的最后修改时间（毫秒），用于外部修改检测 */
  mtime?: number | null
}

export interface FileReadResult {
  text: string
  encoding: string
  lineEnding: string
  size: number
  hadErrors: boolean
}

export interface WriteResult {
  unmappable: number
}

export interface SessionTab {
  id: string
  kind: TabKind
  path: string | null
  title: string
  encoding: string
  lineEnding: LineEnding
  language: string | null
  langManual: boolean
  viewMode: ViewMode
  /** file 标签是否有未保存修改快照 */
  hasSnapshot?: boolean
}

export interface SessionData {
  tabs: SessionTab[]
  activeId: string | null
  scratchCounter: number
}
