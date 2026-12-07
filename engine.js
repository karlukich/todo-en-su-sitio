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

// Posiciones (como en Tres Puntadas): capas cada vez más pequeñas, simétricas y apiñadas hacia el centro; estantes debajo.
function layout(main, layers, pileN, pileSize, r) {
  const a = main / layers * 1.8, C = Math.max(3, Math.min(7, Math.round(Math.sqrt(a * .85)))), R = Math.max(3, Math.min(8, Math.ceil(a / C)));
  const W = Array.from({ length: layers }, (_, z) => 1 + (layers - 1 - z) * .3), sw = W.reduce((s, x) => s + x), its = [], spare = [];
  let carry = 0;
  for (let z = 0; z < layers; z++) {
    const o = z % 2, cols = C - o, rows = R - o, want = Math.round(main * W[z] / sw) + carry, cells = [];
    for (let c = 0; c < Math.ceil(cols / 2); c++) for (let k = 0; k < rows; k++) cells.push({ c, k, d: Math.hypot(c - (cols - 1) / 2, (k - (rows - 1) / 2) * .8) + r() * 1.6 });
    cells.sort((p, q) => p.d - q.d);
    let got = 0;
    for (const { c, k } of cells) { const add = cols - 1 - c === c ? [c] : [c, cols - 1 - c], ok = got + add.length <= want;
      for (const cc of add) (ok ? its : spare).push({ x: 2 * cc + o, y: 2 * k + o, z, pile: -1 });
      if (ok) got += add.length }
    carry = want - got;
  }
  while (its.length < main && spare.length) its.push(spare.shift());
  its.length = Math.min(its.length, main);
  // estantes: columnas apiladas debajo de la habitación; solo se coge el objeto de delante (el de arriba)
  for (let p = 0; p < pileN; p++) for (let z = 0; z < pileSize; z++) its.push({ x: p ? 2 * C - 2 : 0, y: 2 * R + 1, z, pile: p });
  return its.map(t => ({ ...t, t: -1, sheet: false, box: false, gone: false }));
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
    const its = layout(p.n - p.piles * p.pileSize, p.layers, p.piles, p.pileSize, r);
    const st = { items: its, cov: coverLists(its), nb: nbLists(its), tray: [], cap: p.cap, slots: Array(p.slots).fill(null), queue: [], qi: 0, taps: 0, maxFill: 0 };
    // cajas: rodeadas de al menos dos objetos y nunca juntas, para que siempre se puedan abrir
    its.map((_, i) => i).filter(i => st.nb[i].length >= 2).sort(() => r() - .5)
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
    its.forEach((t, i) => t.sheet = r() < p.sheet && covered(st, i));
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
    timer: on('timer'), undos: M.undos, sec: M.sec, world: w, boss };
}
function makeLevel(l, mode, seed) {
  const p = levelSpec(l, mode), st = generate(p, seed);
  st.spec = p; st.seconds = p.timer ? Math.ceil(st.items.length * p.sec) + 20 : 0;
  return st;
}
if (typeof module !== 'undefined') module.exports = { rng, covered, boxShut, canTap, faceUp, fits, tap, arrive, begin, won, left, clone, replay, layout, generate, levelSpec, makeLevel, WORLD_LEN, MECH_AT, MODE_TUNE };
