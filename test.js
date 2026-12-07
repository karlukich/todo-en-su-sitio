// node test.js: cada nivel muestreado se gana jugando su solución con tap() (la función de la interfaz), cada mundo
// trae su regla de verdad, el bot ingenuo mide la dificultad y la generación es rápida.
const E = require('./engine.js');
let fails = 0, worst = 0, worstAt = '', count = 0;
const chk = (c, m) => { if (!c) { fails++; console.log('FALLO', m) } };
const bosses = Array.from({ length: 10 }, (_, w) => (w + 1) * 30);
const sample = [...Array.from({ length: 10 }, (_, w) => [w * 30 + 1, w * 30 + 15]).flat(), ...bosses, 301, 330, 350, 450, 999, 2000];
const total = st => st.queue.reduce((a, q) => a + q.n, 0);
function check(l, mode, seed, tag) {
  const t = Date.now(), st = E.makeLevel(l, mode, seed), ms = Date.now() - t; count++;
  if (ms > worst) { worst = ms; worstAt = tag }
  chk(total(st) === st.items.length, 'las cestas piden justo lo que hay ' + tag);
  chk(st.items.every(x => x.t >= 0 && x.t < 12), 'clases válidas ' + tag);
  chk(E.replay(st, st.solution), 'bot no gana ' + tag);
  chk(st.solution.length === st.items.length && new Set(st.solution).size === st.items.length, 'solución completa ' + tag);
  chk(st.spec.boss === ((l - 1) % 30 === 29), 'jefe ' + tag);
  chk(st.slots.every(b => b && b.got === 0), 'empieza con las cestas vacías ' + tag);
  return st;
}
for (const mode of ['facil', 'medio', 'dificil']) for (const l of sample) check(l, mode, l * 7919, `${mode} nivel ${l}`);
for (let k = 0; k < 30; k++) check(140, 'medio', 20260101 + k * 37, 'diario ' + k); // el diario usa la fecha como semilla
for (const m of ['facil', 'medio', 'dificil']) for (const l of [...bosses, 330, 2010]) chk(E.levelSpec(l, m).n > E.levelSpec(l - 1, m).n, `el jefe es más grande ${m} ${l}`);
// repartido por la habitación: montoncitos sueltos (grupos unidos por «tapa a») y todo dentro de sus 18×21 unidades
function groups(st) { const n = st.items.length, par = [...Array(n).keys()], f = i => par[i] === i ? i : (par[i] = f(par[i]));
  st.cov.forEach((c, i) => c.forEach(j => par[f(i)] = f(j))); const cnt = {}; for (let i = 0; i < n; i++) cnt[f(i)] = (cnt[f(i)] || 0) + 1; return Object.values(cnt) }
for (const mode of ['facil', 'medio', 'dificil']) for (const l of sample) { const s = E.makeLevel(l, mode, l * 7919), g = groups(s);
  chk(s.items.every(t => t.x >= 0 && t.y >= 0 && t.x <= s.room.RW - 2 && t.y <= s.room.RH - 2), `dentro de la habitación ${mode} ${l}`);
  chk(Math.max(...g) <= 6 && g.length >= s.items.length / 4, `montoncitos pequeños ${mode} ${l}: ${g.length} grupos, el mayor ${Math.max(...g)}`) }
// misma semilla, mismo nivel (también el orden de las cestas)
chk(JSON.stringify(E.makeLevel(77, 'medio', 5).queue) === JSON.stringify(E.makeLevel(77, 'medio', 5).queue), 'nivel reproducible');

// tapados: no se tocan; al quitar lo de encima, sí
{ const s = E.makeLevel(1, 'facil', 7919), i = s.items.findIndex((_, i) => E.covered(s, i));
  chk(i >= 0 && !E.canTap(s, i) && !E.tap(s, i), 'tapado no se toca');
  s.cov[i].forEach(j => s.items[j].gone = true); chk(E.canTap(s, i), 'destapado se toca') }
// a la cesta, a la bandeja, y la cesta nueva se lleva lo que espera en la bandeja
{ const s = E.makeLevel(1, 'facil', 7919); s.cov = s.cov.map(() => []);
  const want = s.slots[0].k[0], i = s.items.findIndex(x => x.t === want), r = E.tap(s, i);
  chk(r.slot === 0 && s.slots[0].got === 1 && !s.tray.length, 'va a su cesta');
  const nextK = s.queue[s.qi].k, off = s.items.findIndex((x, j) => !x.gone && nextK.includes(x.t) && E.fits(s, x.t) < 0);
  if (off >= 0) { E.tap(s, off); chk(s.tray.includes(off), 'sin cesta, a la bandeja');
    for (let g = 0; g < 30 && s.tray.includes(off); g++) E.tap(s, s.items.findIndex(x => !x.gone && E.fits(s, x.t) >= 0));
    chk(!s.tray.includes(off), 'salta de la bandeja a la cesta nueva') } else chk(false, 'falta objeto para la bandeja') }
// perder: bandeja llena y el objeto no cabe en ninguna cesta
// (en algunos niveles no hay bastantes objetos que no pida nadie: se prueba con varias semillas)
{ let s, res = null;
  for (let seed = 7919; seed < 7949 && !(res && res.full); seed++) { s = E.makeLevel(1, 'facil', seed); s.cov = s.cov.map(() => []); res = null;
    for (let k = 0; k < 40 && !(res && res.full); k++) { const i = s.items.findIndex((x, j) => !x.gone && E.fits(s, x.t) < 0); if (i < 0) break; res = E.tap(s, i) } }
  chk(res && res.full && s.tray.length === 5, 'bandeja llena') }

// una regla nueva por mundo
const lv = (l, m = 'facil') => E.makeLevel(l, m, l * 7919), W = w => w * 30 + 1;
chk(lv(1).spec.layers === 2 && lv(1).cap === 5 && lv(1).slots.length === 2, 'mundo 1: dos capas, dos cestas, bandeja de 5');
chk(Math.max(...lv(W(1)).items.map(t => t.z)) >= 2, 'mundo 2: más capas');
chk(new Set(lv(W(2)).items.map(t => t.t)).size > 5 && lv(W(2)).slots.length === 3, 'mundo 3: más clases y tres cestas');
{ const s = lv(W(3)), i = s.items.findIndex(t => t.sheet); chk(i >= 0 && !E.faceUp(s, i), 'mundo 4: bajo la sábana');
  if (i >= 0) { s.cov[i].forEach(j => s.items[j].gone = true); chk(E.faceUp(s, i), 'mundo 4: se ve al destapar') } }
{ const s = lv(W(4)), pile = s.items.map((t, i) => i).filter(i => s.items[i].pile === 0);
  chk(pile.length >= 3 && pile.filter(i => E.canTap(s, i)).length === 1 && E.canTap(s, pile[pile.length - 1]), 'mundo 5: estante, solo el de delante') }
{ const s = lv(W(5)), i = s.items.findIndex(t => t.box); s.cov[i].forEach(j => s.items[j].gone = true);
  chk(i >= 0 && E.boxShut(s, i) && !E.canTap(s, i) && !E.faceUp(s, i), 'mundo 6: caja cerrada');
  if (i >= 0) { s.nb[i].forEach(j => s.items[j].gone = true); s.cov[i].forEach(j => s.items[j].gone = true); chk(E.canTap(s, i) && E.faceUp(s, i), 'mundo 6: la caja se abre al despejar alrededor') } }
{ const s = lv(W(6)); chk(s.queue.some(q => q.k.length === 2) && !lv(W(5)).queue.some(q => q.k.length === 2), 'mundo 7: cestas de dos clases');
  const has2 = q => new Set(s.items.filter(x => q.k.includes(x.t)).map(x => x.t)).size === 2, b = s.queue.find(q => q.k.length === 2 && has2(q)); chk(!!b, 'mundo 7: las dos clases existen');
  // parejas fijas: cualquier cesta que pida una de las dos pide las dos, así vale cualquier proporción
  chk(s.queue.every(q => s.queue.every(o => !o.k.some(t => q.k.includes(t)) || o.k.join() === q.k.join())), 'mundo 7: parejas fijas');
  const t = E.clone(s); t.cov = t.cov.map(() => []); t.nb = t.nb.map(() => []); const [a, c] = b.k; let at = -1;
  for (let g = 0; g < 200 && !E.won(t); g++) { const free = t.items.map((_, i) => i).filter(i => !t.items[i].gone);
    const i = free.find(i => E.fits(t, t.items[i].t) >= 0 && t.items[i].t === a) ?? free.find(i => E.fits(t, t.items[i].t) >= 0 && t.items[i].t !== c) ?? free.find(i => E.fits(t, t.items[i].t) >= 0);
    if (i === undefined) break; E.tap(t, i) }
  chk(E.won(t) && !t.tray.length, 'mundo 7: con otra proporción también se vacía todo') }
chk(lv(W(7)).cap === 4 && lv(W(6)).cap === 5, 'mundo 8: bandeja de 4');
chk(lv(W(8)).seconds > 0 && !lv(W(7)).seconds, 'mundo 9: reloj');
{ const s = lv(W(9) + 2); chk(s.cap === 4 && s.seconds && s.spec.piles && s.items.some(t => t.sheet) && s.items.some(t => t.box) && s.queue.some(q => q.k.length === 2), 'mundo 10: todo junto') }
{ const s = lv(2000); chk(s.items.length <= 90, 'sin fin acotado') }

// bot ingenuo, como una jugadora que no conoce la solución: mete lo que piden las cestas y, si no hay, lo que más se repite
// entre bandeja y objetos libres. No tiene que ganar siempre (para eso está deshacer): mide cuánto cuesta cada mundo.
function naive(st) {
  const s = E.clone(st);
  for (let guard = 0; guard < 400; guard++) {
    const free = s.items.map((_, i) => i).filter(i => E.canTap(s, i)); if (!free.length) return false;
    const inTray = t => s.tray.filter(j => s.items[j].t === t).length, freeSame = t => free.filter(j => s.items[j].t === t).length;
    const score = i => { const t = s.items[i].t; return E.fits(s, t) >= 0 ? 1000 : inTray(t) * 10 + freeSame(t) };
    const r = E.tap(s, free.reduce((a, b) => score(b) > score(a) ? b : a));
    if (r.win) return true; if (r.full) return false;
  }
  return false;
}
const rates = {};
for (const m of ['facil', 'medio', 'dificil']) rates[m] = Array.from({ length: 10 }, (_, w) => { let ok = 0; for (let k = 0; k < 30; k++) { const l = w * 30 + 1 + k; ok += naive(E.makeLevel(l, m, l * 7919)) } return Math.round(ok * 100 / 30) });
console.log('bot ingenuo (% ganadas sin deshacer, mundos 1-10):'); for (const m in rates) console.log('  ' + m.padEnd(8) + rates[m].map(x => String(x).padStart(4)).join(''));
chk(rates.facil.every(x => x >= 60), 'Fácil cómodo en todos los mundos (bot ingenuo ≥ 60%)');
for (let w = 0; w < 10; w++) { const p = E.levelSpec(W(w)); console.log(`mundo ${w + 1}: ${p.n} objetos, ${p.layers} capas, ${p.types} clases, ${p.slots} cestas, bandeja ${p.cap}`,
  p.sheet ? 'sábanas' : '', p.piles ? 'estantes' : '', p.boxes ? 'cajas' : '', p.two ? 'cestas dobles' : '', p.timer ? 'reloj' : '') }
console.log(`${count} niveles ganados por el bot · fallos: ${fails} · generación más lenta: ${worst}ms (${worstAt})`);
process.exit(fails ? 1 : 0);
