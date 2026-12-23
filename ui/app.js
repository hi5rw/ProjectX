// Логика окна. Вызовы в Rust - window.invoke('команда', {...}); события - progress / game-started / game-exit.
const T = window.__TAURI__;
window.invoke = (cmd, args) => T.core.invoke(cmd, args);
const win = T.window.getCurrentWindow();
const $ = id => document.getElementById(id);

let settings = {}, manifest = {}, busy = false;

function toast(msg, err) {
  const t = $('toast'); t.textContent = String(msg); t.className = 'show' + (err ? ' err' : '');
  clearTimeout(t._h); t._h = setTimeout(() => t.className = '', err ? 5000 : 2600);
}
function modal(title, text, opts = {}) {
  $('modal-title').textContent = title;
  const pre = $('modal-text');
  if (opts.input) { pre.outerHTML = `<textarea id="modal-text" spellcheck="false"></textarea>`; }
  else if (pre.tagName !== 'PRE') { pre.outerHTML = `<pre id="modal-text"></pre>`; }
  const el = $('modal-text'); if (opts.input) el.value = text; else el.textContent = text;
  $('modal').classList.remove('hidden');
  return new Promise(res => { $('modal-ok').onclick = () => { $('modal').classList.add('hidden'); res(opts.input ? $('modal-text').value : null); }; });
}

// ---------- рамка ----------
$('tb-min').onclick = () => win.minimize();
$('tb-max').onclick = () => win.toggleMaximize();
$('tb-close').onclick = () => win.close();

// ---------- навигация ----------
document.querySelectorAll('.nav[data-page]').forEach(b => b.onclick = () => {
  document.querySelectorAll('.nav[data-page]').forEach(x => x.classList.toggle('active', x === b));
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === 'page-' + b.dataset.page));
});
$('link-site').onclick = () => manifest.links?.site ? invoke('open_url', { url: manifest.links.site }) : toast('Сайт ещё не указан');
$('link-discord').onclick = () => manifest.links?.discord ? invoke('open_url', { url: manifest.links.discord }) : toast('Discord ещё не указан');

// ---------- настройки ----------
function saveSettings() {
  clearTimeout(saveSettings._h);
  saveSettings._h = setTimeout(() => invoke('save_settings', { s: settings }).catch(e => toast(e, true)), 250);
}
function fmtRam(mb) { return (mb / 1024).toFixed(mb % 1024 ? 1 : 0) + ' ГБ'; }

async function initSettings(totalRam) {
  $('nick').value = settings.nickname || '';
  $('nick').oninput = () => { $('nick').value = $('nick').value.replace(/[^A-Za-z0-9_]/g, ''); settings.nickname = $('nick').value; saveSettings(); };
  const ram = $('ram'); ram.max = Math.max(2048, Math.floor(totalRam * 0.75 / 512) * 512); ram.value = settings.ram_mb;
  const upd = () => { $('ram-v').textContent = fmtRam(+ram.value); $('ram-hint').textContent = `Всего в компьютере ${fmtRam(totalRam)}. Для сервера с городом рекомендуем 4–6 ГБ.`; };
  ram.oninput = () => { settings.ram_mb = +ram.value; upd(); saveSettings(); }; upd();
  $('close-on-launch').checked = settings.close_on_launch; $('close-on-launch').onchange = e => { settings.close_on_launch = e.target.checked; saveSettings(); };
  $('fullscreen').checked = settings.fullscreen; $('fullscreen').onchange = e => { settings.fullscreen = e.target.checked; saveSettings(); };
  $('jvm').value = settings.jvm_args || ''; $('jvm').oninput = e => { settings.jvm_args = e.target.value; saveSettings(); };
  $('open-dir').onclick = () => invoke('open_game_dir');
  $('repair').onclick = async () => {
    if (busy) return; setBusy(true, 'Проверка файлов…');
    try { await invoke('repair'); toast('Файлы проверены'); } catch (e) { toast(e, true); }
    setBusy(false);
  };
}

// ---------- сервер ----------
async function refreshServer() {
  const s = manifest.server || {};
  $('srv-name').textContent = s.name || manifest.name || 'Project X';
  if (!s.address) { $('srv-meta').textContent = 'адрес не указан'; return; }
  try {
    const st = await invoke('server_status', { address: s.address, port: s.port || 25565 });
    $('srv-dot').className = 'dot on';
    $('srv-meta').textContent = `ОНЛАЙН ${st.online}/${st.max} · ${st.ping} МС`;
  } catch { $('srv-dot').className = 'dot off'; $('srv-meta').textContent = 'СЕРВЕР НЕДОСТУПЕН'; }
}
$('srv-copy').onclick = () => {
  const s = manifest.server || {};
  navigator.clipboard.writeText(s.address + (s.port && s.port !== 25565 ? ':' + s.port : '')).then(() => toast('Адрес скопирован'));
};

// ---------- новости ----------
function renderNews() {
  const el = $('news'); el.innerHTML = '';
  const list = manifest.news || [];
  if (!list.length) { el.innerHTML = '<p class="empty">Новостей пока нет.</p>'; return; }
  for (const n of list) {
    const d = document.createElement('div'); d.className = 'news glass';
    if (n.url) { d.dataset.url = n.url; d.onclick = () => invoke('open_url', { url: n.url }); }
    const img = document.createElement('div'); img.className = 'img'; if (n.image) img.style.backgroundImage = `url("${n.image}")`;
    const b = document.createElement('div'); b.className = 'body';
    const date = document.createElement('div'); date.className = 'date mono'; date.textContent = n.date || '';
    const h = document.createElement('h4'); h.textContent = n.title || '';
    const p = document.createElement('p'); p.textContent = n.text || '';
    b.append(date, h, p); d.append(img, b); el.appendChild(d);
  }
}

// ---------- запуск ----------
function setBusy(on, text) {
  busy = on; $('play').disabled = on;
  $('play').querySelector('span').textContent = on ? '…' : 'ИГРАТЬ';
  if (text) $('pg-stage').textContent = text;
  if (!on) { $('pg-bar').classList.remove('indef'); }
}
T.event.listen('progress', e => {
  const { stage, done, total, unit } = e.payload;
  const mb = v => (v / 1048576).toFixed(v > 1073741824 ? 0 : 1);
  $('pg-stage').textContent = stage;
  const bar = $('pg-bar');
  if (total > 0) { bar.classList.remove('indef'); bar.style.width = (done / total * 100).toFixed(1) + '%'; $('pg-num').textContent = unit === 'bytes' ? `${mb(done)} / ${mb(total)} МБ` : `${done}/${total}`; }
  else { bar.classList.add('indef'); $('pg-num').textContent = ''; }
});
T.event.listen('game-started', () => {
  $('pg-bar').classList.remove('indef'); $('pg-bar').style.width = '100%'; $('pg-num').textContent = '';
  $('pg-stage').textContent = 'Игра запущена'; $('play').querySelector('span').textContent = 'В ИГРЕ';
});
T.event.listen('game-exit', e => {
  setBusy(false, 'Готов к запуску'); $('pg-bar').style.width = '0';
  if (e.payload.code !== 0 && e.payload.tail) modal('Игра закрылась с ошибкой (код ' + e.payload.code + ')', e.payload.tail);
});
$('play').onclick = async () => {
  if (busy) return;
  if (!/^[A-Za-z0-9_]{3,16}$/.test(settings.nickname || '')) { toast('Введите ник: 3–16 символов, латиница, цифры и _', true); $('nick').focus(); return; }
  setBusy(true, 'Подготовка…');
  try { await invoke('play'); }
  catch (e) { setBusy(false, 'Ошибка'); toast(e, true); }
};

// ---------- оформление ----------
$('th-export').onclick = () => {
  const t = { ...Theme.t }; if (t.bgImage && t.bgImage.length > 200000) t.bgImage = '';
  navigator.clipboard.writeText(JSON.stringify(t)).then(() => toast('Тема скопирована — отправьте её другу'));
};
$('th-import').onclick = async () => {
  const txt = await modal('Вставьте тему', '', { input: true });
  if (!txt) return;
  try { Theme.load(JSON.parse(txt)); Theme.changed(); Theme.renderEditor($('theme-editor')); toast('Тема применена'); }
  catch { toast('Это не тема Project X', true); }
};
$('th-reset').onclick = () => { clearTimeout(Theme._s); Theme.load(null, manifest.theme); settings.theme=null; saveSettings(); Theme.renderEditor($('theme-editor')); };

// ---------- старт ----------
(async () => {
  FxCanvas.init(); Logo.track();
  settings = await invoke('get_settings');
  Theme.load(settings.theme, null);
  Theme.onChange = t => { settings.theme = t; saveSettings(); };
  Theme.renderPresets($('presets')); Theme.renderEditor($('theme-editor'));
  initSettings(await invoke('system_ram_mb'));
  try {
    manifest = await invoke('get_manifest');
    if (!settings.theme && manifest.theme) Theme.load(null, manifest.theme);
    if (manifest.minecraft) $('hero-eyebrow').textContent = `// MINECRAFT ${manifest.minecraft} · FABRIC · RP`;
    if (manifest.description) $('hero-lead').textContent = manifest.description;
  } catch (e) { toast('Нет связи с сервером обновлений', true); }
  renderNews(); refreshServer(); setInterval(refreshServer, 30000);
})();

let offer=null, updating=false;
async function checkUpdates(){
 const state=$('update-state'),button=$('check-updates');
 button.disabled=true;state.textContent='Проверяем…';
 try{
  const {current,available}=await invoke('check_update');
  offer=available;$('upgrade').hidden=!available;
  state.textContent=available?'Доступна версия '+available:'Установлена версия '+current;
  if(available)$('upgrade').textContent='Обновить до '+available;
  button.textContent=available?'Установить обновление':'Проверить обновления';
 }catch(e){state.textContent=String(e)}
 finally{button.disabled=false}
}
async function upgrade(){
 if(busy||updating)return toast('Дождитесь завершения игры или загрузки');
 updating=true;busy=true;$('play').disabled=true;$('check-updates').disabled=true;
 $('upgrade').textContent='Загружаем обновление…';
 try{await invoke('install_update',{expected:offer})}
 catch(e){toast(e,true);updating=false;busy=false;$('play').disabled=false;await checkUpdates()}
}
$('check-updates').onclick=()=>offer?upgrade():checkUpdates();
$('upgrade').onclick=upgrade;
checkUpdates();
