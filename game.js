// La Casa Patas Arriba: el montón de objetos sobre la estancia dibujada, las cajas de pedido, la bandeja y las animaciones.
// una casa de día: este juego va siempre en claro, aunque el móvil esté en modo oscuro
document.documentElement.dataset.theme = 'light'; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#FFF6EE');
// Las reglas están en engine.js; el armazón (shell.js) pone el resto.
const GAME = (() => {
const NS = 'http://www.w3.org/2000/svg';
// Un solo SVG medido en píxeles: arriba las cajas de pedido y la bandeja (fijas), debajo la ventana a la estancia, que se acerca,
// se aleja y se mueve con la cámara C (k = píxeles por unidad de la habitación; tx, ty = desplazamiento en píxeles).
// Un objeto mide st.D unidades: con la cámara de partida, unos 62 px, se vea o no la estancia entera.
const GAP = 8, BH = 104, TRH = 62, TAP_PX = 12, TOUCH = 62;
let st, svgEl, camEl, itsEl, hudEl, fxEl, look = [], colors = [], extras = 0, usedExtra = false, run = 0, L = null, over = false, told = {}, cap0 = 7, slide = null, hinted = false;
let C = { k: 1, tx: 0, ty: 0 }, ptrs = new Map(), gest = null, lastTap = null;

function place() {
  const b = svgEl.getBoundingClientRect(), w = b.width || 360, h = b.height || 520, ns = st.slots.length;
  svgEl.setAttribute('viewBox', `0 0 ${Math.round(w)} ${Math.round(h)}`);
  const bw = Math.min(138, (w - GAP * (ns + 1)) / ns), ox = (w - ns * bw - (ns - 1) * GAP) / 2;
  const TY = 6 + BH + 18, VY = TY + TRH + 8, VH = Math.max(120, h - VY), RW = st.room.RW, RH = st.H;
  const kf = Math.min(w / RW, VH / RH), kt = TOUCH / st.D; // kf: toda la estancia a la vista; kt: objetos a tamaño de dedo
  L = { w, h, bw, ox, TY, VY, VH, kf, kmin: Math.min(kf, kt * .7), kmax: Math.max(kt * 2.2, kf * 1.5) };
  // al empezar: a tamaño de dedo (o ajustada, si así ya se ve grande), mirando al montón, que está abajo
  C = { k: Math.max(kf, kt), tx: 0, ty: 0 }; C.tx = (w - RW * C.k) / 2; C.ty = VY + VH - RH * C.k; clampCam();
}
// la estancia nunca se sale de su ventana: si es más pequeña, centrada; si es más grande, la cubre entera
function clampCam() {
  const { w, VY, VH } = L, k = C.k = Math.min(L.kmax, Math.max(L.kmin, C.k)), rw = st.room.RW * k, rh = st.H * k;
  C.tx = rw <= w ? (w - rw) / 2 : Math.min(0, Math.max(w - rw, C.tx));
  C.ty = rh <= VH ? VY + (VH - rh) / 2 : Math.min(VY, Math.max(VY + VH - rh, C.ty));
  if (camEl) camEl.setAttribute('transform', `translate(${n2(C.tx)} ${n2(C.ty)}) scale(${+C.k.toFixed(4)})`);
}
function zoomAt(k, ux, uy) { const rx = (ux - C.tx) / C.k, ry = (uy - C.ty) / C.k; C.k = Math.min(L.kmax, Math.max(L.kmin, k)); C.tx = ux - rx * C.k; C.ty = uy - ry * C.k; clampCam() }
const fitCam = () => { C.k = L.kf; clampCam() };
const toUnits = (cx, cy) => { const b = svgEl.getBoundingClientRect(); return [(cx - b.left) * L.w / (b.width || L.w), (cy - b.top) * L.h / (b.height || L.h)] };
const FIT = () => [L.w - 26, L.VY + 24];

// ---------- objetos ----------
// cinta: puestos de RW/bw unidades bajo la estancia; los que no caben esperan fuera (se cuentan en el cartel)
const posOf = i => { const t = st.items[i]; return t.belt < 0 ? [t.x, t.y] : [(beltRank(st, i) + .5) * st.room.RW / st.bw, st.room.RH + .75 * st.D] };
const sizeOf = i => 1.25 * st.D * look[i].sc; // el dibujo no llena su cuadro: así se ve del tamaño de su sitio
const shown = i => !st.items[i].gone && (st.items[i].belt < 0 || beltRank(st, i) < st.bw);
const drawOrder = () => st.items.map((_, i) => i).filter(shown).sort((a, b) => { const A = st.items[a], B = st.items[b];
  return (A.belt >= 0) - (B.belt >= 0) || A.z - B.z || A.y - B.y || A.x - B.x });
// tapado: el mismo dibujo, más oscuro (el color del objeto en JS; los fijos, por variables que heredan los <use>)
const mix = (a, b, f) => '#' + [1, 3, 5].map(j => Math.round(parseInt(a.substr(j, 2), 16) * (1 - f) + parseInt(b.substr(j, 2), 16) * f).toString(16).padStart(2, '0')).join('');
const colOf = t => colors[t % colors.length] || '#FF8FA3';
const useOf = (k, s, rot, c) => `<use href="#o-c${k}" width="24" height="24" transform="rotate(${rot}) scale(${+(s / 24).toFixed(4)}) translate(-12 -12)" style="--c:${c}"/>`;
function itemSVG(i) {
  const t = st.items[i], v = look[i], [x, y] = posOf(i), s = sizeOf(i), cov = t.belt < 0 && covered(st, i), c = colOf(t.t);
  const mv = slide && t.belt >= 0 && beltRank(st, i) >= slide.r ? ` class="mv slide" style="--sx:${n2(slide.d)}px"` : ' class="mv"';
  return `<g class="it${cov ? ' cov' : ''}" data-i="${i}" transform="translate(${n2(x)} ${n2(y)})"><g${mv}>` +
    `<ellipse class="shd" cx="${n2(.06 * s)}" cy="${n2(.36 * s)}" rx="${n2(.42 * s)}" ry="${n2(.13 * s)}"/>` + useOf(st.kinds[t.t], s, v.rot, cov ? mix(c, '#2E2233', .42) : c) + '</g></g>';
}
function beltSVG() {
  if (!st.spec.belt) return '';
  const { RW, RH } = st.room, D = st.D, y = RH + .1, h = 1.3 * D, wait = st.items.filter((t, i) => t.belt >= 0 && !t.gone && !shown(i)).length;
  let s = `<rect class="beltb" x="-.4" y="${n2(y)}" width="${RW + .8}" height="${n2(h)}" rx=".5"/>`;
  for (let x = .5; x < RW; x += 1.1) s += `<rect class="roll" x="${n2(x)}" y="${n2(y + .25)}" width=".5" height="${n2(h - .5)}" rx=".25"/>`;
  s += `<rect class="beltedge" x="-.4" y="${n2(y)}" width="${RW + .8}" height=".28" rx=".14"/><rect class="beltedge" x="-.4" y="${n2(y + h - .28)}" width="${RW + .8}" height=".28" rx=".14"/>`;
  if (wait) s += `<g transform="translate(${n2(RW - 1.1)} ${n2(y - .5)})"><rect class="beltn" x="-1.3" y="-.55" width="2.6" height="1.1" rx=".55"/><text class="beltt" y=".33" text-anchor="middle">+${wait}</text></g>`;
  return s;
}

// ---------- cajas de pedido y bandeja (en píxeles) ----------
const cap1 = s => s[0].toUpperCase() + s.slice(1);
const nameOf = b => cap1(ITEM_NAMES[st.kinds[b.k[0]]][0]) + (b.k.length > 1 ? ' o ' + ITEM_NAMES[st.kinds[b.k[1]]][0] : '');
// en una o dos líneas; si una palabra no cabe, letra más pequeña
function wrap(txt, wpx) {
  let fs = 16; const words = txt.split(' '), fit = (ws, f) => { const ls = []; ws.forEach(w => { const l = ls.length ? ls[ls.length - 1] + ' ' + w : null;
    if (l && l.length * f * .5 <= wpx) ls[ls.length - 1] = l; else ls.push(w) }); return ls };
  let ls = fit(words, fs);
  while (fs > 11 && (ls.length > 2 || ls.some(l => l.length * fs * .5 > wpx))) { fs -= 1; ls = fit(words, fs) }
  return { fs, ls: ls.slice(0, 2) };
}
const boxX = s => L.ox + s * (L.bw + GAP);
const boxMid = s => [boxX(s) + L.bw / 2, 6 + BH * .42];
const LOCK = '<path class="lockb" d="M-9-2v-6a9 9 0 0 1 18 0v6"/><rect class="lockc" x="-13" y="-3" width="26" height="21" rx="5"/><circle class="lockh" cy="5" r="3"/><rect class="lockh" x="-1.4" y="6" width="2.8" height="6" rx="1"/>';
function boxSVG(b, s, cls = '') {
  const x = boxX(s), w = L.bw, h = BH;
  if (!b) return `<g transform="translate(${n2(x)} 6)"><rect class="oempty" width="${n2(w)}" height="${h}" rx="14"/></g>`;
  let in_ = '';
  if (b.lock) in_ = `<g transform="translate(${n2(w / 2)} 36) scale(.85)">${LOCK}</g><text class="olock" x="${n2(w / 2)}" y="66" text-anchor="middle">Llena ${b.lock}</text><text class="olock" x="${n2(w / 2)}" y="80" text-anchor="middle">caja${b.lock > 1 ? 's' : ''} más</text>`;
  else { const { fs, ls } = wrap(nameOf(b), w - 18), two = b.k.length > 1, ic = two ? 30 : 36, y0 = ls.length > 1 ? 66 : 74;
    in_ = b.k.map((t, j) => `<g transform="translate(${n2(w / 2 + (two ? (j ? 17 : -17) : 0))} 38)">${useOf(st.kinds[t], ic, 0, colOf(t))}</g>`).join('') +
      ls.map((l, j) => `<text class="oname" x="${n2(w / 2)}" y="${y0 + j * (fs + 1)}" text-anchor="middle" style="font-size:${fs}px">${l}</text>`).join('') +
      `<rect class="ocnt" x="${n2(w / 2 - 28)}" y="${h - 13}" width="56" height="26" rx="13"/><text class="ocntt" x="${n2(w / 2)}" y="${h + 6}" text-anchor="middle">${b.got}/${b.n}</text>` }
  return `<g transform="translate(${n2(x)} 6)"><g class="order${b.lock ? ' locked' : ''}${cls}"><rect class="ob" y="3" width="${n2(w)}" height="${h - 3}" rx="14"/>` +
    `<rect class="olab" x="7" y="17" width="${n2(w - 14)}" height="${h - 34}" rx="9"/><rect class="olid" x="-3" y="0" width="${n2(w + 6)}" height="13" rx="6"/>${in_}` +
    (cls === ' shut' ? `<g class="flaps"><rect class="oclose" x="-3" y="0" width="${n2(w + 6)}" height="${h}" rx="14"/><rect class="otape" x="${n2(w / 2 - 9)}" y="0" width="18" height="${h}"/></g>` : '') + '</g></g>';
}
const slotSize = () => Math.min(50, (L.w - 30 - (st.cap - 1) * 5) / st.cap);
const slotPos = k => { const ss = slotSize(), tw = st.cap * ss + (st.cap - 1) * 5; return [(L.w - tw) / 2 + k * (ss + 5) + ss / 2, L.TY + TRH / 2] };
function traySVG(hide) {
  const ss = slotSize(), tw = st.cap * ss + (st.cap - 1) * 5 + 18, free = st.cap - st.tray.length;
  return `<rect class="tray${free <= 1 ? ' low' : ''}" x="${n2((L.w - tw) / 2)}" y="${L.TY}" width="${n2(tw)}" height="${TRH}" rx="20"/>` +
    Array.from({ length: st.cap }, (_, k) => { const [x, y] = slotPos(k); return `<rect class="slot${k >= cap0 ? ' xtra' : ''}" x="${n2(x - ss / 2)}" y="${n2(y - ss / 2)}" width="${n2(ss)}" height="${n2(ss)}" rx="10"/>` }).join('') +
    st.tray.map((i, k) => { if (i === hide) return ''; const [x, y] = slotPos(k); return `<g transform="translate(${n2(x)} ${n2(y)})">${useOf(st.kinds[st.items[i].t], ss * .9, 0, colOf(st.items[i].t))}</g>` }).join('');
}
// hide = objeto que aún va volando a la bandeja; fresh = cajas recién llegadas (entran con animación)
function draw(hide = -1, fresh = []) {
  itsEl.innerHTML = beltSVG() + drawOrder().map(itemSVG).join(''); slide = null;
  const [fx, fy] = FIT();
  hudEl.innerHTML = `<rect class="panel" x="-6" y="-6" width="${n2(L.w + 12)}" height="${n2(L.VY + 2)}" rx="16"/>` + st.slots.map((b, s) => boxSVG(b, s, fresh.includes(s) ? (b && b.opened ? ' open' : ' in') : '')).join('') + traySVG(hide) +
    `<g class="fitbtn" transform="translate(${n2(fx)} ${n2(fy)})"><circle r="18"/><path d="M-8-2v-6h6M8 2v6h-6M-8-8l5 5M8 8l-5-5"/></g>`;
  st.slots.forEach(b => { if (b) delete b.opened });
}
// lo que ve uitest.js: tamaño y sitio de cada objeto que queda, en unidades y en píxeles
const view = () => ({ w: L.w, h: L.h, bw: L.bw, VY: L.VY, VH: L.VH, k: C.k, tx: C.tx, ty: C.ty, kf: L.kf, kmin: L.kmin, kmax: L.kmax, RW: st.room.RW, H: st.H,
  items: st.items.map((t, i) => shown(i) ? { x: posOf(i)[0], y: posOf(i)[1], s: sizeOf(i), px: sizeOf(i) * C.k } : null) });

const n2 = v => Math.round(v * 100) / 100;
const rc = (c, x, y, w, h, r = .06) => `<rect class="${c}" x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" rx="${r}"/>`;
const el = (c, x, y, rx, ry = rx) => `<ellipse class="${c}" cx="${n2(x)}" cy="${n2(y)}" rx="${n2(rx)}" ry="${n2(ry)}"/>`;
const pa = (c, d) => `<path class="${c}" d="${d}"/>`;
const at = (x, y, s, g, flip) => `<g transform="translate(${n2(x)} ${n2(y)}) scale(${flip ? -s : s} ${s})">${g}</g>`;
const BOOKC = ['#C8553D', '#3D6FB6', '#E0A030', '#5E9E5A', '#8E5BA8', '#2E8C8C', '#D27AA0', '#7A5230', '#E9E2D0'];
const DEFS = '<defs>' +
  '<pattern id="o-str" width="1.4" height="1" patternUnits="userSpaceOnUse"><rect class="wl2 ns" width=".5" height="1"/><rect class="wl2 ns" x=".7" width=".08" height="1"/></pattern>' +
  '<pattern id="o-dot" width="1.4" height="1.4" patternUnits="userSpaceOnUse"><path class="wl2 ns" d="M.35 .2l.13 .15-.13 .15-.13-.15zM1.05 .9l.13 .15-.13 .15-.13-.15z"/></pattern>' +
  '<pattern id="o-tile" width="1.1" height="1.1" patternUnits="userSpaceOnUse"><rect class="wl2 ns" x=".05" y=".05" width="1" height="1" rx=".12"/></pattern>' +
  '<pattern id="o-brk" width="2" height="1" patternUnits="userSpaceOnUse"><path class="gr" d="M0 .5H2M0 1H2M.5 0V.5M1.5 .5V1"/></pattern>' +
  '<pattern id="o-pnl" width="1.6" height="4" patternUnits="userSpaceOnUse"><path class="gr" d="M.02 0V4"/><circle class="gr" cx=".3" cy="2" r=".04"/></pattern>' +
  '<pattern id="o-pln" width="6" height="1.8" patternUnits="userSpaceOnUse"><path class="gr" d="M0 .9H6M0 1.8H6M2.3 0V.9M5.1 .9V1.8M.8 .9V1.8"/></pattern>' +
  '<pattern id="o-chk" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><rect class="fl2 ns" width="1.2" height="1.2"/><rect class="fl2 ns" x="1.2" y="1.2" width="1.2" height="1.2"/></pattern>' +
  '<pattern id="o-sml" width="1.2" height="1.2" patternUnits="userSpaceOnUse"><rect class="fl2 ns" width=".6" height=".6"/><rect class="fl2 ns" x=".6" y=".6" width=".6" height=".6"/></pattern>' +
  '<pattern id="o-gras" width="1.7" height="1.3" patternUnits="userSpaceOnUse"><path class="gr2" d="M.3 1l.08-.3.08.3M1.1 .45l.08-.3.08.3"/></pattern>' +
  '<pattern id="o-ck" width=".9" height=".9" patternUnits="userSpaceOnUse"><rect class="ckb ns" width=".9" height=".9"/><rect class="ck ns" width=".45" height=".9"/><rect class="ck ns" width=".9" height=".45"/></pattern>' +
  '<pattern id="o-zig" width="1" height=".7" patternUnits="userSpaceOnUse"><path class="zz" d="M0 .5L.25 .2L.5 .5L.75 .2L1 .5"/></pattern>' +
  '<pattern id="o-dia" width="1.6" height="1.6" patternUnits="userSpaceOnUse"><path class="wl2 ns" d="M.8 .2l.6 .6-.6 .6-.6-.6z"/></pattern>' +
  '<pattern id="o-flw" width="2" height="2" patternUnits="userSpaceOnUse"><circle class="wl2 ns" cx=".5" cy=".5" r=".16"/><circle class="wl2 ns" cx=".75" cy=".5" r=".12"/><circle class="wl2 ns" cx=".25" cy=".5" r=".12"/><circle class="wl2 ns" cx=".5" cy=".25" r=".12"/><circle class="wl2 ns" cx=".5" cy=".75" r=".12"/><circle class="wl2 ns" cx="1.5" cy="1.5" r=".14"/></pattern>' +
  '<pattern id="o-par" width="2.4" height="1.2" patternUnits="userSpaceOnUse"><path class="gr" d="M0 .6L.6 0M.6 1.2L1.8 0M1.8 1.2L2.4 .6M0 0L1.2 1.2M1.2 0L2.4 1.2"/></pattern>' +
  '<pattern id="o-cnc" width="2.2" height="1.9" patternUnits="userSpaceOnUse"><circle class="fl2 ns" cx=".4" cy=".5" r=".07"/><circle class="fl2 ns" cx="1.5" cy=".3" r=".05"/><circle class="fl2 ns" cx="1.1" cy="1.3" r=".08"/><circle class="fl2 ns" cx="1.9" cy="1.6" r=".05"/></pattern>' +
  '<pattern id="o-vpl" width="1.3" height="4" patternUnits="userSpaceOnUse"><path class="gr" d="M.02 0V4"/><circle class="gr" cx=".65" cy=".4" r=".05"/><circle class="gr" cx=".65" cy="3.6" r=".05"/></pattern>' +
  '<pattern id="o-peg" width=".7" height=".7" patternUnits="userSpaceOnUse"><circle class="dk ns" cx=".35" cy=".35" r=".06"/></pattern>' +
  '<pattern id="o-sand" width="1.7" height="1.3" patternUnits="userSpaceOnUse"><circle class="sand2 ns" cx=".3" cy=".3" r=".07"/><circle class="sand2 ns" cx="1.2" cy=".9" r=".06"/><circle class="sand2 ns" cx=".9" cy=".2" r=".04"/></pattern>' +
  '<radialGradient id="o-glow"><stop offset="0" stop-color="#FFE3A0" stop-opacity=".7"/><stop offset="1" stop-color="#FFE3A0" stop-opacity="0"/></radialGradient></defs>';

// piezas sueltas en coordenadas propias (origen abajo en el centro, 1 = media celda)
const P = {
  plant: '<path class="pt" d="M-.42 0L-.52-.75H.52L.42 0Z"/><rect class="pt" x="-.6" y="-.92" width="1.2" height=".24" rx=".06"/><path class="lf" d="M0-.9Q-1.1-1.4-1-2.3Q-.2-1.9 0-.9ZM0-.9Q1.1-1.4 1-2.3Q.2-1.9 0-.9Z"/><path class="lf2" d="M0-.9Q-.4-2.1 0-3Q.4-2.1 0-.9Z"/>',
  fern: '<path class="pt" d="M-.5 0L-.6-.9H.6L.5 0Z"/><path class="lf" d="M0-.9Q-1.6-1.3-1.9-.6M0-.9Q-1.2-2-1.2-2.6M0-.9Q.2-2.4.4-2.9M0-.9Q1.3-1.8 1.7-2.2M0-.9Q1.5-1.1 1.9-.5"/>',
  lamp: '<ellipse class="mt" rx=".45" ry=".1"/><rect class="mt" x="-.05" y="-3" width=".1" height="3"/><path class="fb2" d="M-.62-2.9L-.36-3.85H.36L.62-2.9Z"/>',
  chair: '<rect class="wdd" x="-.6" y="-.9" width=".13" height=".9"/><rect class="wdd" x=".47" y="-.9" width=".13" height=".9"/><rect class="wd" x="-.55" y="-2.35" width="1.1" height="1.25" rx=".14"/><path class="ln" d="M-.2-2.2v1M.2-2.2v1"/><rect class="wdl" x="-.68" y="-1.15" width="1.36" height=".3" rx=".08"/>',
  cat: '<ellipse class="fb" cy=".05" rx="1.1" ry=".32"/><ellipse class="cat" cy="-.3" rx=".75" ry=".42"/><path class="cat" d="M-.86-.5L-.82-.86L-.6-.62ZM-.48-.62L-.36-.9L-.28-.56Z"/><circle class="cat" cx="-.6" cy="-.36" r=".32"/>' +
    '<path class="ln catd" d="M.1-.68q.12 .2 0 .4M.38-.66q.12 .2 0 .38"/><path class="ln" d="M-.76-.36q.07 .06 .14 0M-.56-.36q.07 .06 .14 0"/><path class="catt" d="M.7-.2Q1 .1 .3 .08Q-.2 .08-.35 0"/><path class="zz2" d="M.4-1.1h.22l-.22 .22h.22M.75-1.45h.16l-.16 .16h.16"/>',
  clock: '<circle class="wdl" r=".75"/><circle class="cr" r=".6"/><path class="ln" d="M0-.45V0L.3 .15M0-.55v.08M0 .55v-.08M-.55 0h.08M.55 0h-.08"/><circle class="dk" r=".05"/>',
  umbr: '<path class="mt" d="M-.4 0L-.45-1.2H.45L.4 0Z"/><path class="ln thick" d="M-.15-1.2V-2.4Q-.15-2.7.1-2.7M.2-1.2L.3-2.2"/><path class="fb" d="M.3-2.2L.05-1.1L.55-1.1Z"/>',
  rack: '<ellipse class="wdd" rx=".55" ry=".12"/><rect class="wdd" x="-.07" y="-4.2" width=".14" height="4.2"/><path class="ln thick" d="M-.5-3.9L0-4.1L.5-3.9"/><path class="fb" d="M-.5-3.9Q-.9-2.8-.75-1.6H-.15Q-.05-2.8-.5-3.9Z"/><path class="rd" d="M.45-3.95Q.1-4.4.35-4.6Q.8-4.6.75-4.2Q.75-4 .45-3.95Z"/><ellipse class="rd" cx=".55" cy="-4" rx=".45" ry=".1"/>',
  rock: '<path class="ln thick wdline" d="M-1.1 0Q0 .35 1.1 0M-.8-.1V-1.2M.8-.1V-1.2M-.9-1.2H.9M-.8-1.2L-.9-3M.8-1.2L.9-3M-.9-3H.9M-.9-2.4H.9M-.9-1.8H.9"/><rect class="fb2" x="-.8" y="-1.45" width="1.6" height=".3" rx=".1"/>',
  duck: '<ellipse class="gd" cy="-.2" rx=".35" ry=".22"/><circle class="gd" cx="-.22" cy="-.48" r=".16"/><path class="or" d="M-.38-.5l-.14 .05.14 .05z"/>',
  can: '<path class="mt" d="M-.5 0L-.55-1H.45L.5 0Z"/><path class="ln thick" d="M.45-.8L1-1.3M-.5-.95Q-.05-1.5.4-.95"/><path class="mt" d="M1-1.4l.2-.1.06.25z"/>',
  bird: '<rect class="wd" x="-.06" y="-2.4" width=".12" height="2.4"/><path class="wdl" d="M-.5-2.3V-3.1L0-3.5L.5-3.1V-2.3Z"/><circle class="dk" cy="-2.8" r=".13"/><path class="rd" d="M-.6-3.05L0-3.6L.6-3.05"/>',
  bulb: '<path class="ln" d="M0-30V0"/><path class="mt" d="M-.25 0h.5v.3h-.5z"/><circle class="gl" cy=".6" r=".32"/>',
  globe: '<path class="wd" d="M-.5 0h1l-.2-.3h-.6zM0-.3v-.4"/><circle class="bl" cy="-1.3" r=".6"/><path class="lf" d="M-.3-1.6q.3-.2 .4 .1q-.1 .3-.4 .2zM.15-1.1q.2 0 .25 .25q-.2 .1-.25-.25z"/><path class="ln thick" d="M-.6-.7Q0-.4 .6-2"/>',
  ladder: '<path class="ln thick wdline" d="M-.6 0L-.1-6M.6 0L1-6M-.5-1H.7M-.42-2H.78M-.33-3H.85M-.25-4H.92M-.16-5H1"/>',
  bike: '<circle class="ln thick" cx="-1" cy="-.6" r=".6"/><circle class="ln thick" cx="1" cy="-.6" r=".6"/><path class="ln thick rdline" d="M-1-.6L-.3-1.4H.6L1-.6M-.3-1.4L0-.6L.6-1.4M-.5-1.7h.5M.6-1.4l-.1-.5h.35"/>',
  broom: '<rect class="wdl" x="-.05" y="-3.4" width=".1" height="2.8" transform="rotate(8)"/><path class="gd" d="M-.45 0L-.2-.75H.3L.45 0Z" transform="rotate(8)"/>',
  hat: '<ellipse class="fb" cy="-.1" rx=".7" ry=".15"/><path class="fb" d="M-.4-.1Q-.4-.7 0-.7Q.4-.7 .4-.1Z"/>',
};
const books = (x, by, w, hm, r) => { let s = '', bx = x;
  while (bx < x + w - .3) { const bw = .2 + r() * .16, bh = hm * (.62 + r() * .38);
    s += r() < .1 && bx + .55 < x + w ? `<rect x="${n2(bx + .1)}" y="${n2(by - bh)}" width="${n2(bw)}" height="${n2(bh)}" fill="${BOOKC[Math.floor(r() * 9)]}" transform="rotate(18 ${n2(bx + .1)} ${n2(by)})"/>` + '' : `<rect x="${n2(bx)}" y="${n2(by - bh)}" width="${n2(bw)}" height="${n2(bh)}" fill="${BOOKC[Math.floor(r() * 9)]}"/>`;
    bx += bw + (r() < .15 ? .25 : .02) }
  return s };
// lo que hay en las baldas depende de la estancia (LOOK[].shelf): libros, tarros, platos, toallas, cajas, macetas, latas, juguetes…
function stuff(x, by, w, hm, r) {
  const k = L.shelf, c = () => BOOKC[Math.floor(r() * 9)]; if (k === 'books' || !k) return books(x, by, w, hm, r);
  let s = '', bx = x;
  while (bx < x + w - .5) { const h = hm * (.6 + r() * .4), u = .45 + r() * .25, col = c();
    s += k === 'jars' ? `<rect x="${n2(bx)}" y="${n2(by - h * .8)}" width="${n2(u + .1)}" height="${n2(h * .8)}" rx=".15" fill="${col}"/>` + rc('cr ns', bx + .08, by - h * .55, u - .06, h * .25, .03) + rc('wd', bx, by - h * .8 - .15, u + .1, .2, .05)
      : k === 'plates' ? `<ellipse cx="${n2(bx + u / 2)}" cy="${n2(by - hm * .5)}" rx="${n2(u / 2)}" ry="${n2(hm * .5)}" fill="#FFF5E4"/>` + el('ln', bx + u / 2, by - hm * .5, u * .3, hm * .32)
      : k === 'towels' ? `<rect x="${n2(bx)}" y="${n2(by - h * .8)}" width="${n2(u + .2)}" height="${n2(h * .8)}" rx=".2" fill="${col}"/>` + pa('ln', `M${n2(bx)} ${n2(by - h * .5)}h${n2(u + .2)}`)
      : k === 'boxes' ? cbox(bx, by, u + .3, h * .8)
      : k === 'pots' ? pa('pt', `M${n2(bx)} ${n2(by - .4)}h${n2(u)}l-.08 .4h-${n2(u - .16)}z`) + `<circle cx="${n2(bx + u / 2)}" cy="${n2(by - .55)}" r="${n2(u * .45)}" fill="${r() < .5 ? '#6CB25A' : col}"/>`
      : k === 'cans' ? `<rect x="${n2(bx)}" y="${n2(by - h * .7)}" width="${n2(u)}" height="${n2(h * .7)}" fill="#B7C0C7"/>` + `<rect x="${n2(bx)}" y="${n2(by - h * .5)}" width="${n2(u)}" height="${n2(h * .25)}" fill="${col}"/>`
      : k === 'toys' ? (r() < .5 ? `<circle cx="${n2(bx + u / 2)}" cy="${n2(by - u / 2)}" r="${n2(u / 2)}" fill="${col}"/>` : `<rect x="${n2(bx)}" y="${n2(by - u)}" width="${n2(u)}" height="${n2(u)}" rx=".05" fill="${col}"/>`)
      : /* beach */ pa('rd', `M${n2(bx)} ${n2(by - h * .6)}h${n2(u)}l-.08 ${n2(h * .6)}h-${n2(u - .16)}z`);
    bx += u + .06 + (r() < .2 ? .25 : 0) }
  return s }
// herramientas colgadas: martillo, llave, sierra, tijeras de podar… en fila
const tools = (x, y, r) => [0, 1, 2, 3].map(i => { const tx = x + i * 1.1; return [
  rc('wdl', tx + .3, y + .3, .22, 2, .05) + rc('mt', tx, y + .1, .8, .4, .08),
  rc('mt', tx + .3, y + .4, .22, 2, .05) + el('mt', tx + .41, y + .35, .35),
  pa('mt', `M${n2(tx)} ${n2(y + .5)}h.9v1.8l-.9-.5z`) + rc('rd', tx - .1, y + .2, .5, .7, .1),
  pa('ln thick metal', `M${n2(tx + .1)} ${n2(y + .3)}l.4 1.8M${n2(tx + .8)} ${n2(y + .3)}l-.4 1.8`) + el('rd', tx + .45, y + 2.3, .2)][Math.floor(r() * 4)] }).join('');
const wshelf = (x, y, w, r) => books(x + .1, y, w - .2, .75, r) + rc('wd', x, y, w, .16, .03);
// ventana con cortinas, alféizar, cielo de día o de noche y un rayo de luz en el suelo
function win(x, y, w, h, lit, beam = true) {
  lit.push(el('moon ns', x + w * .7, y + h * .28, .32) + `<circle class="star ns" cx="${n2(x + w * .25)}" cy="${n2(y + h * .2)}" r=".05"/><circle class="star ns" cx="${n2(x + w * .4)}" cy="${n2(y + h * .62)}" r=".04"/>`);
  return (beam ? `<path class="beam ns" d="M${n2(x)} 7.2h${n2(w)}l${n2(w * .7)} 5h-${n2(w * 1.2)}z"/>` : '') +
    rc('wdl', x - .15, y - .15, w + .3, h + .3, .1) + rc('sk', x, y, w, h, .05) + `<g class="day">${el('sun ns', x + w * .72, y + h * .27, .3)}${el('cloud ns', x + w * .3, y + h * .6, .35, .15)}</g>` +
    pa('bar', `M${n2(x + w / 2)} ${n2(y)}v${n2(h)}M${n2(x)} ${n2(y + h / 2)}h${n2(w)}`) + rc('wd', x - .35, y + h + .1, w + .7, .22, .04) +
    rc('wdd', x - .6, y - .45, w + 1.2, .12, .05) + pa('fb', `M${n2(x - .55)} ${n2(y - .4)}h${n2(w * .3)}q-.1 ${n2(h * .6)} -.35 ${n2(h + .5)}h-.25z`) +
    pa('fb', `M${n2(x + w + .55)} ${n2(y - .4)}h-${n2(w * .3)}q.1 ${n2(h * .6)} .35 ${n2(h + .5)}h.25z`);
}
function pic(x, y, w, h, k) {
  const inner = [pa('lf ns', `M${x} ${y + h}l${w * .35} -${h * .55}l${w * .25} ${h * .3}l${w * .2} -${h * .2}l${w * .2} ${h * .45}z`) + el('sun ns', x + w * .75, y + h * .3, h * .14),
    rc('fb', x + w * .35, y + h * .55, w * .3, h * .35, .05) + el('rd', x + w * .5, y + h * .38, w * .12) + el('gd', x + w * .38, y + h * .45, w * .1) + el('bl', x + w * .62, y + h * .45, w * .1),
    pa('bl ns', `M${x} ${y + h * .75}h${w}v${h * .25}h-${w}z`) + pa('cr', `M${x + w * .5} ${y + h * .2}v${h * .5}h-${w * .3}z`) + pa('wd', `M${x + w * .2} ${y + h * .72}h${w * .55}l-${w * .08} ${h * .12}h-${w * .4}z`),
    el('rd', x + w * .35, y + h * .45, w * .2) + el('gd', x + w * .62, y + h * .55, w * .16) + el('bl', x + w * .45, y + h * .72, w * .1)][(k + L.pk) % 4];
  return rc('wdd', x - .14, y - .14, w + .28, h + .28, .05) + rc('cr', x, y, w, h, 0) + inner;
}
const rugR = (x, y, w, h, pat = 'o-zig') => rc('fb', x, y, w, h, .3) + rc('fb2', x + .3, y + .3, w - .6, h - .6, .15) + `<rect x="${n2(x + .3)}" y="${n2(y + .3)}" width="${n2(w - .6)}" height="${n2(h - .6)}" fill="url(#${pat})"/>` +
  pa('ln fringe', `M${n2(x + .2)} ${n2(y)}${Array.from({ length: Math.floor(w / .35) }, () => 'v-.25m.35 .25').join('')}M${n2(x + .2)} ${n2(y + h)}${Array.from({ length: Math.floor(w / .35) }, () => 'v.25m.35-.25').join('')}`);
const rugE = (cx, cy, rx, ry) => el('fb', cx, cy, rx, ry) + el('fb2', cx, cy, rx * .85, ry * .82) + el('fb ln dash', cx, cy, rx * .65, ry * .6) + el('fb', cx, cy, rx * .3, ry * .26);
const trunk = (x, by, w, h) => pa('wd', `M${n2(x)} ${n2(by)}v-${n2(h * .65)}q${n2(w / 2)}-${n2(h * .7)} ${n2(w)} 0v${n2(h * .65)}z`) + pa('ln', `M${n2(x)} ${n2(by - h * .65)}h${n2(w)}`) +
  rc('gd', x + w * .2, by - h * 1.05, .22, h * 1.05, .02) + rc('gd', x + w * .8 - .22, by - h * 1.05, .22, h * 1.05, .02) + rc('gd', x + w / 2 - .15, by - h * .72, .3, .3, .05);
const cbox = (x, by, w, h) => rc('cb', x, by - h, w, h, .04) + rc('cb2', x - .08, by - h - .08, w + .16, .3, .04) + rc('tp ns', x + w / 2 - .12, by - h - .08, .24, h + .08, 0) + rc('cr ns', x + .25, by - h * .55, w * .35, h * .2, .02);
const tree = (cx, by, s) => rc('wdd', cx - .3 * s, by - 3.5 * s, .6 * s, 3.5 * s, .1) + Array.from({ length: 9 }, (_, i) => el(i % 3 ? 'bloom' : 'bloom2', cx + Math.cos(i * .8) * 1.5 * s, by - 4.6 * s + Math.sin(i * .8) * .9 * s, 1 * s)).join('');
const flowers = (x, by, w, r) => { let s = ''; for (let fx = x; fx < x + w; fx += .55) { const h = .5 + r() * .6; s += pa('lf ln', `M${n2(fx)} ${n2(by)}v-${n2(h)}`) + `<circle cx="${n2(fx)}" cy="${n2(by - h)}" r=".2" fill="${BOOKC[Math.floor(r() * 7)]}"/>` } return s };

// muebles, en las coordenadas de la habitación del motor (engine.js PIECES): las superficies quedan justo donde el motor
// deja los objetos (una fila de objetos de pie sobre una balda en y=2 ocupa y=0..2)
const plank = (x, y, w) => rc('wd', x, y - .05, w, .24, .04);
const BACK = {
  bookcase: (x, r) => rc('wdd', x + .15, -2.4, 5.7, 9.4, .08) + [2, 4, 6].map(ys => rc('dk ns', x + .45, ys - 1.85, 5.1, 1.85, 0) + stuff(x + .55, ys, 4.9, 1.45, r) + plank(x + .3, ys, 5.4)).join('') + rc('wd', x, -2.6, 6, .35, .05),
  shelves: (x, r) => (L.shelf === 'beach' ? rc('wdl', x + .2, -1.6, 5.6, 8.6, .05) + pa('ln', `M${n2(x + 1.6)} -1.6v8.6M${n2(x + 3)} -1.6v8.6M${n2(x + 4.4)} -1.6v8.6`) +
    Array.from({ length: 6 }, (_, i) => pa(i % 2 ? 'cr' : 'fb', `M${n2(x + i)} -.5h1v1q-.5 .45-1 0z`)).join('') : '') + [2, 5].map(ys => stuff(x + .4, ys, 2.2 + r() * 2.5, .9, r) + plank(x + .15, ys, 5.7) + pa('wdd', `M${n2(x + .7)} ${n2(ys + .2)}v.5l.5-.5zM${n2(x + 5.3)} ${n2(ys + .2)}v.5l-.5-.5z`)).join(''),
  // taller: tablero de herramientas y balda; banco de trabajo
  pegboard: (x, r) => rc('peg', x + .4, -2.3, 5.2, 5.4, .1) + `<rect x="${n2(x + .4)}" y="-2.3" width="5.2" height="5.4" fill="url(#o-peg)"/>` + tools(x + .9, -.2, r) + plank(x + .2, 4, 5.6) +
    pa('wdd', `M${n2(x + .7)} 4.2v.5l.5-.5zM${n2(x + 5.3)} 4.2v.5l-.5-.5z`),
  workbench: (x, r) => rc('peg', x + .6, -1, 4.8, 3.6, .1) + `<rect x="${n2(x + .6)}" y="-1" width="4.8" height="3.6" fill="url(#o-peg)"/>` + tools(x + 1, -.5, r) +
    rc('wdd', x + .3, 4.2, .4, 2.8, 0) + rc('wdd', x + 5.3, 4.2, .4, 2.8, 0) + rc('wd', x + .3, 6, 5.4, .25, 0) + rc('wd', x, 3.85, 6, .45, .05) + rc('mt', x + 4.7, 3.3, .9, .55, .05),
  // cuarto de juegos: pizarra con dibujos de tiza y mesita
  chalkboard: (x, r) => rc('wdl', x + .45, -1.55, 5.1, 3.9, .1) + rc('chalk', x + .65, -1.35, 4.7, 3.5, .05) +
    pa('chalkln', `M${n2(x + 1.2)} 1.3l.4-1.2.4 1.2M${n2(x + 1.35)} .9h.5M${n2(x + 2.3)} .1h.5q.3 0 .3.3t-.3.3h-.5v.6h.5q.3 0 .3-.3M${n2(x + 3.8)} .3a.5 .5 0 1 0 0 .8`) +
    `<circle class="chalkln" cx="${n2(x + 4.6)}" cy=".3" r=".3"/>` + pa('chalkln', `M${n2(x + 4.3)} 1.9l.5-.45.5.45`) + rc('wd', x + .4, 2.2, 5.2, .2, .05) +
    rc('fb2', x + .6, 4.2, .3, 2.8, 0) + rc('fb2', x + 5.1, 4.2, .3, 2.8, 0) + rc('fb', x + .2, 3.85, 5.6, .4, .1),
  // tienda: escaparate con toldo; mostrador con caja registradora
  shopwindow: (x, r, lit) => win(x + 1, .5, 4, 2.9, lit, false) + Array.from({ length: 6 }, (_, i) => pa(i % 2 ? 'cr' : 'fb', `M${n2(x + i)} -.6h1v1q-.5 .45-1 0z`)).join('') +
    rc('wdl', x + .3, 4.2, 5.4, 2.8, .05) + rc('wd', x + .1, 3.85, 5.8, .4, .05) + pa('ln', `M${n2(x + 3)} 4.4v2.4`),
  shopcounter: (x, r) => rc('cr', x + 1, -.4, 4, 1.3, .2) + pa('fb', `M${n2(x + 1.4)} .25h3.2`) + rc('wdl', x, 3.2, 6, 3.8, .05) +
    Array.from({ length: 6 }, (_, i) => rc(i % 2 ? 'fb' : 'fb2', x + .15 + i * .95, 3.5, .8, 3.2, .05)).join('') + rc('wd', x - .05, 2.9, 6.1, .35, .05) +
    rc('mt', x + 4.3, 1.7, 1.4, 1.2, .1) + rc('dk', x + 4.5, 1.1, 1, .6, .05),
  // playa: caseta de rayas; duna con tabla de surf o salvavidas
  hut: (x, r) => rc('cr', x + .9, .9, 4.2, 6.1, .05) + [1, 2, 3].map(i => rc('fb', x + .9 + i * 1.05 - .52, .9, .52, 6.1, 0)).join('') + pa('fb2', `M${n2(x + .5)} 1L${n2(x + 3)} -.9L${n2(x + 5.5)} 1z`) +
    rc('wd', x + 2.2, 3, 1.6, 4, .1) + el('gd', x + 3.5, 4.6, .1),
  dune: (x, r) => pa('sand2', `M${n2(x - .4)} 7.1q3.4-2.2 6.8 0z`) + (r() < .5 ? `<ellipse class="fb" cx="${n2(x + 2)}" cy="2.6" rx=".75" ry="3.4" transform="rotate(12 ${n2(x + 2)} 2.6)"/>` + pa('ln', `M${n2(x + 2.1)} -.4l-.3 6`)
    : rc('wd', x + 4.3, .2, .3, 6.8, .05) + `<circle class="buoy" cx="${n2(x + 4.45)}" cy="1.6" r=".85"/>`) + el('cr', x + 1, 6.6, .3, .18),
  window: (x, r, lit) => win(x + 1, -1.6, 4, 5, lit) + rc('wd', x + .05, 3.8, 5.9, .3, .05) + rc('mt', x + 1.2, 4.6, 3.6, 1.8, .2) + pa('gr', `M${n2(x + 1.8)} 4.8v1.4M${n2(x + 2.4)} 4.8v1.4M${n2(x + 3)} 4.8v1.4M${n2(x + 3.6)} 4.8v1.4M${n2(x + 4.2)} 4.8v1.4`),
  mantel: (x, r, lit) => { lit.push(el('glow ns', x + 3, 5.8, 3)); return rc('brick', x + .5, 2.2, 5, 4.8, .05) + `<rect x="${x + .5}" y="2.2" width="5" height="4.8" fill="url(#o-brk)"/>` + rc('dk', x + 1.6, 3.6, 2.8, 3.4, .9) +
    pa('fire ns', `M${n2(x + 2.3)} 6.9q-.2-1.1 .4-1.6q0 .7 .4 .7q-.1-1 .5-1.4q.2 .9 .6 1.1q.3 .7-.1 1.2z`) + rc('wdd', x, 1.9, 6, .4, .05) + pic(x + 1.4, -2.3, 3.2, 1.8, 2) },
  sideboard: (x, r) => rc('wdd', x + .5, 6.2, .22, .8, 0) + rc('wdd', x + 5.28, 6.2, .22, .8, 0) + rc('wd', x + .2, 4, 5.6, 2.3, .1) + pa('ln', `M${x + 2.1} 4.2v1.9M${x + 3.9} 4.2v1.9`) +
    el('gd', x + 1.6, 5.2, .08) + el('gd', x + 3, 5.2, .08) + el('gd', x + 4.4, 5.2, .08) + rc('wdd', x, 3.85, 6, .3, .05) + pic(x + 1.5, -1.6, 3, 1.8, 1),
  counter: (x, r) => { let s = rc('wdl', x, 3.2, 6, 3.8, .05); for (let i = 0; i < 3; i++) s += rc('wd', x + i * 2 + .15, 3.5, 1.7, 3.2, .08) + el('mt', x + i * 2 + 1.55, 5, .08);
    return s + rc('mt', x - .05, 2.9, 6.1, .35, .05) + rc('wd', x + .3, -2.4, 5.4, 1.8, .08) + pa('ln', `M${x + 3} -2.3v1.6`) + pa('ln thick metal', `M${x + 4.6} 2.9v-.8h.5`) },
  door: (x, r) => rc('wdd', x + .8, -2.4, 4.4, 9.4, .05) + rc('wd', x + 1, -2.2, 4, 9.2, .05) + rc('wdl', x + 1.4, -1.8, 3.2, 3, .1) + rc('sk', x + 1.7, -1.5, 2.6, 2.4, .2) +
    rc('wdl', x + 1.4, 2.4, 3.2, 3.8, .1) + el('gd', x + 4.5, 2, .14) + rc('fb', x + .6, 6.6, 4.8, .7, .2),
  wardrobe: (x, r) => rc('wd', x + .4, -2.4, 5.2, 9.1, .1) + rc('wdd', x + .2, -2.6, 5.6, .35, .05) + pa('ln', `M${x + 3} -2.2v8.8`) + el('mirror', x + 1.7, 2, .9, 2.6) +
    el('gd', x + 2.7, 2.4, .1) + el('gd', x + 3.3, 2.4, .1) + rc('wdd', x + .6, 6.7, .3, .3, 0) + rc('wdd', x + 5.1, 6.7, .3, .3, 0),
  tub: (x, r) => pa('cr', `M${x + .1} 4h5.8q0 2.4-1.8 2.4h-2.2q-1.8 0-1.8-2.4z`) + rc('cr', x, 3.85, 6, .3, .12) + pa('gd', `M${x + .9} 6.2l-.3 .8h.5zM${x + 5.1} 6.2l.3 .8h-.5z`) +
    pa('ln thick metal', `M${x + 5.5} 3.85v-1.2h-.7v.3`) + el('wh', x + 2, 3.8, .35) + el('wh', x + 2.7, 3.7, .45) + el('wh', x + 3.4, 3.8, .3) + rc('mt', x + .4, -1.4, 2.6, .12, .05) + rc('fb', x + .6, -1.3, 1, 2, .1),
  sink: (x, r) => el('mirror', x + 3, -.8, 1.3, 1.6) + rc('cr', x + 2.6, 4.4, .8, 2.6, .1) + pa('cr', `M${x + 1} 3.9h4q0 1-2 1t-2-1z`) + rc('cr', x + .95, 3.8, 4.1, .25, .1) + pa('ln thick metal', `M${x + 3} 3.8v-.5h.4`),
  trunk: (x, r) => trunk(x + .3, 7, 5.4, 3.2) + pic(x + 1.6, -1.8, 2.8, 1.8, 3),
  fence: (x, r) => Array.from({ length: 8 }, (_, i) => pa('cr', `M${n2(x + .1 + i * .75)} 5.6v-3.6l.27-.4.27 .4v3.6z`)).join('') + rc('cr', x, 2.6, 6, .2, 0) + rc('cr', x, 4.6, 6, .2, 0) +
    rc('soil ns', x, 5.6, 6, 1.4, .3) + flowers(x + .3, 6.4, 5.4, r),
};
const MID = {
  table: (r, w, cloth = w === 2 || r() < .3) => rc('wdd', 3.5, 14, .32, 3, .05) + rc('wdd', 14.2, 14, .32, 3, .05) + rc('wdd', 8.8, 14, .3, 2.6, .05) + rc('wd', 3, 13.9, 12, .6, .1) + rc('wdl', 3, 8.6, 12, 5.6, .4) +
    (cloth ? rc('ckb', 3.3, 8.4, 11.4, 6.3, .1) + `<rect x="3.3" y="8.4" width="11.4" height="6.3" fill="url(#o-ck)"/>` + pa('ln', 'M3.3 14.7q.4 .35 .8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0') : pa('gr', 'M3.4 10.5h11.2M3.4 12.4h11.2')),
  bed: () => { let q = ''; for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) q += rc((i + j) % 2 ? 'fb' : 'fb2', 3.2 + i * 1.45, 11.4 + j * 1.35, 1.45, 1.35, 0);
    return rc('wdd', 2.7, 6.6, 12.6, 3.6, .9) + rc('wd', 3, 7, 12, 2.8, .7) + rc('cr', 3, 9, 12, 8, .4) + el('cr', 6, 10.2, 2.2, .8) + el('cr', 12, 10.2, 2.2, .8) + q + pa('ln', 'M3.2 11.4h11.6') + rc('wdd', 2.7, 16.6, 12.6, .8, .3) },
  sofa: () => rc('wdd', 4, 14.2, .3, .5, 0) + rc('wdd', 13.7, 14.2, .3, .5, 0) + rc('fb', 3.4, 8.2, 11.2, 4, .8) + el('fb2', 6.4, 10, 1.8, .9) + el('fb2', 11.6, 10, 1.8, .9) +
    rc('fb2', 4.9, 11.2, 8.2, 3, .3) + pa('ln', 'M9 11.4v2.6') + rc('fb', 3, 9.6, 2, 4.8, .7) + rc('fb', 13, 9.6, 2, 4.8, .7) + rugE(9, 16, 6, 1.2),
  // alfombra: redonda, de cuadros, de rombos o de baldosas, cada vez una
  rug: r => [() => rugE(9, 13, 6.3, 4.2), () => rc('ckb', 3, 9, 12, 8, .1) + '<rect x="3" y="9" width="12" height="8" fill="url(#o-ck)"/>', () => rugR(3, 9.2, 12, 7.6, 'o-zig'), () => rugR(3, 9.2, 12, 7.6, 'o-ck')][Math.floor(r() * 4)](),
  bench: () => rc('wdd', 4.6, 12.2, .3, 2, 0) + rc('wdd', 13.1, 12.2, .3, 2, 0) + [9, 10.2, 11.4].map(y => rc('wd', 4, y, 10, .7, .15)).join('') + rc('wd', 3.8, 11.9, 10.4, .5, .12),
  // taller: banco de carpintero con tornillo de banco; lona con manchas de pintura
  worktable: () => rc('wdd', 3.5, 14, .42, 3, .05) + rc('wdd', 14.1, 14, .42, 3, .05) + rc('wd', 3.4, 15.6, 11.2, .3, 0) + rc('wd', 3, 13.9, 12, .6, .1) + rc('wdl', 3, 8.6, 12, 5.5, .15) +
    pa('gr', 'M3.2 10.4h11.6M3.2 12.2h11.6') + rc('mt', 13.4, 8.1, 1.8, .9, .1) + rc('mt', 14, 7.6, .6, 1.8, .05) + pa('ln thick metal', 'M13.2 8.6h-.9'),
  tarp: r => rc('cr', 3, 9.2, 12, 7.6, .2) + pa('gr', 'M3 12.6q6 .7 12 0M7 9.2q.4 4 0 7.6M11 9.2q-.4 4 0 7.6') + [0, 1, 2, 3].map(() => el(['rd', 'bl', 'gd', 'lf'][Math.floor(r() * 4)] + ' ns', 4 + r() * 10, 10 + r() * 6, .4 + r() * .5, .25 + r() * .3)).join(''),
  // cuarto de juegos: alfombra con carretera; tienda india sobre una alfombra redonda
  playmat: () => rc('mat', 3, 9.2, 12, 7.6, .5) + pa('road', 'M3.6 12.6h4.2q1.6 0 1.6 1.6v2.6M9.4 14.2q0-1.6 1.6-1.6h3.4M9.4 12.6V9.4') + pa('roadd', 'M3.6 12.6h4.2q1.6 0 1.6 1.6v2.6M9.4 14.2q0-1.6 1.6-1.6h3.4M9.4 12.6V9.4') +
    rc('rd', 4.4, 10, 1.2, 1, .05) + pa('bl', 'M4.2 10.1l1-.8 1 .8z') + rc('gd', 12, 14.6, 1.2, 1, .05) + pa('rd', 'M11.8 14.7l1-.8 1 .8z') + el('lf ns', 13.4, 10.4, .7),
  tent: () => rugE(8, 13.2, 5.4, 3.6) + pa('ln thick wdline', 'M11.9 7.6L12.6 8.8M13.3 7.6L12.6 8.8') + pa('fb', 'M10 16.5L12.6 8.6L15.2 16.5z') + pa('fb2', 'M11.9 16.5L12.6 12.4L13.3 16.5z') +
    pa('ln', 'M10.8 14h3.6M11.3 12.2h2.6') + pa('gd', 'M12.6 8.6V7.4l.9.4-.9.4'),
  // tienda: puesto con faldón de rayas
  stall: () => rc('wdd', 3.5, 14, .32, 3, .05) + rc('wdd', 14.2, 14, .32, 3, .05) + rc('wd', 3, 13.9, 12, .4, .1) + rc('wdl', 3, 8.6, 12, 5.5, .3) +
    Array.from({ length: 12 }, (_, i) => rc(i % 2 ? 'fb' : 'cr', 3 + i, 14.2, 1, 1.4, 0)).join('') + pa('ln', 'M3 15.6h12'),
  // playa: toalla de rayas; castillo de arena
  towel: r => { const y = 9.4 + r() * .6; return rc('fb', 3.4, y, 11.2, 7, .3) + [1, 3.2, 5.4].map(d => rc('cr', 3.4, y + d, 11.2, .7, 0)).join('') + pa('ln fringe', `M3.8 ${n2(y)}${'v-.25m.35 .25'.repeat(30)}`) },
  sandcastle: () => pa('sand2', 'M3.4 16.9q5.6-2.6 11.2 0z') + rc('sand2', 6.6, 11.2, 1.5, 4.6, .1) + rc('sand2', 10, 11.2, 1.5, 4.6, .1) + rc('sand2', 7.8, 12.6, 2.6, 3.4, .05) +
    pa('ln', 'M6.6 11.2v-.5h.5v.5h.5v-.5h.5v.5M10 11.2v-.5h.5v.5h.5v-.5h.5v.5M8.6 16v-1.4a.5 .5 0 0 1 1 0V16') + pa('ln', 'M7.35 11.2v-1.6') + pa('rd', 'M7.35 9.6h.9l-.9.4z') + at(13.6, 16.4, .9, P.duck),
};
const SIDE = {
  chair: (x, r) => at(x + 1.5, 14.5, 2.17, P.chair, x > 0),
  armchair: x => rc('wdd', x + .4, 13.8, .25, .6, 0) + rc('wdd', x + 2.35, 13.8, .25, .6, 0) + rc('fb', x + .2, 8.6, 2.6, 3.8, .7) + rc('fb2', x + .3, 11.9, 2.4, 2, .3) + rc('fb', x, 10.4, .6, 3.5, .3) + rc('fb', x + 2.4, 10.4, .6, 3.5, .3),
  plant: (x, r) => at(x + 1.5, 13, 1.5, r() < .5 ? P.plant : P.fern),
  boxes: x => cbox(x + .15, 15, 2.7, 2.6) + cbox(x + .4, 12.4, 2.2, 2.2),
  nightstand: x => rc('wd', x + .2, 11, 2.6, 3.4, .1) + pa('ln', `M${x + .4} 12.4h2.2`) + el('gd', x + 1.5, 11.8, .09) + el('gd', x + 1.5, 13.3, .09) + rc('wdd', x + .3, 14.4, .25, .4, 0) + rc('wdd', x + 2.45, 14.4, .25, .4, 0),
  lamp: (x, r, lit) => { lit.push(el('glow ns', x + 1.5, 8, 2.6)); return at(x + 1.5, 13, 1.5, P.lamp) },
  barrel: x => rc('wd', x + .5, 10.2, 2, 4.6, .6) + pa('gr', `M${x + 1.1} 10.4v4.2M${x + 1.5} 10.3v4.4M${x + 1.9} 10.4v4.2`) + rc('mt', x + .42, 10.9, 2.16, .26, .05) + rc('mt', x + .42, 13.9, 2.16, .26, .05),
  toolbox: x => cbox(x + .4, 12.4, 2.2, 2.2) + rc('rd', x + .2, 13.3, 2.6, 1.5, .12) + rc('mt', x + .2, 13.3, 2.6, .35, .05) + pa('ln thick metal', `M${x + 1} 13.3v-.5h1v.5`),
  rockinghorse: x => pa('ln thick wdline', `M${x + .1} 14.3q1.4 1 2.8 0M${x + .8} 14.6l.2-2.2M${x + 2.2} 14.6l-.2-2.2`) + el('wdl', x + 1.5, 12.2, 1.1, .5) +
    pa('wdl', `M${x + 2.2} 12.1l.5-1.7q.4-.4.9-.1l.3.6-.7.2-.3 1.2z`) + pa('fb', `M${x + 2.5} 10.6l-.5 1.2.4.1zM${x + .5} 12.1l-.6.9.7-.2z`) + el('dk', x + 3.05, 10.9, .06),
  beanbag: x => el('fb', x + 1.5, 13.4, 1.45, 1.15) + el('fb2', x + 1.4, 12.8, .85, .45) + pa('ln', `M${x + .5} 13.6q1 .5 2 0`),
  crate: (x, r) => cbox(x + .15, 15, 2.7, 2.6) + rc('wd', x + .3, 12.2, 2.4, 1.8, .05) + pa('ln', `M${x + .3} 12.8h2.4M${x + .3} 13.4h2.4`) +
    [0, 1, 2].map(i => el(['rd', 'gd', 'lf', 'or'][Math.floor(r() * 4)], x + .75 + i * .75, 11.95, .36)).join(''),
  parasol: (x, r) => rc('cr', x + 1.44, 9.4, .12, 5.4, .02) + pa('fb', `M${x - .7} 9.8q2.2-2.4 4.4 0z`) + pa('cr', `M${x + .75} 9.8q.75-2.2 .75-2.2q0 0 .75 2.2z`) + el('sand2', x + 1.5, 14.8, .6, .15),
  deckchair: x => pa('ln thick wdline', `M${x + .3} 14.6l2.2-4.2M${x + 2.7} 14.6l-1.6-2.4M${x + .9} 13.4h1.4`) + pa('fb', `M${x + .7} 13.7l1.9-3.6.4.2-1.7 3.4z`) + pa('fb2', `M${x + .7} 13.7l.6-1.1h1.4l-.7 1.1z`),
  bucket: x => pa('rd', `M${x + .8} 12.6h1.6l-.25 2h-1.1z`) + pa('ln', `M${x + .8} 12.6q.8-.9 1.6 0`) + pa('ln thick wdline', `M${x + 2.4} 14.6l.5-1.8`) + pa('bl', `M${x + 2.75} 13l.5-.6.2.8z`) + el('sand2', x + 1.6, 14.7, 1.1, .2),
};
// Cada estancia tiene sus papeles de pared, suelos y paletas [pared, tela] (se elige uno de cada al montar el nivel), lo que hay en
// las baldas, los trastos que pueden quedar por el suelo de delante y su ambiente: al aire libre (jardín, playa), con bombillas,
// con tejado o con mascota propia. Las mismas claves que ROOM_KIT en engine.js.
const LOOK = [
  { wall: ['o-str', 'o-dia'], floor: ['o-chk', 'o-pln'], pal: [['#F6C9A8', '#B5653B'], ['#F3E1B8', '#3D6FB6'], ['#E8D3E6', '#6E4A80']], shelf: 'books', props: ['rack', 'umbr'] }, // recibidor
  { wall: ['o-tile', 'o-dot'], floor: ['o-chk', 'o-sml'], pal: [['#C8E6C9', '#2E7D32'], ['#FFE7B3', '#C8553D'], ['#CFE3F5', '#2F6FA8']], shelf: 'jars', props: ['broom'], bulb: 1 }, // cocina
  { wall: ['o-dot', 'o-str'], floor: ['o-pln', 'o-par'], pal: [['#F3D5B5', '#8E3B2E'], ['#E6E0F5', '#5B4A9E'], ['#F7E9C8', '#2E7D6B']], shelf: 'plates', props: ['umbr'] }, // comedor
  { wall: ['o-str', 'o-dia', 'o-flw'], floor: ['o-pln', 'o-par'], pal: [['#D6DCEB', '#4B5D8E'], ['#F4D9C6', '#A0453A'], ['#DCEBD5', '#3E7A50']], shelf: 'books', props: ['globe'] }, // salón
  { wall: ['o-pnl', 'o-str'], floor: ['o-pln', 'o-par'], pal: [['#E6CCB2', '#7F5539'], ['#D9E2D0', '#3E5C3A'], ['#E9D9C9', '#7A2E3A']], shelf: 'books', props: ['globe', 'ladder'] }, // biblioteca
  { wall: ['o-brk', 'o-pnl'], floor: ['o-pln', 'o-cnc'], pal: [['#EAD9B0', '#8C6A2E'], ['#DADADA', '#5A6B7A']], shelf: 'boxes', props: ['bike', 'ladder'], bulb: 1 }, // trastero
  { wall: ['o-dot', 'o-flw', 'o-str'], floor: ['o-pln', 'o-par'], pal: [['#EBD3EA', '#7B3F78'], ['#D3E6F2', '#3D6F9E'], ['#F6E2C4', '#C0603A']], shelf: 'books', props: ['rack'] }, // dormitorio
  { wall: ['o-tile', 'o-dia'], floor: ['o-sml', 'o-chk'], pal: [['#C5ECEE', '#1F7A80'], ['#F7D6E0', '#B04A70'], ['#E3F0D6', '#4E8A3A']], shelf: 'towels', props: [], pet: 'duck' }, // baño
  { wall: ['o-pln', 'o-vpl'], floor: ['o-pln', 'o-par'], pal: [['#F5D6A3', '#9C5B13'], ['#E3D3C0', '#6B4A8A']], shelf: 'books', props: ['rock', 'globe'], bulb: 1, roof: 1 }, // desván
  { out: 'garden', floor: ['o-gras'], pal: [['#CFEBC5', '#E58BBA'], ['#D8EEC0', '#E0A030']], shelf: 'pots', props: ['bird', 'broom'], pet: 'can' }, // jardín
  { wall: ['o-peg', 'o-brk', 'o-vpl'], floor: ['o-cnc', 'o-pln'], pal: [['#D8D2C4', '#C8553D'], ['#CBD8DC', '#2F6FA8'], ['#E4D6B8', '#3E7A50']], shelf: 'cans', props: ['ladder', 'bike', 'broom'], bulb: 1 }, // taller
  { wall: ['o-flw', 'o-dot', 'o-str'], floor: ['o-chk', 'o-sml'], pal: [['#FFE3A3', '#3F6FD8'], ['#D7F0E4', '#E8505B'], ['#E8DDF8', '#E8902A']], shelf: 'toys', props: ['globe'], flags: 1 }, // cuarto de juegos
  { wall: ['o-str', 'o-tile'], floor: ['o-chk', 'o-pln'], pal: [['#FBE6C8', '#2E7D6B'], ['#F3D3D3', '#B23A48'], ['#DDE8F3', '#2F5F9E']], shelf: 'jars', props: ['umbr', 'broom'], flags: 1 }, // tienda
  { out: 'beach', floor: ['o-sand'], pal: [['#BFE8F2', '#E8505B'], ['#C9E6F7', '#2F9E8F'], ['#F2E2B8', '#3D6FB6']], shelf: 'beach', props: [], pet: 'duck' }, // playa
];
function scene(room, seed, under = '') {
  const r = rng(seed ^ room.deco), w = room.w, V = LOOK[w], { RW, RH } = room, lit = [], x0 = -40, x1 = RW + 40, y0 = -40, y1 = RH + 40, pick = a => a[Math.floor(r() * a.length)];
  L.pk = Math.floor(r() * 4); L.shelf = V.shelf;
  const [t1, t2] = pick(V.pal);
  let s = '';
  if (V.out) s += rc('sk ns', x0, y0, x1 - x0, 7.5 - y0, 0) + `<g class="day">${el('sun ns', RW * (.2 + r() * .6), -1, .8)}</g>` + el('cloud ns', 3 + r() * 3, -.5, 1.4, .45) + el('cloud ns', RW * (.5 + r() * .3), 1, 1.1, .35);
  if (V.out === 'garden') s += pa('hill ns', `M${x0} 6Q${n2(RW * (.2 + r() * .2))} 2 ${n2(RW * .55)} 5.5T${x1} 4V7.5H${x0}Z`);
  if (V.out === 'beach') s += rc('sea ns', x0, 3.2, x1 - x0, 4.4, 0) + pa('wave', `M${x0} 4.4${'q1 -.4 2 0t2 0'.repeat(Math.ceil((x1 - x0) / 4))}`) + pa('wave', `M${x0} 6.2${'q1 -.4 2 0t2 0'.repeat(Math.ceil((x1 - x0) / 4))}`) +
    `<g transform="translate(${n2(RW * (.25 + r() * .5))} 3.2)">${pa('cr', 'M-1.2 0h2.4l-.4.5h-1.6z') + pa('cr', 'M0 0v-1.4l.9 1.2z')}</g>`;
  if (!V.out) s += rc('wl ns', x0, y0, x1 - x0, 7 - y0, 0) + `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${7 - y0}" fill="url(#${pick(V.wall)})"/>`;
  s += rc(V.out === 'beach' ? 'sand ns' : 'fl ns', x0, 7, x1 - x0, y1 - 7, 0) + `<rect x="${x0}" y="7" width="${x1 - x0}" height="${y1 - 7}" fill="url(#${pick(V.floor)})"/>`;
  if (V.out === 'beach') s += pa('foam', `M${x0} 7.1${'q.5 .3 1 0t1 0'.repeat(Math.ceil((x1 - x0) / 2))}`);
  if (!V.out) s += rc('wdl', x0, 6.75, x1 - x0, .35, 0); // zócalo
  if (V.roof) s += pa('roof', `M${x0} ${y0}H4L${x0} 3ZM${x1} ${y0}H${RW - 4}L${x1} 3Z`) + pa('cobweb ln', 'M0 -2l1.6 1.6M0 -1.3q.5 0 .6 .6');
  if (!V.out && r() < .7) s += at(r() < .5 ? 1.1 : RW - 1.1, -1.4, .75, P.clock);
  // banderines de fiesta colgados de lado a lado
  if (V.flags) s += pa('ln', `M0 -.2Q${RW / 2} 1.4 ${RW} -.2`) + Array.from({ length: Math.floor(RW / 1.2) }, (_, i) => { const fx = .6 + i * 1.2, fy = -.2 + .8 * (1 - ((fx - RW / 2) / (RW / 2)) ** 2);
    return `<path d="M${n2(fx - .35)} ${n2(fy - .05)}h.7l-.35 .75z" fill="${BOOKC[i % 7]}"/>` }).join('');
  // relleno que asoma por detrás de los muebles (en coordenadas del motor: deshace el espejo)
  if (under) s += room.mirror ? `<g transform="translate(${RW} 0) scale(-1 1)">${under}</g>` : under;
  // muebles: la misma lista que usó el motor para repartir los objetos; los del suelo se dibujan en su banda
  room.pieces.forEach(({ k, x, y, at: kind }) => {
    if (kind === 'back') return s += BACK[k](x, r, lit);
    const pl = [], tf = `translate(${kind === 'mid' ? x - 3 : 0} ${y - 8})`, g = kind === 'mid' ? MID[k](r, w) : SIDE[k](x, r, pl);
    s += `<g transform="${tf}">${g}</g>`; if (pl.length) lit.push(`<g transform="${tf}">${pl.join('')}</g>`) });
  // trastos de la estancia en las esquinas de delante, la mascota dormida y algo de suelo
  const fy = RH - 1.4, cx = 2 + r() * (RW - 4), corner = cx > RW / 2 ? 2.5 : RW - 2.5;
  if (V.props.length && r() < .8) s += at(RW - corner, fy + .9, .8, P[pick(V.props)], r() < .5);
  if (V.out !== 'beach') { const cats = ['#E8A05C', '#9AA0A6', '#4A3B36', '#F2E6D8']; s += `<g style="--cat:${pick(cats)}">${at(cx, fy, 1.1, P.cat, r() < .5)}</g>` }
  if (V.pet) s += at(corner, fy + .2, 1.1, P[V.pet]);
  if (V.bulb) for (let bx = RW / 6; bx < RW; bx += RW / 3) s += at(bx, -2, 1, P.bulb), lit.push(el('glow ns', bx, -1.2, 3));
  return `<g class="pal" style="--t1:${t1};--t2:${t2}"${room.mirror ? ` transform="translate(${RW} 0) scale(-1 1)"` : ''}>${s}${rc('nite ns', x0, y0, x1 - x0, y1 - y0, 0)}<g class="lit">${lit.join('')}</g></g>`;
}

// Cada dibujo del catálogo es un <symbol> que se pone con <use>: debajo una copia oscura desplazada (el canto), encima el
// dibujo con su contorno y por último un brillo (degradado de claro arriba a sombra abajo) sobre las mismas formas.
const ITEM_DEFS = '<style>.sym.gls.gls * { fill: url(#o-gl) }</style><defs><linearGradient id="o-gl" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/>' +
  '<stop offset=".62" stop-color="#2E2233" stop-opacity="0"/><stop offset="1" stop-color="#2E2233" stop-opacity=".32"/></linearGradient>' +
  ITEM_SVG.map((d, k) => `<symbol id="o-c${k}" viewBox="0 0 24 24" overflow="visible"><g class="sym sd" transform="translate(.45 .9)">${d}</g><g class="sym">${d}</g><g class="sym gls">${d}</g></symbol>`).join('') + '</defs>';

// lo que hay bajo el dedo: el objeto de más arriba cuyo círculo contiene el punto; si ese está tapado y otro libre también
// lo contiene, el libre (el dedo no tiene que ser preciso)
function itemAt(ux, uy) {
  if (uy < L.VY) return -1;
  const x = (ux - C.tx) / C.k, y = (uy - C.ty) / C.k;
  const hit = drawOrder().reverse().filter(i => { const [cx, cy] = posOf(i), r = .4 * sizeOf(i); return (x - cx) ** 2 + (y - cy) ** 2 <= r * r });
  return hit.find(i => canTap(st, i)) ?? hit[0] ?? -1;
}
// Un dedo arrastra, dos pellizcan, la rueda del ratón acerca; un toque quieto (menos de 12 px) coge lo que hay debajo.
// Doble toque en el suelo vacío o el botón ⤢: ver toda la estancia. Ni arrastrar ni pellizcar cogen nada.
function gestures(svg) {
  const pt = e => [e.clientX, e.clientY], upp = () => L.w / (svg.getBoundingClientRect().width || L.w);
  const two = () => { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m: toUnits((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) } };
  const startPan = p => { gest.x0 = p[0]; gest.y0 = p[1]; gest.tx = C.tx; gest.ty = C.ty };
  svg.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, pt(e)); try { svg.setPointerCapture(e.pointerId) } catch (_) {}
    if (ptrs.size === 1) { gest = { moved: false, multi: false }; startPan(pt(e)) }
    else if (gest) { gest.multi = gest.moved = true; const t = two(); gest.pinch = { ...t, k: C.k, rx: (t.m[0] - C.tx) / C.k, ry: (t.m[1] - C.ty) / C.k } }
  });
  svg.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId) || !gest) return; ptrs.set(e.pointerId, pt(e));
    if (ptrs.size >= 2 && gest.pinch) { const t = two(), q = gest.pinch; C.k = Math.min(L.kmax, Math.max(L.kmin, q.k * t.d / q.d)); C.tx = t.m[0] - q.rx * C.k; C.ty = t.m[1] - q.ry * C.k; return clampCam() }
    if (ptrs.size === 1) { const [x, y] = pt(e);
      if (!gest.moved && Math.hypot(x - gest.x0, y - gest.y0) > TAP_PX) gest.moved = true;
      if (gest.moved) { C.tx = gest.tx + (x - gest.x0) * upp(); C.ty = gest.ty + (y - gest.y0) * upp(); clampCam() } }
  });
  const end = (e, cancel) => {
    const had = ptrs.delete(e.pointerId);
    if (!had) { // toque sin pointerdown (el simulador de uitest.js): manda el elemento tocado
      if (cancel) return; const g = e.target.closest('.it'); return g && tapItem(+g.dataset.i) }
    if (ptrs.size === 1 && gest) { gest.pinch = null; startPan([...ptrs.values()][0]); return } // queda un dedo: sigue moviendo
    if (ptrs.size || !gest) return;
    const g0 = gest; gest = null;
    if (cancel || g0.moved || g0.multi || Math.hypot(e.clientX - g0.x0, e.clientY - g0.y0) > TAP_PX) return;
    tapAt(e.clientX, e.clientY);
  };
  svg.addEventListener('pointerup', e => end(e));
  svg.addEventListener('pointercancel', e => end(e, true));
  svg.addEventListener('wheel', e => { e.preventDefault(); const [ux, uy] = toUnits(e.clientX, e.clientY); zoomAt(C.k * Math.exp(-e.deltaY * .0015), ux, uy) }, { passive: false });
}
function tapAt(cx, cy) {
  const [ux, uy] = toUnits(cx, cy), [fx, fy] = FIT();
  if (Math.hypot(ux - fx, uy - fy) < 22) return fitCam();
  const i = itemAt(ux, uy);
  if (i >= 0) { lastTap = null; return tapItem(i) }
  if (uy < L.VY) return;
  const now = performance.now();
  if (lastTap && now - lastTap.t < 350 && Math.hypot(cx - lastTap.x, cy - lastTap.y) < 30) { lastTap = null; return fitCam() }
  lastTap = { t: now, x: cx, y: cy };
}
function hud() {
  const n = st.items.length, rest = left(st), free = st.cap - st.tray.length;
  S.hud({ progress: 1 - rest / n, count: String(rest), badge: extras, actionOff: !extras || over,
    meter: `<span aria-label="Huecos libres en la bandeja"><svg viewBox="0 0 24 24"><rect x="2" y="9" width="20" height="9" rx="3"/><path d="M6 13h12"/></svg>${free} libre${free === 1 ? '' : 's'}</span>`,
    low: free <= 1 });
}
// vuela de su sitio a la caja o a la bandeja (en píxeles, encogiendo); el estado lógico ya cambió
function fly(k, c, from, fs, to, ts, then) {
  if (S.reduce) return then();
  const g = document.createElementNS(NS, 'g'), me = run;
  g.innerHTML = useOf(k, 24, 0, c); fxEl.appendChild(g);
  const t0 = performance.now(), dur = 300;
  const step = now => { if (me !== run) return g.remove(); const e = Math.min(1, (now - t0) / dur), s = e * e * (3 - 2 * e), sz = fs + (ts - fs) * s;
    g.setAttribute('transform', `translate(${n2(from[0] + (to[0] - from[0]) * s)} ${n2(from[1] + (to[1] - from[1]) * s - Math.sin(Math.PI * s) * 40)}) scale(${+(sz / 24).toFixed(3)})`);
    if (e < 1) return requestAnimationFrame(step); g.remove(); then() };
  requestAnimationFrame(step);
}
// la caja llena se cierra (solapas y cinta) y sube; la siguiente entra desde arriba
function closeBoxes(old) {
  old.forEach(([b, s]) => { const g = document.createElementNS(NS, 'g'); g.innerHTML = boxSVG({ ...b, got: b.n }, s, ' shut'); fxEl.appendChild(g);
    setTimeout(() => g.remove(), 700) });
}
const plural = t => ITEM_NAMES[st.kinds[t]][1];
function finish(res, before) {
  const fresh = st.slots.map((b, s) => b && (b !== before[s] || b.opened) ? s : -1).filter(s => s >= 0);
  draw(-1, fresh); hud();
  if (res.done) { S.sfx('clear'); S.stat('baskets', res.done) }
  if (res.jumped) { S.sfx('pop'); S.tip(res.jumped === 1 ? 'Lo que esperaba en la bandeja ha saltado a su caja.' : `${res.jumped} cosas de la bandeja han saltado a su caja.`) }
  else if (!res.win && !res.lose && st.cap - st.tray.length === 1) S.tip('¡Solo queda un hueco en la bandeja! Coge lo que piden las cajas' + (extras ? ' o pulsa «Hueco extra».' : '.'));
  else if (st.slots.some(b => b && b.lock) && !told.lock) { told.lock = 1; S.tip('La caja del candado se abre cuando llenes las cajas que indica. Lo que cojas para ella espera en la bandeja.') }
  if (res.lose) { S.sfx('bump'); S.shake();
    return S.end(false, { why: 'full', title: '¡Bandeja llena!', sub: `Se llenaron los ${st.cap} huecos. Antes de tocar, mira qué piden las cajas y coge eso primero; deja para luego lo que aún no pide ninguna caja` + (extras ? ', y usa «Hueco extra» cuando quede uno libre.' : '.') }) }
  if (res.win) { const ok = Math.max(cap0 - 3, st.peak), stars = Math.max(1, (st.maxFill <= ok ? 3 : st.maxFill <= ok + 1 ? 2 : 1) - (usedExtra ? 1 : 0));
    return S.end(true, { stars, sub: `¡Montón ordenado! Como mucho tuviste ${st.maxFill} de ${cap0} huecos de la bandeja ocupados.` }) }
}
function tapItem(i) {
  if (S.done || over || !st.items[i] || st.items[i].gone) return;
  const t = st.items[i];
  if (!canTap(st, i)) { S.sfx('soft'); S.buzz(20);
    if (!told.cov) { told.cov = 1; S.tip(t.belt >= 0 ? 'Ese aún no ha llegado: coge antes los de delante de la cinta.' : 'Está debajo de otro (por eso se ve oscuro): quita primero lo de encima.') } return }
  const [x, y] = posOf(i), from = [C.tx + x * C.k, C.ty + y * C.k], fs = sizeOf(i) * C.k, before = st.slots.slice(), old = st.slots.map(b => b && { ...b }), k = st.tray.length;
  if (t.belt >= 0) slide = { r: beltRank(st, i), d: st.room.RW / st.bw };
  const res = tap(st, i);
  S.stat('items'); S.sfx(res.slot >= 0 ? 'drop' : 'pick'); S.buzz(8);
  if (res.lose || res.win) over = true;
  // las cajas que se han llenado con este toque se cierran ya; el objeto vuela a su sitio
  const gone = old.map((b, s) => [b, s]).filter(([b, s]) => b && st.slots[s] !== before[s]);
  closeBoxes(gone.map(([b, s]) => [b, s]));
  const inTray = res.slot < 0 && st.tray.includes(i), to = res.slot >= 0 ? boxMid(res.slot) : slotPos(inTray ? st.tray.indexOf(i) : k), ts = res.slot >= 0 ? 36 : slotSize() * .9;
  draw(inTray ? i : -1, []); hud();
  const me = run;
  fly(st.kinds[t.t], colOf(t.t), from, fs, to, ts, () => { if (me === run) finish(res, before) });
}
function extra() {
  if (!extras || over || S.done) return;
  extras--; usedExtra = true; st.cap++; S.sfx('pop'); S.buzz(10); draw(); hud();
  S.tip(`Un hueco más en la bandeja: ahora caben ${st.cap}.`);
}

return {
  key: 'ordena', title: 'La Casa Patas Arriba', logo: 'La Casa<br>Patas Arriba', tagline: 'Ordena el montón de la Casa del Almendro',
  worldLen: WORLD_LEN, dailyLevel: 140,
  firstTip: 'Toca en el montón lo que piden las cajas de arriba y volará a su caja; lo demás espera en la bandeja (si se llena, pierdes). Ganas al vaciar el montón.',
  modeInfo: { facil: '3 huecos extra · bandeja de 7', medio: '2 huecos extra · bandeja de 7', dificil: '1 hueco extra · bandeja de 6' },
  actionLabel: 'Hueco extra', actionIcon: '<rect x="3" y="7" width="18" height="12" rx="3"/><path d="M12 10v6M9 13h6"/>',
  stats: [{ key: 'items', label: 'objetos ordenados' }, { key: 'baskets', label: 'cajas llenadas' }],
  medals: [
    { id: 'o500', name: 'Manos ligeras', desc: 'Ordena 500 objetos', ok: s => s.items >= 500 },
    { id: 'o5k', name: 'Casa de revista', desc: 'Ordena 5.000 objetos', ok: s => s.items >= 5000 },
    { id: 'b100', name: 'Empaquetadora', desc: 'Llena 100 cajas', ok: s => s.baskets >= 100 },
    { id: 'b1k', name: 'Reina del orden', desc: 'Llena 1.000 cajas', ok: s => s.baskets >= 1000 },
  ],
  skins: [
    { id: 'casa', name: 'Casa', colors: ['#FF7A8A', '#5DB8F5', '#FFC93C', '#7ED87A', '#B48CF2', '#FF9F4A', '#4FD1C5', '#F78FC8', '#8FA8FF', '#C9E265', '#FFB4A2', '#E8A0FF'], need: null },
    { id: 'pastel', name: 'Pastel', colors: ['#F7A8B8', '#9CCFF2', '#F6DD8A', '#A8E2A0', '#CDB4F2', '#F9BE8A', '#94E0D6', '#F5B0D9', '#B3C3FF', '#D9EC9A', '#FFC9BC', '#E9C3FF'], need: { stars: 30 } },
    { id: 'campo', name: 'Campo', colors: ['#D9725E', '#6C9BC9', '#E2B84C', '#86B56A', '#9C84C4', '#E08F4F', '#5FAFA4', '#D486AE', '#7F95D6', '#B4C05A', '#E8A48C', '#B98BC9'], need: { stars: 100 } },
    { id: 'menta', name: 'Menta', colors: ['#F28482', '#48BFE3', '#F6D365', '#52B788', '#9381FF', '#F4A261', '#2EC4B6', '#F08CAE', '#7AA2F7', '#B5E48C', '#F7B2A1', '#C77DFF'], need: { medal: 'd7' } },
    { id: 'vivo', name: 'Vivo', colors: ['#FF4D6D', '#3B9CFF', '#FFC300', '#2DD36F', '#A259FF', '#FF7F11', '#00C2A8', '#FF4FB0', '#5B7CFF', '#A6D608', '#FF8C69', '#D26BFF'], need: { medal: 'w5' } },
    { id: 'noche', name: 'Noche', colors: ['#C0392B', '#1F6FB2', '#D4A017', '#1E8449', '#6C3FB5', '#D35400', '#138D75', '#B03A7A', '#3B4FB8', '#7D9D0B', '#C0664A', '#8E44AD'], need: { medal: 'w10' } },
  ],
  introSprite: (c, i) => `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="#FFF8EC" stroke="${c}" stroke-width="2"/><g class="sym" transform="translate(20 20) scale(1.15) translate(-12 -12)" style="--c:${c}">${ITEM_SVG[i % ITEM_SVG.length]}</g></svg>`,
  build(ctx) {
    run++; st = makeLevel(ctx.level, ctx.mode, ctx.seed, !!ctx.daily); over = false; told = {}; cap0 = st.cap; slide = null;
    extras = ctx.daily ? 2 : st.spec.extra; usedExtra = false;
    // giro y tamaño de cada objeto: su propia semilla (no toca la del nivel); los grandes del catálogo, algo más grandes
    const r = rng((+ctx.seed || 1) * 13 + ctx.level);
    look = st.items.map(t => { const sz = CATALOG[st.kinds[t.t]][3]; return { rot: Math.round((r() - .5) * 44), sc: Math.min(1.12, Math.max(.86, .92 + (sz - 1) * .3)) * (.96 + r() * .08) } });
    ctx.el.innerHTML = '<svg id="room" role="img" aria-label="Montón de objetos por ordenar"></svg>'; svgEl = ctx.el.firstChild;
    const mk = c => { const g = document.createElementNS(NS, 'g'); g.setAttribute('class', c); return g };
    camEl = mk('cam'); itsEl = mk('its'); hudEl = mk('hud'); fxEl = mk('fx'); const scn = mk('scn');
    const defs = mk('defs'); defs.innerHTML = ITEM_DEFS; camEl.append(scn, itsEl); svgEl.append(defs, camEl, hudEl, fxEl);
    place(); scn.innerHTML = DEFS + scene(st.room, Math.floor(r() * 1e9)); clampCam();
    ptrs = new Map(); gest = null; lastTap = null;
    gestures(svgEl);
    colors = S.skin().colors; draw(); hud();
    // la primera vez que el montón no cabe entero, cómo se mueve una por él: un cartel que se desvanece solo
    if (!hinted && (st.room.RW * C.k > L.w + .5 || st.H * C.k > L.VH + .5)) { hinted = true;
      const g = mk('zhint'), y = L.h - 58;
      g.innerHTML = `<rect x="${n2(L.w / 2 - 130)}" y="${n2(y)}" width="260" height="46" rx="23"/><text x="${n2(L.w / 2)}" y="${n2(y + 20)}" text-anchor="middle">Pellizca para acercar o alejar</text><text x="${n2(L.w / 2)}" y="${n2(y + 37)}" text-anchor="middle">· arrastra para moverte ·</text>`;
      svgEl.append(g) }
    return { seconds: st.seconds, tip: st.spec.belt && ctx.level % 30 > 3 ? 'Abajo hay una cinta: de ella solo se cogen los que han llegado; los de detrás van avanzando.' : '' };
  },
  action: extra, dbg: () => (st.view = view(), st.svg = svgEl, st.extras = extras, st),
  skin(k) { colors = k.colors; if (st && svgEl) draw() },
  leave() { run++; over = false },
};
})();
