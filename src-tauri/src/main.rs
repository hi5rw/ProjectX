// Project X — лаунчер. Rust (Tauri 2): окно с интерфейсом на HTML/CSS (папка ui/), вся работа здесь.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod updater;
mod config;
mod install;
mod launch;
mod ping;
mod settings;

use serde_json::Value;
use tauri::{AppHandle, Manager};

/// Манифест сервера (версии, моды, новости, тема по умолчанию). Без сети - последний сохранённый.
#[tauri::command]
async fn get_manifest() -> Result<Value, String> {
    install::fetch_manifest().await.map(|m| serde_json::to_value(m).unwrap()).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_settings() -> settings::Settings { settings::load() }

#[tauri::command]
fn save_settings(s: settings::Settings) -> Result<(), String> { settings::save(&s).map_err(|e| e.to_string()) }

#[tauri::command]
async fn server_status(address: String, port: u16) -> Result<Value, String> {
    ping::status(&address, port).await.map_err(|e| e.to_string())
}

/// Проверить/докачать игру и запустить её. Ход - событиями "progress", выход игры - "game-exit".
#[tauri::command]
async fn play(app: AppHandle) -> Result<(), String> {
    let s = settings::load();
    let nick = s.nickname.trim().to_string();
    if !settings::valid_nick(&nick) {
        return Err("Ник: 3-16 символов, латиница, цифры и _".into());
    }
    let manifest = install::fetch_manifest().await.map_err(|e| format!("Нет связи с сервером обновлений: {e}"))?;
    let prepared = install::prepare(&app, &manifest).await.map_err(|e| format!("Ошибка установки: {e:#}"))?;
    launch::run(&app, &manifest, &prepared, &s).await.map_err(|e| format!("Ошибка запуска: {e:#}"))?;
    if s.close_on_launch {
        if let Some(w) = app.get_webview_window("main") { let _ = w.hide(); }
    }
    Ok(())
}

/// Полная перепроверка файлов (если игра не запускается).
#[tauri::command]
async fn repair(app: AppHandle) -> Result<(), String> {
    let manifest = install::fetch_manifest().await.map_err(|e| e.to_string())?;
    install::force_verify(true);
    let r = install::prepare(&app, &manifest).await.map(|_| ()).map_err(|e| format!("{e:#}"));
    install::force_verify(false);
    r
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) { return Err("bad url".into()); }
    open::that(url).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_game_dir() -> Result<(), String> {
    let d = config::game_dir();
    std::fs::create_dir_all(&d).ok();
    open::that(d).map_err(|e| e.to_string())
}

/// Выбор картинки для фона: возвращает data:URL (картинка хранится в настройках темы).
#[tauri::command]
async fn pick_image() -> Result<Option<String>, String> {
    let Some(f) = rfd::AsyncFileDialog::new()
        .add_filter("Изображения", &["png", "jpg", "jpeg", "webp", "gif"])
        .pick_file().await else { return Ok(None) };
    let bytes = f.read().await;
    if bytes.len() > 12 * 1024 * 1024 { return Err("Картинка больше 12 МБ".into()); }
    let ext = f.file_name().rsplit('.').next().unwrap_or("png").to_lowercase();
    let mime = match ext.as_str() { "jpg" | "jpeg" => "image/jpeg", "webp" => "image/webp", "gif" => "image/gif", _ => "image/png" };
    use base64::Engine;
    Ok(Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes))))
}

#[tauri::command]
fn system_ram_mb() -> u64 { settings::total_ram_mb() }

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            updater::check_update, updater::install_update, get_manifest, get_settings, save_settings, server_status, play, repair,
            open_url, open_game_dir, pick_image, system_ram_mb
        ])
        .run(tauri::generate_context!())
        .expect("не удалось запустить лаунчер");
}
