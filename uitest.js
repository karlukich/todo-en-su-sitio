// node uitest.js: el juego completo (armazón + juego) en el simulador de página: ganar por todos los mundos tocando
// objetos, perder con la bandeja llena y por tiempo, deshacer, reto diario, medallas y claves solo ordena.*
const load = require('../_base/harness.js');
let fails = 0; const chk = (c, m) => { if (!c) { fails++; console.log('FALLO', m) } };
const H = load(__dirname, load.preset('ordena'));
const tap = i => H.$('board').firstChild.dispatch('pointerup', { target: { closest: () => ({ dataset: { i } }) } });
const st = () => H.GAME.dbg(), can = i => H.eval(`canTap(GAME.dbg(), ${i})`);
// juega la solución guardada tocando como la jugadora
function playSolution() { for (const i of st().solution) if (!H.ended()) tap(i) }
function win(level) { H.play(level); playSolution(); return H.ended() && H.endTitle() }
for (const l of [1, 31, 61, 91, 121, 151, 181, 211, 241, 271, 300, 301, 350]) { const t = win(l); chk(t && !/llena|tiempo|Casi/.test(t), `ganar nivel ${l}: ${t}`) }
chk(JSON.parse(H.store['ordena.p.Ana.max']) === 351, 'max avanza');
chk(Object.keys(JSON.parse(H.store['ordena.p.Ana.stars'])).length === 13, 'estrellas guardadas');
chk(Object.values(JSON.parse(H.store['ordena.p.Ana.stars'])).every(s => s === 3), 'la solución gana con tres estrellas');

// la habitación dibujada: en un móvil de 360 px (tablero de unos 330×470 px) cada objeto que se puede tocar tiene su zona
// de toque dentro del tablero y de al menos 36 px; lo tapado se solapa con lo que lo tapa y lo que no se tapa no se toca
{ const El = H.$('board').constructor, gbr = El.prototype.getBoundingClientRect, PX = 330;
  El.prototype.getBoundingClientRect = () => ({ width: PX, height: 470, left: 0, top: 0 });
  const ov = (a, b) => Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) > .05 && Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) > .05;
  let n = 0, bad = [];
  for (const mode of ['facil', 'medio', 'dificil']) { H.store['ordena.p.Ana.mode'] = JSON.stringify(mode);
    for (const l of [1, 15, 31, 61, 91, 121, 151, 181, 211, 241, 271, ...Array.from({ length: 10 }, (_, w) => w * 30 + 30), 301, 350, 999]) {
      H.play(l); const s = st(), v = s.view, k = PX / v.vw;
      s.items.forEach((t, i) => { const g = v.items[i];
        if (can(i)) { n++; const [x, y, w, h] = g.hit; if (x < 0 || y < 0 || x + w > v.vw + 1e-9 || y + h > v.vh + 1e-9 || w * k < 36 || h * k < 36) bad.push(`${mode} ${l} toque ${i}: ${(w * k).toFixed(1)}px`) }
        s.items.forEach((u, j) => { if (j <= i) return; const c = s.cov[i].includes(j) || s.cov[j].includes(i);
          if (c !== ov(g.box, v.items[j].box)) bad.push(`${mode} ${l} ${i}/${j} ${c ? 'tapado sin solape' : 'solape sin tapar'}`) }) }) } }
  chk(n > 300 && !bad.length, `geometría de la habitación (${n} objetos): ${bad.slice(0, 5).join(' · ')}`);
  H.store['ordena.p.Ana.mode'] = '"facil"'; El.prototype.getBoundingClientRect = gbr }
// tocar algo tapado no hace nada
H.play(2); { const s = st(), i = s.items.findIndex((_, i) => H.eval(`covered(GAME.dbg(), ${i})`)); tap(i); chk(!s.items[i].gone && !s.tray.length, 'tapado no se coge') }
// arrastrar el dedo no coge nada; un toque quieto sí
{ H.play(3); const i = st().solution[0], svg = H.$('board').firstChild, target = { closest: () => ({ dataset: { i } }) };
  svg.dispatch('pointerdown', { target, clientX: 0, clientY: 0 }); svg.dispatch('pointerup', { target, clientX: 60, clientY: 0 }); chk(!st().items[i].gone, 'arrastrar no coge');
  svg.dispatch('pointerdown', { target, clientX: 0, clientY: 0 }); svg.dispatch('pointerup', { target, clientX: 4, clientY: 3 }); chk(st().items[i].gone, 'tocar sí coge') }
// caja cerrada: no se coge
{ let i = -1; for (let l = 151; l < 180 && i < 0; l++) { H.play(l); i = st().items.findIndex((t, i) => H.eval(`boxShut(GAME.dbg(), ${i})`) && !H.eval(`covered(GAME.dbg(), ${i})`)) }
  chk(i >= 0, 'hay una caja cerrada a la vista'); if (i >= 0) { tap(i); chk(!st().items[i].gone && !st().tray.length, 'caja cerrada no se coge') } }
// deshacer: el objeto vuelve y se gasta uno
H.play(5); { const i = st().solution[0]; tap(i); chk(st().items[i].gone, 'cogido'); const before = +H.$('hints').textContent; H.click('bAction');
  chk(+H.$('hints').textContent === before - 1, 'deshacer gasta uno'); chk(!st().items[i].gone && !st().tray.length && st().slots.every(b => !b || !b.got), 'deshacer lo devuelve') }
// gana con deshacer: como mucho dos estrellas
{ playSolution(); chk(H.ended() && JSON.parse(H.store['ordena.p.Ana.stars'])[5] === 2, 'con deshacer, dos estrellas') }
// perder con la bandeja llena: objetos libres que no pide ninguna cesta
for (let l = 62; l < 90 && H.endTitle() !== '¡Bandeja llena!'; l++) { H.play(l); for (let k = 0; k < 120 && !H.ended(); k++) { const s = st(), free = s.items.map((_, i) => i).filter(can);
  tap(free.find(i => H.eval(`fits(GAME.dbg(), ${s.items[i].t})`) < 0) ?? free[0]) } }
chk(H.endTitle() === '¡Bandeja llena!', 'perder con la bandeja llena: ' + H.endTitle());
chk(st().tray.length === st().cap, 'la bandeja estaba llena');
// perder por tiempo (mundo 9)
H.play(245); chk(st().seconds > 0, 'hay reloj'); H.tick(2000); chk(H.endTitle() === '¡Se acabó el tiempo!', 'perder por tiempo: ' + H.endTitle());
// reto diario y medallas
H.play(10, true); playSolution(); chk(H.ended() && JSON.parse(H.store['ordena.p.Ana.days']).length === 1, 'racha diaria');
chk(JSON.parse(H.store['ordena.p.Ana.medals']).includes('first'), 'medallas');
chk(+JSON.parse(H.store['ordena.p.Ana.stats'] || '{}').items > 0 || Object.keys(H.store).some(k => /stats/.test(k)), 'estadísticas guardadas');
chk(Object.keys(H.store).every(k => k.startsWith('ordena.')), 'solo claves ordena.*');
console.log(`fallos: ${fails}`); process.exit(fails ? 1 : 0);
