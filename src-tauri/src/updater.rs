use sha2::{Digest,Sha256};
use serde_json::Value;
use std::time::Duration;
use anyhow::{ensure,Context,Result};
use crate::config::LAUNCHER_VERSION;

fn version(s:&str)->Option<[u32;3]> {
    let v:Vec<_>=s.split('.').map(str::parse::<u32>).collect::<Result<_,_>>().ok()?;
    v.try_into().ok()
}
fn client()->Result<reqwest::Client>{
    Ok(reqwest::Client::builder().user_agent("ProjectX-Windows-Updates")
        .https_only(true).connect_timeout(Duration::from_secs(8)).timeout(Duration::from_secs(120)).build()?)
}
struct Update { name:String, url:String, hash:String, size:u64 }

async fn newest()->Result<Option<Update>> {
    let rows:Vec<Value>=client()?.get("https://api.github.com/repos/hi5rw/ProjectX/releases?per_page=50")
        .timeout(Duration::from_secs(16)).send().await?.error_for_status()?.json().await?;
    let mut best=version(LAUNCHER_VERSION).context("version")?;
    let mut result=None;
    for r in rows {
        if r["draft"]!=false || r["prerelease"]!=false { continue; }
        let Some(tag)=r["tag_name"].as_str() else {continue};
        let Some(name)=tag.strip_prefix("windows-v") else {continue};
        let Some(v)=version(name) else {continue};
        if v<=best || format!("{}.{}.{}",v[0],v[1],v[2])!=name {continue}
        let url=format!("https://github.com/hi5rw/ProjectX/releases/download/{tag}/ProjectX-Setup.exe");
        for asset in r["assets"].as_array().into_iter().flatten() {
            if asset["browser_download_url"].as_str()!=Some(url.as_str()) || asset["state"]!="uploaded" {continue}
            let Some(hash)=asset["digest"].as_str().and_then(|d|d.strip_prefix("sha256:")) else {continue};
            let size=asset["size"].as_u64().unwrap_or(0);
            if hash.len()!=64 || !(1_000_000..=180_000_000).contains(&size){continue}
            result=Some(Update{name:name.to_string(),url:url.clone(),hash:hash.to_owned(),size});
            best=v;
        }
    }
    Ok(result)
}
#[tauri::command]
pub async fn check_update()->Result<serde_json::Value,String>{
    newest().await.map(|u|serde_json::json!({"current":LAUNCHER_VERSION,"available":u.map(|x|x.name)}))
        .map_err(|_|"Не удалось проверить обновления. Попробуйте позже.".to_string())
}
async fn download(expected:String)->Result<()> {
    let u=newest().await?.context("Нет новой версии")?;
    ensure!(u.name==expected,"Версия изменилась. Проверьте обновления снова.");
    let bytes=client()?.get(&u.url).send().await?.error_for_status()?.bytes().await?;
    ensure!(bytes.len() as u64==u.size && bytes.starts_with(b"MZ") && hex::encode(Sha256::digest(&bytes))==u.hash,"Не совпала контрольная сумма");
    let dir=dirs::data_local_dir().context("Нет каталога приложения")?.join("ProjectX-Updates");
    std::fs::create_dir_all(&dir)?;
    let path=dir.join(format!("ProjectX-Setup-{}.exe",u.name));
    std::fs::write(&path,bytes)?;
    std::process::Command::new(path).current_dir(dir).spawn()?;
    Ok(())
}
#[tauri::command]
pub async fn install_update(app:tauri::AppHandle,expected:String)->Result<(),String>{
    download(expected).await.map_err(|e|format!("Обновление не установлено. {e}"))?;
    app.exit(0);
    Ok(())
}
#[cfg(test)]
mod tests{
    #[test] fn numeric_order(){
        assert!(super::version("0.5.10")>super::version("0.5.9"));
        assert!(super::version("0.6.1-beta").is_none());
        assert!(super::version("0.6").is_none());
    }
}