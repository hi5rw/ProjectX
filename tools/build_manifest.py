#!/usr/bin/env python3
"""Собирает готовый manifest.json для лаунчера из manifest.json в корне репозитория (его правите вы).

Для каждого мода дописывает ссылку, sha256 и размер:
  "modrinth": "fabric-api"         - последняя версия мода с Modrinth для нужной версии Minecraft;
  "release": "rpcore-client.jar"   - файл из релиза "game" этого репозитория (туда его кладёт сборка rpcore);
  "url": "https://..."             - любая прямая ссылка.
Пустой "fabric_loader" заменяется на последнюю стабильную версию Fabric.
Запускается GitHub Actions (.github/workflows/manifest.yml), руками ничего считать не нужно.
"""
import hashlib, json, os, sys, urllib.parse, urllib.request

REPO = os.environ["GITHUB_REPOSITORY"]          # owner/projectx-launcher
UA = {"User-Agent": "projectx-manifest"}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()

def fill(entry, mc, local_dir):
    if "modrinth" in entry:
        q = urllib.parse.urlencode({"game_versions": json.dumps([mc]), "loaders": json.dumps(["fabric"])})
        versions = json.loads(get(f"https://api.modrinth.com/v2/project/{entry['modrinth']}/version?{q}"))
        if not versions: sys.exit(f"Modrinth: нет версии {entry['modrinth']} для {mc}")
        f = next((x for x in versions[0]["files"] if x.get("primary")), versions[0]["files"][0])
        url, data = f["url"], get(f["url"])
    elif "release" in entry:
        name = entry["release"]
        path = os.path.join(local_dir, name)
        if not os.path.exists(path): sys.exit(f"В релизе game нет файла {name} - сначала соберите rpcore")
        data = open(path, "rb").read()
        url = f"https://github.com/{REPO}/releases/download/game/{urllib.parse.quote(name)}"
    else:
        url = entry["url"]; data = get(url)
    return {"path": entry["path"], "url": url, "sha256": hashlib.sha256(data).hexdigest(), "size": len(data)}

def main():
    src, out, local_dir = sys.argv[1], sys.argv[2], sys.argv[3]
    m = json.load(open(src, encoding="utf-8"))
    mc = m.get("minecraft") or "1.21.1"
    if not m.get("fabric_loader"):
        loaders = json.loads(get(f"https://meta.fabricmc.net/v2/versions/loader/{mc}"))
        m["fabric_loader"] = next(l["loader"]["version"] for l in loaders if l["loader"].get("stable"))
    m["mods"] = [fill(e, mc, local_dir) for e in m.get("mods", [])]
    m["files"] = [fill(e, mc, local_dir) for e in m.get("files", [])]
    pack = os.path.join(local_dir, "pack.json")
    if os.path.exists(pack): m["pack"] = json.load(open(pack))
    json.dump(m, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    for x in m["mods"]: print(f"  {x['path']}: {x['size']} байт, sha256 {x['sha256'][:12]}…")

main()
