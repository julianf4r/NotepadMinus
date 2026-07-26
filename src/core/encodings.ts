export interface EncodingOption {
  id: string
  label: string
}

/** 状态栏编码菜单里提供的编码（id 会传给 Rust 侧 encoding_rs 解析） */
export const encodings: EncodingOption[] = [
  { id: 'utf-8', label: 'UTF-8' },
  { id: 'utf-8-bom', label: 'UTF-8 with BOM' },
  { id: 'utf-16le', label: 'UTF-16 LE' },
  { id: 'utf-16be', label: 'UTF-16 BE' },
  { id: 'gbk', label: '简体中文 (GBK)' },
  { id: 'gb18030', label: '简体中文 (GB18030)' },
  { id: 'big5', label: '繁体中文 (Big5)' },
  { id: 'shift_jis', label: '日语 (Shift JIS)' },
  { id: 'euc-jp', label: '日语 (EUC-JP)' },
  { id: 'euc-kr', label: '韩语 (EUC-KR)' },
  { id: 'windows-1252', label: '西欧 (Windows 1252)' },
  { id: 'windows-1251', label: '西里尔 (Windows 1251)' },
  { id: 'koi8-r', label: '俄语 (KOI8-R)' },
  { id: 'iso-8859-2', label: '中欧 (ISO 8859-2)' },
]

/** Rust 返回的编码名（如 "GBK"、"UTF-16LE"、"utf-8-bom"）→ 展示名 */
export function encodingLabel(id: string): string {
  const lower = id.toLowerCase()
  const found = encodings.find((e) => e.id === lower)
  return found ? found.label : id
}
