#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use std::process::Command;

#[tauri::command]
fn audit_path(app: tauri::AppHandle, target: String) -> Result<String, String> {
    use tauri::Manager;
    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|e| format!("resource dir: {e}"))?;
    let candidates = [
        resource_dir.join("dist").join("cli.js"),
        resource_dir.join("_up_").join("dist").join("cli.js"),
    ];
    let cli_js = candidates
        .into_iter()
        .find(|p| p.exists())
        .ok_or_else(|| format!("engine not found under {}", resource_dir.display()))?;
    let output = Command::new("node")
        .arg(&cli_js)
        .arg(&target)
        .arg("--format")
        .arg("json")
        .output()
        .map_err(|e| format!("could not run the Rack Scanner engine (Node.js is required): {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if stdout.trim().is_empty() {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        return Err(format!("engine produced no report: {stderr}"));
    }
    Ok(stdout)
}

#[tauri::command]
fn save_export(app: tauri::AppHandle, filename: String, contents: String) -> Result<String, String> {
    use tauri::Manager;
    let dir = app
        .path()
        .download_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let path = dir.join(filename);
    std::fs::write(&path, contents).map_err(|e| format!("could not write {}: {e}", path.display()))?;
    Ok(path.to_string_lossy().to_string())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![audit_path, save_export])
        .run(tauri::generate_context!())
        .expect("error while running Rack Scanner");
}
