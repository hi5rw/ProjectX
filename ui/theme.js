// Система тем. Тема = обычный объект (ниже DEFAULTS). Хранится в настройках лаунчера, можно скопировать и
// передать другу (кнопки «Скопировать / Вставить тему»). Сервер может прислать свою тему в manifest.json → "theme".
const PRESETS = {
  sticker: { name: 'Стикеры', bg0: '#000000', bg1: '#0b0b0d', accent: '#c7a6ff', accent2: '#8b5cff', accent3: '#c6ff1a', text: '#f6f6f8', muted: '#9a9aa6', fx: 'none', font: 'Space Grotesk' },
  winter: { name: 'Зимняя Мордовия', bg0: '#040814', bg1: '#0a162e', accent: '#7ce8ff', accent2: '#2e5bff', accent3: '#c8ff2e', text: '#f1f5fb', muted: '#8a96ad', fx: 'snow', font: 'Space Grotesk' },
  chrome: { name: 'Хром', bg0: '#060607', bg1: '#141518', accent: '#e9edf2', accent2: '#5b6270', accent3: '#d6ff3f', text: '#e9edf2', muted: '#8d939c', fx: 'dust', font: 'Manrope', logoA: '#ffffff', logoB: '#9aa3b2' },
  night: { name: 'Ночной Саранск', bg0: '#07040f', bg1: '#1a0b2e', accent: '#c084fc', accent2: '#7c3aed', accent3: '#f472b6', text: '#f5f0ff', muted: '#9d8fb5', fx: 'stars', font: 'Space Grotesk' },
  police: { name: 'МВД', bg0: '#030712', bg1: '#0b1a3a', accent: '#60a5fa', accent2: '#1d4ed8', accent3: '#f8fafc', text: '#eef4ff', muted: '#8899b8', fx: 'none', font: 'Manrope' },
  fire: { name: 'Огонь', bg0: '#0b0503', bg1: '#2a0d06', accent: '#ff8a3d', accent2: '#e11d48', accent3: '#ffd166', text: '#fff4ec', muted: '#b39182', fx: 'embers', font: 'Space Grotesk' },
  forest: { name: 'Тайга', bg0: '#030a06', bg1: '#0b2117', accent: '#5eead4', accent2: '#15803d', accent3: '#bef264', text: '#ecfdf5', muted: '#86a898', fx: 'snow', font: 'Manrope' },
};

const DEFAULTS = {
  preset: 'sticker',
  ...PRESETS.sticker,
  logoA: '#ffffff', logoB: '',          // цвет логотипа (пусто = акцент)
  radius: 16, blur: 18, panelAlpha: 55, glow: 80,
  grid: 64, gridAlpha: 3.5,
  fxAmount: 60, logo3d: true, logoDepth: 10, logoFloat: true,
  bgImage: '', bgDim: 55,
  titleFont: 'Unbounded',
};

const FONTS = ['Space Grotesk', 'Manrope', 'Unbounded', 'JetBrains Mono', 'Segoe UI'];
const FX = { none: 'Нет', snow: 'Снег', stars: 'Звёзды', dust: 'Пыль', embers: 'Искры' };

// поля редактора: [ключ, подпись, тип, параметры]
const FIELDS = [
  ['accent', 'Основной акцент', 'color'], ['accent2', 'Второй акцент', 'color'],
  ['accent3', 'Кнопка «Играть»', 'color'], ['bg0', 'Фон (верх)', 'color'],
  ['bg1', 'Фон (низ)', 'color'], ['text', 'Текст', 'color'],
  ['logoA', 'Логотип: цвет 1', 'color'], ['logoB', 'Логотип: цвет 2', 'color'],
  ['font', 'Шрифт', 'select', FONTS], ['titleFont', 'Шрифт заголовков', 'select', FONTS],
  ['fx', 'Эффекты', 'select', FX], ['fxAmount', 'Количество частиц', 'range', [0, 200, 5]],
  ['radius', 'Скругление', 'range', [0, 30, 1]], ['blur', 'Размытие панелей', 'range', [0, 40, 1]],
  ['panelAlpha', 'Плотность панелей', 'range', [10, 95, 1]], ['glow', 'Свечение', 'range', [0, 150, 5]],
  ['grid', 'Размер сетки', 'range', [24, 128, 4]], ['gridAlpha', 'Яркость сетки', 'range', [0, 15, 0.5]],
  ['logo3d', 'Объёмный логотип', 'check'], ['logoDepth', 'Глубина логотипа', 'range', [1, 24, 1]],
  ['logoFloat', 'Логотип парит', 'check'], ['bgDim', 'Затемнение картинки', 'range', [0, 95, 1]],
  ['bgImage', 'Картинка фона', 'image'],
];

function hexA(hex, a) {
  const n = parseInt((hex || '#000000').slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const Theme = {
  t: { ...DEFAULTS },
  onChange: null,

  load(saved, serverDefault) {
    this.t = { ...DEFAULTS, ...(serverDefault || {}), ...(saved || {}) };
    this.apply();
  },

  set(k, v) { this.t[k] = v; this.apply(); this.changed(); },
  preset(id) {
    const keep = { bgImage: this.t.bgImage };
    this.t = { ...DEFAULTS, ...PRESETS[id], preset: id, ...keep };
    this.apply(); this.changed();
  },
  changed() { clearTimeout(this._s); this._s = setTimeout(() => this.onChange && this.onChange(this.t), 300); },

  apply() {
    const t = this.t, r = document.documentElement.style;
    r.setProperty('--bg0', t.bg0); r.setProperty('--bg1', t.bg1);
    r.setProperty('--accent', t.accent); r.setProperty('--accent2', t.accent2); r.setProperty('--accent3', t.accent3);
    r.setProperty('--text', t.text); r.setProperty('--muted', t.muted || '#8a96ad');
    r.setProperty('--panel', hexA(t.bg1, t.panelAlpha / 100));
    r.setProperty('--stroke', hexA(t.accent, 0.16));
    r.setProperty('--radius', t.radius + 'px'); r.setProperty('--blur', t.blur + 'px');
    r.setProperty('--grid', t.grid + 'px'); r.setProperty('--grid-alpha', t.gridAlpha / 100);
    r.setProperty('--glow', t.glow / 100); r.setProperty('--bg-dim', t.bgDim / 100);
    r.setProperty('--font', `'${t.font}', sans-serif`); r.setProperty('--font-title', `'${t.titleFont}', sans-serif`);
    r.setProperty('--logo-a', t.logoA || '#ffffff'); r.setProperty('--logo-b', t.logoB || t.accent);
    const img = document.getElementById('bg-image');
    img.style.backgroundImage = t.bgImage ? `url("${t.bgImage}")` : '';
    img.classList.toggle('on', !!t.bgImage);
    Logo.build(t); FxCanvas.set(t.fx, t.fxAmount, t.accent);
    document.querySelectorAll('.preset').forEach(p => p.classList.toggle('active', p.dataset.id === t.preset));
  },

  renderPresets(el) {
    el.innerHTML = '';
    for (const [id, p] of Object.entries(PRESETS)) {
      const b = document.createElement('button');
      b.className = 'preset'; b.dataset.id = id;
      b.style.background = `radial-gradient(circle at 80% 0%, ${hexA(p.accent2, .55)}, transparent 70%), linear-gradient(160deg, ${p.bg0}, ${p.bg1})`;
      b.innerHTML = `<b style="color:${p.text}">${p.name}</b><span class="sw"><i style="background:${p.accent}"></i><i style="background:${p.accent2}"></i><i style="background:${p.accent3}"></i></span>`;
      b.onclick = () => { this.preset(id); this.renderEditor(document.getElementById('theme-editor')); };
      el.appendChild(b);
    }
    this.apply();
  },

  renderEditor(el) {
    el.innerHTML = '';
    for (const [k, label, type, opt] of FIELDS) {
      const row = document.createElement('div'); row.className = 'ed';
      row.innerHTML = `<span>${label}</span><span class="ctl"></span>`;
      const c = row.querySelector('.ctl');
      if (type === 'color') {
        const i = document.createElement('input'); i.type = 'color'; i.value = this.t[k] || this.t.accent;
        i.oninput = () => this.set(k, i.value); c.appendChild(i);
      } else if (type === 'range') {
        const i = document.createElement('input'); i.type = 'range'; [i.min, i.max, i.step] = opt; i.value = this.t[k];
        const v = document.createElement('span'); v.className = 'val mono'; v.textContent = this.t[k];
        i.oninput = () => { v.textContent = i.value; this.set(k, +i.value); }; c.append(i, v);
      } else if (type === 'select') {
        const s = document.createElement('select');
        const entries = Array.isArray(opt) ? opt.map(x => [x, x]) : Object.entries(opt);
        for (const [val, txt] of entries) { const o = document.createElement('option'); o.value = val; o.textContent = txt; s.appendChild(o); }
        s.value = this.t[k]; s.onchange = () => this.set(k, s.value); c.appendChild(s);
      } else if (type === 'check') {
        const l = document.createElement('label'); l.className = 'switch'; l.style.margin = 0;
        l.innerHTML = `<input type="checkbox" ${this.t[k] ? 'checked' : ''}><i></i>`;
        l.querySelector('input').onchange = e => this.set(k, e.target.checked); c.appendChild(l);
      } else if (type === 'image') {
        const pick = document.createElement('button'); pick.className = 'btn'; pick.textContent = 'Выбрать…';
        pick.onclick = async () => { try { const d = await window.invoke('pick_image'); if (d) this.set(k, d); } catch (e) { toast(e, true); } };
        const clr = document.createElement('button'); clr.className = 'btn'; clr.textContent = 'Убрать';
        clr.onclick = () => this.set(k, ''); c.append(pick, clr);
      }
      el.appendChild(row);
    }
  },
};

// ---------- 3D логотип ----------
const Logo = {
  build(t) {
    const el = document.getElementById('logo3d');
    if (!el) return;
    const depth = t.logo3d ? t.logoDepth : 0;
    const key = depth + '|' + t.logoA + '|' + t.logoB + '|' + t.accent;
    el.classList.toggle('spin', !!t.logoFloat);
    if (el.dataset.key === key) return;
    el.dataset.key = key; el.innerHTML = '';
    for (let i = depth; i >= 0; i--) {
      const l = document.createElement('div');
      l.className = 'layer logo-mask' + (i === 0 ? ' face' : '');
      l.style.transform = `translateZ(${-i * 1.6}px)`;
      if (i > 0) { const k = 0.35 + 0.4 * (1 - i / depth); l.style.background = `linear-gradient(135deg, ${hexA(t.accent2, 1)}, ${hexA(t.bg1, 1)})`; l.style.filter = `brightness(${k})`; }
      el.appendChild(l);
    }
  },
  track() {
    const el = document.getElementById('logo3d');
    window.addEventListener('mousemove', e => {
      if (!Theme.t.logo3d) { el.style.transform = ''; return; }
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      el.style.transform = `rotateY(${x * 34}deg) rotateX(${-y * 26}deg)`;
    });
  },
};

// ---------- частицы на фоне ----------
const FxCanvas = {
  kind: 'none', n: 0, parts: [], color: '#fff',
  init() {
    this.c = document.getElementById('fx'); this.g = this.c.getContext('2d');
    const rs = () => { this.c.width = innerWidth * devicePixelRatio; this.c.height = innerHeight * devicePixelRatio; };
    addEventListener('resize', rs); rs();
    const loop = () => { this.draw(); requestAnimationFrame(loop); }; loop();
  },
  set(kind, n, color) {
    if (kind === this.kind && n === this.n && color === this.color) return;
    this.kind = kind; this.n = n; this.color = color; this.parts = [];
    for (let i = 0; i < n; i++) this.parts.push(this.spawn(true));
  },
  spawn(any) {
    const W = this.c.width, H = this.c.height, d = devicePixelRatio;
    const p = { x: Math.random() * W, y: any ? Math.random() * H : -10, r: (Math.random() * 2 + .6) * d, s: Math.random() * .6 + .3, ph: Math.random() * 6.28 };
    if (this.kind === 'embers') { p.y = any ? Math.random() * H : H + 10; p.s = -(Math.random() * .8 + .4); }
    if (this.kind === 'stars') { p.y = Math.random() * H; p.s = 0; }
    return p;
  },
  draw() {
    const g = this.g, W = this.c.width, H = this.c.height, t = performance.now() / 1000;
    g.clearRect(0, 0, W, H);
    if (this.kind === 'none') return;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      let a = .7;
      if (this.kind === 'snow') { p.y += p.s * devicePixelRatio; p.x += Math.sin(t + p.ph) * .4; g.fillStyle = 'rgba(255,255,255,.75)'; }
      else if (this.kind === 'stars') { a = .25 + .75 * Math.abs(Math.sin(t * .8 + p.ph)); g.fillStyle = hexA(this.color, a); }
      else if (this.kind === 'dust') { p.y += p.s * .25; p.x += Math.cos(t * .3 + p.ph) * .25; g.fillStyle = 'rgba(230,235,242,.35)'; }
      else if (this.kind === 'embers') { p.y += p.s * devicePixelRatio; p.x += Math.sin(t * 2 + p.ph) * .6; g.fillStyle = hexA(this.color, .4 + .4 * Math.sin(t * 3 + p.ph)); }
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.283); g.fill();
      if (p.y > H + 12 || p.y < -14) this.parts[i] = this.spawn(false);
    }
  },
};
