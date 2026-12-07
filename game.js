// Todo en su Sitio: habitación, cestas, bandeja y animaciones. Las reglas están en engine.js; el armazón (shell.js) pone el resto.
const GAME = (() => {
const NS = 'http://www.w3.org/2000/svg';
const SHEET = '<path class="sheet" d="M.2 1.85C.28 .8 .5 .26 1 .26S1.72 .8 1.8 1.85Q1.5 1.68 1.3 1.86Q1 1.68 .7 1.86Q.5 1.68 .2 1.85z"/><path class="fold" d="M.78 .6Q.66 1.2 .58 1.7M1.22 .6Q1.34 1.2 1.42 1.7"/>';
const BOX = '<rect class="box" x=".28" y=".62" width="1.44" height="1.18" rx=".06"/><rect class="lid" x=".2" y=".5" width="1.6" height=".3" rx=".05"/><rect class="tape" x=".9" y=".5" width=".2" height="1.3"/>';
const DZ = .14, SLOT = 2.1, BW = 4.4, BH = 3.6; // cada capa se dibuja un poco más arriba, para que se note el montón
let st, svgEl, colors = [], hist = [], undos = 0, usedUndo = false, busy = false, run = 0, L = null;

function place() {
  const xs = st.items.map(t => t.x), ys = st.items.map(t => t.y), bw = Math.max(...xs) + 2, bh = Math.max(...ys) + 2, top = DZ * Math.max(...st.items.map(t => t.z));
  const tw = st.cap * SLOT + .4, kw = st.slots.length * BW, th = 2.7, W = Math.max(bw, tw, kw) + .4, H = BH + .5 + bh + top + 1 + th;
  const box = svgEl.getBoundingClientRect(), A = box.height / box.width || 1.4, vw = Math.max(W, H / A), vh = vw * A;
  svgEl.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  L = { kx: (vw - kw) / 2, bx: (vw - bw) / 2, by: BH + .5 + top + (vh - th - 1 - BH - .5 - bh - top) / 2, tx: (vw - tw) / 2, ty: vh - th };
}
const posOf = i => { const t = st.items[i]; return [L.bx + t.x, L.by + t.y - t.z * DZ] };
const slotPos = k => [L.tx + .2 + k * SLOT + .05, L.ty + .35];
const basketPos = s => [L.kx + s * BW + (BW - 2) / 2, .6];
const symbol = (t, x = 1, y = 1, sc = .068) => `<g class="sym" transform="translate(${x} ${y}) scale(${sc}) translate(-12 -12)" style="--c:${colors[t % colors.length]}">${ITEM_SVG[t]}</g>`;
function itemSVG(i, x, y, board = true) {
  const t = st.items[i], cov = board && covered(st, i), shut = board && boxShut(st, i), up = !board || faceUp(st, i);
  return `<g class="${board ? 'tile' : 'tt'}${cov ? ' cov' : ''}" ${board ? `data-i="${i}"` : ''} transform="translate(${x} ${y})">` +
    `<rect class="side" x=".06" y=".22" width="1.88" height="1.84" rx=".5"/><rect class="face" x=".06" y=".06" width="1.88" height="1.84" rx=".5"/>` +
    (up ? symbol(t.t) : shut ? BOX : SHEET) + (cov ? '<rect class="shade" x=".06" y=".06" width="1.88" height="2" rx=".5"/>' : '') + '</g>';
}
// cesta: mimbre con una etiqueta que enseña lo que pide y cuántos lleva
function basketSVG(s) {
  const b = st.slots[s], x = L.kx + s * BW + .2, w = BW - .4;
  if (!b) return `<rect class="bempty" x="${x}" y=".3" width="${w}" height="${BH - .4}" rx=".5"/>`;
  const two = b.k.length > 1, icons = b.k.map((t, j) => symbol(t, x + w / 2 + (two ? (j ? .85 : -.85) : 0), 1.25, two ? .06 : .075)).join('');
  return `<g class="basket${b.got ? ' fed' : ''}"><path class="wick" d="M${x} 1.9h${w}l-.45 ${BH - 2.1}h-${w - .9}z"/>` +
    `<path class="weave" d="M${x + .3} 2.45h${w - .6}"/><path class="handle" d="M${x + .5} 1.9q${w / 2 - .5} -2 ${w - 1} 0"/>` +
    `<rect class="label" x="${x + .35}" y=".3" width="${w - .7}" height="1.9" rx=".5"/>${icons}` +
    `<g transform="translate(${x + w / 2} ${BH - .32}) scale(.05)"><text class="cnt" text-anchor="middle">${b.got}/${b.n}</text></g></g>`;
}
// hide = objeto que aún va volando
function draw(hide = -1) {
  const order = st.items.map((_, i) => i).filter(i => !st.items[i].gone).sort((a, b) => st.items[a].z - st.items[b].z || st.items[a].y - st.items[b].y || st.items[a].x - st.items[b].x);
  const piles = [...new Set(st.items.filter(t => t.pile >= 0).map(t => t.x + ',' + t.y))].map(k => k.split(',').map(Number));
  svgEl.innerHTML = st.slots.map((_, s) => basketSVG(s)).join('') +
    piles.map(([x, y]) => `<rect class="plank" x="${L.bx + x - .3}" y="${L.by + y + 2}" width="2.6" height=".3" rx=".1"/>`).join('') +
    order.map(i => itemSVG(i, ...posOf(i))).join('') +
    `<rect class="tray" x="${L.tx}" y="${L.ty}" width="${st.cap * SLOT + .4}" height="2.7" rx=".5"/>` +
    Array.from({ length: st.cap }, (_, k) => `<rect class="slot" x="${slotPos(k)[0]}" y="${slotPos(k)[1]}" width="2" height="2" rx=".5"/>`).join('') +
    st.tray.map((i, k) => i === hide ? '' : itemSVG(i, ...slotPos(k), false)).join('');
}
function hud() {
  const n = st.items.length, rest = left(st);
  S.hud({ progress: 1 - rest / n, count: String(rest), badge: undos, actionOff: !undos || !hist.length || busy,
    meter: `<span aria-label="Objetos en la bandeja"><svg viewBox="0 0 24 24"><rect x="2" y="9" width="20" height="9" rx="3"/><path d="M6 13h12"/></svg>${st.tray.length}/${st.cap}</span>`,
    low: st.tray.length >= st.cap - 1 });
}
// el objeto vuela del suelo a su cesta o a la bandeja; el estado lógico ya cambió
function fly(i, from, to, then) {
  if (S.reduce) return then();
  const g = document.createElementNS(NS, 'g'), me = run;
  g.innerHTML = itemSVG(i, 0, 0, false); svgEl.appendChild(g);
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
  const before = clone(st), from = posOf(i), slots = st.slots.slice(), k = st.tray.length, res = tap(st, i);
  if (res.full) { S.sfx('bump'); S.shake();
    return S.end(false, { why: 'full', title: '¡Bandeja llena!', sub: `Ya no cabía nada más y ninguna cesta pedía ${plural(st.items[i].t, 2)}. Mira qué piden las cestas antes de tocar.` }) }
  hist.push(before); S.stat('items'); S.sfx(res.slot >= 0 ? 'drop' : 'pick'); S.buzz(8);
  const me = run; busy = true;
  // mientras vuela se ve la cesta de antes, para que no cambie antes de que llegue
  const now = st.slots; st.slots = slots.map(b => b && { ...b }); draw(i); st.slots = now; hud();
  fly(i, from, res.slot >= 0 ? basketPos(res.slot) : slotPos(k), () => { if (me !== run) return; busy = false; finish(res) });
}
function undo() {
  if (!undos || !hist.length || busy || S.done) return;
  st = hist.pop(); undos--; usedUndo = true;
  S.sfx('spin'); draw(); hud(); S.tip('El último objeto vuelve a su sitio.');
}

return {
  key: 'ordena', title: 'Todo en su Sitio', logo: 'Todo en<br>su Sitio', tagline: 'Ordena la Casa del Almendro antes de la visita',
  worldLen: WORLD_LEN, dailyLevel: 140, firstTip: 'Toca lo que no tenga nada encima: va a la cesta que lo pide o espera en la bandeja.',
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
    run++; st = makeLevel(ctx.level, ctx.mode, ctx.seed); hist = []; usedUndo = false; busy = false;
    undos = ctx.daily ? 3 : st.spec.undos;
    ctx.el.innerHTML = '<svg id="room" role="img" aria-label="Habitación con objetos por ordenar"></svg>'; svgEl = ctx.el.firstChild;
    svgEl.addEventListener('pointerup', e => { const g = e.target.closest('.tile'); if (g) tapItem(+g.dataset.i) });
    colors = S.skin().colors; place(); draw(); hud();
    return { seconds: st.seconds };
  },
  action: undo, dbg: () => st,
  skin(k) { colors = k.colors; if (st && svgEl && !busy) draw() },
  leave() { run++; busy = false },
};
})();
