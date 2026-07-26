import { languages } from '@codemirror/language-data'
import { LanguageDescription } from '@codemirror/language'

/** 按文件名（后缀）推断语言，找不到返回 null（纯文本） */
export function detectLanguage(filename: string): LanguageDescription | null {
  return LanguageDescription.matchFilename(languages, filename)
}

export function languageByName(name: string): LanguageDescription | null {
  return languages.find((l) => l.name === name) ?? null
}

export const allLanguageNames: string[] = languages
  .map((l) => l.name)
  .sort((a, b) => a.localeCompare(b))
