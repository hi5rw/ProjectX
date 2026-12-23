//! Установка и обновление: Java (официальная сборка Mojang), Minecraft, Fabric, моды и файлы сервера.
//! Всё качается параллельно и проверяется по хешам; уже скачанное не трогается.
use anyhow::{anyhow, bail, Context, Result};
use futures::{stream, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha1::Sha1;
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

use crate::config::{game_dir, MANIFEST_URL};

const MOJANG_VERSIONS: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const MOJANG_JAVA: &str = "https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json";
const MOJANG_ASSETS: &str = "https://resources.download.minecraft.net";
const FABRIC_META: &str = "https://meta.fabricmc.net/v2/versions/loader";
const PARALLEL: usize = 24;

static FORCE: AtomicBool = AtomicBool::new(false);
pub fn force_verify(on: bool) { FORCE.store(on, Ordering::SeqCst); }

// ================= манифест сервера =================
#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default)]
pub struct Manifest {
    pub name: String,
    pub description: String,
    pub minecraft: String,
    pub fabric_loader: String,
    pub server: ServerInfo,
    /// Моды: кладутся в mods/. Всё, чего нет в списке, из mods/ удаляется (чужие моды и читы).
    pub mods: Vec<RemoteFile>,
    /// Прочие файлы (config/..., resourcepacks/..., options.txt - если нужно).
    pub files: Vec<RemoteFile>,
    pub news: Vec<Value>,
    pub links: Value,
    pub theme: Value,
    pub launcher: Value,
    pub jvm_args: Vec<String>,
    /// Готовый архив игры (клиент, библиотеки, Fabric, ресурсы, Java) - качается одним файлом, как в TLauncher.
    pub pack: Option<PackInfo>,
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default)]
pub struct PackInfo { pub id: String, pub url: String, pub sha256: String, pub size: u64 }

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default)]
pub struct ServerInfo { pub name: String, pub address: String, pub port: u16 }

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default)]
pub struct RemoteFile { pub path: String, pub url: String, pub sha256: String, pub size: u64 }

fn client() -> reqwest::Client {
    reqwest::Client::builder()
        .user_agent(format!("{}/{}", crate::config::LAUNCHER_NAME, crate::config::LAUNCHER_VERSION))
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(600))
        .build().unwrap()
}

pub async fn fetch_manifest() -> Result<Manifest> {
    let cache = game_dir().join("manifest.cache.json");
    let url = format!("{MANIFEST_URL}?t={}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0));
    match async { client().get(&url).send().await?.error_for_status()?.text().await }.await {
        Ok(text) => {
            let m: Manifest = serde_json::from_str(&text).context("манифест: неверный JSON")?;
            std::fs::create_dir_all(game_dir()).ok();
            std::fs::write(&cache, &text).ok();
            Ok(m)
        }
        Err(e) => {
            let text = std::fs::read_to_string(&cache).map_err(|_| anyhow!("{e}"))?;
            Ok(serde_json::from_str(&text)?)
        }
    }
}

/// Зеркала для серверов Mojang: у части провайдеров (в т.ч. в России) они не открываются или виснут.
/// Сначала пробуем оригинал, затем другой домен Mojang, затем зеркало BMCLAPI (полная копия файлов Mojang).
pub fn mirrors(url: &str) -> Vec<String> {
    const BM: &str = "https://bmclapi2.bangbang93.com";
    let mut v = vec![url.to_string()];
    let rep = |from: &str, to: &str| url.strip_prefix(from).map(|rest| format!("{to}{rest}"));
    let alts = [
        rep("https://launchermeta.mojang.com", "https://piston-meta.mojang.com"),
        rep("https://launchermeta.mojang.com", BM),
        rep("https://piston-meta.mojang.com", BM),
        rep("https://piston-data.mojang.com", BM),
        rep("https://launcher.mojang.com", BM),
        rep("https://libraries.minecraft.net", &format!("{BM}/maven")),
        rep("https://resources.download.minecraft.net", &format!("{BM}/assets")),
        rep("https://meta.fabricmc.net", &format!("{BM}/fabric-meta")),
        rep("https://maven.fabricmc.net", &format!("{BM}/maven")),
    ];
    for a in alts.into_iter().flatten() { if !v.contains(&a) { v.push(a); } }
    v
}

async fn get_json(url: &str) -> Result<Value> {
    let mut last = None;
    for u in mirrors(url) {
        match async { Ok::<Value, anyhow::Error>(client().get(&u).send().await?.error_for_status()?.json().await?) }.await {
            Ok(v) => return Ok(v),
            Err(e) => last = Some(e),
        }
    }
    Err(last.unwrap())
}

/// JSON с кэшем на диске: без сети берём сохранённый.
async fn cached_json(url: &str, path: &Path) -> Result<Value> {
    match get_json(url).await {
        Ok(v) => { write_file(path, &serde_json::to_vec(&v)?)?; Ok(v) }
        Err(e) => serde_json::from_slice(&std::fs::read(path).map_err(|_| e)?).map_err(Into::into),
    }
}

fn write_file(p: &Path, data: &[u8]) -> Result<()> {
    if let Some(d) = p.parent() { std::fs::create_dir_all(d)?; }
    std::fs::write(p, data)?;
    Ok(())
}

// ================= загрузчик =================
#[derive(Clone)]
struct Job { url: String, path: PathBuf, sha1: Option<String>, sha256: Option<String>, size: Option<u64>, exec: bool }

impl Job {
    fn new(url: impl Into<String>, path: PathBuf) -> Self { Job { url: url.into(), path, sha1: None, sha256: None, size: None, exec: false } }
    fn sha1(mut self, s: Option<&str>) -> Self { self.sha1 = s.filter(|x| !x.is_empty()).map(str::to_lowercase); self }
    fn size(mut self, s: Option<u64>) -> Self { self.size = s.filter(|x| *x > 0); self }
}

fn hash_ok(data: &[u8], j: &Job) -> bool {
    if let Some(h) = &j.sha256 { return hex::encode(Sha256::digest(data)) == *h; }
    if let Some(h) = &j.sha1 { return hex::encode(Sha1::digest(data)) == *h; }
    true
}

/// Нужно ли качать: нет файла, не тот размер, или (при полной проверке / для модов) не тот хеш.
fn needs(j: &Job) -> bool {
    let Ok(meta) = std::fs::metadata(&j.path) else { return true };
    if let Some(s) = j.size { if meta.len() != s { return true; } }
    if j.sha256.is_some() || FORCE.load(Ordering::Relaxed) || (j.size.is_none() && j.sha1.is_some()) {
        return match std::fs::read(&j.path) { Ok(d) => !hash_ok(&d, j), Err(_) => true };
    }
    false
}

async fn fetch_one(c: &reqwest::Client, j: &Job) -> Result<()> {
    let mut last = None;
    for attempt in 0..6 {
        if attempt > 0 { tokio::time::sleep(Duration::from_millis(600 * attempt)).await; }
        match async {
            // каждая попытка - следующий адрес из списка зеркал (по кругу)
            let urls = mirrors(&j.url);
            let u = &urls[attempt as usize % urls.len()];
            let bytes = c.get(u).send().await?.error_for_status()?.bytes().await?;
            if !hash_ok(&bytes, j) { bail!("хеш не совпал"); }
            let part = j.path.with_extension("part");
            write_file(&part, &bytes)?;
            std::fs::rename(&part, &j.path)?;
            #[cfg(unix)]
            if j.exec {
                use std::os::unix::fs::PermissionsExt;
                std::fs::set_permissions(&j.path, std::fs::Permissions::from_mode(0o755))?;
            }
            Ok(())
        }.await {
            Ok(()) => return Ok(()),
            Err(e) => last = Some(e),
        }
    }
    Err(last.unwrap()).with_context(|| format!("не удалось скачать {}", j.url))
}

struct Progress { app: AppHandle, stage: String, done: AtomicU64, total: u64, last: std::sync::Mutex<Instant> }

impl Progress {
    fn emit(&self, force: bool) {
        let mut l = self.last.lock().unwrap();
        if !force && l.elapsed() < Duration::from_millis(80) { return; }
        *l = Instant::now();
        let _ = self.app.emit("progress", json!({ "stage": self.stage, "done": self.done.load(Ordering::Relaxed), "total": self.total }));
    }
}

fn stage_bytes(app: &AppHandle, text: &str, done: u64, total: u64) {
    let _ = app.emit("progress", json!({ "stage": text, "done": done, "total": total, "unit": "bytes" }));
}

/// Скачивает архив игры с докачкой (Range) и распаковывает его в папку игры. Ошибка - не фатальна: дальше обычная установка.
async fn install_pack(app: &AppHandle, root: &Path, pk: &PackInfo) -> Result<()> {
    let marker = root.join(".pack");
    if std::fs::read_to_string(&marker).map(|s| s.trim() == pk.id).unwrap_or(false) && !FORCE.load(Ordering::Relaxed) { return Ok(()); }
    std::fs::create_dir_all(root)?;
    let zip_path = root.join("game-pack.zip.part");
    let c = reqwest::Client::builder()
        .user_agent(format!("{}/{}", crate::config::LAUNCHER_NAME, crate::config::LAUNCHER_VERSION))
        .connect_timeout(Duration::from_secs(15)).read_timeout(Duration::from_secs(40))
        .build()?;
    let title = "Загрузка игры (16 потоков)";
    if pk.size == 0 { bail!("в манифесте нет размера архива"); }
    // кусками по 8 МБ в 16 соединений: GitHub/провайдер режут скорость одного соединения.
    // Готовые куски помечаются в .chunks - после обрыва докачиваются только недостающие.
    const CHUNK: u64 = 8 << 20;
    let n = ((pk.size + CHUNK - 1) / CHUNK) as usize;
    let map_path = root.join("game-pack.chunks");
    let mut done_map: Vec<u8> = std::fs::read(&map_path).ok().filter(|v| v.len() == n).unwrap_or_else(|| vec![0u8; n]);
    {
        let f = std::fs::OpenOptions::new().create(true).write(true).open(&zip_path)?;
        if f.metadata()?.len() != pk.size { f.set_len(pk.size)?; done_map = vec![0u8; n]; }
    }
    let downloaded = Arc::new(AtomicU64::new(done_map.iter().enumerate().filter(|(_, d)| **d == 1)
        .map(|(i, _)| (pk.size - i as u64 * CHUNK).min(CHUNK)).sum()));
    let map = Arc::new(std::sync::Mutex::new(done_map));
    let todo: Vec<usize> = map.lock().unwrap().iter().enumerate().filter(|(_, d)| **d == 0).map(|(i, _)| i).collect();
    let last = Arc::new(std::sync::Mutex::new(Instant::now()));
    let results: Vec<Result<()>> = stream::iter(todo).map(|i| {
        let (c, url, zp, map, map_path, dl, last, app) = (c.clone(), pk.url.clone(), zip_path.clone(), map.clone(), map_path.clone(), downloaded.clone(), last.clone(), app.clone());
        let total = pk.size;
        async move {
            let from = i as u64 * CHUNK; let to = (from + CHUNK).min(total) - 1;
            let mut err = None;
            for attempt in 0..8u64 {
                if attempt > 0 { tokio::time::sleep(Duration::from_millis(700 * attempt)).await; }
                let r = async {
                    let resp = c.get(&url).header("Range", format!("bytes={from}-{to}")).send().await?.error_for_status()?;
                    if resp.status() != reqwest::StatusCode::PARTIAL_CONTENT { bail!("сервер не поддерживает докачку"); }
                    let mut buf = Vec::with_capacity((to - from + 1) as usize);
                    let mut st = resp.bytes_stream();
                    while let Some(ch) = st.next().await {
                        let ch = ch?; buf.extend_from_slice(&ch);
                        dl.fetch_add(ch.len() as u64, Ordering::Relaxed);
                        let mut l = last.lock().unwrap();
                        if l.elapsed() > Duration::from_millis(200) { *l = Instant::now(); stage_bytes(&app, title, dl.load(Ordering::Relaxed), total); }
                    }
                    if buf.len() as u64 != to - from + 1 { dl.fetch_sub(buf.len() as u64, Ordering::Relaxed); bail!("кусок оборвался"); }
                    use std::io::{Seek, SeekFrom, Write};
                    let mut f = std::fs::OpenOptions::new().write(true).open(&zp)?;
                    f.seek(SeekFrom::Start(from))?; f.write_all(&buf)?;
                    let mut m = map.lock().unwrap(); m[i] = 1; let _ = std::fs::write(&map_path, &*m);
                    Ok::<(), anyhow::Error>(())
                }.await;
                match r { Ok(()) => return Ok(()), Err(e) => err = Some(e) }
            }
            Err(err.unwrap())
        }
    }).buffer_unordered(16).collect().await;
    stage_bytes(app, title, downloaded.load(Ordering::Relaxed), pk.size);
    if let Some(e) = results.into_iter().find_map(|r| r.err()) { return Err(e.context("архив игры не скачался - нажмите «Играть» ещё раз, загрузка продолжится")); }
    // проверка
    if !pk.sha256.is_empty() {
        stage(app, "Проверка архива");
        let zp = zip_path.clone();
        let h = tokio::task::spawn_blocking(move || -> Result<String> {
            use std::io::Read;
            let mut f = std::fs::File::open(&zp)?; let mut hs = Sha256::new(); let mut buf = vec![0u8; 1 << 20];
            loop { let n = f.read(&mut buf)?; if n == 0 { break; } hs.update(&buf[..n]); }
            Ok(hex::encode(hs.finalize()))
        }).await??;
        if h != pk.sha256.to_lowercase() { let _ = std::fs::remove_file(&zip_path); let _ = std::fs::remove_file(root.join("game-pack.chunks")); bail!("архив игры повреждён, скачается заново"); }
    }
    // распаковка
    let (zp, rt, app2) = (zip_path.clone(), root.to_path_buf(), app.clone());
    tokio::task::spawn_blocking(move || -> Result<()> {
        let mut z = zip::ZipArchive::new(std::fs::File::open(&zp)?)?;
        let n = z.len() as u64;
        let mut t = Instant::now();
        for i in 0..z.len() {
            let mut e = z.by_index(i)?;
            let Some(rel) = e.enclosed_name() else { continue };
            let out = rt.join(rel);
            if e.is_dir() { std::fs::create_dir_all(&out)?; continue; }
            if let Some(p) = out.parent() { std::fs::create_dir_all(p)?; }
            let mut f = std::fs::File::create(&out)?;
            std::io::copy(&mut e, &mut f)?;
            if t.elapsed() > Duration::from_millis(120) {
                let _ = app2.emit("progress", json!({ "stage": "Распаковка игры", "done": i as u64, "total": n }));
                t = Instant::now();
            }
        }
        Ok(())
    }).await??;
    let _ = std::fs::remove_file(&zip_path);
    let _ = std::fs::remove_file(root.join("game-pack.chunks"));
    std::fs::write(&marker, &pk.id)?;
    Ok(())
}

fn stage(app: &AppHandle, text: &str) {
    let _ = app.emit("progress", json!({ "stage": text, "done": 0, "total": 0 }));
}

async fn download_all(app: &AppHandle, stage_name: &str, jobs: Vec<Job>) -> Result<()> {
    let failed = download_some(app, stage_name, jobs).await?;
    if let Some(e) = failed.into_iter().next() { return Err(e); }
    Ok(())
}

/// Как download_all, но возвращает ошибки, а не падает: для ресурсов (пара не скачанных звуков не мешает игре).
async fn download_some(app: &AppHandle, stage_name: &str, jobs: Vec<Job>) -> Result<Vec<anyhow::Error>> {
    let todo: Vec<Job> = tokio::task::spawn_blocking(move || jobs.into_iter().filter(needs).collect()).await?;
    if todo.is_empty() { return Ok(Vec::new()); }
    let p = Arc::new(Progress { app: app.clone(), stage: stage_name.into(), done: AtomicU64::new(0), total: todo.len() as u64, last: std::sync::Mutex::new(Instant::now()) });
    p.emit(true);
    let c = client();
    let results: Vec<Result<()>> = stream::iter(todo).map(|j| {
        let c = c.clone(); let p = p.clone();
        async move {
            let r = fetch_one(&c, &j).await;
            p.done.fetch_add(1, Ordering::Relaxed);
            p.emit(false);
            r
        }
    }).buffer_unordered(PARALLEL).collect().await;
    p.emit(true);
    Ok(results.into_iter().filter_map(|r| r.err()).collect())
}

// ================= правила Mojang (ОС, архитектура) =================
pub fn os_name() -> &'static str {
    if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "osx" } else { "linux" }
}

pub fn rules_ok(rules: &Value) -> bool {
    let Some(arr) = rules.as_array() else { return true };
    let mut allowed = false;
    for r in arr {
        let mut matches = true;
        if let Some(os) = r.get("os") {
            if let Some(n) = os["name"].as_str() { if n != os_name() { matches = false; } }
            if let Some(a) = os["arch"].as_str() { if a == "x86" && cfg!(target_pointer_width = "64") { matches = false; } }
        }
        if r.get("features").is_some() { matches = false; } // демо, своё разрешение, quickPlay - не наши случаи
        let allow = r["action"].as_str() == Some("allow");
        if matches { allowed = allow; }
    }
    allowed
}

fn maven_path(name: &str) -> Option<String> {
    let mut parts = name.split(':');
    let (g, a, v) = (parts.next()?, parts.next()?, parts.next()?);
    let cls = parts.next().map(|c| format!("-{c}")).unwrap_or_default();
    Some(format!("{}/{a}/{v}/{a}-{v}{cls}.jar", g.replace('.', "/")))
}

/// Ключ для склейки библиотек: group:artifact[:classifier] (версия Fabric перекрывает ванильную).
fn lib_key(name: &str) -> String {
    let p: Vec<&str> = name.split(':').collect();
    match p.len() { 0..=2 => name.into(), 3 => format!("{}:{}", p[0], p[1]), _ => format!("{}:{}:{}", p[0], p[1], p[3]) }
}

// ================= результат подготовки =================
pub struct Prepared {
    pub java: PathBuf,
    pub classpath: Vec<PathBuf>,
    pub main_class: String,
    pub version: Value,
    pub fabric: Value,
    pub version_id: String,
    pub asset_index: String,
    pub natives_dir: PathBuf,
}

pub async fn prepare(app: &AppHandle, m: &Manifest) -> Result<Prepared> {
    let root = game_dir();
    let libs_dir = root.join("libraries");
    let mc = if m.minecraft.is_empty() { "1.21.1".to_string() } else { m.minecraft.clone() };

    // --- быстрый путь: всё одним архивом ---
    if let Some(pk) = m.pack.as_ref().filter(|p| !p.url.is_empty() && cfg!(windows)) {
        install_pack(app, &root, pk).await?;     // ошибка - показываем; повторное «Играть» докачает недостающее
    }

    // --- версия Minecraft ---
    stage(app, "Проверка версии игры");
    let vjson_path = root.join("versions").join(&mc).join(format!("{mc}.json"));
    let version: Value = match std::fs::read(&vjson_path).ok().and_then(|b| serde_json::from_slice(&b).ok()) {
        Some(v) => v,
        None => {
            let list = get_json(MOJANG_VERSIONS).await?;
            let entry = list["versions"].as_array().and_then(|a| a.iter().find(|v| v["id"] == mc.as_str()))
                .ok_or_else(|| anyhow!("версия {mc} не найдена у Mojang"))?;
            let v = get_json(entry["url"].as_str().unwrap_or_default()).await?;
            write_file(&vjson_path, &serde_json::to_vec(&v)?)?;
            v
        }
    };

    // --- Fabric ---
    let loader = if m.fabric_loader.is_empty() {
        let list = get_json(&format!("{FABRIC_META}/{mc}")).await?;
        list[0]["loader"]["version"].as_str().unwrap_or("0.16.9").to_string()
    } else { m.fabric_loader.clone() };
    let fabric = cached_json(&format!("{FABRIC_META}/{mc}/{loader}/profile/json"),
        &root.join("versions").join(format!("fabric-{mc}-{loader}.json"))).await?;

    // --- Java ---
    let java = install_java(app, &root, &version).await?;

    // --- клиент и библиотеки ---
    let mut jobs = Vec::new();
    let client_jar = root.join("versions").join(&mc).join(format!("{mc}.jar"));
    let cd = &version["downloads"]["client"];
    jobs.push(Job::new(cd["url"].as_str().unwrap_or_default(), client_jar.clone()).sha1(cd["sha1"].as_str()).size(cd["size"].as_u64()));

    let mut cp: Vec<(String, PathBuf)> = Vec::new();
    for lib in version["libraries"].as_array().into_iter().flatten() {
        if !rules_ok(&lib["rules"]) { continue; }
        let a = &lib["downloads"]["artifact"];
        let (Some(path), Some(url)) = (a["path"].as_str(), a["url"].as_str()) else { continue };
        let p = libs_dir.join(path);
        jobs.push(Job::new(url, p.clone()).sha1(a["sha1"].as_str()).size(a["size"].as_u64()));
        cp.push((lib_key(lib["name"].as_str().unwrap_or(path)), p));
    }
    for lib in fabric["libraries"].as_array().into_iter().flatten() {
        let name = lib["name"].as_str().unwrap_or_default();
        let Some(path) = maven_path(name) else { continue };
        let base = lib["url"].as_str().unwrap_or("https://maven.fabricmc.net/");
        let p = libs_dir.join(&path);
        jobs.push(Job::new(format!("{}/{}", base.trim_end_matches('/'), path), p.clone()).sha1(lib["sha1"].as_str()).size(lib["size"].as_u64()));
        let key = lib_key(name);
        cp.retain(|(k, _)| *k != key);
        cp.push((key, p));
    }
    download_all(app, "Библиотеки и игра", jobs).await?;

    // --- ресурсы (звуки, языки, текстуры) ---
    let ai = &version["assetIndex"];
    let asset_index = ai["id"].as_str().unwrap_or("17").to_string();
    let idx_path = root.join("assets").join("indexes").join(format!("{asset_index}.json"));
    download_all(app, "Индекс ресурсов", vec![Job::new(ai["url"].as_str().unwrap_or_default(), idx_path.clone()).sha1(ai["sha1"].as_str()).size(ai["size"].as_u64())]).await?;
    let idx: Value = serde_json::from_slice(&std::fs::read(&idx_path)?)?;
    let mut seen = HashSet::new();
    let assets: Vec<Job> = idx["objects"].as_object().into_iter().flatten().filter_map(|(_, o)| {
        let h = o["hash"].as_str()?.to_string();
        if !seen.insert(h.clone()) { return None; }
        Some(Job::new(format!("{MOJANG_ASSETS}/{}/{h}", &h[..2]), root.join("assets").join("objects").join(&h[..2]).join(&h))
            .sha1(Some(&h)).size(o["size"].as_u64()))
    }).collect();
    let missed = download_some(app, "Ресурсы игры", assets).await?;
    if missed.len() > 50 { return Err(missed.into_iter().next().unwrap().context("слишком много ресурсов не скачалось - проверьте интернет и нажмите «Играть» ещё раз")); }

    // --- моды и файлы сервера ---
    sync_mods(app, &root, m).await?;

    cp.push(("minecraft".into(), client_jar));
    let natives_dir = root.join("natives").join(&mc);
    std::fs::create_dir_all(&natives_dir).ok();
    stage(app, "Готово");
    Ok(Prepared {
        java,
        classpath: cp.into_iter().map(|(_, p)| p).collect(),
        main_class: fabric["mainClass"].as_str().unwrap_or("net.fabricmc.loader.impl.launch.knot.KnotClient").to_string(),
        version_id: fabric["id"].as_str().unwrap_or(&mc).to_string(),
        version, fabric, asset_index, natives_dir,
    })
}

const RPCORE: &[u8] = include_bytes!("../../game/rpcore-client.jar");
const RPCORE_HASH: &str = "bbbbe6f6918bd3dfafda733e704e790f464753abd7a2473ff5f08723aef086fd";
#[cfg(test)]
#[test]
fn bundled_core_matches_release() {
    assert_eq!(hex::encode(Sha256::digest(RPCORE)), RPCORE_HASH);
}

async fn sync_mods(app: &AppHandle, root: &Path, m: &Manifest) -> Result<()> {
    let mut jobs = Vec::new();
    let mut keep: HashSet<String> = HashSet::new();
    for f in m.mods.iter().chain(m.files.iter()) {
        let rel = if m.mods.iter().any(|x| std::ptr::eq(x, f)) && !f.path.contains('/') { format!("mods/{}", f.path) } else { f.path.clone() };
        if rel.contains("..") || rel.starts_with('/') || rel.contains(':') { bail!("недопустимый путь в манифесте: {rel}"); }
        let p = root.join(&rel);
        if rel.starts_with("mods/") { keep.insert(p.file_name().unwrap().to_string_lossy().to_lowercase()); }
        // Use the packaged client only when it matches the current server manifest.
        if rel == "mods/rpcore-client.jar" && f.sha256.eq_ignore_ascii_case(RPCORE_HASH) {
            if !std::fs::read(&p).is_ok_and(|bytes| hex::encode(Sha256::digest(&bytes)) == RPCORE_HASH) {
                let tmp = p.with_extension("jar.tmp");
                write_file(&tmp, RPCORE)?;
                std::fs::rename(tmp, &p).context("Закройте Minecraft для обновления RP Core")?;
            }
            continue;
        }
        let mut j = Job::new(&f.url, p).size(Some(f.size));
        j.sha256 = Some(f.sha256.to_lowercase()).filter(|s| !s.is_empty());
        jobs.push(j);
    }
    download_all(app, "Моды сервера", jobs).await?;
    // всё лишнее из mods/ - удаляем: играть можно только со сборкой сервера
    if let Ok(rd) = std::fs::read_dir(root.join("mods")) {
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_lowercase();
            if e.path().is_file() && !keep.contains(&n) { let _ = std::fs::remove_file(e.path()); }
        }
    }
    Ok(())
}

// ================= Java =================
fn java_platform() -> &'static str {
    if cfg!(windows) { if cfg!(target_arch = "aarch64") { "windows-arm64" } else { "windows-x64" } }
    else if cfg!(target_os = "macos") { if cfg!(target_arch = "aarch64") { "mac-os-arm64" } else { "mac-os" } }
    else { "linux" }
}

async fn install_java(app: &AppHandle, root: &Path, version: &Value) -> Result<PathBuf> {
    let component = version["javaVersion"]["component"].as_str().unwrap_or("java-runtime-delta").to_string();
    let dir = root.join("runtime").join(&component);
    let exe = if cfg!(windows) { dir.join("bin").join("javaw.exe") }
        else if cfg!(target_os = "macos") { dir.join("jre.bundle/Contents/Home/bin/java") }
        else { dir.join("bin").join("java") };
    let marker = dir.join(".ok");
    if exe.exists() && marker.exists() && !FORCE.load(Ordering::Relaxed) { return Ok(exe); }

    stage(app, "Загрузка Java");
    match mojang_java(app, root, &component, &dir).await {
        Ok(()) => { std::fs::write(&marker, &component)?; return Ok(exe); }
        Err(e) => {
            // Mojang недоступен - ставим Eclipse Temurin 21 (та же Java, другой источник)
            let alt = adoptium_java(app, root).await.map_err(|e2| anyhow!("Java не скачалась.\nMojang: {e:#}\nAdoptium: {e2:#}"))?;
            return Ok(alt);
        }
    }
}

async fn adoptium_java(app: &AppHandle, root: &Path) -> Result<PathBuf> {
    let dir = root.join("runtime").join("temurin-21");
    let bin = |d: &Path| if cfg!(windows) { d.join("bin").join("javaw.exe") } else { d.join("bin").join("java") };
    if dir.join(".ok").exists() {
        if let Some(home) = std::fs::read_to_string(dir.join(".ok")).ok() { let p = bin(Path::new(home.trim())); if p.exists() { return Ok(p); } }
    }
    stage(app, "Загрузка Java (запасной источник)");
    let os = if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "mac" } else { "linux" };
    let arch = if cfg!(target_arch = "aarch64") { "aarch64" } else { "x64" };
    let url = format!("https://api.adoptium.net/v3/binary/latest/21/ga/{os}/{arch}/jre/hotspot/normal/eclipse");
    let bytes = client().get(&url).send().await?.error_for_status()?.bytes().await?;
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir)?;
    let d2 = dir.clone();
    let home = tokio::task::spawn_blocking(move || -> Result<PathBuf> {
        if cfg!(windows) {
            let mut z = zip::ZipArchive::new(std::io::Cursor::new(bytes.to_vec()))?;
            z.extract(&d2)?;
        } else {
            bail!("на этой системе нужен tar.gz - пока только Windows");
        }
        // архив содержит одну папку jdk-21...-jre
        let top = std::fs::read_dir(&d2)?.flatten().map(|e| e.path()).find(|p| p.is_dir()).ok_or_else(|| anyhow!("пустой архив Java"))?;
        Ok(top)
    }).await??;
    std::fs::write(dir.join(".ok"), home.to_string_lossy().as_bytes())?;
    let p = bin(&home);
    if !p.exists() { bail!("в архиве Java нет {}", p.display()); }
    Ok(p)
}

async fn mojang_java(app: &AppHandle, root: &Path, component: &str, dir: &Path) -> Result<()> {
    let all = cached_json(MOJANG_JAVA, &root.join("runtime").join("all.json")).await?;
    let entry = &all[java_platform()][component][0];
    let murl = entry["manifest"]["url"].as_str().ok_or_else(|| anyhow!("нет Java {component} для этой системы"))?;
    let files = get_json(murl).await?;
    let mut jobs = Vec::new();
    let mut links = Vec::new();
    for (path, f) in files["files"].as_object().into_iter().flatten() {
        let p = dir.join(path);
        match f["type"].as_str() {
            Some("directory") => { std::fs::create_dir_all(&p).ok(); }
            Some("file") => {
                let raw = &f["downloads"]["raw"];
                let mut j = Job::new(raw["url"].as_str().unwrap_or_default(), p).sha1(raw["sha1"].as_str()).size(raw["size"].as_u64());
                j.exec = f["executable"].as_bool().unwrap_or(false);
                jobs.push(j);
            }
            Some("link") => links.push((p, f["target"].as_str().unwrap_or_default().to_string())),
            _ => {}
        }
    }
    download_all(app, "Java", jobs).await?;
    #[cfg(unix)]
    for (p, t) in links { let _ = std::fs::remove_file(&p); let _ = std::os::unix::fs::symlink(t, p); }
    #[cfg(not(unix))]
    let _ = links;
    Ok(())
}

/// Заменяет ${var} в аргументе.
pub fn subst(s: &str, vars: &HashMap<&str, String>) -> String {
    let mut out = s.to_string();
    for (k, v) in vars { out = out.replace(&format!("${{{k}}}"), v); }
    out
}

/// Аргументы из version.json (строки и объекты с rules/value).
pub fn args_of(v: &Value) -> Vec<String> {
    let mut out = Vec::new();
    for a in v.as_array().into_iter().flatten() {
        if let Some(s) = a.as_str() { out.push(s.to_string()); continue; }
        if !rules_ok(&a["rules"]) { continue; }
        match &a["value"] {
            Value::String(s) => out.push(s.clone()),
            Value::Array(arr) => out.extend(arr.iter().filter_map(|x| x.as_str().map(String::from))),
            _ => {}
        }
    }
    out
}
