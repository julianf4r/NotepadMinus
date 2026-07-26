use encoding_rs::{Encoding, EncoderResult, UTF_8};
use serde::Serialize;
use std::fs;
use std::path::PathBuf;

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FileReadResult {
    text: String,
    encoding: String,
    line_ending: String,
    size: u64,
    had_errors: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteResult {
    unmappable: u64,
}

/// 前端使用的编码 id → encoding_rs 编码。
/// 特殊 id："utf-8-bom"（带 BOM 的 UTF-8）；其余走 encoding_rs 的 label 解析。
fn encoding_for_id(id: &str) -> Option<&'static Encoding> {
    if id.eq_ignore_ascii_case("utf-8-bom") {
        return Some(UTF_8);
    }
    Encoding::for_label(id.as_bytes())
}

fn decode_bytes(bytes: &[u8], label: Option<&str>) -> Result<(String, String, bool), String> {
    match label {
        Some(l) => {
            let enc = encoding_for_id(l).ok_or_else(|| format!("未知编码: {l}"))?;
            let (cow, had_errors) = enc.decode_with_bom_removal(bytes);
            Ok((cow.into_owned(), l.to_string(), had_errors))
        }
        None => {
            if let Some((enc, _bom_len)) = Encoding::for_bom(bytes) {
                let (cow, _used, had_errors) = enc.decode(bytes);
                let id = if enc == UTF_8 {
                    "utf-8-bom".to_string()
                } else {
                    enc.name().to_string()
                };
                return Ok((cow.into_owned(), id, had_errors));
            }
            let mut det = chardetng::EncodingDetector::new();
            det.feed(bytes, true);
            let enc = det.guess(None, true);
            let (cow, had_errors) = enc.decode_without_bom_handling(bytes);
            Ok((cow.into_owned(), enc.name().to_string(), had_errors))
        }
    }
}

/// 统计换行风格并把文本规整为仅 \n（编辑器内部统一用 LF，换行风格只在读写边界存在）。
fn normalize_line_endings(text: String) -> (String, String) {
    let crlf = text.matches("\r\n").count();
    let total_lf = text.matches('\n').count();
    let lone_lf = total_lf - crlf;
    let ending = if crlf > 0 && crlf >= lone_lf { "CRLF" } else { "LF" };
    let normalized = if text.contains('\r') {
        text.replace("\r\n", "\n").replace('\r', "\n")
    } else {
        text
    };
    (normalized, ending.to_string())
}

#[tauri::command]
pub fn read_file(path: String, encoding: Option<String>) -> Result<FileReadResult, String> {
    let bytes = fs::read(&path).map_err(|e| format!("无法读取文件: {e}"))?;
    let size = bytes.len() as u64;
    let (text, enc_id, had_errors) = decode_bytes(&bytes, encoding.as_deref())?;
    let (text, line_ending) = normalize_line_endings(text);
    Ok(FileReadResult {
        text,
        encoding: enc_id,
        line_ending,
        size,
        had_errors,
    })
}

fn encode_with_encoder(enc: &'static Encoding, text: &str) -> (Vec<u8>, u64) {
    let mut encoder = enc.new_encoder();
    let mut out: Vec<u8> = Vec::with_capacity(text.len() * 2 + 16);
    let mut buf = [0u8; 16384];
    let mut src = text;
    let mut unmappable: u64 = 0;
    loop {
        let (result, read, written) =
            encoder.encode_from_utf8_without_replacement(src, &mut buf, true);
        out.extend_from_slice(&buf[..written]);
        src = &src[read..];
        match result {
            EncoderResult::InputEmpty => break,
            EncoderResult::OutputFull => continue,
            EncoderResult::Unmappable(_) => {
                out.push(b'?');
                unmappable += 1;
            }
        }
    }
    (out, unmappable)
}

fn encode_text(id: &str, text: &str) -> Result<(Vec<u8>, u64), String> {
    match id.to_ascii_lowercase().as_str() {
        "utf-8" => Ok((text.as_bytes().to_vec(), 0)),
        "utf-8-bom" => {
            let mut v = vec![0xEF, 0xBB, 0xBF];
            v.extend_from_slice(text.as_bytes());
            Ok((v, 0))
        }
        "utf-16le" => {
            let mut v = vec![0xFF, 0xFE];
            for u in text.encode_utf16() {
                v.extend_from_slice(&u.to_le_bytes());
            }
            Ok((v, 0))
        }
        "utf-16be" => {
            let mut v = vec![0xFE, 0xFF];
            for u in text.encode_utf16() {
                v.extend_from_slice(&u.to_be_bytes());
            }
            Ok((v, 0))
        }
        _ => {
            let enc = Encoding::for_label(id.as_bytes()).ok_or_else(|| format!("未知编码: {id}"))?;
            Ok(encode_with_encoder(enc, text))
        }
    }
}

#[tauri::command]
pub fn write_file(
    path: String,
    text: String,
    encoding: String,
    line_ending: String,
) -> Result<WriteResult, String> {
    let text = if line_ending == "CRLF" {
        text.replace('\n', "\r\n")
    } else {
        text
    };
    let (bytes, unmappable) = encode_text(&encoding, &text)?;
    fs::write(&path, bytes).map_err(|e| format!("无法写入文件: {e}"))?;
    Ok(WriteResult { unmappable })
}

/// 文件最后修改时间（毫秒时间戳），用于检测外部修改。
#[tauri::command]
pub fn file_mtime(path: String) -> Option<i64> {
    fs::metadata(&path)
        .ok()?
        .modified()
        .ok()?
        .duration_since(std::time::UNIX_EPOCH)
        .ok()
        .map(|d| d.as_millis() as i64)
}

/// 启动时命令行里携带的文件路径（双击关联文件 / 右键打开方式）。
#[tauri::command]
pub fn get_cli_args() -> Vec<String> {
    std::env::args()
        .skip(1)
        .filter(|a| !a.starts_with('-'))
        .filter(|a| PathBuf::from(a).is_file())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utf8_gbk_roundtrip() {
        let text = "你好，世界！Hello 123\n第二行";
        let (gbk_bytes, unmappable) = encode_text("gbk", text).unwrap();
        assert_eq!(unmappable, 0);
        let (decoded, id, had_errors) = decode_bytes(&gbk_bytes, Some("gbk")).unwrap();
        assert!(!had_errors);
        assert_eq!(id, "gbk");
        assert_eq!(decoded, text);
    }

    #[test]
    fn gbk_auto_detected() {
        let text = "这是一段用来测试编码自动识别的中文文本，长度需要足够才能检测得准确。";
        let (gbk_bytes, _) = encode_text("gbk", text).unwrap();
        let (decoded, id, _) = decode_bytes(&gbk_bytes, None).unwrap();
        assert_eq!(decoded, text);
        // chardetng 对 GBK 文本返回 GBK 的超集 GB18030，两者解码兼容
        assert!(id == "GBK" || id == "GB18030", "detected: {id}");
    }

    #[test]
    fn unmappable_replaced() {
        let (bytes, unmappable) = encode_text("gbk", "abc🚀def").unwrap();
        assert_eq!(unmappable, 1);
        assert_eq!(bytes, b"abc?def");
    }

    #[test]
    fn line_endings_normalized() {
        let (text, le) = normalize_line_endings("a\r\nb\r\nc".to_string());
        assert_eq!(text, "a\nb\nc");
        assert_eq!(le, "CRLF");
        let (text, le) = normalize_line_endings("a\nb".to_string());
        assert_eq!(text, "a\nb");
        assert_eq!(le, "LF");
    }

    #[test]
    fn read_file_with_stored_encoding_labels() {
        // 会话恢复时会把上次的编码名（enc.name() 的产物）原样传回来，必须都能解析
        let tmp = std::env::temp_dir().join("nm_restore_test.txt");
        fs::write(&tmp, "print('hello 中文')\n").unwrap();
        let p = tmp.to_string_lossy().into_owned();
        for label in ["UTF-8", "utf-8", "GBK", "GB18030", "windows-1252"] {
            let res = read_file(p.clone(), Some(label.to_string()));
            assert!(res.is_ok(), "label {label} failed: {res:?}");
        }
        let res = read_file(p.clone(), Some("UTF-8".into())).unwrap();
        assert_eq!(res.text, "print('hello 中文')\n");
        let _ = fs::remove_file(&tmp);
    }

    #[test]
    fn utf16le_roundtrip() {
        let text = "中文 mixed content\n换行";
        let (bytes, _) = encode_text("utf-16le", text).unwrap();
        let (decoded, id, _) = decode_bytes(&bytes, None).unwrap();
        assert_eq!(decoded, text);
        assert_eq!(id, "UTF-16LE");
    }
}
