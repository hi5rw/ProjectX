import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { lots, palette } from './saransk-data.js';

const byId = id => document.getElementById(id);
const canvas = byId('map3d'), wrap = canvas.parentElement, loading = byId('map-load');
const select = byId('map-place'), tip = byId('map-tip');
const addresses = {
  court: 'ул. Льва Толстого, 21', gymnasium20: 'ул. Советская, 77', dom_pravitelstva: 'ул. Советская, 35',
  prok: 'ул. Льва Толстого, 4', sk: 'ул. Васенко, 7Д', fsb: 'ул. Ботевградская, 80А'
};
const names = {
  gymnasium20: 'Гимназия № 20', dom_pravitelstva: 'Дом Республики', prok: 'Прокуратура',
  sk: 'СК', fsb: 'УФСБ', court: 'Верховный суд', saransk_1: 'Саранск-1', mordovia_arena: 'Мордовия Арена',
  ushakov: 'Собор Ушакова', ogarev: 'МГУ им. Огарёва', millennium: 'Площадь Тысячелетия',
  pushkin: 'Парк Пушкина', plaza: 'Советская площадь', ogarev_arena: 'Огарёв Арена',
  hospital: 'Больница', gumvd: 'ГУ МВД', ministry: 'Министерство РМ',
  gibdd: 'ГИБДД', upravlenie: 'Управление МВД', ruvd: 'Отдел полиции'
};

const city = lots.map(([id, name, x1, z1, x2, z2, height, face, first, count], i) => {
  const x = (x1 + x2) / 2, z = (z1 + z2) / 2;
  const key = name === 'Парк им. А. С. Пушкина' ? 'pushkin' : id;
  const bounds = new THREE.Box3(new THREE.Vector3(x1 - .5, 0, z1 - .5),
    new THREE.Vector3(x2 + .5, Math.max(height, 1), z2 + .5));
  return { id, key, i, name, x, z, width: x2-x1+1, depth: z2-z1+1, height, face, first, count, bounds };
});
const landmarks = Object.keys(names).map(key => city.find(p => p.key === key));
for (const p of landmarks) select.add(new Option(p.name, p.i));
const overview = select.options[0].text;
const coordinates = p => 'X ' + Math.floor(p.x) + '  ·  Z ' + Math.floor(p.z);
const detail = p => addresses[p.id] || (p.width + ' × ' + p.depth + ' блоков' + (p.count ? '  ·  высота ' + p.height : ''));
let selected = null, focusMap = () => {};
function choose(p) {
  selected = p;
  if (select.options.length > landmarks.length + 1) select.remove(select.options.length - 1);
  if (p && !landmarks.includes(p)) select.add(new Option(p.name, p.i));
  select.value = p ? String(p.i) : '';
  byId('map-name').textContent = p ? p.name : overview;
  byId('map-detail').textContent = p ? detail(p) : 'Север у вокзала, центр у Советской площади. Координаты отсчитываются от места генерации.';
  byId('map-coords').textContent = p ? coordinates(p) : 'X 0  ·  Z 0';
  tip.hidden = true;
  focusMap(p);
}
select.addEventListener('change', () => choose(city[select.value] || null));
byId('map-home').addEventListener('click', () => choose(null));
byId('map').addEventListener('keydown', e => { if (e.key === 'Escape') choose(null); });
choose(null);

// На карту попадают только цветные внешние грани. Каждые семь байт кодируют
// направление, плоскость, две координаты, размеры прямоугольника и индекс цвета.
// Оси (X,Y,Z), (Y,Z,X), (Z,X,Y) позволяют получить нормаль одним порядком вершин.
function facades(bytes) {
  const total = city.reduce((n, p) => n + p.count, 0);
  if (bytes.length !== total * 7) throw Error('Размер файла фасадов не совпадает с картой');
  const points = new Float32Array(total * 18), colors = new Uint8Array(points.length);
  const light = [.74, .55, .4, 1, .66, .90];
  const swatches = palette.map(c => new THREE.Color(c));
  for (const p of city) {
    for (let k = p.first; k < p.first + p.count; k++) {
      const o = 7*k, dir = bytes[o], axis = dir >> 1;
      const plane = bytes[o+1], u = bytes[o+2], v = bytes[o+3], du = bytes[o+4], dv = bytes[o+5];
      const color = swatches[bytes[o+6]], brightness = light[dir] * 255;
      const order = dir % 2 ? [0,1,3,0,3,2] : [0,2,3,0,3,1];
      let j = 18*k;
      for (const corner of order) {
        points[j+axis] = plane;
        points[j+(axis+1)%3] = u + (corner & 1 ? du : 0);
        points[j+(axis+2)%3] = v + (corner & 2 ? dv : 0);
        points[j] += p.bounds.min.x;
        points[j+1] -= .94;
        points[j+2] += p.bounds.min.z;
        colors[j] = Math.round(color.r * brightness);
        colors[j+1] = Math.round(color.g * brightness);
        colors[j+2] = Math.round(color.b * brightness);
        j += 3;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(points, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

function streetsAndBlocks(haveFacades) {
  // Одна партия кубов для рельефа, улиц, растительности и типовой застройки.
  const list = [];
  function box(x,z,w,d,y,h,color) { list.push([x,y+h/2,z,w,h,d,color]); }
  box(0,0,1040,1040,-12,11.3,0x263957);
  box(0,0,1040,1040,-.7,.32,0x304966);
  const road = 0x11223b, curb = 0x687d97, water = 0x1884cd, bank = 0x538da0;
  // Инсар, Саранка и пруд по функциям русел в CityBuilder. Каждый мост лежит поверх воды.
  for (let z = -520; z < 520; z += 2) {
    const x = 200 + 6 * Math.sin(z / 70);
    box(x,z,24,2,-.37,.11,bank);
    box(x,z,20,2,-.26,.08,water);
  }
  for (let x = -520; x < 198; x += 2) {
    const z = 83 + 4 * Math.sin(x / 48);
    const d = 9 + 18 * Math.max(0, 1-((x+118)/75)**2);
    if (x < 187) box(x,z,2,d+10,-.37,.10,bank);
    box(x,z,2,d,-.25,.1,water);
  }
  for (const x of [-192,-49,64]) {
    box(x,66,7,115,-.1,.19,0xc0cbd8);
    for (const s of [-3,3]) box(x+s,83,1,20,.1,1,0x935147);
  }
  for (let i=-4; i<=4; i++) {
    const k=i*128, z=i===-1?-144:i===-2?-280:k, w=i===0?17:Math.abs(i)===4?13:11, length=i===0?1280:1037;
    box(k,0,w,length,-.13,.14,curb);
    box(0,z,length,w,-.13,.15,curb);
    box(k,0,w-6,length,.03,.05,road);
    box(0,z,length,w-6,.03,.06,road);
  }
  for (let a=-634; a<640; a+=14) {
    box(0,a,.7,7,.1,.07,0xa9d2ec);
    box(a,0,7,.7,.1,.07,0xa9d2ec);
  }
  for (const x of [-300,-192,-49,64]) {
    for (let z=-4; z<=4; z+=2) box(x,z,7,1,.19,.04,0xc3cfdd);
  }
  box(0,-469,1280,5,.18,.23,0x192132);
  for (const z of [-470,-468]) box(0,z,1280,.68,.41,.19,0xd1d8dd);
  for (let x=-638; x<640; x+=6) box(x,-469,1,4,.42,.06,0x637084);
  const roofs = [0x395d81,0x355376,0x486687,0x506887];
  const walls = [0x6588af,0x516e94,0x6283a1,0x546a91];
  for (const p of city) {
    const {x,z,width:w,depth:d,height:h,id,i} = p;
    if (haveFacades && p.count) continue;
    p.cubeStart = list.length;
    if (id === 'park' || id === 'courtyard' || id === 'walk') {
      box(x,z,w,d,-.34,.4,id==='park'?0x235851:0x34565d);
      box(x,z,3,d,.07,.08,0x9aa9aa);
      box(x,z,w,3,.07,.09,0x9aa9aa);
      if (id==='park') box(x,z,8,8,.17,.5,0x24b2ed);
      const n = Math.floor(w*d/119);
      for (let j=0; j<n; j++) {
        const tx = ((j*.61803399+i*.13)%1-.5)*(w-7), tz = ((j*.41421356+i*.58)%1-.5)*(d-7);
        if (Math.abs(tx)<4 || Math.abs(tz)<4) continue;
        const t = 3+(i+j)%5;
        box(x+tx,z+tz,4,4,.1,t,(i+j)%2?0x2a8676:0x379b82);
        box(x+tx,z+tz,2,2,t,1.8,0x65b890);
      }
      p.cubeEnd = list.length;
      continue;
    }
    const house = id==='house', apartment = id==='panelka', shop = id==='shop';
    const industrial = ['factory','warehouse','garages','gas','car_dealer'].includes(id);
    const police = ['upravlenie','punkt','gibdd','ruvd','post_dps'].includes(id);
    const tower = id==='office_tower'||id==='hotel';
    const footprint = house ? .63 : apartment ? .91 : .79;
    const a = w * footprint, b = d * footprint;
    const tint = police?0x376dde:industrial?0xa58060:shop?0x529eaa:tower?0x6284ca:house?0x627992:walls[i%4];
    box(x+1.6,z-1.6,a+2,b+2,-.30,.26,0x172b47);
    box(x,z,a,b,0,h-.6,tint);
    if (apartment || tower) {
      // Оконные ленты отмечают этажи без отдельных мешей для каждого окна.
      for (let y=1.5; y<h-2; y+=apartment?4:5) {
        box(x,z,a+.18,b+.18,y,1.65,tower?0x194479:0x30476b);
      }
    }
    box(x,z,a+.5,b+.5,h-.6,.6,house?roofs[i%4]:industrial?0xb09279:police?0x4478f8:shop?0x66c0c6:0x8aa5c0);
    if (tower || apartment) box(x,z,a*.42,b*.4,h,1,0x627eaa);
    else if (house) {
      box(x,z,a*.75,b*.76,h,1,roofs[i%4]);
      box(x,z,a*.53,b*.5,h+1,1,roofs[i%4]);
    } else {
      box(x,z,a+.6,b+.6,h*.50,Math.min(1.7,h*.29),0x2e4665);
      box(x,z,a*.5,b*.52,h,.63,0x698198);
    }
    p.cubeEnd = list.length;
  }
  const geo = new THREE.BoxGeometry(1,1,1);
  const color = [];
  for (let i=0; i<24; i++) {
    const l = [.58,.77,1,.4,.90,.68][Math.floor(i/4)];
    color.push(l,l,l);
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({vertexColors:true}),list.length);
  const mat = new THREE.Matrix4(), tint = new THREE.Color();
  list.forEach(([x,y,z,w,h,d,c],i) => {
    mesh.setMatrixAt(i,mat.makeScale(w,h,d).setPosition(x,y,z));
    mesh.setColorAt(i,tint.setHex(c));
  });
  return mesh;
}

function init(renderer, geometry) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1,1,1,-1,.1,4200);
  renderer.setClearColor(0x071123);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  const blocks = streetsAndBlocks(Boolean(geometry));
  scene.add(blocks);
  if (geometry) scene.add(geometry);
  const matrices = blocks.instanceMatrix.array.slice();
  const positions = geometry?.geometry.attributes.position;
  const vertices = positions?.array.slice();
  // При приближении превращаем загораживающие дома в контуры крыш.
  // В общей панораме и при повороте камеры возвращаем исходные высоты.
  function showFacade() {
    const ax = Math.sin(ctl.getAzimuthalAngle()), az = Math.cos(ctl.getAzimuthalAngle());
    const slope = 1 / Math.tan(ctl.getPolarAngle());
    const zoom = THREE.MathUtils.smoothstep(cam.zoom, 1.65, 3.5);
    let cubesChanged = false, detailsChanged = false;
    for (const p of city) {
      let scale = 1;
      if (selected && p !== selected && zoom > 0) {
        const dx = p.x-selected.x, dz = p.z-selected.z;
        const along = ax*dx + az*dz, across = Math.abs(az*dx - ax*dz);
        const w = (p.width + selected.width)*.5, d = (p.depth + selected.depth)*.5;
        const near = along - Math.abs(ax)*w - Math.abs(az)*d;
        const overlap = Math.abs(az)*w + Math.abs(ax)*d - across;
        if (along>0 && overlap>0 && p.height>near*slope) {
          const fade = THREE.MathUtils.smoothstep(Math.min(overlap,along,p.height-near*slope),0,6);
          scale = 1 - .99*fade*zoom;
        }
      }
      if ((p.scale ?? 1) === scale) continue;
      p.scale = scale;
      if (p.count && positions) {
        for (let j=p.first*18+1; j<(p.first+p.count)*18; j+=3) positions.array[j] = vertices[j]*scale;
        detailsChanged = true;
      } else {
        for (let j=p.cubeStart*16; j<p.cubeEnd*16; j+=16) {
          blocks.instanceMatrix.array[j+5] = matrices[j+5]*scale;
          blocks.instanceMatrix.array[j+13] = matrices[j+13]*scale;
        }
        cubesChanged = true;
      }
    }
    if (cubesChanged) blocks.instanceMatrix.needsUpdate = true;
    if (detailsChanged) positions.needsUpdate = true;
  }
  const grid = new THREE.GridHelper(2176,34,0x214062,0x13233e);
  grid.position.y = -10;
  scene.add(grid);
  const ctl = new OrbitControls(cam, canvas);
  ctl.minPolarAngle = .09;
  ctl.maxPolarAngle = 1.23;
  ctl.minZoom = .7;
  ctl.maxZoom = 36;
  ctl.screenSpacePanning = false;
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry()),
    new THREE.LineBasicMaterial({ color: 0x99efff, depthTest: false, opacity: .8, transparent: true }));
  outline.visible = false;
  outline.renderOrder = 2;
  scene.add(outline);

  const v = new THREE.Vector3(), hitPoint = new THREE.Vector3(), ray = new THREE.Raycaster();
  const labels = landmarks.map(p => {
    const el = document.createElement('button');
    el.type='button';
    el.className='map-label';
    el.textContent = names[p.key];
    el.setAttribute('aria-label', p.name);
    el.addEventListener('click', () => choose(p));
    byId('map-labels').append(el);
    return {p, el, width:el.offsetWidth};
  });
  const north = byId('map-north'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let width, height, size, travel, frame = 0, visible = true;
  function projectLabels() {
    const used = [], small = width<600;
    for (const {p,el,width:w} of labels) {
      v.set(p.x,p.height,p.z).project(cam);
      const x = Math.round((v.x+1)*width/2), y = Math.round((1-v.y)*height/2-13);
      const shift = p.id === 'prok' ? -w*.33 : p.id === 'dom_pravitelstva' ? w*.38 : 0;
      const l = x-w/2 + shift, r = l+w;
      const hidden = p===selected || (cam.zoom>2 && selected) || used.length >= (small?6:11)
        || v.z>1 || v.z< -1 || l<6 || r>width-6 || y<32 || y>height-21
        || (r>width-70 && y<85)
        || used.some(q=> Math.abs(q.y-y)<45 && q.r>l-8 && q.l<r+8);
      el.hidden=Boolean(hidden);
      if (hidden) continue;
      used.push({l,r,y});
      el.style.setProperty('--pin', (w/2-shift)+'px');
      el.style.transform = 'translate(' + Math.round(l) + 'px,' + (y-26) + 'px)';
    }
    north.style.transform = 'rotate(' + (-ctl.getAzimuthalAngle()) + 'rad)';
  }

  // Отрисовка по запросу. Статичная карта и карта за пределами окна не занимают GPU.
  function schedule() {
    if (visible && !frame) frame = requestAnimationFrame(render);
  }
  function position(x,y,z,azimuth,polar,zoom) {
    ctl.target.set(x,y,z);
    cam.position.setFromSphericalCoords(1750,polar,azimuth).add(ctl.target);
    cam.zoom = zoom;
    cam.updateProjectionMatrix();
    ctl.update();
  }
  function render(now) {
    frame = 0;
    if (!visible) return;
    if (travel) {
      const t = Math.min(1,Math.max(0,(now-travel.start)/740));
      const f = t*t*(3-2*t);
      const k = travel.from.map((v,i)=>THREE.MathUtils.lerp(v,travel.to[i],f));
      position(...k);
      if (t===1) travel = null;
      else schedule();
    }
    cam.updateMatrixWorld();
    showFacade();
    projectLabels();
    renderer.render(scene,cam);
  }
  function fly(p, animate=true) {
    const start = ctl.getAzimuthalAngle();
    const angle = p ? Math.PI - p.face * Math.PI/2 + .34 : 0;
    const dest = start + Math.atan2(Math.sin(angle-start),Math.cos(angle-start));
    let end = [0,5,0,dest,.69,1];
    if (p) {
      const a = p.face%2 ? p.depth : p.width, b = p.face%2 ? p.width : p.depth;
      const fitWidth = a + b*.38 + 10, fitHeight = p.height*.85 + b*.54 + a*.20 + 6;
      const zoom = Math.min(ctl.maxZoom, .88 * size / Math.max(fitHeight, fitWidth*height/width));
      end = [p.x,p.height*.4,p.z,dest, p.id==='park'||p.id==='plaza'||p.id==='millennium' ? .55 : 1.03, zoom];
    }
    travel = null;
    if (animate && !reduced.matches && visible) {
      travel = { start: performance.now(), from:[...ctl.target.toArray(),start,ctl.getPolarAngle(),cam.zoom], to:end };
    } else position(...end);
    outline.visible = false;
    schedule();
  }
  const resize = () => {
    width=wrap.clientWidth; height=wrap.clientHeight;
    if (!width || !height) return;
    size = Math.max(905, 1130 * height / width);
    renderer.setSize(width,height,false);
    cam.top = size / 2;
    cam.bottom = -cam.top;
    cam.right = cam.top*width/height;
    cam.left = -cam.right;
    // Ширина плашек меняется после перехода на телефонный макет.
    for (const l of labels) { l.el.hidden = false; l.width = l.el.offsetWidth; }
    fly(selected,false);
  };
  focusMap = fly;
  resize();
  new ResizeObserver(resize).observe(wrap);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }).observe(wrap);
  ctl.addEventListener('change',schedule);
  ctl.addEventListener('start',()=>{ travel=null; tip.hidden=true; outline.visible=false; schedule(); });

  function pick(e) {
    const rect = canvas.getBoundingClientRect();
    const x=e.clientX-rect.left, y=e.clientY-rect.top;
    ray.setFromCamera({x:x/width*2-1,y:1-y/height*2},cam);
    let hit = null, nearest = Infinity;
    for (const p of city) {
      if (p.scale<.8 || !ray.ray.intersectBox(p.bounds,hitPoint)) continue;
      const dist = ray.ray.origin.distanceToSquared(hitPoint);
      if (dist<nearest) { nearest=dist; hit=p; }
    }
    return hit;
  }
  function hideTip() {
    tip.hidden=true;
    outline.visible=false;
    schedule();
  }
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType!=='mouse' || e.buttons || travel) return;
    const p = pick(e);
    if (!p) { hideTip(); return; }
    const title = document.createElement('b');
    title.textContent = p.name;
    tip.replaceChildren(title, addresses[p.id] || coordinates(p));
    tip.hidden=false;
    const rect=canvas.getBoundingClientRect();
    tip.style.left = Math.max(4,Math.min(e.clientX-rect.left+14,width-tip.offsetWidth-6))+'px';
    tip.style.top = Math.max(4,Math.min(e.clientY-rect.top+16,height-tip.offsetHeight-6))+'px';
    outline.position.set(p.x,.4,p.z);
    outline.scale.set(p.width,.3,p.depth);
    outline.visible=true;
    schedule();
  });
  canvas.addEventListener('pointerleave',hideTip);
  let tap = null;
  canvas.addEventListener('pointerdown', e => { tap = e.isPrimary && e.button===0 ? [e.clientX,e.clientY] : null; });
  canvas.addEventListener('pointercancel', () => { tap=null; });
  canvas.addEventListener('pointerup', e => {
    if (tap && Math.hypot(e.clientX-tap[0], e.clientY-tap[1])<5) {
      const hit = pick(e);
      if (hit) choose(hit);
    }
    tap=null;
  });
  loading.hidden=true;
  schedule();
}

function flatMap() {
  // Те же участки, улицы и русла работают также на устройствах без WebGL.
  const plan = document.createElement('canvas'), ctx = plan.getContext('2d');
  plan.setAttribute('aria-label', 'Схема Саранска');
  plan.style.cssText = 'width:100%;height:100%;display:block;cursor:pointer';
  canvas.style.display='none';
  wrap.prepend(plan);
  const blocks = streetsAndBlocks(false);
  const matrix = blocks.instanceMatrix.array, tint=new THREE.Color();
  let scale = 1;
  function paint() {
    const w=wrap.clientWidth, h=wrap.clientHeight;
    plan.width = 2*w;
    plan.height = 2*h;
    scale = Math.min(w,h)/1100;
    ctx.setTransform(2*scale,0,0,2*scale,w,h);
    for (let i=0; i<blocks.count; i++) {
      const o = 16*i;
      blocks.getColorAt(i,tint);
      ctx.fillStyle = tint.getStyle();
      ctx.fillRect(matrix[o+12]-matrix[o]*.5,matrix[o+14]-matrix[o+10]*.5,matrix[o],matrix[o+10]);
    }
    for (const p of city) {
      if (!p.count && p!==selected) continue;
      ctx.fillStyle = p===selected ? '#c8ff2e' : '#7ce8ff';
      ctx.fillRect(p.x-p.width*.42,p.z-p.depth*.42,p.width*.84,p.depth*.84);
    }
    if (!selected) return;
    ctx.lineWidth = 2/scale;
    ctx.strokeStyle = '#c8ff2e';
    ctx.beginPath();
    ctx.arc(selected.x,selected.z,Math.hypot(selected.width,selected.depth)*.5+5/scale,0,2*Math.PI);
    ctx.stroke();
  }
  plan.addEventListener('click', e => {
    const x=(e.offsetX-plan.clientWidth/2)/scale, z=(e.offsetY-plan.clientHeight/2)/scale;
    choose(city.find(p=>Math.abs(p.x-x)<=p.width/2 && Math.abs(p.z-z)<=p.depth/2) || null);
  });
  focusMap = paint;
  new ResizeObserver(paint).observe(wrap);
  paint();
  loading.hidden=true;
  byId('map').querySelector('.sub').textContent='Плоская схема города. Выбери объект в списке или нажми на него, чтобы узнать координаты.';
}

const observer = new IntersectionObserver(async ([entry]) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  try {
    if (!canvas.getContext('webgl2', {antialias:true})) { flatMap(); return; }
    const renderer = new THREE.WebGLRenderer({canvas,antialias:true});
    let geometry = null;
    try {
      const response = await fetch(new URL('./saransk-facades.bin',import.meta.url));
      if (!response.ok) throw Error('HTTP '+response.status);
      geometry = facades(new Uint8Array(await response.arrayBuffer()));
    } catch (e) { console.warn('Подробные фасады недоступны',e); }
    init(renderer,geometry);
  } catch (e) {
    console.warn('Переключение на схему города',e);
    flatMap();
  }
}, {rootMargin:'380px'});
observer.observe(wrap);
