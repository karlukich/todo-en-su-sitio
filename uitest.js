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
// de toque dentro de la habitación y de al menos 36 px con el zoom de partida; lo tapado se solapa con lo que lo tapa y
// lo que no se tapa no se toca
{ const El = H.$('board').constructor, gbr = El.prototype.getBoundingClientRect, PX = 330;
  El.prototype.getBoundingClientRect = () => ({ width: PX, height: 470, left: 0, top: 0 });
  const ov = (a, b) => Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) > .05 && Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) > .05;
  let n = 0, bad = [], half = 0, loose = 0;
  for (const mode of ['facil', 'medio', 'dificil']) { H.store['ordena.p.Ana.mode'] = JSON.stringify(mode);
    for (const l of [1, 15, 31, 61, 91, 121, 151, 181, 211, 241, 271, ...Array.from({ length: 10 }, (_, w) => w * 30 + 30), 301, 350, 999]) {
      H.play(l); const s = st(), v = s.view, k = v.k * PX / v.vw;
      s.items.forEach((t, i) => { const g = v.items[i];
        if (can(i)) { n++; const [x, y, w, h] = g.hit; if (x < 0 || y < 0 || x + w > v.RW || y + h > v.RH || w * k < 36 || h * k < 36) bad.push(`${mode} ${l} toque ${i}: ${(w * k).toFixed(1)}px`) }
        s.items.forEach((u, j) => { if (j <= i) return; const c = s.cov[i].includes(j) || s.cov[j].includes(i);
          if (c !== ov(g.box, v.items[j].box)) bad.push(`${mode} ${l} ${i}/${j} ${c ? 'tapado sin solape' : 'solape sin tapar'}`) }) });
      // relleno: muchas cosas que no se cogen, sin tocar nunca la celda ni el dibujo de un objeto
      const hits = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
      if (v.clutter.length < Math.max(30, 2 * s.items.length)) bad.push(`${mode} ${l} poco relleno: ${v.clutter.length} para ${s.items.length}`);
      // lo de encima de un objeto (over) solo lo pisa a él: como mucho la mitad del dibujo entre dos cosas y nunca el centro
      const area = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])), on = {};
      v.clutter.forEach((c, q) => { const o = v.over[q];
        if (v.items.some((g, j) => g && j !== o && (hits(c, g.box) || o < 0 && hits(c, g.hit)))) bad.push(`${mode} ${l} relleno ${q} toca un objeto`);
        if (o >= 0) { const b = v.items[o].box, s2 = b[2], cx = b[0] + s2 / 2, cy = b[1] + s2 / 2;
          if (Math.hypot(Math.max(c[0] - cx, 0, cx - c[0] - c[2]), Math.max(c[1] - cy, 0, cy - c[1] - c[3])) < .3 * s2) bad.push(`${mode} ${l} relleno ${q} tapa el centro de ${o}`);
          (on[o] = on[o] || []).push(c) } });
      Object.entries(on).forEach(([o, cs]) => { const b = v.items[o].box; if (cs.length > 2 || cs.reduce((a, c) => a + area(c, b), 0) > .5 * b[2] * b[2] + 1e-9) bad.push(`${mode} ${l} objeto ${o} demasiado tapado por el relleno`) });
      half += Object.keys(on).length; loose += s.items.filter((t, i) => t.pile < 0 && can(i)).length;
      if (mode === 'facil' && [1, 151, 300].includes(l)) console.log(`relleno nivel ${l}: ${v.clutter.length} cosas, ${s.items.length} objetos, habitación ${v.RW}×${v.RH}`) } }
  console.log(`medio escondidos: ${half} de ${loose} objetos libres (${Math.round(100 * half / loose)} %)`);
  chk(half > loose * .3, 'hay objetos medio escondidos');
  chk(n > 300 && !bad.length, `geometría de la habitación (${n} objetos): ${bad.slice(0, 5).join(' · ')}`);
  H.store['ordena.p.Ana.mode'] = '"facil"'; El.prototype.getBoundingClientRect = gbr }
// tocar algo tapado no hace nada
H.play(2); { const s = st(), i = s.items.findIndex((_, i) => H.eval(`covered(GAME.dbg(), ${i})`)); tap(i); chk(!s.items[i].gone && !s.tray.length, 'tapado no se coge') }
// gestos con el dedo, en píxeles del simulador (tablero de 360×520): arrastrar no coge nada, un toque quieto sí
const svgOf = () => H.$('board').firstChild, ev = (t, id, x, y) => svgOf().dispatch(t, { pointerId: id, clientX: x, clientY: y, target: svgOf() });
const px = (v, rx, ry) => [(v.tx + rx * v.k) * 360 / v.vw, (v.ty + ry * v.k) * 520 / v.vh];
const taken = () => st().items.filter(t => t.gone).length;
{ H.play(3); const v = st().view, i = st().solution[0], [cx, cy] = px(v, st().items[i].x + 1, st().items[i].y + 1);
  chk(v.k === v.kf && v.RW === 18, 'nivel del principio: la habitación entera a la vista');
  ev('pointerdown', 1, cx, cy); ev('pointermove', 1, cx + 40, cy); ev('pointerup', 1, cx + 40, cy); chk(!st().items[i].gone, 'arrastrar no coge');
  ev('pointerdown', 1, cx, cy); ev('pointerup', 1, cx + 4, cy + 3); chk(st().items[i].gone, 'tocar quieto sí coge') }
// tocar el relleno no coge nada ni cuesta nada
// (un punto de relleno que no cae en la celda ni el dibujo de ningún objeto)
{ H.play(4); const v = st().view, inR = (b, x, y) => x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3], c = v.clutter.find(b => { const [ux, uy] = [b[0] + b[2] / 2, b[1] + b[3] / 2], [x, y] = [v.tx + ux * v.k, v.ty + uy * v.k];
    return x > 0 && x < v.vw - 2.5 && y > v.vp[1] + 2.5 && y < v.vp[1] + v.vp[3] && !v.items.some(g => g && (inR(g.hit, ux, uy) || inR(g.box, ux, uy))) });
  chk(!!c, 'hay relleno a la vista');
  if (c) { const [cx, cy] = px(v, c[0] + c[2] / 2, c[1] + c[3] / 2); ev('pointerdown', 1, cx, cy); ev('pointerup', 1, cx, cy);
    chk(!taken() && !st().tray.length && !H.ended(), 'tocar el relleno no coge nada') } }
// un objeto medio escondido bajo el relleno se coge tocando su centro, y no se ve oscuro
{ let i = -1; for (let l = 1; l < 20 && i < 0; l++) { H.play(l); const v = st().view; i = v.over.find(o => o >= 0 && can(o)) ?? -1 }
  chk(i >= 0, 'hay un objeto medio escondido');
  if (i >= 0) { const v = st().view, t = st().items[i]; chk(!H.eval(`covered(GAME.dbg(), ${i})`), 'el relleno no lo tapa para el juego');
    const [cx, cy] = px(v, t.x + 1, t.y + 1); ev('pointerdown', 1, cx, cy); ev('pointerup', 1, cx, cy); chk(t.gone || st().items[i].gone, 'tocar el centro coge el objeto medio escondido') } }
// habitación grande: empieza a tamaño de tocar; mover, pellizcar, límites, tocar con zoom y el botón ⤢
{ H.play(271); let v = st().view; const k0 = v.k;
  chk(v.RW >= 30 && v.RH > 21 && v.k >= 1 && 2 * v.k * 330 / v.vw >= 36 && v.RW * v.k > v.vw, `habitación grande a tamaño de tocar: ${v.RW}×${v.RH}, k ${v.k.toFixed(2)}`);
  ev('pointerdown', 1, 180, 300); ev('pointermove', 1, 120, 260); ev('pointermove', 1, 100, 250); ev('pointerup', 1, 100, 250);
  let w = st().view; chk(w.tx < v.tx && !taken() && !st().tray.length, 'arrastrar mueve la habitación y no coge nada');
  ev('pointerdown', 1, 180, 300); ev('pointermove', 1, 5180, 5300); ev('pointerup', 1, 5180, 5300); w = st().view;
  chk(w.tx === 0 && w.ty === w.vp[1], 'no se sale por arriba a la izquierda');
  ev('pointerdown', 1, 180, 300); ev('pointermove', 1, -5000, -5000); ev('pointerup', 1, -5000, -5000); w = st().view;
  chk(Math.abs(w.tx - (w.vw - w.RW * w.k)) < 1e-9 && Math.abs(w.ty - (w.vp[1] + w.vp[3] - w.RH * w.k)) < 1e-9, 'no se sale por abajo a la derecha');
  ev('pointerdown', 1, 150, 260); ev('pointerdown', 2, 210, 260); ev('pointermove', 2, 270, 260); ev('pointerup', 2, 270, 260); ev('pointerup', 1, 150, 260);
  w = st().view; chk(w.k > k0 * 1.5 && !taken() && !st().tray.length, `pellizcar acerca y no coge nada: k ${w.k.toFixed(2)}`);
  ev('pointerdown', 1, 150, 260); ev('pointerdown', 2, 210, 260); ev('pointermove', 2, 3000, 260); ev('pointerup', 2, 3000, 260); ev('pointerup', 1, 150, 260);
  chk(st().view.k === st().view.kmax, 'no se acerca más del máximo');
  // tocar con zoom: un objeto libre que se vea en la ventana
  w = st().view; const i = st().items.findIndex((t, i) => { if (!can(i)) return false; const [x, y] = [w.tx + (t.x + 1) * w.k, w.ty + (t.y + 1) * w.k];
    return x > 0 && x < w.vw - 2.5 && y > w.vp[1] + 2.5 && y < w.vp[1] + w.vp[3] });
  chk(i >= 0, 'hay un objeto libre a la vista con zoom');
  if (i >= 0) { const [cx, cy] = px(w, st().items[i].x + 1, st().items[i].y + 1); ev('pointerdown', 3, cx, cy); ev('pointerup', 3, cx, cy); chk(st().items[i].gone && taken() === 1, 'con zoom se coge justo el objeto tocado') }
  const [fx, fy] = [(w.vw - 1.2) * 360 / w.vw, (w.vp[1] + 1.2) * 520 / w.vh]; ev('pointerdown', 1, fx, fy); ev('pointerup', 1, fx, fy);
  w = st().view; chk(w.k === w.kf && w.RW * w.k <= w.vw + 1e-9 && w.RH * w.k <= w.vp[3] + 1e-9, 'el botón ⤢ enseña toda la habitación');
  chk(taken() === 1, 'el botón ⤢ no coge nada') }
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
