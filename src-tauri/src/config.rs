//! Что поменять под свой проект.
use std::path::PathBuf;

/// Адрес манифеста (JSON с версией игры, модами, новостями и темой). Подставляется сам при сборке в GitHub Actions
/// (переменная MANIFEST_URL в .github/workflows/build.yml). Для ручной сборки - впишите свою ссылку вместо запасной.
pub const MANIFEST_URL: &str = match option_env!("MANIFEST_URL") {
    Some(u) => u,
    None => "https://github.com/OWNER/projectx-launcher/releases/download/game/manifest.json",
};

/// Папка лаунчера и игры: %APPDATA%\ProjectX (Windows), ~/.local/share/ProjectX (Linux).
pub fn game_dir() -> PathBuf {
    dirs::data_dir().unwrap_or_else(|| PathBuf::from(".")).join("ProjectX")
}

pub const LAUNCHER_NAME: &str = "ProjectX";
pub const LAUNCHER_VERSION: &str = env!("CARGO_PKG_VERSION");
