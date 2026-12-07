// Motor de Todo en su Sitio: reglas, generador y curva de dificultad, sin DOM (se prueba con node test.js).
// Objeto: { x, y, z (capa), t (clase), sheet (bajo la sábana), box (caja cerrada), pile (estante o -1), gone }
// Coordenadas en medios objetos: cada objeto mide 2×2. A tapa a B si está en una capa más alta y se solapan.
// Cestas: st.slots = cestas a la vista { k: [clases], n, got }; st.queue = cestas que llegarán, en orden (parte del nivel).
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a;
  t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

const coverLists = its => its.map(b => its.reduce((a, t, j) => (t.z > b.z && Math.abs(t.x - b.x) < 2 && Math.abs(t.y - b.y) < 2 && a.push(j), a), []));
// vecinos de una caja: los objetos de su misma capa que la rodean (sin contar estantes)
const nbLists = its => its.map((b, i) => its.reduce((a, t, j) => (j !== i && t.z === b.z && t.pile < 0 && b.pile < 0 && Math.abs(t.x - b.x) <= 2 && Math.abs(t.y - b.y) <= 2 && a.push(j), a), []));
const covered = (st, i) => st.cov[i].some(j => !st.items[j].gone);
// una caja se abre sola cuando ya no queda nada a su alrededor
const boxShut = (st, i) => st.items[i].box && st.nb[i].some(j => !st.items[j].gone);
const canTap = (st, i) => !!st.items[i] && !st.items[i].gone && !covered(st, i) && !boxShut(st, i);
// lo que está bajo la sábana no se ve hasta que nada lo tapa; lo de una caja cerrada, hasta que se abre
const faceUp = (st, i) => !(st.items[i].sheet && covered(st, i)) && !boxShut(st, i);
const won = st => st.items.every(t => t.gone) && !st.tray.length;
const left = st => st.items.reduce((a, t) => a + !t.gone, 0);
const fits = (st, t) => st.slots.findIndex(b => b && b.got < b.n && b.k.includes(t));
const clone = st => ({ ...st, items: st.items.map(t => ({ ...t })), tray: st.tray.slice(), slots: st.slots.map(b => b && { ...b }) });

// Llega la siguiente cesta al hueco s y se lleva de la bandeja lo que pide; si se llena, se va y llega otra.
// st.make (solo el generador) inventa la cesta cuando la cola se acaba. Devuelve { jumped, done } para la interfaz.
function arrive(st, s) {
  let jumped = 0, done = 0;
  for (;;) {
    if (st.qi >= st.queue.length && st.make) st.make(st, s);
    const q = st.queue[st.qi];
    if (!q) { st.slots[s] = null; break }
    st.qi++; const b = st.slots[s] = { k: q.k, n: q.n, got: 0 };
    st.tray = st.tray.filter(j => { const ok = b.got < b.n && b.k.includes(st.items[j].t); if (ok) { b.got++; jumped++ } return !ok });
    if (b.got < b.n) break;
    done++;
  }
  return { jumped, done };
}
const begin = st => { st.slots = st.slots.map(() => null); st.qi = 0; st.slots.forEach((_, s) => arrive(st, s)); return st };

// Tocar un objeto libre: va a la primera cesta que lo pide; si ninguna, a la bandeja. full = bandeja llena y no cabe (se pierde).
function tap(st, i) {
  if (!canTap(st, i)) return null;
  const t = st.items[i].t, s = fits(st, t);
  if (s < 0 && st.tray.length >= st.cap) return { full: true, slot: -1 };
  st.items[i].gone = true; st.taps++;
  let jumped = 0, done = 0;
  if (s >= 0) { const b = st.slots[s]; b.got++; if (b.got >= b.n) { done = 1; const a = arrive(st, s); jumped = a.jumped; done += a.done } }
  else st.tray.push(i);
  st.maxFill = Math.max(st.maxFill, st.tray.length);
  return { slot: s, jumped, done, full: false, win: won(st) };
}

// La habitación: 18×21 unidades (un objeto ocupa 2×2). La pared llega hasta y=7; delante, el suelo.
// Tres muebles contra la pared (x=0, 6, 12; 6 de ancho), uno grande en el centro (x=3, y=8; 12×9), uno a cada lado
// (x=0 y 15, y=8; 3×9) y una franja de suelo delante (y=17..21). Cada mueble ofrece sitios donde dejar cosas:
// [x, y, ancho, alto, marcas] relativos al mueble; marcas: f suelo (cajas), s blando (sábanas), p balda (estante).
// game.js dibuja los mismos muebles en las mismas coordenadas.
const PIECES = {
  bookcase: [[0, 0, 6, 2, 'p'], [0, 2, 6, 2, 'p'], [0, 4, 6, 2, 'p']],
  shelves: [[0, 0, 6, 2, 'p'], [0, 3, 6, 2, 'p'], [0, 5, 6, 2, 'f']],
  window: [[0, 2, 6, 2, ''], [0, 5, 6, 2, 'f']],
  mantel: [[0, 0, 6, 2, ''], [1, 5, 4, 2, 'f']],
  sideboard: [[0, 2, 6, 2, ''], [0, 5, 6, 2, 'f']],
  counter: [[0, 1, 6, 2, '']],
  door: [[1, 5, 4, 2, 'f']],
  wardrobe: [[0, 5, 6, 2, 'f']],
  tub: [[0, 2, 6, 2, '']],
  sink: [[1, 2, 4, 2, ''], [0, 5, 6, 2, 'f']],
  trunk: [[0, 2, 6, 2, '']],
  fence: [[0, 5, 6, 2, 'f']],
  table: [[0, 1, 12, 5, ''], [0, 7, 12, 2, 'f']],
  bed: [[0, 1, 12, 8, 's']],
  sofa: [[2, 2, 8, 3, 's'], [0, 1, 2, 2, 's'], [10, 1, 2, 2, 's'], [0, 7, 12, 2, 'f']],
  rug: [[0, 1, 12, 8, 'fs']],
  bench: [[1, 2, 10, 2, ''], [0, 6, 12, 3, 'f']],
  chair: [[0, 2, 3, 2, ''], [0, 7, 3, 2, 'f']],
  armchair: [[0, 2, 3, 2, 's'], [0, 7, 3, 2, 'f']],
  plant: [[0, 5, 3, 4, 'f']],
  boxes: [[0, 0, 3, 2, 'f'], [0, 7, 3, 2, 'f']],
  nightstand: [[0, 1, 3, 2, ''], [0, 7, 3, 2, 'f']],
  lamp: [[0, 5, 3, 4, 'f']],
};
// por estancia: [mueble de baldas que siempre está, otros de pared, centro, lados]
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
];
// Tamaño de la habitación por mundo: [muebles de pared (6 de ancho cada uno), bandas de suelo (9 de alto cada una)].
// Los primeros mundos caben en la pantalla (18×21); los últimos miden 36×39 y hay que acercar y moverse para buscar.
const ROOM_SIZE = [[3, 1], [3, 1], [4, 1], [4, 1], [5, 1], [5, 1], [5, 2], [5, 2], [6, 3], [6, 3], [6, 3]];
// cada banda de suelo: lado (3), centro (12), lado, centro… hasta llenar el ancho; lo que sobra, más lados
function bandRow(W) { const row = []; let x = 0;
  row.push(['side', x]); x += 3;
  while (W - x >= 12) { row.push(['mid', x]); x += 12; if (W - x >= 3) { row.push(['side', x]); x += 3 } }
  while (W - x >= 3) { row.push(['side', x]); x += 3 }
  return row }
function pickRoom(w, r, world = w) {
  const [sh, back, mid, side] = ROOM_KIT[w], pick = a => a[Math.floor(r() * a.length)], [cols, bands] = ROOM_SIZE[Math.min(world, 10)];
  const RW = cols * 6, RH = 12 + 9 * bands, b = back.slice().sort(() => r() - .5);
  while (b.length < cols - 1) b.push(pick(back));
  b.length = cols - 1; b.splice(Math.floor(r() * cols), 0, sh);
  const pieces = b.map((k, i) => ({ k, x: i * 6, y: 0, at: 'back' }));
  for (let j = 0; j < bands; j++) bandRow(RW).forEach(([at, x]) => pieces.push({ k: pick(at === 'mid' ? mid : side), x, y: 8 + 9 * j, at }));
  return { w, mirror: r() < .5, RW, RH, pieces };
}
function roomSpots(room) {
  const out = [];
  room.pieces.forEach(({ k, x: x0, y: y0 }) => PIECES[k].forEach(([x, y, w, h, f]) => out.push({ x: x0 + x, y: y0 + y, w, h, f })));
  out.push({ x: 0, y: room.RH - 4, w: room.RW, h: 4, f: 'f' });
  if (room.mirror) out.forEach(s => s.x = room.RW - s.x - s.w);
  return out;
}
// Montoncitos repartidos por la habitación. Las posiciones son enteras y nunca coinciden, así que dos objetos o se
// solapan (a 1 o menos: el de después cae encima, capa más alta, y lo tapa) o están a 2 o más y ni se tocan.
// Cada montón empieza lejos de los demás (3 o más) y crece alrededor; la capa máxima es layers-1.
function layout(p, r) {
  const room = pickRoom(p.room, r, p.world), spots = roomSpots(room), its = [], top = p.layers - 1;
  const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  // estantes: cada uno en una balda propia; el de delante a la izquierda y los de detrás asomando a su derecha
  const shelf = spots.filter(s => s.f.includes('p')).sort(() => r() - .5).slice(0, p.piles);
  if (shelf.length < p.piles) return null;
  shelf.forEach((s, k) => { s.used = true; for (let z = 0; z < p.pileSize; z++) its.push({ x: s.x, y: s.y, z, pile: k, f: false, s: false }) });
  const cells = [];
  spots.filter(s => !s.used).forEach(s => { for (let x = s.x; x <= s.x + s.w - 2; x++) for (let y = s.y; y <= s.y + s.h - 2; y++) cells.push({ x, y, s }) });
  cells.sort(() => r() - .5);
  let need = p.n - p.piles * p.pileSize;
  const zAt = (q, grp) => grp.reduce((m, t) => cheb(t, q) <= 1 ? Math.max(m, t.z + 1) : m, 0);
  for (const gap of [3, 2]) {
    for (const c of cells) {
      if (!need) break;
      const others = its.filter(t => t.pile < 0);
      if (others.some(t => cheb(t, c) < gap)) continue;
      const grp = [{ x: c.x, y: c.y, z: 0, pile: -1, f: c.s.f.includes('f'), s: c.s.f.includes('s') }], want = 1 + Math.floor(r() * Math.min(5, top + 2));
      while (grp.length < Math.min(want, need)) {
        const opts = [];
        for (const g of grp) for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
          const q = { x: g.x + dx, y: g.y + dy }, s = c.s;
          if (q.x < s.x || q.x > s.x + s.w - 2 || q.y < s.y || q.y > s.y + s.h - 2 || grp.some(t => t.x === q.x && t.y === q.y) || others.some(t => cheb(t, q) < gap)) continue;
          const z = zAt(q, grp); if (z > top) continue;
          for (let k = cheb(g, q) <= 1 || (p.boxes && !z && s.f.includes('f')) ? 3 : 1; k--;) opts.push({ ...q, z });
        }
        if (!opts.length) break;
        const q = opts[Math.floor(r() * opts.length)];
        grp.push({ x: q.x, y: q.y, z: zAt(q, grp), pile: -1, f: c.s.f.includes('f'), s: c.s.f.includes('s') });
      }
      its.push(...grp); need -= grp.length;
    }
  }
  // si no caben así, lo que falta cae encima de lo que ya hay (siempre más arriba que lo que toca)
  for (const c of cells) { if (!need) break;
    const z = zAt(c, its.filter(t => t.pile < 0));
    if (z && z <= top && !its.some(t => t.pile < 0 && t.x === c.x && t.y === c.y)) { its.push({ x: c.x, y: c.y, z, pile: -1, f: c.s.f.includes('f'), s: c.s.f.includes('s') }); need-- } }
  if (need) return null;
  return Object.assign(its.map(t => ({ ...t, t: -1, sheet: false, box: false, gone: false })), { room });
}

// reproduce la solución con tap() (la misma función que usa la interfaz): la prueba de que el nivel se puede ganar
function replay(st0, sol) {
  const s = clone(st0);
  for (const i of sol) { const res = tap(s, i); if (!res || res.full) return false }
  return won(s);
}

// Generador: una partida simulada con el motor de verdad. En cada paso se coge un objeto libre al azar y se decide qué es:
// algo que pide una cesta a la vista o, a veces, algo para una cesta futura (va a la bandeja, sin pasar de `peak`).
// Las cestas se inventan cuando llegan (st.make): primero las que vacían la bandeja. Ese orden es la solución.
// Con cestas dobles, algunas clases van por parejas fijas en todo el nivel: cualquier cesta que pida una pide las dos,
// así da igual en qué proporción las eche la jugadora. El generador trabaja con grupos (una clase o una pareja).
function generate(p, seed) {
  for (let tries = 0; tries < 40; tries++) {
    const r = rng(seed * 31 + tries * 7919), pick = a => a[Math.floor(r() * a.length)];
    const kinds = [...Array(p.types).keys()].sort(() => r() - .5), np = p.two ? Math.min(Math.floor(p.types / 4), p.types - p.slots - p.peak - 1) : 0;
    const G = [...Array.from({ length: np }, (_, j) => [kinds[2 * j], kinds[2 * j + 1]]), ...kinds.slice(2 * np).map(t => [t])], gid = [];
    G.forEach((g, j) => g.forEach(t => gid[t] = j));
    const groups = G.map((_, j) => j), gOf = b => gid[b.k[0]];
    const its = layout(p, r); if (!its) continue;
    const st = { room: its.room, items: its, cov: coverLists(its), nb: nbLists(its), tray: [], cap: p.cap, slots: Array(p.slots).fill(null), queue: [], qi: 0, taps: 0, maxFill: 0 };
    // cajas: rodeadas de al menos dos objetos y nunca juntas, para que siempre se puedan abrir
    its.map((_, i) => i).filter(i => st.nb[i].length >= 2 && its[i].f).sort(() => r() - .5)
      .forEach(i => { if (its.filter(t => t.box).length < p.boxes && !st.nb[i].some(j => its[j].box)) its[i].box = true });
    let bad = false;
    const need = s => s.slots.reduce((a, b) => a + (b ? b.n - b.got : 0), 0);
    st.make = (s, at) => {
      const X = left(s) - need(s) + (s.slots[at] ? s.slots[at].n - s.slots[at].got : 0), cnt = {};
      s.tray.forEach(j => { const g = gid[s.items[j].t]; cnt[g] = (cnt[g] || 0) + 1 });
      const tk = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a]);
      const used = new Set([...s.slots.flatMap((b, j) => b && j !== at ? [gOf(b)] : []), ...tk]);
      let g, c = 0, rest = 0;
      if (tk.length) { g = tk[0]; c = cnt[g]; rest = tk.length - 1 }
      else { if (X <= 0) return; const f = groups.filter(x => !used.has(x)); if (!f.length) { bad = true; return } g = pick(f) }
      if (X - rest < 0) { bad = true; return }
      let m = Math.min(Math.max(p.lo + Math.floor(r() * (p.hi - p.lo + 1)) - c, 1), X - rest);
      if (!rest && X - m < p.lo) m = X; // que no quede una cesta de un solo objeto al final
      s.queue.push({ k: G[g], n: c + m });
    };
    begin(st);
    const sol = [];
    while (!bad && left(st)) {
      const free = its.map((_, i) => i).filter(i => canTap(st, i)), act = st.slots.filter(b => b);
      if (!free.length || !act.length) { bad = true; break }
      const i = pick(free), X = left(st) - need(st), tk = new Set(st.tray.map(j => gid[its[j].t])), used = new Set(act.map(gOf));
      let g = -1;
      if (st.tray.length < p.peak && r() < p.mix) {
        const opts = groups.filter(x => !used.has(x)), again = opts.filter(x => tk.has(x)), nw = opts.filter(x => !tk.has(x));
        if (again.length && X - 1 >= tk.size && (r() < .5 || !nw.length || X - 1 < tk.size + 1)) g = pick(again);
        else if (nw.length && X - 1 >= tk.size + 1) g = pick(nw);
      }
      its[i].t = pick(g < 0 ? pick(act).k : G[g]); sol.push(i);
      const res = tap(st, i); if (!res || res.full) bad = true;
    }
    if (bad) continue;
    delete st.make; const peak = st.maxFill;
    its.forEach((t, i) => t.gone = false); st.tray = []; st.taps = 0; st.maxFill = 0; begin(st);
    its.forEach((t, i) => t.sheet = t.s && r() < p.sheet && covered(st, i));
    if (replay(st, sol)) { st.solution = sol; st.peak = peak; return st }
  }
  throw new Error('sin nivel ganable');
}

// Curva de dificultad: el mundo decide qué reglas hay; el modo desplaza la dificultad y fija ayudas y márgenes.
const WORLD_LEN = 30;
const MECH_AT = { layers: 1, kinds: 2, sheet: 3, shelf: 4, box: 5, two: 6, small: 7, timer: 8, all: 9 };
const MODE_TUNE = { facil: { off: 0, undos: 5, peak: 2, mix: .12, sec: 4, grow: 9 }, medio: { off: 20, undos: 3, peak: 3, mix: .3, sec: 3, grow: 6 }, dificil: { off: 45, undos: 1, peak: 4, mix: .5, sec: 2.2, grow: 5 } };
function levelSpec(l, mode = 'facil') {
  const M = MODE_TUNE[mode] || MODE_TUNE.facil, w = Math.floor((l - 1) / WORLD_LEN), boss = (l - 1) % WORLD_LEN === WORLD_LEN - 1, d = l + M.off;
  const has = m => w >= MECH_AT[m];
  // cada regla sale siempre en su mundo y desde «todo junto»; en los mundos de en medio, uno de cada tres niveles
  const on = m => has(m) && (w === MECH_AT[m] || w >= MECH_AT.all || boss || (l * 7 + MECH_AT[m]) % 3 === 0);
  const n = Math.min(boss ? 90 : 75, 16 + Math.floor(d / M.grow) + (boss ? 12 : 0)), cap = on('small') && (w === MECH_AT.small || boss || l % 3 === 0) ? 4 : 5;
  return { n, cap, slots: has('kinds') ? 3 : 2, layers: Math.min(5, (has('layers') ? 3 + Math.floor(d / 150) : 2) + (boss && has('layers') ? 1 : 0)),
    types: Math.min(12, (has('kinds') ? 8 : 5) + Math.floor(d / 100)), peak: Math.min(cap - 1, M.peak), mix: M.mix, lo: 2, hi: 4,
    sheet: on('sheet') ? .3 + .3 * Math.min(1, d / 300) : 0, piles: on('shelf') ? 2 : 0, pileSize: 3 + Math.min(2, Math.floor(d / 120)),
    boxes: on('box') ? 3 + Math.min(3, Math.floor(d / 100)) : 0, two: on('two'),
    timer: on('timer'), undos: M.undos, sec: M.sec, world: w, boss, room: w < 10 ? w : (l * 7) % 10 };
}
function makeLevel(l, mode, seed) {
  const p = levelSpec(l, mode), st = generate(p, seed);
  st.spec = p; st.seconds = p.timer ? Math.ceil(st.items.length * p.sec) + 20 : 0;
  return st;
}
if (typeof module !== 'undefined') module.exports = { PIECES, pickRoom, roomSpots, rng, covered, boxShut, canTap, faceUp, fits, tap, arrive, begin, won, left, clone, replay, layout, generate, levelSpec, makeLevel, WORLD_LEN, MECH_AT, MODE_TUNE };
