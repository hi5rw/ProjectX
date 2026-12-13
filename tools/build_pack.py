#!/usr/bin/env python3
"""Собирает game-pack.zip - всю игру одним архивом (как в TLauncher), чтобы лаунчер не качал 4000 мелких файлов.
Внутри (пути - от папки игры %APPDATA%\\ProjectX):
  versions/<mc>/<mc>.json и .jar, versions/fabric-<mc>-<loader>.json, libraries/**, assets/indexes + objects,
  runtime/<java-component>/** (Java от Mojang для Windows x64).
Пишет pack.json: id, url, sha256, size. Запускает GitHub Actions (.github/workflows/pack.yml).
Запуск: python3 tools/build_pack.py manifest.json out/"""
import concurrent.futures as cf, hashlib, json, os, sys, urllib.request, zipfile

UA = {"User-Agent": "projectx-pack"}
REPO = os.environ.get("GITHUB_REPOSITORY", "OWNER/REPO")

def get(url, tries=5):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r: return r.read()
        except Exception as e:
            if i == tries - 1: raise
def getj(url): return json.loads(get(url))

def main():
    src, out = sys.argv[1], sys.argv[2]
    m = json.load(open(src, encoding="utf-8"))
    mc = m.get("minecraft") or "1.21.1"
    loader = m.get("fabric_loader") or next(l["loader"]["version"] for l in getj(f"https://meta.fabricmc.net/v2/versions/loader/{mc}") if l["loader"].get("stable"))
    files = {}                       # путь в архиве -> (url, sha1|None)
    data = {}                        # путь в архиве -> байты (json)
    vm = getj("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
    ver_raw = get(next(v["url"] for v in vm["versions"] if v["id"] == mc)); ver = json.loads(ver_raw)
    data[f"versions/{mc}/{mc}.json"] = ver_raw
    c = ver["downloads"]["client"]; files[f"versions/{mc}/{mc}.jar"] = (c["url"], c["sha1"])
    for lib in ver["libraries"]:
        a = lib.get("downloads", {}).get("artifact")
        if a: files["libraries/" + a["path"]] = (a["url"], a.get("sha1"))
    fab_raw = get(f"https://meta.fabricmc.net/v2/versions/loader/{mc}/{loader}/profile/json"); fab = json.loads(fab_raw)
    data[f"versions/fabric-{mc}-{loader}.json"] = fab_raw
    for lib in fab["libraries"]:
        g, n, v = lib["name"].split(":")[:3]
        path = f"{g.replace('.', '/')}/{n}/{v}/{n}-{v}.jar"
        files["libraries/" + path] = (lib.get("url", "https://maven.fabricmc.net/").rstrip("/") + "/" + path, lib.get("sha1"))
    ai = ver["assetIndex"]; idx_raw = get(ai["url"]); idx = json.loads(idx_raw)
    data[f"assets/indexes/{ai['id']}.json"] = idx_raw
    for o in idx["objects"].values():
        h = o["hash"]; files[f"assets/objects/{h[:2]}/{h}"] = (f"https://resources.download.minecraft.net/{h[:2]}/{h}", h)
    comp = ver.get("javaVersion", {}).get("component", "java-runtime-delta")
    allj = getj("https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json")
    jm = getj(allj["windows-x64"][comp][0]["manifest"]["url"])
    for p, f in jm["files"].items():
        if f["type"] == "file": files[f"runtime/{comp}/{p}"] = (f["downloads"]["raw"]["url"], f["downloads"]["raw"]["sha1"])
    data[f"runtime/{comp}/.ok"] = comp.encode()
    print(f"файлов: {len(files)}, скачиваю…", flush=True)

    os.makedirs(out, exist_ok=True)
    zpath = os.path.join(out, "game-pack.zip")
    def fetch(item):
        path, (url, sha1) = item
        b = get(url)
        if sha1 and hashlib.sha1(b).hexdigest() != sha1: b = get(url)
        return path, b
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_STORED, allowZip64=True) as z:
        for p, b in data.items(): z.writestr(p, b)
        with cf.ThreadPoolExecutor(32) as ex:
            for i, (p, b) in enumerate(ex.map(fetch, files.items())):
                z.writestr(p, b)
                if i % 500 == 0: print(f"  {i}/{len(files)}", flush=True)
    h = hashlib.sha256()
    with open(zpath, "rb") as f:
        for blk in iter(lambda: f.read(1 << 20), b""): h.update(blk)
    info = {"id": f"{mc}-{loader}-{comp}-{ai['sha1'][:8]}-{h.hexdigest()[:8]}", "size": os.path.getsize(zpath),
            "sha256": h.hexdigest(), "url": f"https://github.com/{REPO}/releases/download/game/game-pack.zip"}
    json.dump(info, open(os.path.join(out, "pack.json"), "w"), indent=1)
    print(json.dumps(info, indent=1))

main()
