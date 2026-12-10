// node uitest.js: el juego completo (armazón + juego) en el simulador de página: ganar por todos los mundos tocando
// objetos, tamaño de los objetos en un móvil, gestos, tapados, hueco extra, perder con la bandeja llena y por tiempo,
// reto diario, medallas y que solo escribe claves ordena.* (y juegos.current)
const load = require('../_base/harness.js');
let fails = 0; const chk = (c, m) => { if (!c) { fails++; console.log('FALLO', m) } };
const H = load(__dirname, load.preset('ordena'));
const st = () => H.GAME.dbg(), svgOf = () => st().svg, can = i => H.eval(`canTap(GAME.dbg(), ${i})`);
const tap = i => svgOf().dispatch('pointerup', { target: { closest: () => ({ dataset: { i } }) } });
function playSolution() { for (const i of st().solution) if (!H.ended()) tap(i) }
function win(level) { H.play(level); playSolution(); return H.ended() && H.endTitle() }
for (const l of [1, 31, 61, 91, 121, 151, 181, 211, 241, 271, 300, 301, 350]) { const t = win(l); chk(t && !/llena|tiempo|Casi/.test(t), `ganar nivel ${l}: ${t}`) }
chk(JSON.parse(H.store['ordena.p.Ana.max']) === 351, 'max avanza');
chk(Object.keys(JSON.parse(H.store['ordena.p.Ana.stars'])).length === 13, 'estrellas guardadas');
chk(Object.values(JSON.parse(H.store['ordena.p.Ana.stars'])).every(s => s === 3), 'la solución gana con tres estrellas');
// al ganar, el montón queda vacío y no queda ninguna caja
{ H.play(2); playSolution(); const s = st(); chk(H.ended() && s.items.every(t => t.gone) && s.slots.every(b => !b) && !s.tray.length, 'se gana con el montón vacío y todas las cajas llenas') }

// todas las estancias se dibujan, cada una con su suelo propio, baldosas, paredes y muebles (las piezas del motor salen todas)
{ const want = new Set(H.eval('ROOM_KIT').flat(2)), seen = new Set(), floors = new Map();
  for (let l = 1; l <= 300 && (seen.size < want.size || floors.size < H.eval('ROOMS')); l++) { H.play(l); const s = st(), html = svgOf().children[1].children[0].innerHTML;
    s.room.pieces.forEach(p => seen.add(p.k)); floors.set(s.room.w, (html.match(/<rect fill="(#[0-9A-F]{6})"/) || [])[1]);
    if (!/class="pal"/.test(html) || !/class="tile"/.test(html) || (html.match(/<path /g) || []).length < 60) { chk(false, `escena vacía nivel ${l}`); break } }
  chk(seen.size === want.size && floors.size === H.eval('ROOMS') && new Set(floors.values()).size === floors.size, `se dibujan las ${floors.size} estancias, cada una con su suelo, y salen ${seen.size} de ${want.size} muebles`) }
// en un móvil de 375 px (tablero de unos 355×520) los objetos ocupan un hueco de 56–80 px con la cámara de partida y su zona de toque
// es de 44 px o más; las cajas, la bandeja y el montón caben; los nombres de las cajas caben en su etiqueta
{ const El = H.$('board').constructor, gbr = El.prototype.getBoundingClientRect;
  El.prototype.getBoundingClientRect = () => ({ width: 355, height: 520, left: 0, top: 0 });
  const bad = []; let n = 0;
  for (const mode of ['facil', 'medio', 'dificil']) { H.store['ordena.p.Ana.mode'] = JSON.stringify(mode);
    for (const l of [1, 15, 31, 61, 91, 121, 151, 181, 211, 241, 271, 30, 300, 330, 999]) {
      H.play(l); const s = st(), v = s.view, px = s.D * v.k;
      if (px < 56 || px > 80) bad.push(`${mode} ${l}: objeto de ${px.toFixed(0)} px`);
      v.items.forEach((g, i) => { if (g && can(i)) { n++; if (.8 * g.px < 44) bad.push(`${mode} ${l} toque ${i}: ${(.8 * g.px).toFixed(0)} px`) } });
      if (v.VH < 250) bad.push(`${mode} ${l}: poco sitio para el montón (${v.VH} px)`);
      const hud = svgOf().children[2].innerHTML;
      [...hud.matchAll(/class="oname"[^>]*font-size:(\d+)px">([^<]*)</g)].forEach(m => { if (m[2].length * m[1] * .5 > v.bw - 18) bad.push(`${mode} ${l}: «${m[2]}» no cabe`) });
      chk(/class="ocntt"[^>]*>0\/[34]</.test(hud) || /locked/.test(hud), `cajas con contador ${mode} ${l}`) } }
  chk(n > 300 && !bad.length, `tamaños en el móvil (${n} objetos libres): ${bad.slice(0, 5).join(' · ')}`);
  H.store['ordena.p.Ana.mode'] = '"facil"'; El.prototype.getBoundingClientRect = gbr }
// tocar algo tapado no hace nada
H.play(32); { const s = st(), i = s.items.findIndex((_, i) => H.eval(`covered(GAME.dbg(), ${i})`)); tap(i); chk(i >= 0 && !s.items[i].gone && !s.tray.length, 'tapado no se coge') }
// gestos con el dedo, en píxeles del simulador (tablero de 360×520): arrastrar no coge nada, un toque quieto sí
const ev = (t, id, x, y) => svgOf().dispatch(t, { pointerId: id, clientX: x, clientY: y, target: svgOf() });
const pxOf = (v, x, y) => [(v.tx + x * v.k) * 360 / v.w, (v.ty + y * v.k) * 520 / v.h];
const taken = () => st().items.filter(t => t.gone).length;
{ H.play(3); const v = st().view, i = st().items.findIndex((t, i) => can(i) && pxOf(v, t.x, t.y)[1] > v.VY + 10), [cx, cy] = pxOf(v, st().items[i].x, st().items[i].y);
  ev('pointerdown', 1, cx, cy); ev('pointermove', 1, cx + 40, cy); ev('pointerup', 1, cx + 40, cy); chk(!st().items[i].gone, 'arrastrar no coge');
  ev('pointerdown', 1, cx, cy); ev('pointerup', 1, cx + 4, cy + 3); chk(st().items[i].gone, 'tocar quieto sí coge') }
// tocar las cajas o la bandeja no coge nada
{ H.play(4); ev('pointerdown', 1, 60, 40); ev('pointerup', 1, 60, 40); ev('pointerdown', 1, 180, 100); ev('pointerup', 1, 180, 100); chk(!taken() && !H.ended(), 'tocar el panel de arriba no coge nada') }
// montón grande: empieza a tamaño de dedo; mover, pellizcar, límites, tocar con zoom y el botón ⤢
{ H.play(271); let v = st().view; const k0 = v.k;
  chk(v.RW * v.k > v.w, `montón más ancho que la pantalla: ${v.RW}×${v.H.toFixed(1)}, k ${v.k.toFixed(1)}`);
  ev('pointerdown', 1, 180, 400); ev('pointermove', 1, 120, 380); ev('pointermove', 1, 100, 370); ev('pointerup', 1, 100, 370);
  let w = st().view; chk(w.tx < v.tx && !taken(), 'arrastrar mueve el montón y no coge nada');
  ev('pointerdown', 1, 180, 400); ev('pointermove', 1, 5180, 5300); ev('pointerup', 1, 5180, 5300); w = st().view;
  chk(w.tx === 0 && Math.abs(w.ty0 - (w.H * w.k <= w.VH ? w.VY + (w.VH - w.H * w.k) / 2 : w.VY)) < 1e-9, 'no se sale por arriba a la izquierda');
  ev('pointerdown', 1, 180, 400); ev('pointermove', 1, -5000, -5000); ev('pointerup', 1, -5000, -5000); w = st().view;
  chk(Math.abs(w.tx - (w.w - w.RW * w.k)) < 1e-9, 'no se sale por la derecha');
  ev('pointerdown', 1, 150, 400); ev('pointerdown', 2, 210, 400); ev('pointermove', 2, 270, 400); ev('pointerup', 2, 270, 400); ev('pointerup', 1, 150, 400);
  w = st().view; chk(w.k > k0 * 1.5 && !taken(), `pellizcar acerca y no coge nada: k ${w.k.toFixed(1)}`);
  ev('pointerdown', 1, 150, 400); ev('pointerdown', 2, 210, 400); ev('pointermove', 2, 3000, 400); ev('pointerup', 2, 3000, 400); ev('pointerup', 1, 150, 400);
  chk(st().view.k === st().view.kmax && !taken(), 'no se acerca más del máximo');
  // con zoom, se arrastra hasta el objeto libre más cercano al centro del montón y se toca
  w = st().view; { const s = st(), mx = s.room.RW / 2, my = (s.top + s.room.RH) / 2, j = s.items.map((t, i) => i).filter(i => can(i) && s.items[i].belt < 0).sort((a, b) => Math.hypot(s.items[a].x - mx, s.items[a].y - my) - Math.hypot(s.items[b].x - mx, s.items[b].y - my))[0], [x, y] = pxOf(w, s.items[j].x, s.items[j].y);
    ev('pointerdown', 1, 180, 400); ev('pointermove', 1, 180 + (180 - x), 400 + (360 - y)); ev('pointerup', 1, 180 + (180 - x), 400 + (360 - y)); w = st().view }
  const i = st().items.findIndex((t, i) => { if (!can(i) || t.belt >= 0) return false; const [x, y] = [w.tx + t.x * w.k, w.ty + t.y * w.k]; return x > 30 && x < w.w - 60 && y > w.VY + 60 && y < w.h - 10 });
  chk(i >= 0, 'hay un objeto libre a la vista con zoom');
  if (i >= 0) { const [cx, cy] = pxOf(w, st().items[i].x, st().items[i].y); ev('pointerdown', 3, cx, cy); ev('pointerup', 3, cx, cy); chk(st().items[i].gone && taken() === 1, 'con zoom se coge justo el objeto tocado') }
  const f = [(w.w - 26) * 360 / w.w, (w.VY + 24) * 520 / w.h]; ev('pointerdown', 1, ...f); ev('pointerup', 1, ...f);
  w = st().view; chk(w.k === w.kf && w.RW * w.k <= w.w + 1e-9 && w.H * w.k <= w.VH + 1e-9, 'el botón ⤢ enseña todo el montón');
  chk(taken() === 1, 'el botón ⤢ no coge nada') }
// cinta: lo que aún no ha llegado no se coge; al coger uno de la cinta, avanza el siguiente
{ H.play(151); const s = st(), belt = s.items.map((_, i) => i).filter(i => s.items[i].belt >= 0), far = belt.find(i => s.items[i].belt === s.bw);
  tap(far); chk(!s.items[far].gone, 'de la cinta no se coge lo que no ha llegado');
  const v = st().view; chk(!v.items[far], 'lo que no ha llegado no se ve');
  const front = belt.find(i => s.items[i].belt === 0); tap(front); chk(s.items[front].gone && can(far) && st().view.items[far], 'al coger uno de la cinta, llega el siguiente') }
// candado: la caja cerrada no recibe nada (lo suyo va a la bandeja)
{ let ok = false; for (let l = 91; l < 120 && !ok; l++) { H.play(l); const s = st(), b = s.slots.findIndex(x => x && x.lock); if (b < 0) continue;
    const k = s.slots[b].k, i = s.items.findIndex((t, i) => k.includes(t.t) && can(i) && H.eval(`fits(GAME.dbg(), ${t.t})`) < 0);
    if (i < 0) continue; tap(i); ok = s.tray.includes(i) && s.slots[b].got === 0 }
  chk(ok, 'la caja con candado no recibe nada hasta abrirse') }
// hueco extra: un hueco más en la bandeja, gasta uno y deja dos estrellas como mucho
H.play(5); { const c = st().cap, e = +H.$('hints').textContent; H.click('bAction');
  chk(st().cap === c + 1 && +H.$('hints').textContent === e - 1, 'hueco extra: la bandeja crece y se gasta uno');
  playSolution(); chk(H.ended() && JSON.parse(H.store['ordena.p.Ana.stars'])[5] === 2, 'con hueco extra, dos estrellas') }
// perder con la bandeja llena: objetos libres que no pide ninguna caja
for (let l = 62; l < 90 && H.endTitle() !== '¡Bandeja llena!'; l++) { H.play(l); for (let k = 0; k < 120 && !H.ended(); k++) { const s = st(), free = s.items.map((_, i) => i).filter(can);
  tap(free.find(i => H.eval(`fits(GAME.dbg(), ${s.items[i].t})`) < 0) ?? free[0]) } }
chk(H.endTitle() === '¡Bandeja llena!', 'perder con la bandeja llena: ' + H.endTitle());
chk(st().tray.length === st().cap, 'la bandeja estaba llena');
chk(/caja/.test(H.$('endSub').textContent), 'el mensaje de derrota dice qué hacer: ' + H.$('endSub').textContent);
// perder por tiempo (mundo 9)
H.play(245); chk(st().seconds > 0, 'hay reloj'); H.tick(3000); chk(H.endTitle() === '¡Se acabó el tiempo!', 'perder por tiempo: ' + H.endTitle());
// reto diario y medallas
H.play(10, true); playSolution(); chk(H.ended() && JSON.parse(H.store['ordena.p.Ana.days']).length === 1, 'racha diaria');
chk(JSON.parse(H.store['ordena.p.Ana.medals']).includes('first'), 'medallas');
chk(Object.keys(H.store).some(k => /stats/.test(k)), 'estadísticas guardadas');
chk(Object.keys(H.store).every(k => (k.startsWith('ordena.') || k === 'juegos.current')), 'solo claves ordena.* o juegos.current');
console.log(`fallos: ${fails}`); process.exit(fails ? 1 : 0);
