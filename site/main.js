import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

// ====== настройки сайта ======
const SERVER = '185.9.145.109:34055';
const LAUNCHER = 'https://github.com/hi5rw/projectx/releases/download/launcher/ProjectX-Setup.exe';
const DISCORD = '';   // ссылка-приглашение Discord, когда появится

const $ = s => document.querySelector(s);
const toast = t => { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(el._h); el._h = setTimeout(() => el.classList.remove('show'), 2200); };
document.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => navigator.clipboard.writeText(SERVER).then(() => toast('Адрес сервера скопирован')));
$('#ip-hero').textContent = $('#ip-link').textContent = SERVER;
['#dl-hero', '#dl-step'].forEach(id => $(id).href = LAUNCHER);
if (DISCORD) $('#link-discord').href = DISCORD; else $('#link-discord').onclick = e => { e.preventDefault(); toast('Discord скоро'); };

// прогресс прокрутки, появление блоков, счётчики
addEventListener('scroll', () => { $('#progress').style.width = (scrollY / (document.body.scrollHeight - innerHeight) * 100) + '%'; }, { passive: true });
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add('in'); io.unobserve(e.target);
  e.target.querySelectorAll?.('[data-count]').forEach(countUp);
  if (e.target.dataset?.count) countUp(e.target);
}), { threshold: .15 });
function countUp(el) {
  const to = +el.dataset.count, t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / 1400), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// ====== иконки и контент ======
const ICONS = {
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  gov: '<path d="M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M2 10l10-6 10 6z"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  doc: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6"/>',
  gavel: '<path d="M13 4l7 7M9 8l7 7M11 6l-7.5 7.5 3 3L14 9M3 21h9"/>',
  medic: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 7.5v9M7.5 12h9"/>',
  city: '<path d="M3 21h18M5 21V8l5-3v16M10 21V3l9 4v14M14 9h2M14 13h2M14 17h2"/>',
  wallet: '<path d="M3 7h15a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 7l12-4v4"/><circle cx="16.5" cy="14" r="1.3"/>',
  car: '<path d="M5 17H3v-5l2.2-5h13.6L21 12v5h-2M3 12h18M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  tablet: '<rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M11 18h2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  shirt: '<path d="M8 3l4 2 4-2 5 4-3 3-2-1v12H8V9L6 10 3 7z"/>',
  cuff: '<circle cx="7" cy="15" r="4"/><circle cx="17" cy="15" r="4"/><path d="M7 11V8a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v3"/>',
  build: '<path d="M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6"/>',
};
const svg = n => `<svg viewBox="0 0 24 24">${ICONS[n]}</svg>`;

const FACTIONS = [
  { tag: 'МВД · ПОЛИЦИЯ', name: 'МВД по РМ', icon: 'shield', c: '#2e5bff', text: 'Патруль, ДПС, участковые, дежурная часть. Задержания, наручники, конвой, служебные машины с синими номерами.', ranks: 'от рядового до генерала полиции' },
  { tag: 'ВЛАСТЬ', name: 'Правительство РМ', icon: 'gov', c: '#7ce8ff', text: 'Глава Республики, Председатель Правительства, министры и их аппарат. Дом Правительства на Советской площади.', ranks: 'специалист → Глава Республики' },
  { tag: 'СПЕЦСЛУЖБА', name: 'УФСБ', icon: 'eye', c: '#a78bfa', text: 'Оперативная работа, контрразведка, борьба с коррупцией. Своё управление в центре города.', ranks: '12 званий: прапорщик → генерал-полковник' },
  { tag: 'СЛЕДСТВИЕ', name: 'Следственный комитет', icon: 'doc', c: '#38bdf8', text: 'Расследование тяжких преступлений, криминалистика, допросы. Дела передаются в прокуратуру.', ranks: '9 званий юстиции' },
  { tag: 'НАДЗОР', name: 'Прокуратура РМ', icon: 'gavel', c: '#c8ff2e', text: 'Надзор за законностью, проверки силовых структур, приём граждан и жалоб.', ranks: '9 классных чинов' },
  { tag: 'МЕДИЦИНА', name: 'Республиканская больница', icon: 'medic', c: '#ff6b8a', text: 'Приёмное отделение, палаты, операционные. Врачи, медсёстры, главврач — своя форма для каждого.', ranks: 'санитар → главный врач' },
];
const FEATURES = [
  { icon: 'city', h: 'Целый город', p: 'Саранск ~1 км²: проспекты, река Инсар с мостами, вокзал, стадион, спальные районы, частный сектор.' },
  { icon: 'build', h: 'Готовые интерьеры', p: 'Кабинеты, дежурки, палаты, залы заседаний — с мебелью и табличками на дверях.' },
  { icon: 'wallet', h: 'Экономика', p: 'Банковский счёт, зарплата по званию каждые 20 минут, переводы другим игрокам.' },
  { icon: 'car', h: 'Машины', p: '7 моделей — от городских до премиальных. Русские номера 13 региона, замки, служебные авто.' },
  { icon: 'tablet', h: 'Планшет', p: 'Приложения «Фракция», «Банк», «Матрица прав»: управляй составом прямо в игре.' },
  { icon: 'shirt', h: 'Форма и погоны', p: 'Своя форма для каждой структуры, погоны по званию, медицинские халаты.' },
  { icon: 'cuff', h: 'Взаимодействие', p: 'Меню на G: удостоверение, наручники, конвой, посадка в машину, приглашение во фракцию.' },
  { icon: 'user', h: 'Свой персонаж', p: 'Имя и фамилия по-русски, пароль на аккаунт. Тебя знают по имени, а не по нику.' },
];
$('#factions-list').innerHTML = FACTIONS.map(f => `<div class="faction glass reveal" style="--c:${f.c}">${svg(f.icon)}<div class="tag mono">${f.tag}</div><h3>${f.name}</h3><p>${f.text}</p><div class="ranks mono">${f.ranks}</div></div>`).join('');
$('#features-list').innerHTML = FEATURES.map(f => `<div class="feature glass reveal">${svg(f.icon)}<h4>${f.h}</h4><p>${f.p}</p></div>`).join('');
document.querySelectorAll('.faction').forEach(el => el.addEventListener('mousemove', e => {
  const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  el.style.setProperty('--mx', x * 100 + '%'); el.style.setProperty('--my', y * 100 + '%');
  el.style.transform = `perspective(800px) rotateY(${(x - .5) * 8}deg) rotateX(${(.5 - y) * 8}deg)`;
}));
document.querySelectorAll('.faction').forEach(el => el.addEventListener('mouseleave', () => el.style.transform = ''));
document.querySelectorAll('.reveal, .stats').forEach(el => io.observe(el));

const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(1337);

// ====== ГЕРОЙ: стена из блоков ======
(() => {
  const canvas = $('#hero3d');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x040814, 30, 90);
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  cam.position.set(0, 0, 38);

  scene.add(new THREE.AmbientLight(0x6080ff, 0.5));
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(-10, 14, 20); scene.add(key);
  const rim = new THREE.PointLight(0x7ce8ff, 220, 60); rim.position.set(14, 4, -6); scene.add(rim);
  const glow = new THREE.PointLight(0xc8ff2e, 90, 40); glow.position.set(-8, -6, -4); scene.add(glow);

  // стена: COLS×ROWS блоков; за ней - светящийся город
  const COLS = 34, ROWS = 18, S = 1.6;
  const geo = new THREE.BoxGeometry(S * .94, S * .94, S * .94);
  const mat = new THREE.MeshStandardMaterial({ roughness: .35, metalness: .55 });
  const wall = new THREE.InstancedMesh(geo, mat, COLS * ROWS);
  const blocks = [];
  const col = new THREE.Color();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const i = y * COLS + x;
    const home = new THREE.Vector3((x - COLS / 2 + .5) * S, (y - ROWS / 2 + .5) * S, (rnd() - .5) * .5);
    const side = x < COLS / 2 ? -1 : 1;
    blocks.push({ home, side, delay: (Math.abs(x - COLS / 2) / (COLS / 2)) * .35 + rnd() * .25, spin: new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).multiplyScalar(6), fly: new THREE.Vector3(side * (8 + rnd() * 18), (rnd() - .5) * 14, 6 + rnd() * 22), intro: rnd() });
    const accent = rnd();
    col.set(accent > .965 ? 0x7ce8ff : accent > .94 ? 0x2e5bff : accent > .93 ? 0xc8ff2e : 0x0d1a33).offsetHSL(0, 0, (rnd() - .5) * .04);
    wall.setColorAt(i, col);
  }
  scene.add(wall);

  // город позади стены
  const city = new THREE.Group(); city.position.z = -18;
  const bmat = new THREE.MeshStandardMaterial({ color: 0x0b1630, roughness: .6, metalness: .3, emissive: 0x0a1a40, emissiveIntensity: .4 });
  for (let k = 0; k < 160; k++) {
    const w = 1 + rnd() * 2.4, h = 2 + Math.pow(rnd(), 2) * 22, d = 1 + rnd() * 2.4;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bmat);
    m.position.set((rnd() - .5) * 90, -14 + h / 2, (rnd() - .5) * 30);
    city.add(m);
    if (rnd() > .55) { // огни окон
      const l = new THREE.Mesh(new THREE.BoxGeometry(w * 1.01, .12, d * 1.01), new THREE.MeshBasicMaterial({ color: rnd() > .7 ? 0xc8ff2e : 0x7ce8ff }));
      l.position.set(m.position.x, -14 + h * (.3 + rnd() * .6), m.position.z); city.add(l);
    }
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 80), new THREE.MeshStandardMaterial({ color: 0x050b1a }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -14; city.add(ground);
  scene.add(city);

  // огромный светящийся логотип-X из блоков за стеной
  const xg = new THREE.Group(); xg.position.set(0, 1, -10);
  const xm = new THREE.MeshStandardMaterial({ color: 0x7ce8ff, emissive: 0x7ce8ff, emissiveIntensity: 1.2 });
  for (let t = -6; t <= 6; t++) for (const s of [1, -1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), xm); c.position.set(t * 1.05, s * t * 1.05, 0); xg.add(c); }
  scene.add(xg);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let mx = 0, my = 0;
  addEventListener('mousemove', ev => { mx = ev.clientX / innerWidth - .5; my = ev.clientY / innerHeight - .5; });
  const resize = () => { const w = innerWidth, h = innerHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  const t0 = performance.now();
  const ease = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.pow(1 - k, 3);
  function frame(now) {
    const t = (now - t0) / 1000;
    const hero = $('#top'), prog = Math.min(1, Math.max(0, scrollY / (hero.offsetHeight - innerHeight)));
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const intro = ease((t - b.intro * .9) / 1.1);           // сборка стены при загрузке
      const open = ease((prog - b.delay * .6) / .55);          // при прокрутке стена расходится, как створки
      p.copy(b.home);
      p.z += (1 - intro) * 40;
      p.x += b.side * open * (6 + Math.abs(b.home.x) * .8) + b.fly.x * open * .4;
      p.y += b.fly.y * open * .5 + Math.sin(t * .8 + i) * .04;
      p.z += b.fly.z * open;
      e.set(b.spin.x * open + (1 - intro) * 3, b.spin.y * open + (1 - intro) * 2, b.spin.z * open);
      q.setFromEuler(e);
      m4.compose(p, q, one); wall.setMatrixAt(i, m4);
    }
    wall.instanceMatrix.needsUpdate = true;
    xg.rotation.y = t * .4; xg.rotation.z = Math.sin(t * .5) * .1;
    xg.scale.setScalar(.8 + prog * .6);
    city.position.y = -prog * 2;
    cam.position.x += (mx * 6 - cam.position.x) * .05;
    cam.position.y += (-my * 4 - cam.position.y) * .05;
    cam.position.z = 38 - prog * 14;
    cam.lookAt(0, 0, -6);
    rim.intensity = 220 + Math.sin(t * 2) * 40;
    r.render(scene, cam);
    $('.hero-content').style.opacity = String(1 - Math.min(1, prog * 1.6));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

// ====== 3D КАРТА САРАНСКА (по плану города из мода) ======
(() => {
  const canvas = $('#map3d'), wrap = canvas.parentElement, tip = $('#map-tip');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.setClearColor(0x050b1a);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x050b1a, 160, 320);
  const cam = new THREE.PerspectiveCamera(40, 1, 1, 1000);
  cam.position.set(90, 110, 130);
  const ctl = new OrbitControls(cam, canvas);
  ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * .45; ctl.minDistance = 40; ctl.maxDistance = 260;
  ctl.autoRotate = true; ctl.autoRotateSpeed = .5;
  canvas.addEventListener('pointerdown', () => ctl.autoRotate = false);
  scene.add(new THREE.HemisphereLight(0x9fb8ff, 0x0a1020, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(60, 120, 40); scene.add(sun);

  // 1 единица = 8 блоков; квартал 128 блоков = 16 единиц
  const G = 16;
  const COLORS = { gov: 0x7ce8ff, sil: 0x2e5bff, med: 0xff6b8a, res: 0x9aa7c2, park: 0xc8ff2e, ind: 0xe0a458, priv: 0xb7a58c };
  const ground = new THREE.Mesh(new THREE.BoxGeometry(G * 8 + 24, 1, G * 8 + 24), new THREE.MeshStandardMaterial({ color: 0x0c1428 }));
  ground.position.y = -.5; scene.add(ground);
  // дороги
  const roadM = new THREE.MeshStandardMaterial({ color: 0x1a2236 });
  for (let k = -4; k <= 4; k++) {
    const w = k === 0 ? 2 : Math.abs(k) === 4 ? 1.5 : 1.2;
    const a = new THREE.Mesh(new THREE.BoxGeometry(w, .12, G * 8 + 2), roadM); a.position.set(k * G, .06, 0); scene.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(G * 8 + 2, .12, w), roadM); b.position.set(0, .06, k * G); scene.add(b);
  }
  // разметка проспектов
  const lineM = new THREE.MeshBasicMaterial({ color: 0x7ce8ff });
  for (const [x, z, w, d] of [[0, 0, .15, G * 8], [0, 0, G * 8, .15]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(w, .14, d), lineM); scene.add(l); }
  // река Инсар (x≈200 блоков ≈ 25 единиц)
  const rvM = new THREE.MeshStandardMaterial({ color: 0x1d6fff, emissive: 0x0a3aa0, emissiveIntensity: .6, roughness: .2 });
  for (let z = -66; z < 66; z += 2) { const x = 25 + .75 * Math.sin(z * 8 / 70); const s = new THREE.Mesh(new THREE.BoxGeometry(2.6, .16, 2.2), rvM); s.position.set(x, .08, z + 1); scene.add(s); }
  // железная дорога (z≈469 блоков ≈ 58.6)
  const rail = new THREE.Mesh(new THREE.BoxGeometry(G * 8 + 20, .2, .6), new THREE.MeshStandardMaterial({ color: 0x6b5a4a })); rail.position.set(0, .1, 58.6); scene.add(rail);

  // кварталы: [тип, название, описание]
  const named = {
    '-1,-1': ['gov', 'Дом Правительства', 'Советская площадь, флаги, зал заседаний'],
    '0,-1': ['gov', 'Министерства и ГУ МВД', 'Министерства РМ, ГУ МВД, гостиница'],
    '-1,0': ['sil', 'ФСБ · СК · Прокуратура', 'Управление ФСБ, Следственный комитет, прокуратура'],
    '0,0': ['gov', 'Центр', 'Храм, сквер, бизнес-центр'],
    '0,1': ['sil', 'Управление МВД', 'Башня УМВД, бизнес-центр, кафе'],
    '-1,1': ['gov', 'Деловой квартал', 'Высотные бизнес-центры'],
    '0,-3': ['park', 'Стадион', 'Арена на 10 000 мест'],
    '0,-2': ['park', 'Центральный парк', 'Аллеи, фонтан, скамейки'],
    '2,-1': ['med', 'Республиканская больница', 'Приёмное, палаты, операционные'],
    '3,-1': ['sil', 'ГИБДД', 'МРЭО, АЗС, участковый пункт'],
    '-3,0': ['ind', 'Отдел полиции · Автосалон', 'РУВД, автосалон, АЗС, склады'],
    '-2,-1': ['res', 'ТЦ и многоэтажки', 'Торговый центр, 12-этажки'],
    '-2,-2': ['res', 'Школа', 'Школа и жилые дома'], '2,1': ['res', 'Школа', 'Школа и жилые дома'],
    '0,3': ['gov', 'Вокзал', 'Железнодорожный вокзал'],
  };
  const typeOf = (i, j) => {
    const k = i + ',' + j;
    if (named[k]) return named[k];
    if (i === 1) return ['res', 'Набережная Инсара', 'Дома и сквер у реки'];
    if (j === 3) return i % 2 ? ['res', 'Пристанционный район', 'Пятиэтажки, гаражи'] : ['ind', 'Склады у путей', 'Склады и гаражи'];
    if (['-4,1', '3,0', '-4,0', '-3,1', '-4,2'].includes(k)) return ['ind', 'Промзона', 'Завод, склады, гаражи'];
    if (i >= 2) return ['priv', 'Частный сектор', 'Дома с участками'];
    return ['res', 'Спальный район', 'Панельные дома и дворы'];
  };
  const pickables = [];
  const box = (x, z, w, d, h, color, emissive = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .2, emissive: color, emissiveIntensity: emissive }));
    m.position.set(x, h / 2, z); scene.add(m); return m;
  };
  const pins = [];
  for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) {
    const [type, name, desc] = typeOf(i, j);
    const cx = i * G + G / 2, cz = j * G + G / 2, c = COLORS[type], inner = G - 2.4;
    const base = box(cx, cz, inner, inner, .25, c, .15);
    base.material.transparent = true; base.material.opacity = .35;
    base.userData = { name, desc, type };
    pickables.push(base);
    const R = () => rnd();
    if (type === 'park') {
      if (name === 'Стадион') {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(5, 1.2, 8, 32), new THREE.MeshStandardMaterial({ color: 0xdfe6f5 }));
        ring.rotation.x = Math.PI / 2; ring.position.set(cx, 1.2, cz); ring.scale.set(1.2, 1, 1); scene.add(ring);
        box(cx, cz, 7, 4.5, .3, 0x3ddc97);
      } else for (let n = 0; n < 40; n++) { const t = box(cx + (R() - .5) * inner, cz + (R() - .5) * inner, .9, .9, .8 + R() * 1.2, 0x2f9e5b); t.rotation.y = R(); }
    } else if (type === 'priv') {
      for (let a = 0; a < 6; a++) for (const s of [-1, 1]) { box(cx - inner / 2 + 1.2 + a * 2.2, cz + s * (inner / 2 - 1.2), 1.6, 1.6, .9 + R() * .5, c); box(cx + s * (inner / 2 - 1.2), cz - inner / 2 + 3.4 + a * 1.6, 1.4, 1.3, .9, c); }
      for (let n = 0; n < 10; n++) box(cx + (R() - .5) * 6, cz + (R() - .5) * 6, .8, .8, 1, 0x2f9e5b);
    } else if (type === 'ind') {
      for (let n = 0; n < 4; n++) box(cx + (n % 2 - .5) * 6.5, cz + (n < 2 ? -3.3 : 3.3), 5 + R() * 1.2, 4.2, 1.6 + R() * 1.5, c);
      if (R() > .5) box(cx + 3, cz - 3, .7, .7, 7, 0x8a7a6a);
    } else if (type === 'res') {
      const h = (j < -1 ? 6 : 4) + R() * 2;
      box(cx, cz - inner / 2 + 1.2, inner - 1, 2, h, c); box(cx, cz + inner / 2 - 1.2, inner - 1, 2, h, c);
      box(cx - inner / 2 + 1.2, cz, 2, inner - 6, h * .9, c); box(cx + inner / 2 - 1.2, cz, 2, inner - 6, h * .9, c);
      for (let n = 0; n < 5; n++) box(cx + (R() - .5) * 6, cz + (R() - .5) * 6, .8, .8, 1, 0x2f9e5b);
    } else {
      // власть, силовые, медицина: крупные здания, светятся
      const emi = .35;
      if (name === 'Дом Правительства') { box(cx, cz - 3, 11, 5, 7, 0xeaf2ff, .2); box(cx, cz + 3.5, 10, 6, .2, 0x9aa7c2); const f = box(cx, cz + 3.5, .2, .2, 5, 0xffffff); }
      else if (name === 'Республиканская больница') { box(cx, cz, 11, 3, 6, 0xf5f7fb, .15); box(cx - 4.5, cz, 2.5, 9, 5, 0xf5f7fb, .15); box(cx + 4.5, cz, 2.5, 9, 5, 0xf5f7fb, .15); box(cx, cz, 2.6, .4, 2.6, 0xff4d6a, 1).position.y = 6.3; }
      else if (name === 'Вокзал') { box(cx, cz, 10, 4, 3.5, 0xeaf2ff, .2); box(cx, cz, 1.5, 1.5, 6, 0x7ce8ff, .5); }
      else for (let n = 0; n < 4; n++) box(cx + (n % 2 - .5) * 6.5, cz + (n < 2 ? -3.3 : 3.3), 4 + R() * 1.5, 4 + R(), 3 + R() * (type === 'gov' ? 12 : 7), c, emi * R());
    }
    if (['Дом Правительства', 'Стадион', 'Республиканская больница', 'Вокзал', 'ФСБ · СК · Прокуратура', 'Управление МВД'].includes(name)) {
      const el = document.createElement('div'); el.className = 'pin mono'; el.textContent = name; wrap.appendChild(el);
      pins.push({ el, pos: new THREE.Vector3(cx, 10, cz) });
    }
  }
  const pinCss = document.createElement('style');
  pinCss.textContent = `.pin{position:absolute;transform:translate(-50%,-100%);font-size:11px;padding:5px 9px;border-radius:8px;background:rgba(6,12,28,.82);border:1px solid rgba(124,232,255,.35);color:#7ce8ff;white-space:nowrap;pointer-events:none}.pin::after{content:"";position:absolute;left:50%;bottom:-7px;width:1px;height:7px;background:#7ce8ff}`;
  document.head.appendChild(pinCss);

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(-9, -9);
  let hovered = null;
  canvas.addEventListener('pointermove', ev => {
    const b = canvas.getBoundingClientRect();
    mouse.set((ev.clientX - b.left) / b.width * 2 - 1, -(ev.clientY - b.top) / b.height * 2 + 1);
    tip.style.left = (ev.clientX - b.left + 16) + 'px'; tip.style.top = (ev.clientY - b.top + 16) + 'px';
  });
  canvas.addEventListener('pointerleave', () => mouse.set(-9, -9));
  const resize = () => { const w = wrap.clientWidth, h = wrap.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(wrap); resize();
  const v = new THREE.Vector3();
  let visible = false;
  new IntersectionObserver(es => visible = es[0].isIntersecting).observe(wrap);
  (function loop() {
    requestAnimationFrame(loop);
    if (!visible) return;
    ctl.update();
    ray.setFromCamera(mouse, cam);
    const hit = ray.intersectObjects(pickables)[0]?.object || null;
    if (hit !== hovered) {
      if (hovered) hovered.material.opacity = .35;
      hovered = hit;
      if (hit) { hit.material.opacity = .9; tip.innerHTML = `<b>${hit.userData.name}</b>${hit.userData.desc}`; tip.style.opacity = 1; }
      else tip.style.opacity = 0;
    }
    for (const p of pins) {
      v.copy(p.pos).project(cam);
      p.el.style.left = ((v.x + 1) / 2 * wrap.clientWidth) + 'px';
      p.el.style.top = ((1 - v.y) / 2 * wrap.clientHeight) + 'px';
      p.el.style.display = v.z < 1 ? '' : 'none';
    }
    r.render(scene, cam);
  })();
})();
