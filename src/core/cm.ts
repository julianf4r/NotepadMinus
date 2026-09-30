import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  dropCursor,
} from '@codemirror/view'
import { EditorState, Compartment } from '@codemirror/state'
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands'
import {
  search,
  searchKeymap,
  highlightSelectionMatches,
  openSearchPanel,
} from '@codemirror/search'
import {
  indentOnInput,
  bracketMatching,
  syntaxHighlighting,
  HighlightStyle,
  indentUnit,
} from '@codemirror/language'
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { tags as t } from '@lezer/highlight'
import { languageByName } from './languages'

const zhPhrases = EditorState.phrases.of({
  Find: '查找',
  Replace: '替换',
  next: '下一个',
  previous: '上一个',
  all: '全部',
  'match case': '区分大小写',
  'by word': '全字匹配',
  regexp: '正则',
  replace: '替换',
  'replace all': '全部替换',
  close: '关闭',
  'current match': '当前匹配',
  'replaced $ matches': '已替换 $ 处',
  'replaced match on line $': '已替换第 $ 行的匹配',
  'on line': '于第',
  'Go to line': '跳转到行',
  go: '跳转',
})

/* 颜色全部走 CSS 变量，亮暗主题切换无需重建编辑器 */
const cmTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: 'var(--editor-font-size)',
    backgroundColor: 'transparent',
    color: 'var(--fg)',
  },
  '.cm-scroller': {
    fontFamily: 'var(--editor-font)',
    lineHeight: 'var(--editor-line-height)',
  },
  '.cm-content': {
    caretColor: 'var(--accent)',
    padding: '10px 0 40vh 0',
  },
  '.cm-line': { padding: '0 16px 0 8px' },
  '.cm-gutters': {
    // 必须不透明：gutter 是 sticky 的，透明背景会让水平滚动的文本从行号下面透出来
    backgroundColor: 'var(--bg-editor)',
    color: 'var(--fg-faint)',
    borderRight: 'none',
    paddingLeft: '8px',
  },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '36px' },
  '.cm-activeLine': { backgroundColor: 'var(--active-line)' },
  '.cm-activeLineGutter': {
    backgroundColor: 'transparent',
    color: 'var(--fg-muted)',
  },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: 'var(--selection) !important',
  },
  '.cm-cursor': { borderLeftColor: 'var(--fg)', borderLeftWidth: '2px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-selectionMatch': {
    backgroundColor: 'var(--accent-soft)',
    borderRadius: '2px',
  },
  '.cm-matchingBracket': {
    backgroundColor: 'var(--accent-soft)',
    outline: '1px solid var(--accent)',
    borderRadius: '2px',
  },
})

const highlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword], color: 'var(--syn-keyword)' },
  { tag: [t.controlKeyword, t.moduleKeyword], color: 'var(--syn-keyword)' },
  { tag: [t.name, t.deleted, t.character, t.macroName], color: 'var(--syn-name)' },
  { tag: [t.propertyName, t.attributeName], color: 'var(--syn-name)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: 'var(--syn-func)' },
  { tag: [t.string, t.special(t.string), t.inserted, t.regexp], color: 'var(--syn-string)' },
  { tag: [t.number, t.bool, t.atom, t.color, t.constant(t.name), t.standard(t.name)], color: 'var(--syn-number)' },
  { tag: [t.comment, t.meta, t.punctuation], color: 'var(--syn-comment)' },
  { tag: t.comment, fontStyle: 'italic' },
  { tag: [t.typeName, t.className, t.namespace, t.annotation, t.self], color: 'var(--syn-type)' },
  { tag: [t.operator, t.definitionOperator, t.separator], color: 'var(--syn-op)' },
  { tag: t.tagName, color: 'var(--syn-keyword)' },
  { tag: t.heading, color: 'var(--syn-heading)', fontWeight: 'bold' },
  { tag: [t.link, t.url], color: 'var(--syn-link)', textDecoration: 'underline' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strong, fontWeight: 'bold' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.invalid, color: 'var(--danger)' },
])

export interface EditorEvents {
  onDocChanged: (tabId: string) => void
  onSelectionChanged: () => void
}

export interface EditorConfig {
  tabSize: number
  insertSpaces: boolean
  wrap: boolean
  readOnly: boolean
}

export class EditorManager {
  readonly view: EditorView
  private states = new Map<string, EditorState>()
  /** 每个标签独立的滚动位置（滚动在 DOM 上而非 EditorState 里，必须手动隔离） */
  private scrollPos = new Map<string, number>()
  private currentId: string | null = null
  private lang = new Compartment()
  private tabSizeComp = new Compartment()
  private wrapComp = new Compartment()
  private readOnlyComp = new Compartment()
  private langToken = 0

  constructor(parent: HTMLElement, private events: EditorEvents) {
    this.view = new EditorView({ parent, state: this.createState('') })
  }

  private baseExtensions() {
    return [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      search({ top: true }),
      zhPhrases,
      keymap.of([
        ...closeBracketsKeymap,
        ...searchKeymap,
        ...defaultKeymap,
        ...historyKeymap,
        indentWithTab,
      ]),
      cmTheme,
      syntaxHighlighting(highlightStyle, { fallback: true }),
      this.lang.of([]),
      this.tabSizeComp.of([EditorState.tabSize.of(4), indentUnit.of('    ')]),
      this.wrapComp.of(EditorView.lineWrapping),
      this.readOnlyComp.of([]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged && this.currentId) this.events.onDocChanged(this.currentId)
        if (u.docChanged || u.selectionSet) this.events.onSelectionChanged()
      }),
    ]
  }

  private createState(doc: string): EditorState {
    return EditorState.create({ doc, extensions: this.baseExtensions() })
  }

  /** 新建标签的编辑状态并切换过去 */
  openTab(tabId: string, text: string) {
    this.states.set(tabId, this.createState(text))
    this.scrollPos.set(tabId, 0)
    this.switchTo(tabId)
  }

  switchTo(tabId: string) {
    if (this.currentId === tabId) return
    if (this.currentId) {
      this.states.set(this.currentId, this.view.state)
      this.scrollPos.set(this.currentId, this.view.scrollDOM.scrollTop)
    }
    const state = this.states.get(tabId)
    if (!state) return
    this.currentId = tabId
    this.langToken++
    this.view.setState(state)
    const top = this.scrollPos.get(tabId) ?? 0
    this.view.scrollDOM.scrollTop = top
    // setState 后内容高度是按需估算的，下一帧再校准一次
    requestAnimationFrame(() => {
      if (this.currentId === tabId) this.view.scrollDOM.scrollTop = top
    })
  }

  closeTab(tabId: string) {
    this.states.delete(tabId)
    this.scrollPos.delete(tabId)
    if (this.currentId === tabId) {
      this.currentId = null
      this.view.setState(this.createState(''))
      this.view.scrollDOM.scrollTop = 0
    }
  }

  getText(tabId: string): string {
    if (this.currentId === tabId) return this.view.state.doc.toString()
    return this.states.get(tabId)?.doc.toString() ?? ''
  }

  /** 从磁盘重新加载等场景：整体替换文本（走事务，保留撤销栈可回退） */
  replaceText(tabId: string, text: string) {
    if (this.currentId === tabId) {
      this.view.dispatch({
        changes: { from: 0, to: this.view.state.doc.length, insert: text },
      })
    } else if (this.states.has(tabId)) {
      this.states.set(tabId, this.createState(text))
    }
  }

  /** 应用语言高亮（异步懒加载语言包）；name 为 null 时是纯文本 */
  async setLanguage(name: string | null) {
    const token = ++this.langToken
    if (!name) {
      this.view.dispatch({ effects: this.lang.reconfigure([]) })
      return
    }
    const desc = languageByName(name)
    if (!desc) return
    const support = await desc.load()
    if (token !== this.langToken) return
    this.view.dispatch({ effects: this.lang.reconfigure(support) })
  }

  applyConfig(cfg: EditorConfig) {
    this.view.dispatch({
      effects: [
        this.tabSizeComp.reconfigure([
          EditorState.tabSize.of(cfg.tabSize),
          indentUnit.of(cfg.insertSpaces ? ' '.repeat(cfg.tabSize) : '\t'),
        ]),
        this.wrapComp.reconfigure(cfg.wrap ? EditorView.lineWrapping : []),
        this.readOnlyComp.reconfigure(cfg.readOnly ? EditorState.readOnly.of(true) : []),
      ],
    })
  }

  selectionInfo() {
    const state = this.view.state
    const main = state.selection.main
    const line = state.doc.lineAt(main.head)
    let selected = 0
    for (const r of state.selection.ranges) selected += r.to - r.from
    return {
      line: line.number,
      col: main.head - line.from + 1,
      total: state.doc.length,
      selected,
    }
  }

  focus() {
    this.view.focus()
  }

  openSearch() {
    openSearchPanel(this.view)
  }

  requestMeasure() {
    this.view.requestMeasure()
  }

  destroy() {
    this.view.destroy()
  }
}
