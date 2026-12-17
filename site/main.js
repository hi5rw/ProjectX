import * as THREE from 'three';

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
{ const bar = $('#progress'); let tick = false;
  addEventListener('scroll', () => { if (tick) return; tick = true; requestAnimationFrame(() => { tick = false;
    bar.style.transform = 'scaleX(' + (scrollY / (document.documentElement.scrollHeight - innerHeight)) + ')'; }); }, { passive: true }); }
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
  { tag: 'МВД · ПОЛИЦИЯ', name: 'МВД по РМ', icon: 'shield', c: '#2a2ae0', text: 'Патруль, ДПС, участковые, дежурная часть. Задержания, наручники, конвой, служебные машины с синими номерами.', ranks: 'от рядового до генерала полиции' },
  { tag: 'ВЛАСТЬ', name: 'Правительство РМ', icon: 'gov', c: '#ff6a00', text: 'Глава Республики, Председатель Правительства, министры и их аппарат. Дом Правительства на Советской площади.', ranks: 'специалист → Глава Республики' },
  { tag: 'СПЕЦСЛУЖБА', name: 'УФСБ', icon: 'eye', c: '#8b5cff', text: 'Оперативная работа, контрразведка, борьба с коррупцией. Своё управление в центре города.', ranks: '12 званий: прапорщик → генерал-полковник' },
  { tag: 'СЛЕДСТВИЕ', name: 'Следственный комитет', icon: 'doc', c: '#2f7bff', text: 'Расследование тяжких преступлений, криминалистика, допросы. Дела передаются в прокуратуру.', ranks: '9 званий юстиции' },
  { tag: 'НАДЗОР', name: 'Прокуратура РМ', icon: 'gavel', c: '#19b86b', text: 'Надзор за законностью, проверки силовых структур, приём граждан и жалоб.', ranks: '9 классных чинов' },
  { tag: 'МЕДИЦИНА', name: 'Республиканская больница', icon: 'medic', c: '#ff2d55', text: 'Приёмное отделение, палаты, операционные. Врачи, медсёстры, главврач — своя форма для каждого.', ranks: 'санитар → главный врач' },
];
const FEATURES = [
  { icon: 'city', h: 'Целый город', p: 'Саранск ~1 км²: проспекты, Инсар и Саранка с мостами, вокзал, стадион, спальные районы, частный сектор.' },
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
  if (!canvas.getContext('webgl2', { antialias:true, alpha:true })) return;
  const r = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 1.5, alpha: true, powerPreference: 'high-performance' });
  let dpr = Math.min(devicePixelRatio, 1.5); r.setPixelRatio(dpr);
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
  // один вызов отрисовки на все дома и один на все огни (раньше ~250 отдельных мешей)
  const unit = new THREE.BoxGeometry(1, 1, 1), N = 160;
  const houses = new THREE.InstancedMesh(unit, bmat, N), lights = new THREE.InstancedMesh(unit, new THREE.MeshBasicMaterial(), N);
  const tm = new THREE.Matrix4(), lc = new THREE.Color(); let nl = 0;
  for (let k = 0; k < N; k++) {
    const w = 1 + rnd() * 2.4, h = 2 + Math.pow(rnd(), 2) * 22, d = 1 + rnd() * 2.4;
    const x = (rnd() - .5) * 90, z = (rnd() - .5) * 30;
    houses.setMatrixAt(k, tm.makeScale(w, h, d).setPosition(x, -14 + h / 2, z));
    if (rnd() > .55) { // огни окон
      lights.setMatrixAt(nl, tm.makeScale(w * 1.01, .12, d * 1.01).setPosition(x, -14 + h * (.3 + rnd() * .6), z));
      lights.setColorAt(nl++, lc.set(rnd() > .7 ? 0xc8ff2e : 0x7ce8ff));
    }
  }
  lights.count = nl; city.add(houses, lights);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 80), new THREE.MeshStandardMaterial({ color: 0x050b1a }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -14; city.add(ground);
  scene.add(city);

  // огромный светящийся логотип-X из блоков за стеной
  const xg = new THREE.Group(); xg.position.set(0, 1, -10);
  const xm = new THREE.MeshStandardMaterial({ color: 0x7ce8ff, emissive: 0x7ce8ff, emissiveIntensity: 1.2 });
  const xi = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), xm, 26); let xn = 0;
  for (let t = -6; t <= 6; t++) for (const s of [1, -1]) xi.setMatrixAt(xn++, new THREE.Matrix4().makeTranslation(t * 1.05, s * t * 1.05, 0));
  xg.add(xi);
  scene.add(xg);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let mx = 0, my = 0;
  addEventListener('pointermove', ev => { mx = ev.clientX / innerWidth - .5; my = ev.clientY / innerHeight - .5; });
  let heroH = 1; const heroEl = $('#top'), heroText = $('.hero-content'); let lastOp = -1;
  const resize = () => { const w = innerWidth, h = innerHeight; heroH = heroEl.offsetHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  addEventListener('resize', resize, { passive: true }); resize();
  let slow = 0, prev = performance.now();
  const t0 = performance.now();
  const ease = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.pow(1 - k, 3);
  let heroVisible = true;
  new IntersectionObserver(([entry]) => { heroVisible = entry.isIntersecting; }).observe(canvas);
  function frame(now) {
    requestAnimationFrame(frame);
    if (!heroVisible || document.hidden) return;
    // слабый компьютер: если кадры дольше 25 мс, снижаем чёткость канваса
    const dt = now - prev; prev = now;
    if (dt > 25 && dt < 200) { if (++slow > 40 && dpr > .75) { dpr = Math.max(.75, dpr - .25); r.setPixelRatio(dpr); resize(); slow = 0; } } else slow = Math.max(0, slow - 1);
    const t = (now - t0) / 1000;
    const prog = Math.min(1, Math.max(0, scrollY / (heroH - innerHeight)));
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
    const op = Math.round((1 - Math.min(1, prog * 1.6)) * 100) / 100;
    if (op !== lastOp) { heroText.style.opacity = op; lastOp = op; }
  }
  requestAnimationFrame(frame);
})();
