// Motor de La Casa Patas Arriba: reglas, generador y curva de dificultad, sin DOM (se prueba con node test.js).
// Un montón de objetos en la estancia (unidades de la habitación; cada objeto mide unas D unidades). Objeto:
// { x, y (centro), z (capa), belt (puesto en la cinta o -1), t (clase del nivel), gone }.
// A tapa a B si está en una capa más alta y sus centros están a menos de COVER·D: B se ve oscuro y no se toca.
// Todo objeto del montón pertenece a algún pedido: el nivel se gana cuando el montón queda vacío y no quedan cajas.
// Cajas: st.slots = cajas a la vista { k: [clases], n, got, lock }; st.queue = cajas que llegarán, en orden.
// lock = cuántas cajas más hay que llenar para que se abra el candado (0 = abierta).
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a;
  t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

const COVER = .74;
const coverLists = (its, D) => its.map(b => b.belt >= 0 ? [] : its.reduce((a, t, j) => (t.belt < 0 && t.z > b.z && (t.x - b.x) ** 2 + (t.y - b.y) ** 2 < (COVER * D) ** 2 && a.push(j), a), []));
const covered = (st, i) => st.cov[i].some(j => !st.items[j].gone);
// cinta: solo se alcanzan los bw primeros que quedan; al coger uno, los de detrás avanzan
const beltRank = (st, i) => st.items.reduce((a, t) => a + (t.belt >= 0 && !t.gone && t.belt < st.items[i].belt), 0);
const canTap = (st, i) => { const t = st.items[i]; return !!t && !t.gone && (t.belt >= 0 ? beltRank(st, i) < st.bw : !covered(st, i)) };
const left = st => st.items.reduce((a, t) => a + !t.gone, 0);
const won = st => !left(st) && !st.tray.length && st.slots.every(b => !b);
const isOpen = b => !!b && !b.lock && b.got < b.n;
const fits = (st, t) => st.slots.findIndex(b => isOpen(b) && b.k.includes(t));
const clone = st => ({ ...st, items: st.items.map(t => ({ ...t })), tray: st.tray.slice(), slots: st.slots.map(b => b && { ...b }) });

// lo que espera en la bandeja salta a la caja b (abierta)
function absorb(st, b) { let n = 0;
  st.tray = st.tray.filter(j => { const ok = b.got < b.n && b.k.includes(st.items[j].t); if (ok) { b.got++; n++ } return !ok }); return n }
// llega la siguiente caja al hueco s (st.make, solo el generador, la inventa cuando la cola se acaba)
function arrive(st, s) {
  if (st.qi >= st.queue.length && st.make) st.make(st, s);
  const q = st.queue[st.qi];
  if (!q) { st.slots[s] = null; return 0 }
  st.qi++; const b = st.slots[s] = { k: q.k, n: q.n, got: 0, lock: q.lock || 0 };
  return b.lock ? 0 : absorb(st, b);
}
// Se cierran las cajas llenas (y llegan otras), los candados cuentan las cajas llenadas y se abren a cero, o cuando
// ya no queda ninguna otra caja abierta. Devuelve cuántas cajas se han llenado y cuántas cosas han saltado de la bandeja.
function settle(st) {
  let done = 0, jumped = 0, again = true;
  while (again) { again = false;
    st.slots.forEach((b, s) => { if (b && b.got >= b.n) { done++; again = true; st.slots.forEach(o => { if (o && o.lock) o.lock-- }); jumped += arrive(st, s) } });
    st.slots.forEach((b, s) => { if (b && b.lock && (b.lock <= 0 || !st.slots.some((o, j) => j !== s && o && !o.lock))) { b.lock = 0; b.opened = true; jumped += absorb(st, b); again = true } });
  }
  return { done, jumped };
}
const begin = st => { st.slots = st.slots.map(() => null); st.qi = 0; st.slots.forEach((_, s) => arrive(st, s)); settle(st); return st };

// Tocar un objeto libre: va a la primera caja abierta que lo pide; si ninguna, a la bandeja. Si la bandeja se llena, se pierde.
function tap(st, i) {
  if (!canTap(st, i)) return null;
  const t = st.items[i].t, s = fits(st, t);
  st.items[i].gone = true; st.taps++;
  if (s >= 0) st.slots[s].got++; else st.tray.push(i);
  const { done, jumped } = settle(st);
  st.maxFill = Math.max(st.maxFill, st.tray.length);
  return { slot: s, done, jumped, lose: st.tray.length >= st.cap, win: won(st) };
}
function replay(st0, sol) {
  const s = clone(st0);
  for (const i of sol) { const res = tap(s, i); if (!res || res.lose) return false }
  return won(s);
}

// La estancia: muebles de la pared (6 de ancho cada uno) y bandas de suelo (9 de alto). game.js la dibuja detrás del montón.
const ROOM_KIT = [
  ['shelves', ['door', 'window', 'sideboard'], ['rug'], ['chair', 'plant', 'lamp']], // recibidor
  ['shelves', ['counter', 'counter', 'window'], ['table'], ['chair', 'chair', 'plant']], // cocina
  ['shelves', ['sideboard', 'window', 'sideboard'], ['table'], ['chair', 'chair']], // comedor
  ['bookcase', ['mantel', 'window'], ['sofa', 'rug'], ['armchair', 'plant', 'lamp']], // salón
  ['bookcase', ['bookcase', 'window'], ['table', 'rug'], ['armchair', 'lamp', 'plant']], // biblioteca
  ['shelves', ['shelves', 'window', 'trunk'], ['rug'], ['boxes', 'boxes', 'plant']], // trastero
  ['shelves', ['wardrobe', 'window'], ['bed'], ['nightstand', 'chair', 'plant']], // dormitorio
  ['shelves', ['tub', 'sink', 'window'], ['rug'], ['plant', 'boxes']], // baño
  ['shelves', ['trunk', 'window', 'wardrobe'], ['rug'], ['armchair', 'boxes', 'lamp']], // desván
  ['shelves', ['fence', 'sideboard', 'fence'], ['bench', 'rug'], ['plant', 'boxes']], // jardín
  ['shelves', ['pegboard', 'workbench', 'window'], ['worktable', 'tarp'], ['barrel', 'toolbox', 'boxes']], // taller
  ['shelves', ['chalkboard', 'window', 'shelves'], ['playmat', 'tent'], ['rockinghorse', 'beanbag', 'boxes']], // cuarto de juegos
  ['bookcase', ['shopcounter', 'shopwindow', 'bookcase'], ['stall', 'rug'], ['crate', 'barrel', 'plant']], // tienda
  ['shelves', ['dune', 'hut', 'dune'], ['towel', 'sandcastle'], ['parasol', 'deckchair', 'bucket']], // playa
];
const ROOMS = ROOM_KIT.length;
function bandRow(W) { const row = []; let x = 0;
  row.push(['side', x]); x += 3;
  while (W - x >= 12) { row.push(['mid', x]); x += 12; if (W - x >= 3) { row.push(['side', x]); x += 3 } }
  while (W - x >= 3) { row.push(['side', x]); x += 3 }
  return row }
function pickRoom(w, r, cols, bands) {
  const [sh, back, mid, side] = ROOM_KIT[w], pick = a => a[Math.floor(r() * a.length)];
  const RW = cols * 6, RH = 12 + 9 * bands, b = back.slice().sort(() => r() - .5);
  while (b.length < cols - 1) b.push(pick(back));
  b.length = cols - 1; b.splice(Math.floor(r() * cols), 0, sh);
  const pieces = b.map((k, i) => ({ k, x: i * 6, y: 0, at: 'back' }));
  for (let j = 0; j < bands; j++) bandRow(RW).forEach(([at, x]) => pieces.push({ k: pick(at === 'mid' ? mid : side), x, y: 8 + 9 * j, at }));
  return { w, mirror: r() < .5, RW, RH, pieces, deco: Math.floor(r() * 1e9) };
}

// El montón: capa 0 repartida por el suelo (separados al menos md, casi tocándose), y cada capa de encima apoyada sobre
// la de abajo (a menos de 0,45·D de un objeto de la capa inferior, así que lo tapa). Lo que no cabe sube de capa.
// El montón se asienta abajo y crece hacia arriba; si no cabe, la estancia es más alta o más ancha.
function layout(p, r) {
  const D = p.D, n = p.n - p.belt, q = .8, pick = a => a[Math.floor(r() * a.length)];
  const sh = Array.from({ length: p.layers }, (_, z) => q ** z), sum = sh.reduce((a, b) => a + b);
  const cnt = []; let acc = 0; sh.forEach(v => { const a = acc + v / sum * n; cnt.push(Math.round(a) - Math.round(acc)); acc = a });
  let md = .68 * D; const W = n > 95 ? 24 : 18;
  let h = Math.max(.9 * W, cnt[0] * md * md * 2.1 / W + .9 * D); // el montón llena el suelo que se ve en un móvil en vertical
  const bands = Math.min(3, Math.max(1, Math.ceil((h + .5 - 12) / 9))), room = pickRoom(p.room, r, W / 6, bands), RH = room.RH;
  if (h > RH - .4) { md *= Math.sqrt((RH - .4) / h); h = RH - .4 }
  const xa = .48 * D, xb = W - .48 * D, ya = RH - h + .5 * D, yb = RH - .5 * D, its = [], byZ = [];
  let carry = 0;
  for (let z = 0; z < 9 && (z < p.layers || carry); z++) {
    byZ[z] = []; let need = (cnt[z] || 0) + carry; carry = 0;
    for (let k = 0; k < need; k++) {
      let ok = null;
      for (let t = 0; t < 90 && !ok; t++) {
        let x, y;
        if (!z) { x = xa + r() * (xb - xa); y = ya + r() * (yb - ya) }
        else { if (!byZ[z - 1].length) break; const b = pick(byZ[z - 1]), a = r() * 6.283, d = r() * .45 * D; x = b.x + Math.cos(a) * d; y = b.y + Math.sin(a) * d * .8 }
        if (x < xa || x > xb || y < ya || y > yb || byZ[z].some(o => (o.x - x) ** 2 + (o.y - y) ** 2 < md * md)) continue;
        ok = { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, z };
      }
      if (ok) { byZ[z].push(ok); its.push(ok) } else carry++;
    }
  }
  if (carry) return null;
  for (let b = 0; b < p.belt; b++) its.push({ x: 0, y: 0, z: 0, belt: b });
  return { items: its.map(t => ({ belt: -1, ...t, t: -1, gone: false })), room, top: RH - h, H: RH + (p.belt ? 1.5 * D : 0), bw: Math.max(3, Math.floor(W / (1.2 * D))) };
}

// ¿Se pueden repartir R objetos sin dueño entre las cajas que les faltan a los grupos de la bandeja (cs = cuántos de
// cada uno esperan) y cajas nuevas de lo a hi objetos?
function feasible(R, cs, lo, hi) {
  const a = cs.reduce((s, c) => s + Math.max(lo - c, 0), 0), b = cs.reduce((s, c) => s + hi - c, 0);
  for (let S = a; S <= Math.min(b, R); S++) { const F = R - S; if (!F) return true; for (let k = 1; k * lo <= F; k++) if (F <= k * hi) return true }
  return false;
}

// Generador: una partida simulada con el motor de verdad. En cada paso se coge un objeto libre al azar y se decide qué es:
// algo que pide una caja abierta o, a veces, algo para una caja futura (va a la bandeja, sin pasar de `peak`).
// Las cajas se inventan cuando llegan (st.make): primero las que vacían la bandeja. Ese orden es la solución.
// Con cajas dobles, algunas clases van por parejas fijas en todo el nivel: cualquier caja que pida una pide las dos.
function generate(p, seed) {
  for (let tries = 0; tries < 60; tries++) {
    const r = rng(seed * 31 + tries * 7919), pick = a => a[Math.floor(r() * a.length)];
    const kinds = [...Array(p.types).keys()].sort(() => r() - .5), np = p.two ? Math.max(1, Math.floor(p.types / 4)) : 0;
    const G = [...Array.from({ length: np }, (_, j) => [kinds[2 * j], kinds[2 * j + 1]]), ...kinds.slice(2 * np).map(t => [t])], gid = [];
    G.forEach((g, j) => g.forEach(t => gid[t] = j));
    const groups = G.map((_, j) => j), gOf = b => gid[b.k[0]];
    const lay = layout(p, r); if (!lay) continue;
    const its = lay.items, { lo, hi } = p;
    const st = { room: lay.room, top: lay.top, H: lay.H, D: p.D, bw: lay.bw, items: its, cov: coverLists(its, p.D), tray: [], cap: p.cap,
      slots: Array(p.slots).fill(null), queue: [], qi: 0, taps: 0, maxFill: 0 };
    let bad = false;
    const need = (s, at = -1) => s.slots.reduce((a, b, j) => a + (b && j !== at ? b.n - b.got : 0), 0);
    const trayCnt = s => { const c = {}; s.tray.forEach(j => { const g = gid[s.items[j].t]; c[g] = (c[g] || 0) + 1 }); return c };
    st.make = (s, at) => {
      const X = left(s) - need(s, at), cnt = trayCnt(s), tk = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a]);
      const used = new Set([...s.slots.flatMap((b, j) => b && j !== at ? [gOf(b)] : []), ...tk]);
      let g, c = 0;
      if (tk.length) { g = tk[0]; c = cnt[g] }
      else { if (X <= 0) return; const f = groups.filter(x => !used.has(x)); if (!f.length) { bad = true; return } g = pick(f) }
      const rest = tk.slice(1).map(x => cnt[x]), opts = [];
      for (let n = Math.max(lo, c, 1); n <= hi; n++) if (n - c <= X && feasible(X - (n - c), rest, lo, hi)) opts.push(n);
      if (!opts.length) { bad = true; return }
      const lock = p.locks && !c && r() < p.locks && s.slots.some((b, j) => j !== at && b && !b.lock) ? p.lockMin + Math.floor(r() * (p.lockMax - p.lockMin + 1)) : 0;
      s.queue.push({ k: G[g], n: pick(opts), lock });
    };
    begin(st);
    const sol = [];
    while (!bad && left(st)) {
      const free = its.map((_, i) => i).filter(i => canTap(st, i)), act = st.slots.filter(isOpen);
      if (!free.length || !act.length) { bad = true; break }
      const i = pick(free), X = left(st) - need(st), cnt = trayCnt(st), used = new Set(st.slots.filter(b => b).map(gOf));
      let g = -1;
      if (st.tray.length < p.peak && r() < p.mix) {
        const ok = x => (cnt[x] || 0) < hi && feasible(X - 1, Object.keys(cnt).map(y => cnt[y] + (+y === x)).concat(cnt[x] ? [] : [1]), lo, hi);
        const opts = groups.filter(x => !used.has(x) && ok(x)), again = opts.filter(x => cnt[x]), nw = opts.filter(x => !cnt[x]);
        if (again.length && (r() < .5 || !nw.length)) g = pick(again); else if (nw.length) g = pick(nw);
      }
      its[i].t = pick(g < 0 ? pick(act).k : G[g]); sol.push(i);
      const res = tap(st, i); if (!res || res.lose) bad = true;
    }
    if (bad || st.slots.some(b => b)) continue;
    if (p.locks && tries < 50 && !st.queue.some(q => q.lock)) continue; // la regla del nivel tiene que verse
    delete st.make; const peak = st.maxFill;
    its.forEach(t => t.gone = false); st.tray = []; st.taps = 0; st.maxFill = 0; begin(st);
    if (replay(st, sol)) { st.solution = sol; st.peak = peak; return st }
  }
  throw new Error('sin nivel ganable');
}

// Curva de dificultad: el mundo decide qué reglas hay; el modo desplaza la dificultad y fija ayudas y márgenes.
const WORLD_LEN = 30;
const MECH_AT = { layers: 1, three: 2, lock: 3, like: 4, belt: 5, two: 6, small: 7, timer: 8, all: 9 };
// Los modos se notan en todo: clases a la vez (tm), capas (lay, laydiv), tamaño de caja (lo/hi), bandeja (cap, small),
// huecos extra, candados (frecuencia y cuántas cajas piden), parecidos (una pareja cada pairDiv clases) y reloj (sec por objeto).
const MODE_TUNE = {
  facil: { off: 0, extra: 4, peak: 2, mix: .2, sec: 7, cap: 8, small: 7, lay: 0, laydiv: 400, tm: .7, tmax: 9, box: [3, 3], lockP: .25, lockMin: 1, lockMax: 1, pairDiv: 6 },
  medio: { off: 20, extra: 2, peak: 3, mix: .3, sec: 3.4, cap: 7, small: 6, lay: 0, laydiv: 160, tm: 1, tmax: 12, box: [3, 4], lockP: .3, lockMin: 1, lockMax: 2, pairDiv: 4 },
  dificil: { off: 45, extra: 1, peak: 4, mix: .55, sec: 2.2, cap: 6, small: 5, lay: 1, laydiv: 120, tm: 1.25, tmax: 14, box: [4, 4], lockP: .4, lockMin: 2, lockMax: 3, pairDiv: 2.5 } };
function levelSpec(l, mode = 'facil') {
  const M = MODE_TUNE[mode] || MODE_TUNE.facil, w = Math.floor((l - 1) / WORLD_LEN), boss = (l - 1) % WORLD_LEN === WORLD_LEN - 1, d = l + M.off;
  const has = m => w >= MECH_AT[m];
  // cada regla sale siempre en su mundo y desde «todo junto»; en los mundos de después, uno de cada tres niveles
  const on = m => has(m) && (w === MECH_AT[m] || w >= MECH_AT.all || boss || (l * 7 + MECH_AT[m]) % 3 === 0);
  const n = Math.min(boss ? 140 : 120, 18 + Math.floor(d / 2.3) + (boss ? 15 : 0)), cap = on('small') ? M.small : M.cap;
  // si todas las cajas son del mismo tamaño, el montón es múltiplo de ese tamaño
  const lo = M.box[0], hi = d < 12 ? lo : M.box[1];
  return { n: lo === hi ? n - n % lo : n, cap, slots: has('three') ? 3 : 2, layers: Math.min(6, (has('layers') ? 3 + M.lay : 2) + Math.floor(d / M.laydiv) + (boss && has('layers') ? 1 : 0)),
    types: Math.min(M.tmax, Math.max(3, Math.round(((has('three') ? 5 : 3) + d / 18) * M.tm))), D: Math.max(2.9, 4 - d / 110), lo, hi,
    peak: Math.min(cap - 2, M.peak), mix: M.mix, locks: on('lock') ? M.lockP : 0, lockMin: M.lockMin, lockMax: M.lockMax, pairDiv: M.pairDiv, like: on('like'), belt: on('belt') ? Math.min(14, 6 + Math.floor(d / 50)) : 0,
    two: on('two'), timer: on('timer'), extra: M.extra, sec: M.sec, world: w, boss, room: roomOf(l) };
}
// La estancia cambia en cada nivel. La del mundo (la de la historia) sale al empezarlo, en los niveles 11 y 21 y en el jefe;
// en los demás, las otras 13 por turno, en un orden propio de cada mundo. Sin fin: todas por turno (dos seguidas nunca iguales).
function roomOf(l) {
  const w = Math.floor((l - 1) / WORLD_LEN), k = (l - 1) % WORLD_LEN, home = [0, 10, 20, 29];
  if (w >= 10) return (l * 5) % ROOMS;
  if (home.includes(k)) return w;
  const r = rng(w * 101 + 7), others = [...Array(ROOMS).keys()].filter(x => x !== w).sort(() => r() - .5);
  return others[(k - home.filter(h => h < k).length) % others.length];
}
// Qué objetos del catálogo (KINDS dibujos en worlds.js) busca cada nivel: los que hace más tiempo que no salen, nunca los del
// nivel anterior y como mucho dos veces en 20 niveles. Dos parecidos (ITEM_LIKE de worlds.js) solo van juntos en los niveles
// con la regla de los parecidos, y ahí van a propósito por parejas. Se calcula jugando la secuencia desde el nivel 1.
const KINDS = 148, PLAN = {};
const likeGroups = () => typeof ITEM_LIKE !== 'undefined' ? ITEM_LIKE : require('./worlds.js').ITEM_LIKE;
function kindsOf(l, mode) {
  const plan = PLAN[mode] = PLAN[mode] || [], last = plan.last = plan.last || Array(KINDS).fill(-99), LG = likeGroups();
  const mates = Array.from({ length: KINDS }, () => []); LG.forEach(g => g.forEach(k => mates[k].push(...g.filter(o => o !== k))));
  for (let lv = plan.length + 1; lv <= l; lv++) {
    const sp = levelSpec(lv, mode), n = sp.types, r = rng(lv * 7717 + 3), cnt = Array(KINDS).fill(0);
    plan.slice(Math.max(0, lv - 20), lv - 1).flat().forEach(k => cnt[k]++);
    const prev = new Set(plan[lv - 2] || []), jit = Array.from({ length: KINDS }, () => r() * 3);
    let pool = [...Array(KINDS).keys()].filter(k => !prev.has(k)).sort((a, b) => last[a] + jit[a] - last[b] - jit[b]);
    const ok = pool.filter(k => cnt[k] < 2); if (ok.length >= n + 10) pool = ok;
    const got = [];
    if (sp.like) for (const k of pool) { if (got.length + 2 > Math.min(n, 2 * Math.ceil(n / sp.pairDiv))) break;
      const m = !got.includes(k) && mates[k].find(o => pool.includes(o) && !got.includes(o)); if (m !== undefined && m !== false) got.push(k, m) }
    for (const k of pool) { if (got.length >= n) break; if (!got.includes(k) && !got.some(o => mates[k].includes(o))) got.push(k) }
    for (const k of pool) { if (got.length >= n) break; if (!got.includes(k)) got.push(k) }
    got.forEach(k => last[k] = lv); plan.push(got);
  }
  return plan[l - 1];
}
// daily: el reto diario es siempre el nivel 140, así que su estancia y sus objetos salen de la semilla (el día)
function makeLevel(l, mode, seed, daily = false) {
  const p = levelSpec(l, mode);
  if (daily) { const r = rng(+seed * 13 + 1); p.room = Math.floor(r() * ROOMS) }
  const st = generate(p, seed);
  if (daily) { const r = rng(+seed * 17 + 5); st.kinds = [...Array(KINDS).keys()].sort(() => r() - .5).slice(0, p.types) }
  else st.kinds = kindsOf(l, mode).slice();
  st.spec = p; st.seconds = p.timer ? Math.ceil(st.items.length * p.sec) + 20 : 0;
  return st;
}
if (typeof module !== 'undefined') module.exports = { pickRoom, rng, covered, canTap, beltRank, fits, isOpen, tap, arrive, settle, begin, won, left, clone, replay, layout, generate, feasible,
  levelSpec, makeLevel, roomOf, kindsOf, coverLists, WORLD_LEN, MECH_AT, MODE_TUNE, ROOMS, ROOM_KIT, KINDS, COVER };
