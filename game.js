// La Casa Patas Arriba: el montón de objetos sobre la estancia dibujada, las cajas de pedido, la bandeja y las animaciones.
// una casa de día: este juego va siempre en claro, aunque el móvil esté en modo oscuro
document.documentElement.dataset.theme = 'light'; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#FFF6EE');
// Las reglas están en engine.js; el armazón (shell.js) pone el resto.
const GAME = (() => {
const NS = 'http://www.w3.org/2000/svg';
// Un solo SVG medido en píxeles: arriba las cajas de pedido y la bandeja, que flotan sobre la escena, y debajo la ventana al montón,
// que se acerca, se aleja y se mueve con la cámara C (k = píxeles por unidad; tx, ty = dónde cae en pantalla la fila Y0 del motor,
// un poco por encima del montón: lo de más arriba es pared y queda detrás de las cajas). La escena se pinta también fuera del
// SVG (overflow visible), así que llena la pantalla de borde a borde. Un objeto mide st.D unidades: al empezar, unos 58 px (el dibujo, que llena 1,4 veces ese hueco, algo más).
const GAP = 8, BH = 58, TRH = 44, TAP_PX = 12, TOUCH = 58; // arriba, compacto: cajas de 58 (con su pestaña) y bandeja de 44
let Y0 = 0, HV = 1;
let st, svgEl, camEl, itsEl, hudEl, fxEl, look = [], colors = [], extras = 0, usedExtra = false, run = 0, L = null, over = false, told = {}, cap0 = 7, slide = null, hinted = false;
let C = { k: 1, tx: 0, ty: 0 }, ptrs = new Map(), gest = null, lastTap = null;

function place() {
  const b = svgEl.getBoundingClientRect(), w = b.width || 360, h = b.height || 520, ns = st.slots.length;
  svgEl.setAttribute('viewBox', `0 0 ${Math.round(w)} ${Math.round(h)}`);
  const bw = Math.min(138, (w - GAP * (ns + 1)) / ns), ox = (w - ns * bw - (ns - 1) * GAP) / 2;
  const TY = 6 + BH + 4, VY = TY + TRH + 6, VH = Math.max(120, h - VY), RW = st.room.RW, RH = HV = st.H - (Y0 = Math.max(0, st.top + .5 * st.D - 2));
  const kf = Math.min(w / RW, VH / RH), kt = TOUCH / st.D; // kf: toda la estancia a la vista; kt: objetos a tamaño de dedo
  L = { w, h, bw, ox, TY, VY, VH, kf, kmin: Math.min(kf, kt * .7), kmax: Math.max(kt * 2.2, kf * 1.5) };
  // al empezar: a tamaño de dedo (o ajustada, si así ya se ve grande), mirando al montón, que está abajo
  C = { k: Math.max(kf, kt), tx: 0, ty: 0 }; C.tx = (w - RW * C.k) / 2; C.ty = VY + VH - RH * C.k; clampCam();
}
// la estancia nunca se sale de su ventana: si es más pequeña, centrada; si es más grande, la cubre entera
function clampCam() {
  const { w, VY, VH } = L, k = C.k = Math.min(L.kmax, Math.max(L.kmin, C.k)), rw = st.room.RW * k, rh = HV * k;
  C.tx = rw <= w ? (w - rw) / 2 : Math.min(0, Math.max(w - rw, C.tx));
  C.ty = rh <= VH ? VY + (VH - rh) / 2 : Math.min(VY, Math.max(VY + VH - rh, C.ty));
  if (camEl) camEl.setAttribute('transform', `translate(${n2(C.tx)} ${n2(C.ty)}) scale(${+C.k.toFixed(4)}) translate(0 ${n2(-Y0)})`);
}
function zoomAt(k, ux, uy) { const rx = (ux - C.tx) / C.k, ry = (uy - C.ty) / C.k; C.k = Math.min(L.kmax, Math.max(L.kmin, k)); C.tx = ux - rx * C.k; C.ty = uy - ry * C.k; clampCam() }
const fitCam = () => { C.k = L.kf; clampCam() };
const toUnits = (cx, cy) => { const b = svgEl.getBoundingClientRect(); return [(cx - b.left) * L.w / (b.width || L.w), (cy - b.top) * L.h / (b.height || L.h)] };
const FIT = () => [L.w - 26, L.VY + 24];

// ---------- objetos ----------
// cinta: puestos de RW/bw unidades bajo la estancia; los que no caben esperan fuera (se cuentan en el cartel)
const posOf = i => { const t = st.items[i]; return t.belt < 0 ? [t.x, t.y] : [(beltRank(st, i) + .5) * st.room.RW / st.bw, st.room.RH + .75 * st.D] };
const sizeOf = i => 1.3 * st.D * look[i].sc;
const shown = i => !st.items[i].gone && (st.items[i].belt < 0 || beltRank(st, i) < st.bw);
const drawOrder = () => st.items.map((_, i) => i).filter(shown).sort((a, b) => { const A = st.items[a], B = st.items[b];
  // por profundidad (lo de más abajo en pantalla, delante); cada capa cuenta como 0,8·D más adelante, así lo que tapa siempre va encima
  return (A.belt >= 0) - (B.belt >= 0) || A.y + .8 * st.D * A.z - B.y - .8 * st.D * B.z || A.x - B.x });
// tapado: el mismo dibujo, más oscuro (el color del objeto en JS; los fijos, por variables que heredan los <use>)
const mix = (a, b, f) => '#' + [1, 3, 5].map(j => Math.round(parseInt(a.substr(j, 2), 16) * (1 - f) + parseInt(b.substr(j, 2), 16) * f).toString(16).padStart(2, '0')).join('');
const colOf = t => colors[t % colors.length] || '#FF8FA3';
// en las cajas, la bandeja y al volar: el dibujo de frente
const useOf = (k, s, rot, c) => `<use href="#o-c${k}" width="24" height="24" transform="rotate(${rot}) scale(${+(s / 24).toFixed(4)}) translate(-12 -12)" style="--c:${c}"/>`;
// Forma de cada objeto del catálogo, en 2.5D isométrica: f plano tumbado en el suelo, k plano grueso (libro, móvil), b caja,
// t caja alta, c cilindro bajo, C cilindro alto, s esfera. El dibujo del catálogo va pintado sobre su cara, con la misma proyección.
const SHAPE = 'kcffbffcfCfkCcffsbkcsffsCbfcfkkffbsbfffccCCfffbcCcffffffffffffsbffffskfcffbbffffffbffcfffssffsfsffcbffcffkbffffkbkffcfffcffkCsffbfbCcffffsffkfCkkbff';
const iso3 = (u, v, z) => [(u - v) * .866, (u + v) * .5 - z]; // ejes del suelo a ±30°, z hacia arriba
const P3 = ps => 'M' + ps.map(p => `${n2(p[0])} ${n2(p[1])}`).join('L') + 'Z';
const M3 = (a, b, c, d, e, f) => `matrix(${[a, b, c, d, e, f].map(v => +v.toFixed(4)).join(' ')})`;
// Un objeto con la base en (0, 0): luz de arriba a la izquierda (tapa la más clara, lado izquierdo medio, derecho oscuro),
// contorno fino y el dibujo como etiqueta en la cara de delante; p.rot (0–3) gira el objeto en pasos de 90° sobre el suelo.
function obj3(k, s, p, c) {
  const sh = SHAPE[k] || 'f', lt = mix(c, '#FFFFFF', .3), md = mix(c, '#2E2233', .12), dk = mix(c, '#2E2233', .35), sw = n2(s * .018);
  const dec = tf => `<use href="#o-c${k}" width="24" height="24" transform="${tf} translate(-12 -12)" style="--c:${c}"/>`;
  const face = (f, d) => `<path fill="${f}" stroke="#3A2735" stroke-width="${sw}" stroke-linejoin="round" d="${d}"/>`;
  if (sh === 'f' || sh === 'k') { // tumbado: el dibujo en el plano del suelo y, debajo, su canto
    const t = s * (sh === 'k' ? .12 : .045), q = s * 1.5 / 41.6, fl = y => `${M3(.866 * q, .5 * q, -.866 * q, .5 * q, 0, y)} rotate(${p.rot * 90}) translate(-12 -12)`;
    const x = (y, sty) => `<use href="#o-x${k}" width="24" height="24" transform="${fl(y)}" style="${sty}"/>`;
    return x(0, `--cx:#3A2735;--xw:2.4`) + x(0, `--cx:${dk}`) + x(-t / 2, `--cx:${dk}`) + `<g transform="${fl(-t)}"><use href="#o-c${k}" width="24" height="24" style="--c:${c}"/></g>`;
  }
  if (sh === 'b' || sh === 't') { // caja: tres caras; el dibujo en la de la izquierda o en la de la derecha, según el giro
    const side = p.rot & 1, a = s * (side ? .5 : .66), b = s * (side ? .66 : .5), h = s * (sh === 't' ? .78 : .5), A = a / 2, B = b / 2;
    const P = (u, v, z) => iso3(u, v, z), qd = 1.25 * Math.min(side ? b : a, h) / 24;
    const lab = side ? dec(`${M3(.866 * qd, -.5 * qd, 0, qd, ...P(A, 0, h / 2))}`) : dec(`${M3(.866 * qd, .5 * qd, 0, qd, ...P(0, B, h / 2))}`);
    return face(dk, P3([P(A, -B, 0), P(A, B, 0), P(A, B, h), P(A, -B, h)])) + face(md, P3([P(-A, B, 0), P(A, B, 0), P(A, B, h), P(-A, B, h)])) +
      face(lt, P3([P(-A, -B, h), P(A, -B, h), P(A, B, h), P(-A, B, h)])) + lab;
  }
  if (sh === 'c' || sh === 'C') { // cilindro: cuerpo con sombreado de lado a lado, tapa elíptica y el dibujo delante
    const rx = s * (sh === 'C' ? .26 : .34), ry = rx * .577, h = s * (sh === 'C' ? .82 : .5), qd = 1.3 * Math.min(2 * rx, h + ry) / 24;
    const body = `M${n2(-rx)} ${n2(-h)}V0A${n2(rx)} ${n2(ry)} 0 0 0 ${n2(rx)} 0V${n2(-h)}Z`;
    return face(md, body) + `<path class="ov" fill="url(#o-cyl)" d="${body}"/>` + dec(`translate(0 ${n2(-h / 2 + ry * .4)}) scale(${+qd.toFixed(4)})`) +
      `<ellipse fill="${lt}" stroke="#3A2735" stroke-width="${sw}" cx="0" cy="${n2(-h)}" rx="${n2(rx)}" ry="${n2(ry)}"/>`;
  }
  const r = s * .4; // esfera: el dibujo, redondo, con luz arriba a la izquierda y sombra abajo a la derecha
  return dec(`translate(0 ${n2(-r)}) scale(${+(2.1 * r / 24).toFixed(4)})`) + `<circle class="ov" fill="url(#o-sph)" cy="${n2(-r)}" r="${n2(r * .92)}"/>`;
}
// la base del objeto va algo más abajo de su sitio (así el dibujo queda centrado donde se toca); lo de capas altas, encima
const BASE = { f: 0, k: .06, b: .25, t: .38, c: .25, C: .4, s: .4 };
function itemSVG(i) {
  const t = st.items[i], v = look[i], [x, y] = posOf(i), s = sizeOf(i), cov = t.belt < 0 && covered(st, i), c = colOf(t.t), k = st.kinds[t.t], by = n2(BASE[SHAPE[k]] * s - (t.belt < 0 ? t.z * .16 * s : 0));
  const mv = slide && t.belt >= 0 && beltRank(st, i) >= slide.r ? ` class="mv slide" style="--sx:${n2(slide.d)}px"` : ' class="mv"';
  return `<g class="it${cov ? ' cov' : ''}" data-i="${i}" transform="translate(${n2(x)} ${n2(y)})"><g${mv}><g transform="translate(0 ${by})">` +
    `<ellipse class="shd" cx="${n2(.06 * s)}" cy="${n2(.03 * s)}" rx="${n2(.46 * s)}" ry="${n2(.25 * s)}"/>` + obj3(k, s, v, cov ? mix(c, '#4A4458', .32) : c) + '</g></g></g>';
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
const boxMid = s => [boxX(s) + 19, 6 + 25];
const LOCK = '<path class="lockb" d="M-9-2v-6a9 9 0 0 1 18 0v6"/><rect class="lockc" x="-13" y="-3" width="26" height="21" rx="5"/><circle class="lockh" cy="5" r="3"/><rect class="lockh" x="-1.4" y="6" width="2.8" height="6" rx="1"/>';
// caja de cartón azul con tapa, baja: en la etiqueta el dibujo a la izquierda y el nombre a su lado; la cuenta (0/4) en una
// pestaña pegada debajo. La del candado, gris: el candado y cuántas cajas faltan para abrirla.
function boxSVG(b, s, cls = '') {
  const x = boxX(s), w = L.bw, h = 44, cx = (32 + w - 6) / 2;
  if (!b) return `<g transform="translate(${n2(x)} 6)"><rect class="oempty" y="3" width="${n2(w)}" height="${h - 3}" rx="10"/></g>`;
  const txt = (t, cls2, size) => { let { fs, ls } = wrap(t, w - 38); if (ls.length > 1) fs = Math.min(fs, 11); else fs = Math.min(fs, size);
    return ls.map((l, j) => `<text class="${cls2}" x="${n2(cx)}" y="${ls.length > 1 ? 24 + j * 12 : 31}" text-anchor="middle" style="font-size:${fs}px">${l}</text>`).join('') };
  let in_ = '';
  if (b.lock) in_ = `<g transform="translate(19 26) scale(.6)">${LOCK}</g>` + txt(`Falta${b.lock > 1 ? 'n' : ''} ${b.lock} caja${b.lock > 1 ? 's' : ''}`, 'olock', 12);
  else { const two = b.k.length > 1;
    in_ = b.k.map((t, j) => `<g transform="translate(${two ? (j ? 25 : 13) : 19} ${two ? (j ? 30 : 21) : 26})">${useOf(st.kinds[t], two ? 16 : 22, 0, colOf(t))}</g>`).join('') + txt(nameOf(b), 'oname', 15) +
      `<rect class="ocnt" x="${n2(w / 2 - 22)}" y="37" width="44" height="18" rx="6"/><text class="ocntt" x="${n2(w / 2)}" y="51" text-anchor="middle">${b.got}/${b.n}</text>` }
  return `<g transform="translate(${n2(x)} 6)"><g class="order${b.lock ? ' locked' : ''}${cls}"><rect class="ob" y="3" width="${n2(w)}" height="${h - 3}" rx="9"/>` +
    `<rect class="olab" x="5" y="11" width="${n2(w - 10)}" height="${h - 17}" rx="6"/><rect class="olid" x="-2" y="0" width="${n2(w + 4)}" height="9" rx="4"/>${in_}` +
    (cls === ' shut' ? `<g class="flaps"><rect class="oclose" x="-2" y="0" width="${n2(w + 4)}" height="${h}" rx="9"/><rect class="otape" x="${n2(w / 2 - 8)}" y="0" width="16" height="${h}"/></g>` : '') + '</g></g>';
}
const slotSize = () => Math.min(34, (L.w - 34 - (st.cap - 1) * 5) / st.cap);
const slotPos = k => { const ss = slotSize(), tw = st.cap * ss + (st.cap - 1) * 5; return [(L.w - tw) / 2 + k * (ss + 5) + ss / 2, L.TY + TRH / 2] };
function traySVG(hide) {
  const ss = slotSize(), tw = st.cap * ss + (st.cap - 1) * 5 + 24, free = st.cap - st.tray.length;
  return `<rect class="tray${free <= 1 ? ' low' : ''}" x="${n2((L.w - tw) / 2)}" y="${L.TY}" width="${n2(tw)}" height="${TRH}" rx="18"/><rect class="trayin" x="${n2((L.w - tw) / 2 + 4)}" y="${L.TY + 4}" width="${n2(tw - 8)}" height="${TRH - 8}" rx="14"/>` +
    Array.from({ length: st.cap }, (_, k) => { const [x, y] = slotPos(k); return `<rect class="slot${k >= cap0 ? ' xtra' : ''}" x="${n2(x - ss / 2)}" y="${n2(y - ss / 2)}" width="${n2(ss)}" height="${n2(ss)}" rx="8"/>` }).join('') +
    st.tray.map((i, k) => { if (i === hide) return ''; const [x, y] = slotPos(k); return `<g transform="translate(${n2(x)} ${n2(y)})">${useOf(st.kinds[st.items[i].t], ss * .9, 0, colOf(st.items[i].t))}</g>` }).join('');
}
// hide = objeto que aún va volando a la bandeja; fresh = cajas recién llegadas (entran con animación)
function draw(hide = -1, fresh = []) {
  itsEl.innerHTML = beltSVG() + drawOrder().map(itemSVG).join(''); slide = null;
  const [fx, fy] = FIT();
  hudEl.innerHTML = st.slots.map((b, s) => boxSVG(b, s, fresh.includes(s) ? (b && b.opened ? ' open' : ' in') : '')).join('') + traySVG(hide) +
    `<g class="fitbtn" transform="translate(${n2(fx)} ${n2(fy)})"><circle r="18"/><path d="M-8-2v-6h6M8 2v6h-6M-8-8l5 5M8 8l-5-5"/></g>`;
  st.slots.forEach(b => { if (b) delete b.opened });
}
// lo que ve uitest.js: tamaño y sitio de cada objeto que queda, en unidades y en píxeles
// ty: dónde cae la fila 0 del motor (para pasar posiciones del motor a píxeles); H y ty0: el alto y la arriba de lo que enseña la cámara
const view = () => ({ w: L.w, h: L.h, bw: L.bw, VY: L.VY, VH: L.VH, k: C.k, tx: C.tx, ty: C.ty - Y0 * C.k, ty0: C.ty, kf: L.kf, kmin: L.kmin, kmax: L.kmax, RW: st.room.RW, H: HV,
  items: st.items.map((t, i) => shown(i) ? { x: posOf(i)[0], y: posOf(i)[1], s: sizeOf(i), px: sizeOf(i) * C.k } : null) });

const n2 = v => Math.round(v * 100) / 100;
// ---------- la estancia, vista desde arriba en perspectiva (isométrica) ----------
// En unidades del motor (x a la derecha, y hacia abajo). Ejes del suelo: U baja a la derecha y V baja a la izquierda, a 30°; la
// altura sube en vertical. Las dos paredes se juntan en una esquina justo encima del montón (la izquierda corre por V, la derecha
// por U) y el suelo de baldosas en rombo sigue por fuera de la ventana: la escena llena toda la pantalla por detrás de los botones.
const UX = Math.cos(Math.PI / 6), UY = .5, T30 = UY / UX;
const pt = ([x, y]) => `${n2(x)} ${n2(y)}`;
const poly = (fill, ps, cls = '') => `<path${cls ? ` class="${cls}"` : ''} fill="${fill}" d="M${ps.map(pt).join('L')}Z"/>`;
const iso = ([x, y], u = 0, v = 0, h = 0) => [x + (u - v) * UX, y + (u + v) * UY - h];
const shade = (c, f) => mix(c, '#2E2233', f), light = (c, f) => mix(c, '#FFFFFF', f);
// caja con su esquina de atrás en p: a de largo por U, b por V y h de alto; se ven la tapa y los dos lados de delante
function box(p, a, b, h, c, top) {
  const P = (u, v, z) => iso(p, u, v, z);
  return poly(shade(c, .12), [P(a, 0, 0), P(a, b, 0), P(a, b, h), P(a, 0, h)]) + poly(shade(c, .28), [P(0, b, 0), P(a, b, 0), P(a, b, h), P(0, b, h)]) +
    poly(top || light(c, .12), [P(0, 0, h), P(a, 0, h), P(a, b, h), P(0, b, h)]);
}
// bote: cilindro de pie con la base en p
const cyl = ([x, y], r, h, c, lid) => `<path fill="${shade(c, .1)}" d="M${n2(x - r)} ${n2(y - h)}V${n2(y)}A${n2(r)} ${n2(r * .5)} 0 0 0 ${n2(x + r)} ${n2(y)}V${n2(y - h)}Z"/>` +
  `<ellipse fill="${lid || light(c, .2)}" cx="${n2(x)}" cy="${n2(y - h)}" rx="${n2(r)}" ry="${n2(r * .5)}"/>`;
// Paleta de cada estancia: pared izquierda y derecha, suelo, juntas, madera, metal y color de los muebles. Al aire libre (jardín,
// playa) las paredes son seto o cielo y no llevan paneles.
const LOOK = [
  { wl: '#F2D2BD', wr: '#F8E3D3', fl: '#EADCCB', ln: '#D3C0AA', wd: '#E8A262', mt: '#5B8DEF', fu: '#C8553D' }, // recibidor
  { wl: '#C9E6CD', wr: '#DDF1DF', fl: '#F1EEE7', ln: '#D7D1C5', wd: '#F0B45E', mt: '#4C9BE8', fu: '#2E7D32' }, // cocina
  { wl: '#F2D9B9', wr: '#F8E8D0', fl: '#E5D2BA', ln: '#C9B192', wd: '#D98E4E', mt: '#8E5BD0', fu: '#8E3B2E' }, // comedor
  { wl: '#D3DAEE', wr: '#E4E9F6', fl: '#E8DBC8', ln: '#CDBBA3', wd: '#E0995A', mt: '#4B6FC8', fu: '#4B5D8E' }, // salón
  { wl: '#E3C8AC', wr: '#EFDAC4', fl: '#D8C2A4', ln: '#BCA180', wd: '#C98345', mt: '#6E4A33', fu: '#3E5C3A' }, // biblioteca
  { wl: '#D6D4CF', wr: '#E5E3DE', fl: '#E3E1DD', ln: '#C8C5BF', wd: '#F0A04B', mt: '#2F6FD6', fu: '#5A6B7A' }, // trastero
  { wl: '#E8D0E8', wr: '#F3E1F2', fl: '#EBDCCB', ln: '#D2BEA8', wd: '#E5A06A', mt: '#9B6BD6', fu: '#7B3F78' }, // dormitorio
  { wl: '#C4E9EC', wr: '#DAF4F5', fl: '#F1F4F5', ln: '#C9D4DA', wd: '#F2B866', mt: '#2FA3B0', fu: '#1F7A80' }, // baño
  { wl: '#EED3A6', wr: '#F6E3C2', fl: '#DCC09A', ln: '#BFA077', wd: '#C9803F', mt: '#7A5A3A', fu: '#9C5B13' }, // desván
  { wl: '#86C46A', wr: '#9DD383', fl: '#C3E3A4', ln: '#A8CF87', wd: '#D99A5B', mt: '#E58BBA', fu: '#E0A030', out: 1 }, // jardín
  { wl: '#CDD5DA', wr: '#DEE4E8', fl: '#DCDFE2', ln: '#C0C5CA', wd: '#F09A3E', mt: '#2F6FD6', fu: '#C8553D' }, // taller
  { wl: '#FFE09A', wr: '#FFEBC0', fl: '#EAF2E6', ln: '#CFDCCB', wd: '#F2A65A', mt: '#3F6FD8', fu: '#E8505B' }, // cuarto de juegos
  { wl: '#F8E2C3', wr: '#FCEEDA', fl: '#EDE6DC', ln: '#D4CABB', wd: '#E39B55', mt: '#2E7D6B', fu: '#B23A48' }, // tienda
  { wl: '#9FD9EE', wr: '#BDE7F4', fl: '#F3E0B2', ln: '#E1C991', wd: '#E8A15A', mt: '#E8505B', fu: '#2F9E8F', out: 2 }, // playa
];
// lo que hay en las baldas va en tonos apagados de cartón y de la pared, para que no parezca algo que haya que ordenar
const CARD = ['#D9B48A', '#E6CCA2', '#CDA57C'];
// muebles contra una pared: s = distancia a la esquina a lo largo de la pared, d = hacia dentro de la estancia
function onWall(C, side) { return (s, d, z = 0) => side ? iso(C, s, d, z) : iso(C, d, s, z) }
function wallBox(C, side, s, d0, len, dp, h, c, top) { const p = onWall(C, side)(s, d0); return side ? box(p, len, dp, h, c, top) : box(p, dp, len, h, c, top) }
// estantería: tablas de abajo arriba (la de arriba tapa el fondo de la de abajo), con botes y cajas encima, y los postes de delante
function shelves(C, side, s0, len, V, r) {
  const W = onWall(C, side), dp = 1.5, lv = [.5, 2.6, 4.7, 6.8]; let g = '';
  [[0, 0], [len - .25, 0]].forEach(([s]) => g += wallBox(C, side, s0 + s, 0, .25, .25, 7.4, V.mt));
  lv.forEach((z, j) => {
    g += (side ? box(W(s0, 0, z), len, dp, .28, V.wd) : box(W(s0, 0, z), dp, len, .28, V.wd));
    if (j === lv.length - 1) return;
    for (let s = s0 + .5; s < s0 + len - .8; s += .9 + r() * .7) {
      if (r() < .5) { const c = CARD[Math.floor(r() * 3)], a = .7 + r() * .3; g += side ? box(W(s, .3, z + .28), a, .8, .7 + r() * .5, c) : box(W(s, .3, z + .28), .8, a, .7 + r() * .5, c) }
      else { const [x, y] = W(s + .3, .8, z + .28); g += cyl([x, y], .32, .8 + r() * .7, shade(V.wl, .08 + r() * .12)) }
    }
  });
  [[0], [len - .25]].forEach(([s]) => g += wallBox(C, side, s0 + s, dp - .25, .25, .25, 7.4, V.mt));
  return g;
}
// ventana, puerta enrollable o puerta: un hueco en la pared, a ras de ella
function opening(C, side, s0, len, z0, z1, kind, V) {
  const W = onWall(C, side), q = (s, z) => W(s, 0, z), fr = shade(V.wr, .35);
  let g = poly(fr, [q(s0 - .25, z0 - .25), q(s0 + len + .25, z0 - .25), q(s0 + len + .25, z1 + .25), q(s0 - .25, z1 + .25)]);
  if (kind === 'roll') { g += poly('#C9CDD2', [q(s0, z0), q(s0 + len, z0), q(s0 + len, z1), q(s0, z1)]);
    for (let z = z0 + .45; z < z1; z += .45) g += `<path class="ln" d="M${pt(q(s0, z))}L${pt(q(s0 + len, z))}"/>`; return g }
  if (kind === 'door') { g += poly(V.fu, [q(s0, z0), q(s0 + len, z0), q(s0 + len, z1), q(s0, z1)]) + poly(light(V.fu, .25), [q(s0 + .35, z0 + .6), q(s0 + len - .35, z0 + .6), q(s0 + len - .35, z1 - .5), q(s0 + .35, z1 - .5)]);
    const [x, y] = q(s0 + len - .45, (z0 + z1) / 2); return g + `<circle fill="#FFC93C" cx="${n2(x)}" cy="${n2(y)}" r=".18"/>` }
  g += poly('#BFE6F7', [q(s0, z0), q(s0 + len, z0), q(s0 + len, z1), q(s0, z1)]) + poly('#E6F6FD', [q(s0 + .3, z1 - .3), q(s0 + .9, z1 - .3), q(s0 + .3, z1 - 1.5)], 'ns');
  return g + `<path class="ln" d="M${pt(q(s0 + len / 2, z0))}L${pt(q(s0 + len / 2, z1))}M${pt(q(s0, (z0 + z1) / 2))}L${pt(q(s0 + len, (z0 + z1) / 2))}"/>` +
    (side ? box(W(s0 - .3, 0, z0 - .3), len + .6, .5, .2, '#FFFFFF') : box(W(s0 - .3, 0, z0 - .3), .5, len + .6, .2, '#FFFFFF'));
}
// alfombra, mesa, cesta, cinta de adorno y maceta: en el suelo, por debajo del montón (los objetos se apoyan encima)
const FLOOR = {
  rug: (p, V, r) => { const a = 5 + r() * 2, b = 4 + r() * 2, P = (u, v) => iso(p, u, v);
    return poly(V.fu, [P(0, 0), P(a, 0), P(a, b), P(0, b)]) + poly(light(V.fu, .35), [P(.5, .5), P(a - .5, .5), P(a - .5, b - .5), P(.5, b - .5)]) + poly(V.fu, [P(1, 1), P(a - 1, 1), P(a - 1, b - 1), P(1, b - 1)]) },
  table: (p, V, r) => { const a = 4.5 + r() * 1.5, b = 2.6 + r(), h = 2.2, legs = [[0, 0], [a - .3, 0], [0, b - .3], [a - .3, b - .3]];
    return legs.map(([u, v]) => box(iso(p, u, v), .3, .3, h, V.wd)).join('') + box(iso(p, 0, 0, h), a, b, .35, V.wd) },
  crate: (p, V) => { const a = 3.4, b = 2.6, h = 1.8, c = '#58B947', P = (u, v, z) => iso(p, u, v, z);
    let g = poly(shade(c, .45), [P(0, 0, h), P(a, 0, h), P(a, b, h), P(0, b, h)]) + box(p, a, b, h, c, 'none');
    for (let u = .45; u < a; u += .6) g += `<path class="ln" d="M${pt(P(u, b, .25))}L${pt(P(u, b, h - .3))}"/>`;
    for (let v = .45; v < b; v += .6) g += `<path class="ln" d="M${pt(P(a, v, .25))}L${pt(P(a, v, h - .3))}"/>`;
    return g },
  belt: (p, V) => { const a = 9, b = 2, h = .9, P = (u, v, z) => iso(p, u, v, z);
    let g = box(iso(p, .3, .3), .3, .3, h, '#7C8592') + box(iso(p, a - .6, b - .6), .3, .3, h, '#7C8592') + box(iso(p, 0, 0, h), a, b, .3, '#8D96A3', '#B7BEC7');
    for (let u = .3; u < a; u += .5) g += `<path class="ln" d="M${pt(P(u, .15, h + .3))}L${pt(P(u, b - .15, h + .3))}"/>`;
    return g + box(iso(p, 0, b - .2, h + .3), a, .2, .15, '#FFC93C') },
  plant: (p, V, r) => { const [x, y] = iso(p, .8, .8); let g = cyl([x, y], .75, 1.1, '#D77B4C', '#7A4A2E');
    for (let k = 0; k < 6; k++) { const a = -2.6 + k * .45 + r() * .2; g += `<ellipse fill="${k & 1 ? '#5FAE4E' : '#78C760'}" cx="${n2(x + Math.cos(a) * .9)}" cy="${n2(y - 1.4 + Math.sin(a) * 1.1)}" rx=".75" ry=".35" transform="rotate(${Math.round(a * 57.3)} ${n2(x + Math.cos(a) * .9)} ${n2(y - 1.4 + Math.sin(a) * 1.1)})"/>` }
    return g },
  boxes: (p, V, r) => box(p, 1.6, 1.4, 1.2, CARD[0]) + box(iso(p, .2, .1, 1.2), 1.2, 1.1, .9, CARD[1]),
};
// lo que dibuja cada mueble del motor (ROOM_KIT): del centro, la pieza grande; de los lados, la pequeña; de la pared, su hueco
const MID_AS = { rug: 'rug', playmat: 'rug', tarp: 'rug', towel: 'rug', table: 'table', worktable: 'table', stall: 'table', bench: 'table', bed: 'rug', sofa: 'rug', tent: 'crate', sandcastle: 'crate' };
const SIDE_AS = { plant: 'plant', parasol: 'plant', boxes: 'boxes', crate: 'crate', barrel: 'boxes', toolbox: 'boxes', bucket: 'crate', beanbag: 'crate' };
const WALL_AS = { window: 'win', shopwindow: 'win', door: 'door', hut: 'door', workbench: 'roll', pegboard: 'roll', fence: 'roll', dune: 'roll' };
function scene(room, seed) {
  const r = rng(seed ^ room.deco), V = LOOK[room.w], { RW, RH } = room, top = st.top, x0 = -40, x1 = RW + 40, y0 = -40, y1 = RH + 40;
  const cx = RW * (room.mirror ? .64 : .36), cy = top + .4 - cx * T30, C = [cx, cy], fy = x => cy + Math.abs(x - cx) * T30;
  let s = `<rect fill="${V.fl}" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/>`, d = '';
  // baldosas en rombo: dos familias de rectas a ±30°
  for (let c = y0 - T30 * x1; c < y1 - T30 * x0; c += 2) d += `M${x0} ${n2(c + T30 * x0)}L${x1} ${n2(c + T30 * x1)}`;
  for (let c = y0 + T30 * x0; c < y1 + T30 * x1; c += 2) d += `M${x0} ${n2(c - T30 * x0)}L${x1} ${n2(c - T30 * x1)}`;
  s += `<path class="tile" stroke="${V.ln}" d="${d}"/>`;
  // paredes, zócalo y juntas verticales
  s += poly(V.wl, [[cx, y0], C, [x0, fy(x0)], [x0, y0]]) + poly(V.wr, [[cx, y0], C, [x1, fy(x1)], [x1, y0]]);
  if (!V.out) { s += poly(shade(V.wl, .1), [C, [x0, fy(x0)], [x0, fy(x0) - 1], [cx, cy - 1]]) + poly(shade(V.wr, .1), [C, [x1, fy(x1)], [x1, fy(x1) - 1], [cx, cy - 1]]);
    let j = ''; for (let x = cx - 1.73; x > x0; x -= 1.73) j += `M${n2(x)} ${y0}V${n2(fy(x) - 1)}`; for (let x = cx + 1.73; x < x1; x += 1.73) j += `M${n2(x)} ${y0}V${n2(fy(x) - 1)}`;
    s += `<path class="seam" stroke="${shade(V.wl, .18)}" d="${j}"/>` }
  else if (V.out === 2) s += poly('#4FB3D9', [[cx, cy - 2.5], C, [x0, fy(x0)], [x0, fy(x0) - 2.5]]) + poly('#63C1E3', [[cx, cy - 2.5], C, [x1, fy(x1)], [x1, fy(x1) - 2.5]]);
  else { let b = ''; for (let x = x0 + .7; x < x1; x += 1.4) b += `<circle fill="${shade(x < cx ? V.wl : V.wr, .12)}" cx="${n2(x)}" cy="${n2(fy(x) - 1.2 - (x * 7 % 3) * .4)}" r=".7"/>`; s += b }
  s += `<path class="seam" stroke="${shade(V.wl, .35)}" d="M${n2(cx)} ${y0}V${n2(cy)}"/>`;
  // la pared de la estantería es la más larga; en la otra, los huecos y muebles del motor
  const lenL = cx / UX, lenR = (RW - cx) / UX, shelfSide = room.mirror ? 1 : 0, other = 1 - shelfSide, longL = shelfSide ? lenR : lenL;
  s += shelves(C, shelfSide, .6, Math.min(9, longL - 1), V, r);
  const backs = room.pieces.filter(p => p.at === 'back').map(p => p.k).filter(k => k !== 'shelves' && k !== 'bookcase');
  let at = 1.2; const room2 = other ? lenR : lenL;
  backs.forEach(k => { if (at > room2 + 6) return; const kind = WALL_AS[k];
    if (kind) { const len = kind === 'win' ? 3.4 : 2.6; s += opening(C, other, at, len, kind === 'win' ? 3.2 : 0, kind === 'win' ? 6.6 : 5.4, kind, V); at += len + 1.2 }
    else { const len = 3.2, h = /wardrobe|bookcase/.test(k) ? 6 : 2.6; s += wallBox(C, other, at, 0, len, 1.6, h, V.fu); at += len + .8 } });
  // en el suelo: la pieza del centro y las de los lados, ordenadas de atrás adelante
  const pieces = [], mid = room.pieces.filter(p => p.at === 'mid'), side = room.pieces.filter(p => p.at === 'side');
  mid.slice(0, 2).forEach((p, j) => pieces.push([MID_AS[p.k] || 'rug', [RW * (.3 + .4 * j) + (r() - .5) * 2, top + 3 + j * 4 + r() * 3]]));
  side.slice(0, 3).forEach((p, j) => pieces.push([SIDE_AS[p.k] || 'boxes', [j % 2 ? RW - 2.5 : 1, RH - 5 - j * 3 + r()]]));
  if ([5, 10, 12].includes(room.w)) pieces.push(['belt', [RW * .15, top + 4 + r() * 3]]);
  if (r() < .6) pieces.push(['crate', [RW * (.55 + r() * .25), RH - 4.5]]);
  pieces.sort((a, b) => (a[0] === 'rug' ? -1 : 0) - (b[0] === 'rug' ? -1 : 0) || a[1][1] - b[1][1]).forEach(([k, p]) => s += FLOOR[k](p, V, r));
  return `<g class="pal">${s}</g>`;
}

// Cada dibujo del catálogo es un <symbol> que se pone con <use>: debajo una copia oscura desplazada (el canto), encima el
// dibujo con su contorno y por último un brillo (degradado de claro arriba a sombra abajo) sobre las mismas formas.
const ITEM_DEFS = '<style>.sym.gls.gls * { fill: url(#o-gl) }</style><defs><linearGradient id="o-cyl"><stop offset="0" stop-color="#fff" stop-opacity=".4"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".65" stop-color="#2E2233" stop-opacity=".08"/><stop offset="1" stop-color="#2E2233" stop-opacity=".42"/></linearGradient>' +
  '<radialGradient id="o-sph" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".28" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#2E2233" stop-opacity=".06"/><stop offset="1" stop-color="#2E2233" stop-opacity=".5"/></radialGradient><linearGradient id="o-gl" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/>' +
  '<stop offset=".62" stop-color="#2E2233" stop-opacity="0"/><stop offset="1" stop-color="#2E2233" stop-opacity=".32"/></linearGradient>' +
  ITEM_SVG.map((d, k) => `<symbol id="o-c${k}" viewBox="0 0 24 24" overflow="visible"><g class="sym">${d}</g><g class="sym gls">${d}</g></symbol><symbol id="o-x${k}" viewBox="0 0 24 24" overflow="visible"><g class="sym ex">${d}</g></symbol>`).join('') + '</defs>';

// lo que hay bajo el dedo: el objeto de más arriba cuyo círculo contiene el punto; si ese está tapado y otro libre también
// lo contiene, el libre (el dedo no tiene que ser preciso)
function itemAt(ux, uy) {
  if (uy < L.VY) return -1;
  const x = (ux - C.tx) / C.k, y = (uy - C.ty) / C.k + Y0;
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
  const n = st.items.length, rest = left(st);
  S.hud({ progress: 1 - rest / n, count: String(rest), badge: extras, actionOff: !extras || over }); // los huecos libres los enseña la bandeja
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
  else if (!res.win && !res.lose && st.cap - st.tray.length === 1) S.tip('¡Queda un solo hueco en la bandeja!' + (extras ? ' Puedes usar «Hueco extra».' : ''));
  else if (st.slots.some(b => b && b.lock) && !told.lock) { told.lock = 1; S.tip('El candado se abre al llenar las cajas que indica.') }
  if (res.lose) { S.sfx('bump'); S.shake();
    return S.end(false, { why: 'full', title: '¡Bandeja llena!', sub: `Se llenaron los ${st.cap} huecos. Antes de tocar, mira qué piden las cajas y coge eso primero; deja para luego lo que aún no pide ninguna caja` + (extras ? ', y usa «Hueco extra» cuando quede uno libre.' : '.') }) }
  if (res.win) { const ok = Math.max(cap0 - 3, st.peak), stars = Math.max(1, (st.maxFill <= ok ? 3 : st.maxFill <= ok + 1 ? 2 : 1) - (usedExtra ? 1 : 0));
    return S.end(true, { stars, sub: `¡Montón ordenado! Como mucho tuviste ${st.maxFill} de ${cap0} huecos de la bandeja ocupados.` }) }
}
function tapItem(i) {
  if (S.done || over || !st.items[i] || st.items[i].gone) return;
  const t = st.items[i];
  if (!canTap(st, i)) { S.sfx('soft'); S.buzz(20);
    if (!told.cov) { told.cov = 1; S.tip(t.belt >= 0 ? 'Aún no ha llegado: coge antes los de delante.' : 'Lo oscuro está tapado: quita primero lo de encima.') } return }
  const [x, y] = posOf(i), from = [C.tx + x * C.k, C.ty + (y - Y0) * C.k], fs = sizeOf(i) * C.k, before = st.slots.slice(), old = st.slots.map(b => b && { ...b }), k = st.tray.length;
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
  firstTip: 'Toca lo que piden las cajas. Lo demás espera en la bandeja: si se llena, pierdes.',
  modeInfo: { facil: 'bandeja de 8 · 4 huecos extra · cajas de 3', medio: 'bandeja de 7 · 2 huecos extra', dificil: 'bandeja de 6 · 1 hueco extra · cajas de 4' },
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
    look = st.items.map(t => { const sz = CATALOG[st.kinds[t.t]][3], rot = Math.floor(r() * 4); return { rot, sc: Math.min(1.12, Math.max(.86, .92 + (sz - 1) * .3)) * (.96 + r() * .08) } });
    ctx.el.innerHTML = '<svg id="room" role="img" aria-label="Montón de objetos por ordenar"></svg>'; svgEl = ctx.el.firstChild;
    const mk = c => { const g = document.createElementNS(NS, 'g'); g.setAttribute('class', c); return g };
    camEl = mk('cam'); itsEl = mk('its'); hudEl = mk('hud'); fxEl = mk('fx'); const scn = mk('scn');
    const defs = mk('defs'); defs.innerHTML = ITEM_DEFS; camEl.append(scn, itsEl); svgEl.append(defs, camEl, hudEl, fxEl);
    place(); scn.innerHTML = scene(st.room, Math.floor(r() * 1e9)); clampCam();
    const tipEl = document.getElementById('tip');
    if (tipEl && !tipEl.dataset.fade && typeof MutationObserver === 'function') { tipEl.dataset.fade = 1;
      new MutationObserver(() => { tipEl.classList.remove('show'); void tipEl.offsetWidth; if (tipEl.textContent) tipEl.classList.add('show') }).observe(tipEl, { childList: true, characterData: true, subtree: true }) }
    ptrs = new Map(); gest = null; lastTap = null;
    gestures(svgEl);
    colors = S.skin().colors; draw(); hud();
    // la primera vez que el montón no cabe entero, cómo se mueve una por él: un cartel que se desvanece solo
    if (!hinted && (st.room.RW * C.k > L.w + .5 || HV * C.k > L.VH + .5)) { hinted = true;
      const g = mk('zhint'), y = L.h - 58;
      g.innerHTML = `<rect x="${n2(L.w / 2 - 130)}" y="${n2(y)}" width="260" height="46" rx="23"/><text x="${n2(L.w / 2)}" y="${n2(y + 20)}" text-anchor="middle">Pellizca para acercar o alejar</text><text x="${n2(L.w / 2)}" y="${n2(y + 37)}" text-anchor="middle">· arrastra para moverte ·</text>`;
      svgEl.append(g) }
    return { seconds: st.seconds, tip: st.spec.belt && ctx.level % 30 > 3 ? 'Cinta: solo se cogen los que han llegado.' : '' };
  },
  action: extra, dbg: () => (st.view = view(), st.svg = svgEl, st.extras = extras, st.art = obj3, st),
  skin(k) { colors = k.colors; if (st && svgEl) draw() },
  leave() { run++; over = false },
};
})();
