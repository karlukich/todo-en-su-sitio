// Todo en su Sitio: la habitación dibujada, los objetos tirados por ella, cestas, bandeja y animaciones.
// una habitación de día: este juego va siempre en claro, aunque el móvil esté en modo oscuro
document.documentElement.dataset.theme = 'light'; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#FFF6EE');
// Las reglas están en engine.js; el armazón (shell.js) pone el resto.
const GAME = (() => {
const NS = 'http://www.w3.org/2000/svg';
// Unidades del dibujo = las del motor: la habitación mide RW×RH y cada objeto ocupa una celda de 2×2 (su zona de toque).
// El dibujo mide 1,6–1,72 y se mueve como mucho ±0,06: lo que tapa a otro (a 1 o menos) siempre se solapa con él y lo que
// no lo tapa (a 2 o más) nunca se toca. Arriba, una tira de cestas; abajo, la bandeja (fijas); entre medias, la ventana a la
// habitación, que se acerca, se aleja y se mueve con la cámara C (escala k y desplazamiento tx, ty).
// La pantalla mide 18 unidades de ancho como mínimo: con k=1 un objeto ocupa unos 36 px en un móvil de 360 px.
const SLOT = 2.1, BW = 4.4, BH = 2.5, TH = 2.4, JIT = .06, BASE_W = 18, BASE_H = 21, TAP_PX = 12;
let st, svgEl, camEl, itsEl, hudEl, colors = [], hist = [], undos = 0, usedUndo = false, busy = false, run = 0, L = null, look = [], flash = -1, hinted = false;
let clut = [], C = { k: 1, tx: 0, ty: 0 }, ptrs = new Map(), gest = null, lastTap = null;

function place() {
  const tw = st.cap * SLOT + .4, kw = st.slots.length * BW, H = BH + BASE_H + TH, { RW, RH } = st.room;
  const box = svgEl.getBoundingClientRect(), A = box.height / box.width || 1.4, vw = Math.max(BASE_W, kw + .2, H / A), vh = vw * A, VH = vh - BH - TH;
  svgEl.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  const kf = Math.min(vw / RW, VH / RH); // «ajustar»: toda la habitación a la vista
  L = { vw, vh, VY: BH, VH, kf, kmin: Math.min(kf, 1), kmax: Math.max(3 * kf, 2.5), kx: (vw - kw) / 2, tx: (vw - tw) / 2, ty: vh - TH, pn: [0, 0] };
  st.items.forEach(t => { if (t.pile >= 0) L.pn[t.pile]++ });
  // al empezar: ajustada si así los objetos se ven grandes; si no, a tamaño normal y centrada
  C = { k: Math.max(kf, 1), tx: 0, ty: 0 }; C.tx = (vw - RW * C.k) / 2; C.ty = BH + (VH - RH * C.k) / 2; clampCam();
}
// la habitación nunca se sale de su ventana: si es más pequeña, centrada; si es más grande, cubre toda la ventana
function clampCam() {
  const { vw, VY, VH } = L, { RW, RH } = st.room, k = C.k = Math.min(L.kmax, Math.max(L.kmin, C.k)), w = RW * k, h = RH * k;
  C.tx = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, C.tx));
  C.ty = h <= VH ? VY + (VH - h) / 2 : Math.min(VY, Math.max(VY + VH - h, C.ty));
  if (camEl) camEl.setAttribute('transform', `translate(${n2(C.tx)} ${n2(C.ty)}) scale(${+C.k.toFixed(4)})`);
}
// acercar o alejar dejando quieto el punto (ux, uy) de la pantalla
function zoomAt(k, ux, uy) { const rx = (ux - C.tx) / C.k, ry = (uy - C.ty) / C.k; C.k = Math.min(L.kmax, Math.max(L.kmin, k)); C.tx = ux - rx * C.k; C.ty = uy - ry * C.k; clampCam() }
const fitCam = () => { C.k = L.kf; clampCam() };
const toUnits = (cx, cy) => { const b = svgEl.getBoundingClientRect(); return [(cx - b.left) * L.vw / b.width, (cy - b.top) * L.vh / b.height] };
// lo que hay bajo el dedo: el objeto de más arriba cuya celda contiene el punto (el mismo orden en que se dibujan)
function itemAt(ux, uy) {
  if (uy < L.VY || uy > L.VY + L.VH) return -1;
  const x = (ux - C.tx) / C.k, y = (uy - C.ty) / C.k;
  return drawOrder().reverse().find(i => { const [cx, cy] = cellOf(i); return x >= cx && x < cx + 2 && y >= cy && y < cy + 2 }) ?? -1;
}
const FIT = () => [L.vw - 1.2, L.VY + 1.2];
// estante: el de delante en su sitio y los de detrás asomando a su derecha
const backOf = i => { const t = st.items[i]; return t.pile >= 0 ? L.pn[t.pile] - 1 - t.z : 0 };
const cellOf = i => [st.items[i].x, st.items[i].y];
const drawOrder = () => st.items.map((_, i) => i).filter(i => !st.items[i].gone).sort((a, b) => st.items[a].z - st.items[b].z || st.items[a].y - st.items[b].y || st.items[a].x - st.items[b].x);
function posOf(i) { const [x, y] = cellOf(i), v = look[i], b = backOf(i); return b ? [x + .3 * b, y - .05 * b] : [x + v.jx, y + v.jy] }
const sizeOf = i => 24 * look[i].sc * (backOf(i) ? .9 : 1);
const slotPos = k => [L.tx + .2 + k * SLOT + .05, L.ty + .2];
const basketPos = s => [L.kx + s * BW + (BW - 2) / 2, -.1];
const symbol = (t, sc = .07, rot = 0) => `<g class="sym" transform="translate(1 1) rotate(${rot}) scale(${sc}) translate(-12 -12)" style="--c:${colors[t % colors.length]}">${ITEM_SVG[t]}</g>`;
// sábana: tela que cae sobre el montón; caja: cartón cerrado con cinta
const SHEET = '<path class="sheet" d="M-.15 1.9C0 .9 .2 .05 1 .05S2 .9 2.15 1.9Q1.8 1.7 1.5 1.92Q1.2 1.7 1 1.92Q.7 1.7 .45 1.92Q.15 1.7-.15 1.9z"/><path class="fold" d="M.7 .4Q.5 1.1 .45 1.8M1.3 .4Q1.5 1.1 1.55 1.8M1 .3V1.8"/>';
const BOX = '<path class="box" d="M.2 .75h1.6v1.1H.2z"/><path class="lid" d="M.12 .55h1.76v.3H.12z"/><path class="flap" d="M.2 .55L.5 .25H1.5L1.8 .55"/><rect class="tape" x=".92" y=".45" width=".16" height="1.4"/>';
function objSVG(i, x, y, board = true) {
  const t = st.items[i], v = look[i], cov = board && covered(st, i), shut = board && boxShut(st, i), up = !board || faceUp(st, i);
  const sc = board ? v.sc * (backOf(i) ? .9 : 1) : .07, rot = board ? v.rot : 0;
  const [dx, dy] = board ? posOf(i).map((v, k) => n2(v - cellOf(i)[k])) : [0, 0];
  return `<g class="${board ? 'it' : 'tt'}${cov ? ' cov' : ''}${board && i === flash ? ' back' : ''}" ${board ? `data-i="${i}"` : ''} transform="translate(${n2(x)} ${n2(y)})">` +
    (board ? '<rect class="hit" width="2" height="2"/>' : '') + (board && i === flash ? '<circle class="halo" cx="1" cy="1" r="1.05"/>' : '') +
    `<g transform="translate(${dx} ${dy})"><ellipse class="shd" cx="1" cy="${n2(1 + .72 * sc / .0785)}" rx="${n2(.74 * sc / .0785)}" ry=".2"/>` + (up ? symbol(t.t, sc, rot) : `<g transform="rotate(${rot / 2} 1 1)">${shut ? BOX : SHEET}</g>`) + '</g></g>';
}
// cesta: mimbre colgada de la barra, con una etiqueta que enseña lo que pide y cuántos lleva (cabe en BH)
function basketSVG(s) {
  const b = st.slots[s], x = L.kx + s * BW + .15, w = BW - .3;
  if (!b) return `<rect class="bempty" x="${x}" y=".15" width="${w}" height="${BH - .25}" rx=".4"/>`;
  const two = b.k.length > 1, icons = b.k.map((t, j) => `<g transform="translate(${x + w / 2 + (two ? (j ? .75 : -.75) : 0) - 1} -.18)">${symbol(t, two ? .055 : .062)}</g>`).join('');
  return `<g class="basket${b.got ? ' fed' : ''}"><path class="wick" d="M${x} 1.05h${w}l-.35 ${BH - 1.1}h-${w - .7}z"/><path class="weave" d="M${x + .2} 1.55h${w - .4}"/>` +
    `<rect class="label" x="${x + .3}" y=".05" width="${w - .6}" height="1.45" rx=".4"/>${icons}` +
    `<g transform="translate(${x + w / 2} ${BH - .2}) scale(.042)"><text class="cnt" text-anchor="middle">${b.got}/${b.n}</text></g></g>`;
}
// hide = objeto que aún va volando
function draw(hide = -1) {
  itsEl.innerHTML = drawOrder().map(i => objSVG(i, ...cellOf(i))).join('');
  const [fx, fy] = FIT();
  hudEl.innerHTML = `<rect class="rail" x="0" y="0" width="${n2(L.vw)}" height="${BH}"/>` + st.slots.map((_, s) => basketSVG(s)).join('') +
    `<g class="fitbtn" transform="translate(${n2(fx)} ${n2(fy)})"><circle r=".85"/><path d="M-.45-.1v-.35h.35M.45 .1v.35h-.35M-.45-.45l.3 .3M.45 .45l-.3-.3"/></g>` +
    `<rect class="tray" x="${L.tx}" y="${L.ty}" width="${st.cap * SLOT + .4}" height="${TH}" rx=".4"/>` +
    Array.from({ length: st.cap }, (_, k) => `<rect class="slot" x="${slotPos(k)[0]}" y="${slotPos(k)[1]}" width="2" height="2" rx=".4"/>`).join('') +
    st.tray.map((i, k) => i === hide ? '' : objSVG(i, ...slotPos(k), false)).join('');
}
// lo que ve uitest.js: zona de toque y dibujo de cada objeto que queda, en unidades del viewBox
const view = () => ({ vw: L.vw, vh: L.vh, vp: [0, L.VY, L.vw, L.VH], k: C.k, tx: C.tx, ty: C.ty, kf: L.kf, kmin: L.kmin, kmax: L.kmax, RW: st.room.RW, RH: st.room.RH, items: st.items.map((t, i) => {
  if (t.gone) return null; const [x, y] = posOf(i), s = sizeOf(i);
  return { hit: [...cellOf(i), 2, 2], box: [x + 1 - s / 2, y + 1 - s / 2, s, s] } }), clutter: clut.map(c => c.box), over: clut.map(c => c.top ? c.over : -1) });

// ---------- la habitación: se dibuja una vez por nivel, detrás de todo ----------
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
  bookcase: (x, r) => rc('wdd', x + .15, -2.4, 5.7, 9.4, .08) + [2, 4, 6].map(ys => rc('dk ns', x + .45, ys - 1.85, 5.1, 1.85, 0) + books(x + .55, ys, 4.9, 1.45, r) + plank(x + .3, ys, 5.4)).join('') + rc('wd', x, -2.6, 6, .35, .05),
  shelves: (x, r) => [2, 5].map(ys => books(x + .4, ys, 2.2 + r() * 2.5, .9, r) + plank(x + .15, ys, 5.7) + pa('wdd', `M${n2(x + .7)} ${n2(ys + .2)}v.5l.5-.5zM${n2(x + 5.3)} ${n2(ys + .2)}v.5l-.5-.5z`)).join(''),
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
  table: (r, w, cloth = w === 2) => rc('wdd', 3.5, 14, .32, 3, .05) + rc('wdd', 14.2, 14, .32, 3, .05) + rc('wdd', 8.8, 14, .3, 2.6, .05) + rc('wd', 3, 13.9, 12, .6, .1) + rc('wdl', 3, 8.6, 12, 5.6, .4) +
    (cloth ? rc('ckb', 3.3, 8.4, 11.4, 6.3, .1) + `<rect x="3.3" y="8.4" width="11.4" height="6.3" fill="url(#o-ck)"/>` + pa('ln', 'M3.3 14.7q.4 .35 .8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0t.8 0') : pa('gr', 'M3.4 10.5h11.2M3.4 12.4h11.2')),
  bed: () => { let q = ''; for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) q += rc((i + j) % 2 ? 'fb' : 'fb2', 3.2 + i * 1.45, 11.4 + j * 1.35, 1.45, 1.35, 0);
    return rc('wdd', 2.7, 6.6, 12.6, 3.6, .9) + rc('wd', 3, 7, 12, 2.8, .7) + rc('cr', 3, 9, 12, 8, .4) + el('cr', 6, 10.2, 2.2, .8) + el('cr', 12, 10.2, 2.2, .8) + q + pa('ln', 'M3.2 11.4h11.6') + rc('wdd', 2.7, 16.6, 12.6, .8, .3) },
  sofa: () => rc('wdd', 4, 14.2, .3, .5, 0) + rc('wdd', 13.7, 14.2, .3, .5, 0) + rc('fb', 3.4, 8.2, 11.2, 4, .8) + el('fb2', 6.4, 10, 1.8, .9) + el('fb2', 11.6, 10, 1.8, .9) +
    rc('fb2', 4.9, 11.2, 8.2, 3, .3) + pa('ln', 'M9 11.4v2.6') + rc('fb', 3, 9.6, 2, 4.8, .7) + rc('fb', 13, 9.6, 2, 4.8, .7) + rugE(9, 16, 6, 1.2),
  rug: (r, w) => w === 3 ? rugE(9, 13, 6.3, 4.2) : w === 9 ? rc('ckb', 3, 9, 12, 8, .1) + '<rect x="3" y="9" width="12" height="8" fill="url(#o-ck)"/>' : rugR(3, 9.2, 12, 7.6, w === 8 ? 'o-ck' : 'o-zig'),
  bench: () => rc('wdd', 4.6, 12.2, .3, 2, 0) + rc('wdd', 13.1, 12.2, .3, 2, 0) + [9, 10.2, 11.4].map(y => rc('wd', 4, y, 10, .7, .15)).join('') + rc('wd', 3.8, 11.9, 10.4, .5, .12),
};
const SIDE = {
  chair: (x, r) => at(x + 1.5, 14.5, 2.17, P.chair, x > 0),
  armchair: x => rc('wdd', x + .4, 13.8, .25, .6, 0) + rc('wdd', x + 2.35, 13.8, .25, .6, 0) + rc('fb', x + .2, 8.6, 2.6, 3.8, .7) + rc('fb2', x + .3, 11.9, 2.4, 2, .3) + rc('fb', x, 10.4, .6, 3.5, .3) + rc('fb', x + 2.4, 10.4, .6, 3.5, .3),
  plant: (x, r) => at(x + 1.5, 13, 1.5, r() < .5 ? P.plant : P.fern),
  boxes: x => cbox(x + .15, 15, 2.7, 2.6) + cbox(x + .4, 12.4, 2.2, 2.2),
  nightstand: x => rc('wd', x + .2, 11, 2.6, 3.4, .1) + pa('ln', `M${x + .4} 12.4h2.2`) + el('gd', x + 1.5, 11.8, .09) + el('gd', x + 1.5, 13.3, .09) + rc('wdd', x + .3, 14.4, .25, .4, 0) + rc('wdd', x + 2.45, 14.4, .25, .4, 0),
  lamp: (x, r, lit) => { lit.push(el('glow ns', x + 1.5, 8, 2.6)); return at(x + 1.5, 13, 1.5, P.lamp) },
};
const WALL = ['o-str', 'o-tile', 'o-dot', 'o-str', 'o-pnl', 'o-brk', 'o-dot', 'o-tile', 'o-pln', ''], FLOOR = ['o-chk', 'o-chk', 'o-pln', 'o-pln', 'o-pln', 'o-pln', 'o-pln', 'o-sml', 'o-pln', 'o-gras'];
function scene(room, seed, under = '') {
  const r = rng(seed), w = room.w, { RW, RH } = room, lit = [], x0 = -40, x1 = RW + 40, y0 = -40, y1 = RH + 40;
  L.pk = Math.floor(r() * 4);
  let s = '';
  if (w === 9) s += rc('sk ns', x0, y0, x1 - x0, 7.5 - y0, 0) + `<g class="day">${el('sun ns', RW - 2.5, -1, .8)}</g>` + el('cloud ns', 3, -.5, 1.4, .45) + el('cloud ns', RW * .6, 1, 1.1, .35) +
    pa('hill ns', `M${x0} 6Q${RW * .3} 2 ${RW * .55} 5.5T${x1} 4V7.5H${x0}Z`);
  else s += rc('wl ns', x0, y0, x1 - x0, 7 - y0, 0) + `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${7 - y0}" fill="url(#${WALL[w]})"/>`;
  s += rc('fl ns', x0, 7, x1 - x0, y1 - 7, 0) + `<rect x="${x0}" y="7" width="${x1 - x0}" height="${y1 - 7}" fill="url(#${FLOOR[w]})"/>`;
  if (w !== 9) s += rc('wdl', x0, 6.75, x1 - x0, .35, 0); // zócalo
  if (w === 8) s += pa('roof', `M${x0} ${y0}H4L${x0} 3ZM${x1} ${y0}H${RW - 4}L${x1} 3Z`) + pa('cobweb ln', 'M0 -2l1.6 1.6M0 -1.3q.5 0 .6 .6');
  s += at(1.1, -1.4, .75, P.clock);
  // relleno que asoma por detrás de los muebles (en coordenadas del motor: deshace el espejo)
  if (under) s += room.mirror ? `<g transform="translate(${RW} 0) scale(-1 1)">${under}</g>` : under;
  // muebles: la misma lista que usó el motor para repartir los objetos; los del suelo se dibujan en su banda
  room.pieces.forEach(({ k, x, y, at: kind }) => {
    if (kind === 'back') return s += BACK[k](x, r, lit);
    const pl = [], tf = `translate(${kind === 'mid' ? x - 3 : 0} ${y - 8})`, g = kind === 'mid' ? MID[k](r, w) : SIDE[k](x, r, pl);
    s += `<g transform="${tf}">${g}</g>`; if (pl.length) lit.push(`<g transform="${tf}">${pl.join('')}</g>`) });
  // el gato dormido en la franja de delante, y algo de suelo
  const cats = ['#E8A05C', '#9AA0A6', '#4A3B36', '#F2E6D8'], cx = 2 + r() * (RW - 4), fy = RH - 1.4;
  s += `<g style="--cat:${cats[Math.floor(r() * 4)]}">${at(cx, fy, 1.1, P.cat, r() < .5)}</g>` + (w === 9 ? at(cx > RW / 2 ? 3 : RW - 3, fy + .4, 1, P.can) : w === 7 ? at(cx > RW / 2 ? 3 : RW - 3, fy - .1, 1.2, P.duck) : '');
  if (w === 1 || w === 5 || w === 8) for (let bx = RW / 6; bx < RW; bx += RW / 3) s += at(bx, -2, 1, P.bulb), lit.push(el('glow ns', bx, -1.2, 3));
  return `<g${room.mirror ? ` transform="translate(${RW} 0) scale(-1 1)"` : ''}>${s}${rc('nite ns', x0, y0, x1 - x0, y1 - y0, 0)}<g class="lit">${lit.join('')}</g></g>`;
}

// relleno: cosas de la casa que no se cogen (nunca de las clases de ITEM_SVG ni parecidas), del mismo tamaño y trazo que los
// objetos, para buscar entre ellas. Cada dibujo es un <symbol> y se pone con <use>: cientos de ellos siguen siendo ligeros.
const FL = 'style="fill:#FFB02E"';
const CLUT_SVG = [
  '<path d="M10 3.5h4v4l2 2.5v10.5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10l2-2.5z"/><rect class="w" x="8" y="12" width="8" height="5"/><rect class="h" x="9.8" y="2" width="4.4" height="2.2" rx=".5"/>', // botella
  '<rect class="wd" x="6" y="3" width="12" height="4.2" rx="1"/><rect x="5" y="7" width="14" height="14.5" rx="3"/><rect class="w" x="7.5" y="11" width="9" height="5" rx="1"/>', // tarro
  '<path d="M11 10.7h10.5v2.6h-1.8v3h-2.4v-3h-1.5v2.3h-2.4v-2.3H11z"/><circle cx="7" cy="12" r="4.8"/><circle class="w" cx="6.4" cy="12" r="1.8"/>', // llave
  '<path class="k b" d="M11.3 12.6q.7-1.5 1.4 0M2.8 12.2L1.4 8.4M21.2 12.2l1.4-3.8"/><circle cx="7" cy="13" r="4.4"/><circle cx="17" cy="13" r="4.4"/><circle class="w" cx="7" cy="13" r="2.8"/><circle class="w" cx="17" cy="13" r="2.8"/>', // gafas
  '<circle cx="12" cy="12" r="9"/><path class="w" d="M4.1 7.6h15.8a9 9 0 0 1 1.1 4.4H3a9 9 0 0 1 1.1-4.4z"/><path class="k b" d="M12 3v18"/>', // pelota
  '<rect x="3.5" y="9.5" width="17" height="11.5" rx="1"/><rect x="2.5" y="7" width="19" height="4" rx="1"/><rect class="w" x="10.6" y="7" width="2.8" height="14"/><path class="w" d="M12 7C9 2.5 5 4 7.5 7zM12 7c3-4.5 7-3 4.5 0z"/>', // regalo
  '<rect class="wd" x="3" y="3" width="18" height="18" rx="1"/><rect class="w" x="6" y="6" width="12" height="12"/><path d="M6 18l4-6.5 3 4 2-2.5 3 5z"/><circle cx="14.5" cy="9.3" r="1.6"/>', // marco
  '<circle cx="5.8" cy="5.6" r="2.8"/><circle cx="18.2" cy="5.6" r="2.8"/><path class="k b" d="M7 20l-1.5 2.2M17 20l1.5 2.2"/><circle cx="12" cy="13" r="8.2"/><circle class="w" cx="12" cy="13" r="5.8"/><path class="k b" d="M12 9.3V13l2.6 1.6"/>', // despertador
  '<circle cx="12" cy="12" r="8.5"/><path class="k" d="M5.2 7.5q7 2 11.5 10.8M4 13.2q8-1 12.8-8.2M8 4.4q4 6 3 15.8M14 20.4q2.2-3.4 6.2-5"/><path class="k b" d="M19.6 16.3q3 2.2 1.4 5.7"/>', // ovillo
  '<ellipse cx="12" cy="17" rx="10.5" ry="3.6"/><path d="M6.5 16.6V9.2q0-3.2 5.5-3.2t5.5 3.2v7.4z"/><rect class="h" x="6.5" y="12.8" width="11" height="2.3"/>', // sombrero
  '<path d="M4 3.5h15.5v5.2H10V20H4z"/><path class="k" d="M4 6.1h15.5M4 14h6M7 3.5v5.2"/><path class="k b" d="M5 20v2.6M7 20v2.6M9 20v2.6"/>', // bufanda
  '<path class="k b" d="M12 7.2q0-3 1.6-4.2"/><path class="g" d="M13 5.2q3-3 5.6-1-2.6 2.6-5.6 1z"/><path d="M12 7.2c-3-2-8-1-8 5 0 5 3.5 9 6 9 1 0 1.3-.6 2-.6s1 .6 2 .6c2.5 0 6-4 6-9 0-6-5-7-8-5z"/><ellipse class="w n" cx="8" cy="11" rx="1.1" ry="1.8"/>', // manzana
  '<ellipse class="wd" cx="12" cy="21.3" rx="6.5" ry="1.7"/><rect x="8" y="8.5" width="8" height="12.5" rx="1"/><path class="k" d="M10.2 10.5v5.5"/><path class="k b" d="M12 8.5V6.4"/><path ' + FL + ' d="M12 1.6q2.6 2.6 0 5q-2.6-2.4 0-5z"/>', // vela
  '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><g class="h"><circle cx="8" cy="8" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="16" cy="16" r="1.7"/><circle cx="16" cy="8" r="1.7"/><circle cx="8" cy="16" r="1.7"/></g>', // dado
  '<path class="w" d="M8.5 9.6L22 5.8 11 13z"/><path class="w" d="M8.5 14.4L22 18.2 11 11z"/><circle cx="5.6" cy="7.6" r="3.4"/><circle cx="5.6" cy="16.4" r="3.4"/><circle class="w" cx="5.6" cy="7.6" r="1.5"/><circle class="w" cx="5.6" cy="16.4" r="1.5"/><circle class="h" cx="11" cy="12" r=".9"/>', // tijeras
  '<path d="M17.5 16.8l4.5 4.2h-7.5z"/><circle cx="12" cy="12" r="8.5"/><circle class="w" cx="12" cy="12" r="4"/><path class="k" d="M12 5.2a6.8 6.8 0 0 1 6.6 5.2"/>', // cinta
  '<rect x="2.5" y="6" width="19" height="13" rx="1"/><path class="k" d="M3 6.6l9 7 9-7M3 18.4l6.5-5.4M21 18.4l-6.5-5.4"/>', // carta
  '<rect x="6.5" y="2.5" width="11" height="19" rx="2.2"/><rect class="w" x="8" y="5" width="8" height="12.5" rx=".6"/><circle class="h" cx="12" cy="19.5" r=".9"/>', // móvil
  '<rect x="2.5" y="6.5" width="19" height="13" rx="2"/><path class="k b" d="M2.5 10.2h19"/><rect class="wd" x="14" y="11.6" width="7.5" height="5" rx="1.5"/><circle class="h" cx="16.4" cy="14.1" r="1"/>', // cartera
  '<ellipse cx="11" cy="15.2" rx="8.5" ry="5.4"/><circle cx="15.3" cy="8" r="4.3"/><path style="fill:#F08A24" d="M19.1 7.4l3.6 1.1-3.4 1.5z"/><circle class="h" cx="16.4" cy="7" r=".9"/><path class="k" d="M6 14.4q3 3 7 0"/>', // patito
  '<path class="k b" d="M12 12v8a2 2 0 0 1-4 0"/><path d="M2 12a10 9 0 0 1 20 0q-1.7-1.5-3.3 0q-1.7-1.5-3.3 0q-1.7-1.5-3.4 0q-1.7-1.5-3.3 0q-1.7-1.5-3.3 0q-1.7-1.5-3.4 0z"/><path class="k" d="M12 3.4q-3 3-3.4 8.4M12 3.4q3 3 3.4 8.4"/>', // paraguas
  '<path class="k b" d="M5.5 8.2L16 3"/><rect x="2.5" y="8" width="19" height="13" rx="2"/><circle class="w" cx="8" cy="14.5" r="3.9"/><circle class="h" cx="8" cy="14.5" r="1.3"/><rect class="w" x="13.5" y="10.8" width="5.5" height="3"/><circle class="h" cx="16.2" cy="17.6" r="1.3"/>', // radio
  '<rect class="wd" x="10.7" y="2.5" width="2.6" height="6" rx=".8"/><path d="M3 10.5q9-4.5 18 0L12 21.5z"/><path class="k" d="M5 12.3q7-2.6 14 0M8 15.8q4-1.4 8 0"/>', // peonza
  '<path class="k b" d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M3.5 10h17l-1.6 11.2H5.1z"/><rect class="wd" x="10.4" y="12.6" width="3.2" height="2.2" rx=".5"/>', // bolso
];
const CLUT_DEFS = '<defs>' + CLUT_SVG.map((d, k) => `<symbol id="o-c${k}" class="sym" viewBox="0 0 24 24" overflow="visible">${d}</symbol>`).join('') + '</defs>';
const CLUT_C = ['#E8505B', '#3F6FD8', '#D4A017', '#C2185B', '#E8702A', '#8D5A3B', '#7E57C2', '#3FA34D', '#607D8B', '#1C9FB8', '#F4A3B5', '#E3B77A', '#2E7D6B', '#B0B8C0', '#FFD166', '#9C4F96'];
// tamaño de cada cosa (1 = como un objeto que se coge): dice qué cosas son chiquitas (llaves, dados, cartas), cuáles
// medianas y cuáles grandes (paraguas, bolsos, radio)
const CLUT_SZ = [1, .85, .5, .6, .9, 1.1, 1.2, .75, .7, 1.2, 1.4, .55, .7, .45, .65, .55, .55, .55, .6, .6, 1.6, 1.3, .6, 1.35];
const CLUT_LONG = new Set([0, 2, 10, 12, 14, 17, 20]); // las alargadas a veces están tumbadas
// se parecen a una clase que se coge (tarro-taza, cinta-plato, bufanda-calcetín, vela-lápiz, paraguas y peonza-lámpara):
// solo salen en niveles donde esa clase no está, para que nunca se confundan con lo que hay que buscar
const CLUT_LIKE = { 1: 1, 15: 2, 10: 3, 12: 6, 20: 9, 22: 9 };
// dónde: en los sitios de los muebles (baldas, mesa, cama, sofá…), por el suelo y colgado en la pared; sin rejilla y nunca
// toca la celda ni el dibujo de un objeto. Tamaños alrededor del de los objetos, para que no destaquen por grandes: primero
// las grandes (~20 %, donde quepan), luego las medianas (0,8–1,3 veces un objeto, la mayoría) y al final unas pocas chiquitas
function clutter(seed) {
  const r = rng(seed), { RW, RH } = st.room, V = view().items, keep = V.flatMap(g => [g.hit, g.box]), M = .02, out = [], got = new Map();
  const n = st.items.length, least = Math.max(30, 2 * n), want = Math.max(least, Math.round(80 * RW * RH / 378)), used = new Set(st.items.map(t => t.t));
  const T = st.items.reduce((a, t, i) => t.pile < 0 ? [a[0] + V[i].box[2], a[1] + 1] : a, [0, 0]).reduce((s, c) => s / c); // tamaño medio de un objeto suelto
  const kinds = CLUT_SZ.map((_, k) => k).filter(k => !used.has(CLUT_LIKE[k])), cls = (lo, hi) => kinds.filter(k => CLUT_SZ[k] >= lo && CLUT_SZ[k] < hi);
  const pal = [...CLUT_C, ...S.skin().colors], pick = a => a[Math.floor(r() * a.length)];
  // libre para un dibujo de media b: dentro de la habitación y lejos (M) de la celda y el dibujo de cada objeto
  // (por casillas de 1,5: cada objeto se apunta en las que toca con holgura; así cientos de cosas se colocan rápido)
  const Q = 1.5, key = (x, y) => Math.floor(x / Q) * 4096 + Math.floor(y / Q), near = new Map(), put = (x, y, v) => { const c = key(x, y); near.has(c) ? near.get(c).push(v) : near.set(c, [v]) };
  keep.forEach(k => { for (let x = k[0] - 2 * Q; x < k[0] + k[2] + 3 * Q; x += Q) for (let y = k[1] - 2 * Q; y < k[1] + k[3] + 3 * Q; y += Q) put(x, y, k) });
  const free = (x, y, b) => x >= b && y >= b && x <= RW - b && y <= RH - b && !(near.get(key(x, y)) || []).some(k => x + b + M > k[0] && x - b - M < k[0] + k[2] && y + b + M > k[1] && y - b - M < k[1] + k[3]);
  const grid = (x0, y0, x1, y1) => { const a = []; for (let x = x0; x <= x1 + 1e-9; x += .25) for (let y = y0; y <= y1 + 1e-9; y += .25) a.push([x + (r() - .5) * .4, y + (r() - .5) * .4]); return a.filter(([x, y]) => free(x, y, .3)).sort(() => r() - .5) };
  const main = [...roomSpots(st.room).flatMap(s => grid(s.x + 1, s.y + 1, s.x + s.w - 1, s.y + s.h - 1)).sort(() => r() - .5), ...grid(1, 8, RW - 1, RH - 1)], wall = grid(1, 1, RW - 1, 7.75);
  // una cosa de clase k y m veces el tamaño de un objeto en (x, y): giro (a veces tumbada) y la caja que ocupa ya girada
  const make = (x, y, k, m, ok = free) => {
    const sc = T * m / 24, rot = CLUT_LONG.has(k) && r() < .35 ? (r() < .5 ? -90 : 90) + Math.round((r() - .5) * 30) : Math.round((r() - .5) * 80);
    const a = Math.abs(rot) * Math.PI / 180, b = 24 * sc * (Math.abs(Math.cos(a)) + Math.sin(a)) * .92; // las esquinas del cuadro casi nunca tienen dibujo
    return ok(x, y, b / 2) ? { x, y, sc, rot, b, box: [x - b / 2, y - b / 2, b, b], k, c: pick(pal) } : null };
  let seq = 0; const add = (c, base = c) => { c.o = (base.y + base.b / 2) * 1e4 + seq++; out.push(c); const g = key(c.x, c.y); got.has(g) ? got.get(g).push(c) : got.set(g, [c]) };
  // se solapan un poco entre ellas (ov: cuánto de su tamaño pueden pisarse)
  const crowd = (c, ov) => [-Q, 0, Q].some(dx => [-Q, 0, Q].some(dy => (got.get(key(c.x + dx, c.y + dy)) || []).some(o => Math.max(Math.abs(o.x - c.x), Math.abs(o.y - c.y)) < (1 - ov) * (o.b + c.b) / 2)));
  const big = cls(1.25, 9), med = cls(.6, 1.25), tiny = cls(0, .6);
  for (const [ks, lo, hi, quota, ovs, cands] of [[big, 1.3, 1.7, .2 * want, [.15, .3], [main, wall]], [med, .8, 1.3, .8 * want, [.15, .3, .4], [main, wall]], [tiny, .45, .65, want, [.3], [main, wall]], [tiny, .45, .65, least, [.5], [main, wall]]])
    for (const ov of ovs) for (const cand of cands) for (const [x, y] of cand) {
      if (out.length >= quota) break;
      const c = make(x, y, pick(ks), lo + r() * (hi - lo)); if (!c || crowd(c, ov)) continue;
      add(c);
      // a veces un montón: 2–5 cosas más, cada una pisando del 40 al 70 % a una del montón y dibujada encima
      if (ks !== tiny && r() < .35) { const heap = [c];
        for (let t = 0, more = 2 + Math.floor(r() * 4); t < 12 && more && out.length < quota; t++) {
          const h = pick(heap), m = .6 + r() * .6, nb = T * m * 1.1, d = (1 - .4 - r() * .3) * (h.b + nb) / 2, a = r() * 6.28;
          const o = make(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d * .7, pick(r() < .7 ? med : tiny), m); if (o) { add(o, c); heap.push(o); more-- } } } }
  // lo que queda junto a un mueble (no encima) se dibuja detrás de él y asoma por el borde
  const spots = roomSpots(st.room), on = c => spots.some(s => c.x > s.x && c.x < s.x + s.w && c.y > s.y && c.y < s.y + s.h);
  const furn = st.room.pieces.filter(p => p.at !== 'back' && p.k !== 'rug').map(p => { const w = p.at === 'mid' ? 12 : 3; return [st.room.mirror ? RW - p.x - w : p.x, p.y, w, 9] });
  out.forEach(c => c.behind = !on(c) && furn.some(f => c.box[0] < f[0] + f[2] && f[0] < c.box[0] + c.b && c.box[1] < f[1] + f[3] && f[1] < c.box[1] + c.b) && r() < .5);
  // medio escondidos: casi la mitad de los objetos libres quedan con una o dos cosas encima (dibujadas sobre ellos). Tapan
  // como mucho la mitad del dibujo y nunca el centro (radio 0,3 del tamaño); no tocan el dibujo de ningún otro objeto. Solo se ve: el dedo
  // las atraviesa, el objeto se sigue cogiendo y no se oscurece
  const ovA = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
  const lone = st.items.map((_, i) => i).filter(i => st.items[i].pile < 0 && canTap(st, i)).sort(() => r() - .5);
  const aim = Math.ceil(lone.length * (.42 + r() * .08)); let hid = 0;
  lone.forEach(i => { if (hid >= aim) return;
    const g = V[i].box, s = g[2], cx = g[0] + s / 2, cy = g[1] + s / 2; let cov = 0, k = 0;
    for (let t = 0; t < 150 && k < 2 && cov < .3 * s * s; t++) {
      const m = .75 + r() * .45, a = r() * 6.28, d = (s + T * m * 1.1) / 2 - s * (.15 + r() * .3);
      const c = make(cx + Math.cos(a) * d, cy + Math.sin(a) * d, pick(r() < .7 ? med : tiny), m, (x, y, h) => x >= h && y >= h && x <= RW - h && y <= RH - h);
      if (!c) continue;
      const A = ovA(c.box, g), ex = Math.max(c.box[0] - cx, 0, cx - c.box[0] - c.b), ey = Math.max(c.box[1] - cy, 0, cy - c.box[1] - c.b);
      if (A < .08 * s * s || cov + A > .5 * s * s || Math.hypot(ex, ey) < .3 * s + .02) continue;
      if (V.some((o, j) => j !== i && ovA(c.box, o.box) > 0)) continue; // la celda de otro sí (el dedo pasa), su dibujo no
      c.top = true; c.over = i; c.o = 0; cov += A; k++; out.push(c) }
    hid += k > 0 });
  return out.sort((a, b) => a.o - b.o || a.x - b.x);
}
const clutSVG = cl => cl.map(c => `<ellipse class="shd ns" cx="${n2(c.x)}" cy="${n2(c.y + .4 * c.b)}" rx="${n2(.4 * c.b)}" ry="${n2(.1 * c.b + .05)}"/>` +
  `<use href="#o-c${c.k}" width="24" height="24" transform="translate(${n2(c.x)} ${n2(c.y)}) rotate(${c.rot}) scale(${+c.sc.toFixed(4)}) translate(-12 -12)" style="--c:${c.c}"/>`).join('');

// Un dedo arrastra, dos pellizcan, la rueda del ratón acerca; un toque quieto (menos de 12 px) coge lo que hay debajo.
// Doble toque en el suelo vacío o el botón ⤢: ver toda la habitación. Ni arrastrar ni pellizcar cogen nada.
function gestures(svg) {
  const pt = e => [e.clientX, e.clientY], upp = () => L.vw / (svg.getBoundingClientRect().width || 1);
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
  if (Math.hypot(ux - fx, uy - fy) < 1.1) return fitCam();
  const i = itemAt(ux, uy);
  if (i >= 0) { lastTap = null; return tapItem(i) }
  const now = performance.now();
  if (lastTap && now - lastTap.t < 350 && Math.hypot(cx - lastTap.x, cy - lastTap.y) < 30) { lastTap = null; return fitCam() }
  lastTap = { t: now, x: cx, y: cy };
}
function hud() {
  const n = st.items.length, rest = left(st);
  S.hud({ progress: 1 - rest / n, count: String(rest), badge: undos, actionOff: !undos || !hist.length || busy,
    meter: `<span aria-label="Objetos en la bandeja"><svg viewBox="0 0 24 24"><rect x="2" y="9" width="20" height="9" rx="3"/><path d="M6 13h12"/></svg>${st.tray.length}/${st.cap}</span>`,
    low: st.tray.length >= st.cap - 1 });
}
// el objeto vuela de la habitación a su cesta o a la bandeja; el estado lógico ya cambió
function fly(i, from, to, then) {
  if (S.reduce) return then();
  const g = document.createElementNS(NS, 'g'), me = run;
  g.innerHTML = objSVG(i, 0, 0, false); svgEl.appendChild(g);
  const t0 = performance.now(), dur = 260;
  const step = now => { if (me !== run) return; const e = Math.min(1, (now - t0) / dur), s = e * e * (3 - 2 * e);
    g.setAttribute('transform', `translate(${from[0] + (to[0] - from[0]) * s} ${from[1] + (to[1] - from[1]) * s - Math.sin(Math.PI * s) * 1.2})`);
    if (e < 1) return requestAnimationFrame(step); g.remove(); then() };
  requestAnimationFrame(step);
}
const plural = (t, n) => ITEM_NAMES[t][n === 1 ? 0 : 1];
function finish(res) {
  draw(); hud();
  if (res.done) { S.sfx('clear'); S.stat('baskets', res.done) }
  if (res.jumped) { S.sfx('pop'); S.tip(res.jumped === 1 ? 'Lo que esperaba en la bandeja ha saltado a la cesta nueva.' : `${res.jumped} cosas de la bandeja han saltado a la cesta nueva.`) }
  if (res.win) { const c = st.cap, ok = Math.max(c - 3, st.peak), stars = Math.max(1, (st.maxFill <= ok ? 3 : st.maxFill <= ok + 1 ? 2 : 1) - (usedUndo ? 1 : 0));
    return S.end(true, { stars, sub: `Como mucho tuviste ${st.maxFill} de ${c} huecos de la bandeja ocupados.` }) }
}
function tapItem(i) {
  if (S.done || busy || !st.items[i] || st.items[i].gone) return;
  if (boxShut(st, i) && !covered(st, i)) { S.sfx('bump'); S.buzz(30); return S.tip('Esta caja se abre cuando quitas todo lo que tiene alrededor.') }
  if (!canTap(st, i)) return S.sfx('soft');
  const before = clone(st), from = posOf(i).map((v, k) => k ? C.ty + v * C.k : C.tx + v * C.k), slots = st.slots.slice(), k = st.tray.length, res = tap(st, i);
  if (res.full) { S.sfx('bump'); S.shake();
    return S.end(false, { why: 'full', title: '¡Bandeja llena!', sub: `Ya no cabía nada más y ninguna cesta pedía ${plural(st.items[i].t, 2)}. Mira qué piden las cestas antes de tocar.` }) }
  hist.push(before); S.stat('items'); S.sfx(res.slot >= 0 ? 'drop' : 'pick'); S.buzz(8); flash = -1;
  const me = run; busy = true;
  // mientras vuela se ve la cesta de antes, para que no cambie antes de que llegue
  const now = st.slots; st.slots = slots.map(b => b && { ...b }); draw(i); st.slots = now; hud();
  fly(i, from, res.slot >= 0 ? basketPos(res.slot) : slotPos(k), () => { if (me !== run) return; busy = false; finish(res) });
}
function undo() {
  if (!undos || !hist.length || busy || S.done) return;
  const prev = st; st = hist.pop(); undos--; usedUndo = true;
  flash = st.items.findIndex((t, i) => !t.gone && prev.items[i].gone); // brilla un momento lo que vuelve a su sitio
  S.sfx('spin'); draw(); hud(); S.tip('El último objeto vuelve a su sitio.');
}

return {
  key: 'ordena', title: 'Todo en su Sitio', logo: 'Todo en<br>su Sitio', tagline: 'Ordena la Casa del Almendro antes de la visita',
  worldLen: WORLD_LEN, dailyLevel: 140, firstTip: 'Busca por la habitación lo que no tenga nada encima y tócalo: va a la cesta que lo pide o espera en la bandeja.',
  modeInfo: { facil: '5 deshacer', medio: '3 deshacer', dificil: '1 deshacer' },
  actionLabel: 'Deshacer', actionIcon: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  stats: [{ key: 'items', label: 'objetos guardados' }, { key: 'baskets', label: 'cestas llenas' }],
  medals: [
    { id: 'o500', name: 'Manos ligeras', desc: 'Guarda 500 objetos', ok: s => s.items >= 500 },
    { id: 'o5k', name: 'Casa de revista', desc: 'Guarda 5.000 objetos', ok: s => s.items >= 5000 },
    { id: 'b100', name: 'Cestera', desc: 'Llena 100 cestas', ok: s => s.baskets >= 100 },
    { id: 'b1k', name: 'Reina del orden', desc: 'Llena 1.000 cestas', ok: s => s.baskets >= 1000 },
  ],
  skins: [
    { id: 'casa', name: 'Casa', colors: ['#E8505B', '#3F6FD8', '#D4A017', '#C2185B', '#E8702A', '#8D5A3B', '#7E57C2', '#B5653B', '#3FA34D', '#E8A317', '#607D8B', '#1C9FB8'], need: null },
    { id: 'pastel', name: 'Pastel', colors: ['#EF8A8A', '#82A6EA', '#E0C060', '#E58BBA', '#F4A86A', '#B98B6E', '#A98BD6', '#D9A07E', '#7FC58E', '#F0C36A', '#8FA3B0', '#6FC1CF'], need: { stars: 30 } },
    { id: 'campo', name: 'Campo', colors: ['#B5543C', '#4D6A99', '#B8962E', '#A44D6E', '#C7792C', '#7A4E2D', '#7A5C99', '#9E6B3D', '#5E8A3A', '#C9A227', '#6B6460', '#3D8783'], need: { stars: 100 } },
    { id: 'menta', name: 'Menta', colors: ['#E76F51', '#2A9D8F', '#E9C46A', '#F28482', '#F4A261', '#8D6E63', '#9381FF', '#BC6C25', '#52B788', '#FFB703', '#6C757D', '#219EBC'], need: { medal: 'd7' } },
    { id: 'vivo', name: 'Vivo', colors: ['#FF3D6E', '#3B82F6', '#F2C200', '#EC4899', '#FF8C1A', '#B45309', '#A855F7', '#D97706', '#22C55E', '#FACC15', '#64748B', '#06B6D4'], need: { medal: 'w5' } },
    { id: 'noche', name: 'Noche', colors: ['#B71C1C', '#0D47A1', '#F9A825', '#880E4F', '#E65100', '#5D4037', '#4A148C', '#8D3B0F', '#1B5E20', '#C49000', '#37474F', '#006064'], need: { medal: 'w10' } },
  ],
  introSprite: (c, i) => `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="#FFF8EC" stroke="${c}" stroke-width="2"/><g class="sym" transform="translate(20 20) scale(1.15) translate(-12 -12)" style="--c:${c}">${ITEM_SVG[i % ITEM_SVG.length]}</g></svg>`,
  build(ctx) {
    run++; st = makeLevel(ctx.level, ctx.mode, ctx.seed); hist = []; usedUndo = false; busy = false; flash = -1;
    undos = ctx.daily ? 3 : st.spec.undos;
    // el aspecto de cada objeto (giro, tamaño, empujoncito) sale de su propia semilla: no toca la del nivel
    const r = rng((+ctx.seed || 1) * 13 + ctx.level);
    look = st.items.map(() => ({ rot: Math.round((r() - .5) * 32), sc: .076 + r() * .005, jx: (r() - .5) * 2 * JIT, jy: (r() - .5) * 2 * JIT }));
    // tamaños distintos (0,7–1) para que no destaquen por iguales; con su propia semilla, así la escena no cambia. Los de un
    // estante no: se asoman unos detrás de otros y tienen que seguir solapándose
    const rv = rng((+ctx.seed || 1) * 13 + ctx.level + 1); look.forEach((v, i) => { const f = .7 + .3 * rv(); if (st.items[i].pile < 0) v.sc *= f });
    ctx.el.innerHTML = '<svg id="room" role="img" aria-label="Habitación con objetos por ordenar"></svg>'; svgEl = ctx.el.firstChild;
    const mk = c => { const g = document.createElementNS(NS, 'g'); g.setAttribute('class', c); return g };
    camEl = mk('cam'); itsEl = mk('its'); hudEl = mk('hud'); const scn = mk('scn'), cl = mk('clut'), ct = mk('clut top');
    camEl.append(scn, cl, itsEl, ct); svgEl.append(camEl, hudEl);
    place(); clut = []; clut = clutter((+ctx.seed || 1) * 29 + ctx.level * 7 + 3);
    scn.innerHTML = DEFS + scene(st.room, Math.floor(r() * 1e9), clutSVG(clut.filter(c => c.behind && !c.top))); clampCam();
    // el relleno va encima de la escena (salvo lo que asoma tras un mueble), con brillo normal: no parece tapado
    cl.innerHTML = CLUT_DEFS + clutSVG(clut.filter(c => !c.behind && !c.top)); ct.innerHTML = clutSVG(clut.filter(c => c.top));
    ptrs = new Map(); gest = null; lastTap = null;
    gestures(svgEl);
    colors = S.skin().colors; draw(); hud();
    // la primera vez que la habitación no cabe entera, cómo se mueve uno por ella: un cartel dentro del tablero que se
    // desvanece solo (en la línea de ayuda cambiaría el alto del tablero después de medirlo)
    if (!hinted && (st.room.RW * C.k > L.vw + .01 || st.room.RH * C.k > L.VH + .01)) { hinted = true;
      const g = mk('zhint'), y = L.VY + L.VH - 3.3;
      g.innerHTML = `<rect x="${n2(L.vw / 2 - 7.5)}" y="${n2(y)}" width="15" height="2.6" rx="1.3"/><g transform="translate(${n2(L.vw / 2)} ${n2(y + 1.15)}) scale(.045)"><text text-anchor="middle">Pellizca para acercar o alejar</text><text y="20" text-anchor="middle">· arrastra para moverte ·</text></g>`;
      svgEl.append(g) }
    return { seconds: st.seconds };
  },
  action: undo, dbg: () => (st.view = view(), st),
  skin(k) { colors = k.colors; if (st && svgEl && !busy) draw() },
  leave() { run++; busy = false },
};
})();
