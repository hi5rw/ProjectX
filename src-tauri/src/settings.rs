use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Настройки лаунчера: launcher.json в папке игры. theme - всё оформление (см. ui/theme.js), хранится как есть.
#[derive(Serialize, Deserialize, Clone)]
#[serde(default)]
pub struct Settings {
    pub nickname: String,
    pub ram_mb: u64,
    pub jvm_args: String,
    pub close_on_launch: bool,
    pub fullscreen: bool,
    pub theme: Value,
}

impl Default for Settings {
    fn default() -> Self {
        let ram = (total_ram_mb() / 3).clamp(2048, 6144) / 512 * 512;
        Settings { nickname: String::new(), ram_mb: ram, jvm_args: String::new(), close_on_launch: true, fullscreen: false, theme: Value::Null }
    }
}

fn path() -> std::path::PathBuf { crate::config::game_dir().join("launcher.json") }

pub fn load() -> Settings {
    std::fs::read_to_string(path()).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

pub fn save(s: &Settings) -> anyhow::Result<()> {
    std::fs::create_dir_all(crate::config::game_dir())?;
    let tmp = path().with_extension("tmp");
    std::fs::write(&tmp, serde_json::to_vec_pretty(s)?)?;
    std::fs::rename(tmp, path())?;
    Ok(())
}

pub fn valid_nick(n: &str) -> bool {
    (3..=16).contains(&n.len()) && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

/// Объём ОЗУ (для ползунка памяти). Без лишних зависимостей: Windows API / /proc/meminfo.
pub fn total_ram_mb() -> u64 {
    #[cfg(windows)]
    {
        #[repr(C)]
        struct MemStatus { len: u32, load: u32, total: u64, avail: u64, tp: u64, ap: u64, tv: u64, av: u64, ext: u64 }
        #[link(name = "kernel32")]
        extern "system" { fn GlobalMemoryStatusEx(p: *mut MemStatus) -> i32; }
        let mut m = MemStatus { len: std::mem::size_of::<MemStatus>() as u32, load: 0, total: 0, avail: 0, tp: 0, ap: 0, tv: 0, av: 0, ext: 0 };
        if unsafe { GlobalMemoryStatusEx(&mut m) } != 0 { return m.total / 1024 / 1024; }
        8192
    }
    #[cfg(not(windows))]
    {
        std::fs::read_to_string("/proc/meminfo").ok()
            .and_then(|s| s.lines().find(|l| l.starts_with("MemTotal")).and_then(|l| l.split_whitespace().nth(1)?.parse::<u64>().ok()))
            .map(|kb| kb / 1024).unwrap_or(8192)
    }
}
