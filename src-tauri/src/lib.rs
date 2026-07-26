mod files;
mod storage;

use tauri::{Emitter, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            // 第二个实例启动时：把它带的文件路径转发给主窗口，并把主窗口带到前台
            let paths: Vec<String> = argv
                .iter()
                .skip(1)
                .filter(|a| !a.starts_with('-'))
                .map(|a| {
                    let p = std::path::PathBuf::from(a);
                    if p.is_absolute() {
                        p
                    } else {
                        std::path::Path::new(&cwd).join(p)
                    }
                })
                .filter(|p| p.is_file())
                .map(|p| p.to_string_lossy().into_owned())
                .collect();
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.unminimize();
                let _ = win.set_focus();
            }
            let _ = app.emit("open-files", paths);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            files::read_file,
            files::write_file,
            files::get_cli_args,
            files::file_mtime,
            storage::storage_read,
            storage::storage_write,
            storage::storage_delete,
            storage::storage_list,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
