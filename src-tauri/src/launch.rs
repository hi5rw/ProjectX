//! Запуск игры: собирает команду java как официальный лаунчер и сразу подключает к серверу.
use anyhow::Result;
use md5::{Digest, Md5};
use serde_json::json;
use std::collections::HashMap;
use std::process::Stdio;
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

use crate::config::{game_dir, LAUNCHER_NAME, LAUNCHER_VERSION};
use crate::install::{args_of, subst, Manifest, Prepared};
use crate::settings::Settings;

/// UUID оффлайн-игрока - как у Minecraft: md5("OfflinePlayer:" + ник), версия 3.
fn offline_uuid(nick: &str) -> String {
    let mut b: [u8; 16] = Md5::digest(format!("OfflinePlayer:{nick}").as_bytes()).into();
    b[6] = (b[6] & 0x0f) | 0x30;
    b[8] = (b[8] & 0x3f) | 0x80;
    hex::encode(b)
}

pub async fn run(app: &AppHandle, m: &Manifest, p: &Prepared, s: &Settings) -> Result<()> {
    let root = game_dir();
    let sep = if cfg!(windows) { ";" } else { ":" };
    let classpath = p.classpath.iter().map(|x| x.to_string_lossy().to_string()).collect::<Vec<_>>().join(sep);
    let mut vars: HashMap<&str, String> = HashMap::new();
    vars.insert("auth_player_name", s.nickname.trim().to_string());
    vars.insert("version_name", p.version_id.clone());
    vars.insert("game_directory", root.to_string_lossy().into());
    vars.insert("assets_root", root.join("assets").to_string_lossy().into());
    vars.insert("assets_index_name", p.asset_index.clone());
    vars.insert("auth_uuid", offline_uuid(s.nickname.trim()));
    vars.insert("auth_access_token", "0".into());
    vars.insert("clientid", String::new());
    vars.insert("auth_xuid", String::new());
    vars.insert("user_type", "legacy".into());
    vars.insert("version_type", "release".into());
    vars.insert("natives_directory", p.natives_dir.to_string_lossy().into());
    vars.insert("launcher_name", LAUNCHER_NAME.into());
    vars.insert("launcher_version", LAUNCHER_VERSION.into());
    vars.insert("classpath", classpath);
    vars.insert("library_directory", root.join("libraries").to_string_lossy().into());
    vars.insert("classpath_separator", sep.into());

    let mut args: Vec<String> = vec![format!("-Xmx{}M", s.ram_mb), format!("-Xms{}M", (s.ram_mb / 2).max(512))];
    args.extend(["-XX:+UseG1GC", "-XX:+ParallelRefProcEnabled", "-XX:MaxGCPauseMillis=200", "-Dfile.encoding=UTF-8"].map(String::from));
    args.extend(m.jvm_args.iter().cloned());
    args.extend(s.jvm_args.split_whitespace().map(String::from));
    args.extend(args_of(&p.version["arguments"]["jvm"]).iter().map(|a| subst(a, &vars)));
    args.extend(args_of(&p.fabric["arguments"]["jvm"]).iter().map(|a| subst(a, &vars)));
    args.push(p.main_class.clone());
    args.extend(args_of(&p.version["arguments"]["game"]).iter().map(|a| subst(a, &vars)));
    args.extend(args_of(&p.fabric["arguments"]["game"]).iter().map(|a| subst(a, &vars)));
    if s.fullscreen { args.push("--fullscreen".into()); }
    if !m.server.address.is_empty() {
        let port = if m.server.port == 0 { 25565 } else { m.server.port };
        args.push("--quickPlayMultiplayer".into());
        args.push(format!("{}:{}", m.server.address, port));
    }

    let mut cmd = tokio::process::Command::new(&p.java);
    cmd.args(&args).current_dir(&root).stdout(Stdio::piped()).stderr(Stdio::piped()).stdin(Stdio::null());
    #[cfg(windows)]
    { cmd.creation_flags(0x0800_0000); } // CREATE_NO_WINDOW - без чёрной консоли
    let mut child = cmd.spawn()?;
    let _ = app.emit("game-started", json!({}));

    let log_path = root.join("logs").join("launcher-game.log");
    std::fs::create_dir_all(root.join("logs")).ok();
    let mut log = tokio::fs::File::create(&log_path).await?;
    let out = child.stdout.take();
    let err = child.stderr.take();
    let app2 = app.clone();
    tokio::spawn(async move {
        let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<String>();
        if let Some(o) = out { let tx = tx.clone(); tokio::spawn(async move { let mut l = BufReader::new(o).lines(); while let Ok(Some(x)) = l.next_line().await { let _ = tx.send(x); } }); }
        if let Some(e) = err { let tx = tx.clone(); tokio::spawn(async move { let mut l = BufReader::new(e).lines(); while let Ok(Some(x)) = l.next_line().await { let _ = tx.send(x); } }); }
        drop(tx);
        let mut tail: Vec<String> = Vec::new();
        while let Some(line) = rx.recv().await {
            let _ = log.write_all(line.as_bytes()).await;
            let _ = log.write_all(b"\n").await;
            tail.push(line);
            if tail.len() > 40 { tail.remove(0); }
        }
        let code = child.wait().await.ok().and_then(|s| s.code()).unwrap_or(-1);
        if let Some(w) = app2.get_webview_window("main") { let _ = w.show(); let _ = w.set_focus(); }
        let _ = app2.emit("game-exit", json!({ "code": code, "tail": if code != 0 { tail.join("\n") } else { String::new() } }));
    });
    Ok(())
}
