// node test.js: cada nivel muestreado se gana jugando su solución con tap() (la función de la interfaz), todo objeto del
// montón pertenece a un pedido, cada mundo trae su regla de verdad, el bot ingenuo mide la dificultad y la generación es rápida.
const E = require('./engine.js');
let fails = 0, worst = 0, worstAt = '', count = 0;
const chk = (c, m) => { if (!c) { fails++; console.log('FALLO', m) } };
const bosses = Array.from({ length: 10 }, (_, w) => (w + 1) * 30);
const sample = [...Array.from({ length: 10 }, (_, w) => [w * 30 + 1, w * 30 + 15]).flat(), ...bosses, 301, 330, 350, 450, 999, 2000];
const total = st => st.queue.reduce((a, q) => a + q.n, 0);
function check(l, mode, seed, tag) {
  const t = Date.now(), st = E.makeLevel(l, mode, seed), ms = Date.now() - t; count++;
  if (ms > worst) { worst = ms; worstAt = tag }
  chk(total(st) === st.items.length, 'las cajas piden justo todo el montón ' + tag);
  chk(st.queue.every(q => q.n >= st.spec.lo && q.n <= st.spec.hi), `cajas de ${st.spec.lo} a ${st.spec.hi} ` + tag);
  chk(st.items.every(x => x.t >= 0 && x.t < st.spec.types), 'clases válidas ' + tag);
  chk(E.replay(st, st.solution), 'bot no gana ' + tag);
  chk(st.solution.length === st.items.length && new Set(st.solution).size === st.items.length, 'solución completa ' + tag);
  chk(st.spec.boss === ((l - 1) % 30 === 29), 'jefe ' + tag);
  chk(st.items.every(t => t.belt >= 0 || (t.x >= 0 && t.y >= 0 && t.x <= st.room.RW && t.y <= st.room.RH)), 'dentro de la estancia ' + tag);
  return st;
}
for (const mode of ['facil', 'medio', 'dificil']) for (const l of sample) check(l, mode, l * 7919, `${mode} nivel ${l}`);
for (let k = 0; k < 30; k++) check(140, 'medio', 20260101 + k * 37, 'diario ' + k); // el diario usa la fecha como semilla
for (const m of ['facil', 'medio', 'dificil']) for (const l of [...bosses, 330, 2010]) chk(E.levelSpec(l, m).n > E.levelSpec(l - 1, m).n, `el jefe es más grande ${m} ${l}`);
chk(JSON.stringify(E.makeLevel(77, 'medio', 5).queue) === JSON.stringify(E.makeLevel(77, 'medio', 5).queue), 'nivel reproducible');
// curva: el montón y los tipos crecen y la bandeja se estrecha
{ const a = E.levelSpec(1), b = E.levelSpec(280, 'dificil');
  chk(a.n <= 20 && a.types <= 3 && a.slots === 2 && a.cap === 8 && a.layers === 2, 'nivel 1 pequeño: pocos pedidos, dos cajas, bandeja de 8 en Fácil');
  chk(b.n > 3 * a.n && b.types >= 12 && b.layers >= 4 && b.cap <= 6, 'al final: montón grande, muchas clases, más capas, bandeja justa') }

// tapados: no se tocan; al quitar lo de encima, sí; y lo de encima está más alto y cerca
{ const s = E.makeLevel(1, 'facil', 7919), i = s.items.findIndex((_, i) => E.covered(s, i));
  chk(i >= 0 && !E.canTap(s, i) && !E.tap(s, i), 'tapado no se toca');
  chk(s.cov[i].every(j => s.items[j].z > s.items[i].z && Math.hypot(s.items[j].x - s.items[i].x, s.items[j].y - s.items[i].y) < E.COVER * s.D), 'lo que tapa está encima y cerca');
  s.cov[i].forEach(j => s.items[j].gone = true); chk(E.canTap(s, i), 'destapado se toca') }
// un montón denso: casi todo objeto de una capa alta tapa a otro, y hay varias capas
for (const [l, m] of [[95, 'medio'], [280, 'dificil']]) { const s = E.makeLevel(l, m, l * 7919), up = s.items.filter(t => t.belt < 0 && t.z > 0);
  chk(up.length > s.items.length / 3 && s.cov.filter(c => c.length).length >= up.length * .9, `montón apilado ${m} ${l}`) }
// a la caja, a la bandeja, y la caja nueva se lleva lo que espera en la bandeja
{ const s = E.makeLevel(1, 'facil', 7919); s.cov = s.cov.map(() => []);
  const want = s.slots[0].k[0], i = s.items.findIndex(x => x.t === want), r = E.tap(s, i);
  chk(r.slot === 0 && s.slots[0].got === 1 && !s.tray.length, 'va a su caja');
  const vis = new Set(s.slots.flatMap(b => b ? b.k : [])), off = s.items.findIndex(x => !x.gone && !vis.has(x.t));
  if (off >= 0) { const t = s.items[off].t; E.tap(s, off); chk(s.tray.includes(off), 'sin caja, a la bandeja');
    for (let g = 0; g < 60 && s.tray.includes(off); g++) { const j = s.items.findIndex(x => !x.gone && E.fits(s, x.t) >= 0); if (j < 0) break; E.tap(s, j) }
    chk(!s.tray.includes(off) && s.slots.some(b => b && b.k.includes(t)) || s.queue.slice(0, s.qi).some(q => q.k.includes(t)), 'salta de la bandeja a la caja nueva') }
  else chk(false, 'falta objeto para la bandeja') }
// perder: la bandeja se llena (el toque que ocupa el último hueco)
{ let s, res = null;
  for (let seed = 7919; seed < 7960 && !(res && res.lose); seed++) { s = E.makeLevel(40, 'facil', seed); s.cov = s.cov.map(() => []); res = null;
    for (let k = 0; k < 60 && !(res && res.lose); k++) { const i = s.items.findIndex(x => !x.gone && E.fits(s, x.t) < 0 && !s.slots.some(b => b && b.k.includes(x.t))); if (i < 0) break; res = E.tap(s, i) } }
  chk(res && res.lose && s.tray.length === s.cap && s.cap === 8, 'bandeja llena: se pierde') }

// una regla nueva por mundo
const lv = (l, m = 'facil') => E.makeLevel(l, m, l * 7919), W = w => w * 30 + 1;
chk(lv(1).spec.layers === 2 && lv(1).cap === 8 && lv(1).slots.length === 2, 'mundo 1: dos capas, dos cajas, bandeja de 8 en Fácil');
chk(lv(W(1)).spec.layers >= 3 && Math.max(...lv(W(1)).items.map(t => t.z)) >= 2 && lv(W(0) + 5).spec.layers === 2, 'mundo 2: más capas');
chk(lv(W(2)).slots.length === 3 && lv(W(1)).slots.length === 2 && lv(W(2)).spec.types > lv(W(1) + 28).spec.types, 'mundo 3: tres cajas y más clases');
{ const s = lv(W(3)); chk(s.queue.some(q => q.lock) && !lv(W(2)).queue.some(q => q.lock), 'mundo 4: cajas con candado');
  // la caja con candado no acepta nada; al llenar las cajas que pide, se abre y se lleva lo que espera en la bandeja
  const t = E.clone(s); t.cov = t.cov.map(() => []); t.bw = 99; let seen = false, opened = false;
  for (let g = 0; g < 400 && !E.won(t); g++) { const lk = t.slots.findIndex(b => b && b.lock);
    if (lk >= 0 && !seen) { seen = true; const k = t.slots[lk].k[0], j = t.items.findIndex(x => !x.gone && x.t === k && E.fits(t, k) < 0);
      if (j >= 0) { const r = E.tap(t, j); chk(r.slot < 0 && t.tray.includes(j), 'mundo 4: lo de la caja cerrada espera en la bandeja') } }
    const i = t.items.findIndex(x => !x.gone && E.fits(t, x.t) >= 0); if (i < 0) break;
    const before = t.slots.map(b => b && b.lock), r = E.tap(t, i); if (before.some((v, s2) => v && t.slots[s2] && !t.slots[s2].lock)) opened = true; if (r.lose) break }
  chk(seen && opened, 'mundo 4: el candado se abre al llenar otras cajas') }
{ const W5 = require('./worlds.js'), like = new Map(); W5.ITEM_LIKE.forEach((g, gi) => g.forEach(k => like.set(k, gi)));
  const pairs = l => { const ks = E.kindsOf(l, 'facil'); return ks.filter(k => like.has(k) && ks.some(o => o !== k && like.get(o) === like.get(k))).length };
  chk(Array.from({ length: 30 }, (_, k) => pairs(W(4) + k)).filter(n => n >= 2).length >= 25, 'mundo 5: objetos parecidos a la vez');
  chk(Array.from({ length: 30 }, (_, k) => pairs(W(3) + k)).filter((n, k) => n && !E.levelSpec(W(3) + k).like).length <= 3, 'mundo 5: antes, los parecidos casi nunca coinciden') }
{ const s = lv(W(5)), belt = s.items.map((_, i) => i).filter(i => s.items[i].belt >= 0);
  chk(belt.length >= 6 && !lv(W(4)).items.some(t => t.belt >= 0), 'mundo 6: hay cinta');
  const reach = belt.filter(i => E.canTap(s, i)); chk(reach.length === s.bw && reach.every(i => s.items[i].belt < s.bw), 'mundo 6: solo se cogen los que han llegado');
  const t = E.clone(s); t.items[reach[0]].gone = true; chk(E.canTap(t, belt.find(i => s.items[i].belt === s.bw)), 'mundo 6: al coger uno, avanza el siguiente') }
{ const s = lv(W(6)); chk(s.queue.some(q => q.k.length === 2) && !lv(W(5)).queue.some(q => q.k.length === 2), 'mundo 7: cajas de dos objetos');
  chk(s.queue.every(q => s.queue.every(o => !o.k.some(t => q.k.includes(t)) || o.k.join() === q.k.join())), 'mundo 7: parejas fijas (vale cualquier proporción)');
  const b = s.queue.find(q => q.k.length === 2); chk(b && b.k.every(k => s.items.some(x => x.t === k)), 'mundo 7: las dos clases existen') }
chk(['facil', 'medio', 'dificil'].every(m => lv(W(7), m).cap === lv(W(6), m).cap - 1), 'mundo 8: la bandeja tiene un hueco menos en todos los modos');
chk(lv(W(8)).seconds > 0 && !lv(W(7)).seconds, 'mundo 9: reloj');
{ const s = lv(W(9) + 2, 'medio'); chk(s.cap === 6 && s.seconds && s.queue.some(q => q.lock) && s.items.some(t => t.belt >= 0) && s.queue.some(q => q.k.length === 2) && s.spec.like, 'mundo 10: todo junto') }
{ const s = lv(2000); chk(s.items.length <= 140, 'sin fin acotado') }
{ const Wd = require('./worlds.js'); chk(Wd.WORLD_DATA.slice(0, 10).every((w, i) => w.news && (i === 0 || w.tip || i === 9)), 'cada mundo cuenta su regla') }

// variedad: niveles 1-300 de cada modo
{ const W = require('./worlds.js');
  chk(E.KINDS === W.ITEM_SVG.length && E.KINDS === W.ITEM_NAMES.length && E.KINDS >= 80, `catálogo: ${E.KINDS} en el motor, ${W.ITEM_SVG.length} dibujos`);
  chk(new Set(W.ITEM_SVG).size === E.KINDS && new Set(W.ITEM_NAMES.map(n => n[0])).size === E.KINDS, 'cada objeto con dibujo y nombre propios');
  chk(W.ITEM_SVG.every(d => (d.match(/<g\b/g) || []).length === (d.match(/<\/g>/g) || []).length && !/<(path|rect|circle|ellipse)\b[^>]*[^/]>/.test(d)), 'dibujos bien cerrados');
  for (const mode of ['facil', 'medio', 'dificil']) {
    const seq = [], rooms = [];
    for (let l = 1; l <= 300; l++) { const st = E.makeLevel(l, mode, l * 7919); seq.push(new Set(st.items.map(x => st.kinds[x.t]))); rooms.push(st.room);
      chk(st.kinds.length === st.spec.types && st.kinds.every(k => k >= 0 && k < E.KINDS), `clases del nivel en el catálogo ${mode} ${l}`);
      if (st.spec.locks) chk(st.queue.some(q => q.lock), `hay candados ${mode} ${l}`);
      if (st.spec.belt) chk(st.items.some(t => t.belt >= 0), `hay cinta ${mode} ${l}`) }
    const all = new Set(seq.flatMap(s => [...s])), adj = seq.slice(1).filter((s, i) => [...s].some(k => seq[i].has(k))).length;
    let max20 = 0; for (let i = 0; i + 20 <= 300; i++) { const c = {}; seq.slice(i, i + 20).forEach(s => s.forEach(k => c[k] = (c[k] || 0) + 1)); max20 = Math.max(max20, ...Object.values(c)) }
    const kinds = new Set(rooms.map(r => r.w)), same = rooms.slice(1).filter((r, i) => r.w === rooms[i].w).length;
    console.log(`variedad ${mode}: ${all.size} objetos distintos, ${adj} niveles repiten objeto del anterior, como mucho ${max20} veces en 20 niveles; ${kinds.size} estancias, ${same} seguidas iguales`);
    chk(all.size >= 140, `casi todo el catálogo sale ${mode}: ${all.size}`);
    chk(!adj, `ningún objeto en dos niveles seguidos ${mode}: ${adj}`);
    chk(max20 <= 3, `cada objeto como mucho 3 veces en 20 niveles ${mode}: ${max20}`);
    chk(kinds.size === E.ROOMS, `todas las estancias salen ${mode}: ${kinds.size}`);
    chk(!same, `la estancia cambia cada nivel ${mode}: ${same}`) }
  chk(Array.from({ length: 10 }, (_, w) => E.roomOf(w * 30 + 1) === w && E.roomOf(w * 30 + 30) === w).every(Boolean), 'cada mundo empieza y acaba en su estancia');
  const days = Array.from({ length: 7 }, (_, k) => E.makeLevel(140, 'medio', 20260101 + k, true));
  chk(new Set(days.map(d => d.room.w)).size >= 3 && new Set(days.map(d => d.kinds.join())).size === 7, 'el reto diario cambia cada día') }

// Dos bots que no conocen la solución, con los huecos extra del modo gastados desde el principio:
// - lista: mete lo que piden las cajas y, si no hay, lo que más se repite o más destapa;
// - descuidada: si algo libre va a una caja, coge uno cualquiera de esos; si no, cualquier objeto libre.
// Los modos tienen que separarse claramente en cada mundo: Fácil ≥ Medio ≥ Difícil con la descuidada (y Fácil al menos
// 20 puntos por encima de Difícil), y la holgura de la bandeja (huecos + extra − lo que necesita la solución) estrictamente.
function smart(st) {
  const s = E.clone(st); s.cap += st.spec.extra;
  for (let guard = 0; guard < 600; guard++) {
    const free = s.items.map((_, i) => i).filter(i => E.canTap(s, i)); if (!free.length) return false;
    const inTray = t => s.tray.filter(j => s.items[j].t === t).length, freeSame = t => free.filter(j => s.items[j].t === t).length;
    const opens = i => s.items.reduce((a, _, j) => a + (s.cov[j].includes(i) && !s.items[j].gone), 0);
    const locked = t => s.slots.some(b => b && b.lock && b.k.includes(t));
    const score = i => { const t = s.items[i].t; return E.fits(s, t) >= 0 ? 1000 + opens(i) : locked(t) * 40 + inTray(t) * 10 + freeSame(t) + opens(i) * 3 };
    const r = E.tap(s, free.reduce((a, b) => score(b) > score(a) ? b : a));
    if (r.win) return true; if (r.lose) return false;
  }
  return false;
}
function careless(st, seed) {
  const s = E.clone(st), r = E.rng(seed); s.cap += st.spec.extra;
  for (let guard = 0; guard < 600; guard++) {
    const free = s.items.map((_, i) => i).filter(i => E.canTap(s, i)); if (!free.length) return false;
    const fit = free.filter(i => E.fits(s, s.items[i].t) >= 0), pool = fit.length ? fit : free;
    const res = E.tap(s, pool[Math.floor(r() * pool.length)]); if (res.win) return true; if (res.lose) return false;
  }
  return false;
}
const R = {};
for (const m of ['facil', 'medio', 'dificil']) { R[m] = { smart: [], care: [], slack: [] };
  for (let w = 0; w < 10; w++) { let a = 0, b = 0, c = 0;
    for (let k = 0; k < 30; k++) { const l = w * 30 + 1 + k, st = E.makeLevel(l, m, l * 7919); a += smart(st); b += careless(st, l); c += st.cap + st.spec.extra - st.peak }
    R[m].smart.push(Math.round(a * 100 / 30)); R[m].care.push(Math.round(b * 100 / 30)); R[m].slack.push(+(c / 30).toFixed(1)) } }
const row = a => a.map(x => String(x).padStart(5)).join('');
console.log('% de niveles ganados (con los huecos extra del modo) y holgura media de la bandeja, mundos 1-10:');
for (const [k, t] of [['smart', 'bot listo'], ['care', 'bot descuidado'], ['slack', 'holgura']]) { console.log(' ' + t); for (const m in R) console.log('  ' + m.padEnd(8) + row(R[m][k])) }
for (let w = 0; w < 10; w++) { const f = R.facil, m = R.medio, d = R.dificil;
  chk(f.care[w] >= m.care[w] && m.care[w] >= d.care[w] && f.care[w] - d.care[w] >= 20, `mundo ${w + 1}: el bot descuidado ordena los modos (${f.care[w]} / ${m.care[w]} / ${d.care[w]})`);
  chk(f.slack[w] - m.slack[w] >= 2 && m.slack[w] - d.slack[w] >= 1.5, `mundo ${w + 1}: la holgura de la bandeja ordena los modos (${f.slack[w]} / ${m.slack[w]} / ${d.slack[w]})`);
  chk(f.smart[w] >= 90, `mundo ${w + 1}: Fácil cómodo para el bot listo (${f.smart[w]} %)`) }
{ const sp = m => E.levelSpec(W(5) + 3, m);
  chk(sp('facil').types < sp('medio').types && sp('medio').types < sp('dificil').types, 'más clases a la vez cuanto más difícil');
  chk(sp('facil').hi === 3 && sp('dificil').lo === 4, 'cajas de 3 en Fácil y de 4 en Difícil');
  chk(sp('facil').layers < sp('dificil').layers, 'más capas en Difícil');
  chk(E.makeLevel(W(8), 'facil', 1).seconds / E.makeLevel(W(8), 'facil', 1).items.length > 2 * E.makeLevel(W(8), 'dificil', 1).seconds / E.makeLevel(W(8), 'dificil', 1).items.length, 'reloj holgado en Fácil y justo en Difícil');
  chk(E.levelSpec(W(3), 'dificil').lockMin >= 2 && E.levelSpec(W(3), 'facil').lockMax === 1, 'candados más exigentes en Difícil') }
for (let w = 0; w < 10; w++) { const p = E.levelSpec(W(w)); console.log(`mundo ${w + 1}: ${p.n} objetos, ${p.layers} capas, ${p.types} clases, ${p.slots} cajas, bandeja ${p.cap}`,
  p.locks ? 'candados' : '', p.like ? 'parecidos' : '', p.belt ? 'cinta' : '', p.two ? 'cajas dobles' : '', p.timer ? 'reloj' : '') }
console.log(`${count} niveles ganados por el bot · fallos: ${fails} · generación más lenta: ${worst}ms (${worstAt})`);
process.exit(fails ? 1 : 0);
