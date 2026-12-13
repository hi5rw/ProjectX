//! Онлайн сервера: стандартный запрос статуса Minecraft (Server List Ping).
use anyhow::{bail, Result};
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::timeout;

fn varint(mut v: i32, out: &mut Vec<u8>) {
    loop {
        let mut b = (v & 0x7f) as u8;
        v = ((v as u32) >> 7) as i32;
        if v != 0 { b |= 0x80; }
        out.push(b);
        if v == 0 { break; }
    }
}

async fn read_varint(s: &mut TcpStream) -> Result<i32> {
    let mut r = 0i32;
    for i in 0..5 {
        let b = s.read_u8().await?;
        r |= ((b & 0x7f) as i32) << (7 * i);
        if b & 0x80 == 0 { return Ok(r); }
    }
    bail!("bad varint")
}

pub async fn status(host: &str, port: u16) -> Result<Value> {
    timeout(Duration::from_secs(5), async {
        let t0 = Instant::now();
        let mut s = TcpStream::connect((host, port)).await?;
        let ping = t0.elapsed().as_millis() as u64;
        let mut body = Vec::new();
        varint(0, &mut body);
        varint(767, &mut body); // протокол 1.21.1
        varint(host.len() as i32, &mut body);
        body.extend_from_slice(host.as_bytes());
        body.extend_from_slice(&port.to_be_bytes());
        varint(1, &mut body);
        let mut pkt = Vec::new();
        varint(body.len() as i32, &mut pkt);
        pkt.extend(body);
        pkt.extend_from_slice(&[1, 0]);
        s.write_all(&pkt).await?;
        let _len = read_varint(&mut s).await?;
        let _id = read_varint(&mut s).await?;
        let n = read_varint(&mut s).await? as usize;
        if n > 1 << 20 { bail!("too big"); }
        let mut buf = vec![0u8; n];
        s.read_exact(&mut buf).await?;
        let v: Value = serde_json::from_slice(&buf)?;
        Ok(json!({
            "online": v["players"]["online"].as_u64().unwrap_or(0),
            "max": v["players"]["max"].as_u64().unwrap_or(0),
            "ping": ping,
            "version": v["version"]["name"].as_str().unwrap_or(""),
        }))
    }).await?
}
