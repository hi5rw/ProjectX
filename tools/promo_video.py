#!/usr/bin/env python3
"""
Промо-ролик «Зимнее обновление» (1920x1080, 30 fps, ~34 с) из настоящих текстур мода rpcore.
Запуск: python3 tools/promo_video.py <путь к project-x1> <out.mp4>
Нужны Pillow и ffmpeg.
"""
import math, os, random, subprocess, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

MOD = sys.argv[1] if len(sys.argv) > 1 else "../project-x1"
OUT = sys.argv[2] if len(sys.argv) > 2 else "promo.mp4"
T = os.path.join(MOD, "src", "main", "resources", "assets", "rpcore", "textures")
W, H, FPS = 1920, 1080, 30
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
F = lambda s, b=True: ImageFont.truetype(FB if b else FR, s)
CYAN = (124, 232, 255); BLUE = (46, 91, 255); WHITE = (241, 245, 251); MUTED = (138, 150, 173)

rnd = random.Random(3)
FLAKES = [[rnd.uniform(0, W), rnd.uniform(0, H), rnd.uniform(1.2, 4.5), rnd.uniform(0, 6.28)] for _ in range(260)]

def bg(t):
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im)
    for y in range(0, H, 4):
        k = y / H
        d.rectangle((0, y, W, y + 4), fill=(int(4 + 8 * k), int(8 + 16 * k), int(20 + 30 * k)))
    g = Image.new("L", (W, H), 0); gd = ImageDraw.Draw(g)
    gx = W * .5 + math.sin(t * .3) * 300
    gd.ellipse((gx - 700, -500, gx + 700, 600), fill=70)
    g = g.filter(ImageFilter.GaussianBlur(160))
    im.paste(Image.new("RGB", (W, H), BLUE), (0, 0), g)
    return im

def snow(im, t):
    d = ImageDraw.Draw(im, "RGBA")
    for f in FLAKES:
        x = (f[0] + math.sin(t * .8 + f[3]) * 30) % W
        y = (f[1] + t * f[2] * 40) % H
        r = f[2]
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255, int(110 + 30 * r)))

def ease(x): x = max(0, min(1, x)); return x * x * (3 - 2 * x)

def text(im, s, y, size, fill=WHITE, a=1.0, bold=True, x=None):
    if a <= 0: return
    d = ImageDraw.Draw(im, "RGBA"); f = F(size, bold)
    bb = d.textbbox((0, 0), s, font=f)
    xx = (W - (bb[2] - bb[0])) / 2 if x is None else x
    d.text((xx, y), s, font=f, fill=fill + (int(255 * a),))

import functools
@functools.lru_cache(None)
def _figure(gid, h=620):
    """плоская фигура спереди из развёртки garment (туловище, руки, ноги) + голова-силуэт"""
    g = Image.open(os.path.join(T, "uniform", f"garment_{gid}.png")).convert("RGBA")
    k = g.width // 64
    crop = lambda x, y, w, hh: g.crop((x * k, y * k, (x + w) * k, (y + hh) * k))
    body = crop(20, 20, 8, 12); ra = crop(44, 20, 4, 12); la = crop(36, 52, 4, 12)
    rl = crop(4, 20, 4, 12); ll = crop(20, 52, 4, 12)
    u = h / 32                                                  # 32 «пикселя» высоты фигуры
    fig = Image.new("RGBA", (int(16 * u), int(32 * u)), (0, 0, 0, 0))
    sz = lambda im, w, hh: im.resize((int(w * u), int(hh * u)), Image.LANCZOS)
    head = Image.new("RGBA", (int(8 * u), int(8 * u)), (214, 170, 140, 255))
    hd = ImageDraw.Draw(head); e = u
    hd.rectangle((0, 0, 8 * u, 2 * u), fill=(60, 42, 30, 255))
    hd.rectangle((1.5 * e, 4 * e, 2.5 * e, 5 * e), fill=(40, 40, 50, 255)); hd.rectangle((5.5 * e, 4 * e, 6.5 * e, 5 * e), fill=(40, 40, 50, 255))
    fig.paste(head, (int(4 * u), 0))
    fig.alpha_composite(sz(body, 8, 12), (int(4 * u), int(8 * u)))
    fig.alpha_composite(sz(ra, 4, 12), (0, int(8 * u))); fig.alpha_composite(sz(la, 4, 12), (int(12 * u), int(8 * u)))
    fig.alpha_composite(sz(rl, 4, 12), (int(4 * u), int(20 * u))); fig.alpha_composite(sz(ll, 4, 12), (int(8 * u), int(20 * u)))
    return fig

def figure(gid, h=620): return _figure(gid, h).copy()

@functools.lru_cache(None)
def _png(path, h):
    im = Image.open(path).convert("RGBA"); w = int(im.width * h / im.height)
    return im.resize((w, h), Image.LANCZOS if im.width > 64 else Image.NEAREST)
def png(path, h): return _png(path, h).copy()

# ---------------- сцены ----------------
SCENES = []
def scene(dur):
    def deco(fn): SCENES.append((dur, fn)); return fn
    return deco

@scene(4.5)
def intro(im, t, T_):
    a = ease(t / 1.2) * ease((T_ - t) / .6)
    text(im, "PROJECT X", 330, 190, WHITE, a)
    text(im, "❄  ЗИМНЕЕ ОБНОВЛЕНИЕ  ❄", 560, 64, CYAN, ease((t - .6) / 1) * ease((T_ - t) / .6))
    text(im, "Реалистичный RolePlay · Саранск · Minecraft 1.21.1", 680, 36, MUTED, ease((t - 1.2) / 1) * ease((T_ - t) / .6), bold=False)

FIGS = [("fsb_daily", "ФСБ · повседневная"), ("fsb_parade", "ФСБ · парадная"), ("sk_daily", "СК · китель"),
        ("prok_daily", "Прокуратура · пиджак"), ("prok_parade", "Прокуратура · парадная")]
@scene(7)
def uniforms(im, t, T_):
    a = ease(t / .6) * ease((T_ - t) / .6)
    text(im, "Форма по официальным приказам", 70, 66, WHITE, a)
    text(im, "ФСБ № 413 · СК № 88 · Генпрокуратура № 372 · ткань в HD", 160, 32, CYAN, a, bold=False)
    for i, (gid, name) in enumerate(FIGS):
        k = ease((t - .3 - i * .35) / .7) * ease((T_ - t) / .6)
        if k <= 0: continue
        fig = figure(gid, 600)
        x = 120 + i * 350; y = 300 + int((1 - k) * 80)
        fig.putalpha(fig.getchannel("A").point(lambda v: int(v * k)))
        im.paste(fig, (x + 175 - fig.width // 2, y), fig)
        text(im, name, 940, 22, WHITE, k, x=x + 175 - ImageDraw.Draw(im).textlength(name, font=F(22)) / 2)

POG = [("fsb", "kapitan"), ("fsb", "polkovnik"), ("fsb_dress", "mayor"), ("sk", "st_leytenant_yu"), ("sk", "polkovnik_yu"),
       ("prok", "yurist_1"), ("prok", "st_sovetnik"), ("prok_dress", "gos_sovetnik_2")]
@scene(6)
def pogony(im, t, T_):
    a = ease(t / .6) * ease((T_ - t) / .6)
    text(im, "Погоны: звёзды по таблицам приказов", 80, 64, WHITE, a)
    for i, (v, r) in enumerate(POG):
        k = ease((t - .2 - i * .18) / .5) * a
        if k <= 0: continue
        p = png(os.path.join(T, "pogony", v, r + ".png"), 560)
        p.putalpha(p.getchannel("A").point(lambda q: int(q * k)))
        im.paste(p, (130 + i * 215, 280 + int((1 - k) * 60)), p)

@scene(6)
def heraldry(im, t, T_):
    a = ease(t / .6) * ease((T_ - t) / .6)
    text(im, "Геральдика и документы", 70, 64, WHITE, a)
    for i, n in enumerate(["fsb", "fsb_field", "prok_flag", "prok_em"]):
        k = ease((t - .2 - i * .2) / .5) * a
        p = png(os.path.join(T, "patch", n + ".png"), 330); p.putalpha(p.getchannel("A").point(lambda q: int(q * k)))
        im.paste(p, (150 + i * 430, 190), p)
    for i, n in enumerate(["id_fsb_open", "id_sk_open", "id_prok_open"]):
        k = ease((t - 1.4 - i * .3) / .6) * a
        if k <= 0: continue
        p = Image.open(os.path.join(T, "gui", n + ".png")).convert("RGBA").resize((560, 298), Image.LANCZOS)
        p.putalpha(p.getchannel("A").point(lambda q: int(q * k)))
        im.paste(p, (60 + i * 610, 600), p)

FEATS = ["❄  Настоящий снегопад и сугробы по всему городу", "🎄  Новогодняя ёлка с гирляндами",
         "🏛  Госздания: пилястры, сандрики, карнизы", "🏢  Панельки: лоджии, кондиционеры, водостоки",
         "🚔  Машины с 3D-кузовом и звуком двигателя", "🛒  Планшет и машины - в магазинах и автосалоне"]
@scene(6.5)
def features(im, t, T_):
    a = ease(t / .6) * ease((T_ - t) / .6)
    text(im, "Что нового", 90, 72, WHITE, a)
    for i, s in enumerate(FEATS):
        k = ease((t - .3 - i * .4) / .5) * a
        text(im, s.replace("🎄", "✦").replace("🏛", "■").replace("🏢", "■").replace("🚔", "■").replace("🛒", "■"),
             250 + i * 115, 46, WHITE if i % 2 == 0 else CYAN, k, x=260 + (1 - k) * 80)

@scene(4.5)
def outro(im, t, T_):
    a = ease(t / .8)
    text(im, "PROJECT X", 360, 170, WHITE, a)
    text(im, "Скачай лаунчер и заходи на сервер", 590, 52, CYAN, ease((t - .5) / .8))
    text(im, "hi5rw.github.io/ProjectX", 680, 40, MUTED, ease((t - 1) / .8), bold=False)

def main():
    total = sum(d for d, _ in SCENES); n = int(total * FPS)
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                          "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT],
                         stdin=subprocess.PIPE)
    BG = [bg(i / 10) for i in range(0, 60)]                     # фон кэшируется (6 с цикл)
    i = 0
    for dur, fn in SCENES:
        for f in range(int(dur * FPS)):
            t = f / FPS; gt = i / FPS
            im = BG[int(gt * 10) % len(BG)].copy()
            fn(im, t, dur); snow(im, gt)
            p.stdin.write(im.tobytes()); i += 1
    p.stdin.close(); p.wait()
    print(OUT, total, "с")

if __name__ == "__main__":
    main()
