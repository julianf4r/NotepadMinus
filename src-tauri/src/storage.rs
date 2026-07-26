use std::fs;
use std::io::ErrorKind;
use std::path::PathBuf;
use tauri::Manager;

fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法定位数据目录: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("无法创建数据目录: {e}"))?;
    Ok(dir)
}

fn resolve(app: &tauri::AppHandle, name: &str) -> Result<PathBuf, String> {
    let valid = !name.is_empty()
        && !name.contains("..")
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.');
    if !valid {
        return Err(format!("非法存储名: {name}"));
    }
    Ok(data_dir(app)?.join(name))
}

#[tauri::command]
pub fn storage_read(app: tauri::AppHandle, name: String) -> Result<Option<String>, String> {
    let path = resolve(&app, &name)?;
    match fs::read_to_string(&path) {
        Ok(s) => Ok(Some(s)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("读取 {name} 失败: {e}")),
    }
}

#[tauri::command]
pub fn storage_write(app: tauri::AppHandle, name: String, content: String) -> Result<(), String> {
    let path = resolve(&app, &name)?;
    // 先写临时文件再重命名，避免写一半时崩溃损坏快照
    let tmp = path.with_extension("tmp-write");
    fs::write(&tmp, content).map_err(|e| format!("写入 {name} 失败: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("写入 {name} 失败: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn storage_delete(app: tauri::AppHandle, name: String) -> Result<(), String> {
    let path = resolve(&app, &name)?;
    match fs::remove_file(&path) {
        Ok(_) => Ok(()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("删除 {name} 失败: {e}")),
    }
}

#[tauri::command]
pub fn storage_list(app: tauri::AppHandle, prefix: String) -> Result<Vec<String>, String> {
    let dir = data_dir(&app)?;
    let mut names = Vec::new();
    for entry in fs::read_dir(&dir).map_err(|e| format!("列举数据目录失败: {e}"))? {
        let entry = entry.map_err(|e| e.to_string())?;
        if let Some(name) = entry.file_name().to_str() {
            if name.starts_with(&prefix) && !name.ends_with(".tmp-write") {
                names.push(name.to_string());
            }
        }
    }
    Ok(names)
}
