// Armazón común de los juegos: jugadores, modos, historia por mundos, mapa, intro, extras (racha, medallas,
// aspectos, estadísticas), sonido y app instalable. Cada juego aporta GAME (game.js) y WORLD_DATA/sceneSVG/MASCOT (worlds.js).
// No se edita por juego: si hay un fallo aquí, se arregla en _base y se copia a todos.
const S = (() => {
const $ = id => document.getElementById(id);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a;
  t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
// días: claves AAAAMMDD; «ayer» se calcula con Date para que funcione en fin de mes y de año
const dayKey = d => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const keyDate = k => new Date(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100);
const dayBefore = d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
function streak(days, today = new Date()) {
  const set = new Set(days); let d = new Date(today.getFullYear(), today.getMonth(), today.getDate()), n = 0;
  if (!set.has(dayKey(d))) d = dayBefore(d);
  while (set.has(dayKey(d))) { n++; d = dayBefore(d) }
  return n;
}
function bestStreak(days) {
  const ks = [...new Set(days)].sort((a, b) => a - b); let best = 0, run = 0, prev = null;
  for (const k of ks) { run = prev && dayKey(dayBefore(keyDate(k))) === prev ? run + 1 : 1; best = Math.max(best, run); prev = k }
  return best;
}
const P = GAME.key + '.';
const raw = { get(k, d) { try { return JSON.parse(localStorage.getItem(P + k)) ?? d } catch { return d } },
              set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)) } catch {} },
              del(k) { try { localStorage.removeItem(P + k) } catch {} } };
let player = raw.get('current', null);
// Jugador por defecto: el último elegido en el menú o en cualquier juego (juegos.current). Si aquí no existe, se da de alta
// con el modo que ya usa en otros juegos, para no tener que elegirlo al entrar.
const shared = { get() { try { const v = JSON.parse(localStorage.getItem('juegos.current')); return typeof v === 'string' && v ? v : null } catch { return null } },
                 set(n) { try { localStorage.setItem('juegos.current', JSON.stringify(n)) } catch {} } };
{ const def = shared.get(), list = raw.get('profiles', []);
  if (def) {
    if (!list.includes(def)) {
      let mode = 'medio';
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.endsWith(`.p.${def}.mode`)) { try { mode = JSON.parse(localStorage.getItem(k)) || mode } catch {} break } }
      raw.set(`p.${def}.mode`, mode); raw.set('profiles', [...list, def]);
    }
    player = def; raw.set('current', def);
  } else if (player && list.includes(player)) shared.set(player);
}
const store = { get: (k, d) => raw.get(`p.${player}.${k}`, d), set: (k, v) => raw.set(`p.${player}.${k}`, v) };
// títulos de fin de nivel variados (fijos por nivel, para que no salga siempre el mismo)
const WIN_T = [[''], ['¡Superado!', '¡Conseguido!', '¡Hecho!', '¡Lo lograste!'], ['¡Muy bien!', '¡Qué bien!', '¡Bien hecho!', '¡Genial!'], ['¡Perfecto!', '¡Impecable!', '¡De diez!', '¡Bordado!', '¡Fantástico!']];
const pickV = (a, n) => a[(n * 7 + new Date().getDate()) % a.length];
const COLORS = ['#FF6B6B', '#FF9F43', '#F7B500', '#51CF66', '#22B8CF', '#4C8DFF', '#845EF7', '#F06595'];
const WORLD_LEN = GAME.worldLen || 30, LAST = WORLD_DATA.length - 1;
let level = 0, daily = false, done = true, secs = 0, timerId = 0, info = {}, hudState = {};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms) } catch {} };
const todayKey = () => dayKey(new Date());
const MODE_NAMES = { facil: 'Fácil', medio: 'Medio', dificil: 'Difícil' };
const modeKey = name => { const m = raw.get(`p.${name}.mode`, 'facil'); return MODE_NAMES[m] ? m : 'facil' };

// ---------- sonido: sintetizado con Web Audio, sin archivos ----------
const SND = raw.get('sound', { fx: true, music: true });
let ac = null;
function audio() { // solo funciona dentro de un toque real (iPhone exige un gesto para sonar)
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)() } catch { return null } }
  if (ac.state === 'suspended') ac.resume().then(() => inGame() && !musicT && startMusic()).catch(() => {});
  return ac;
}
document.addEventListener('pointerdown', audio, { capture: true });
function tone(f, dur, { type = 'sine', vol = .12, at = 0, slide = 0 } = {}) {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .03);
}
// efectos genéricos; cada juego los usa con S.sfx('nombre')
const SFX = {
  tap: () => tone(660, .06, { type: 'triangle', vol: .06 }),
  pick: () => tone(520, .09, { type: 'triangle', vol: .08, slide: 1.4 }),
  drop: () => tone(392, .12, { type: 'triangle', vol: .09, slide: .8 }),
  go: () => tone(480 + Math.random() * 240, .2, { type: 'triangle', slide: 1.9, vol: .1 }),
  pop: () => { tone(880, .08, { vol: .09 }); tone(1320, .1, { vol: .06, at: .05 }) },
  clear: () => [659, 784, 988].forEach((f, i) => tone(f, .16, { type: 'triangle', vol: .08, at: i * .06 })),
  spin: () => tone(760, .06, { type: 'square', vol: .03 }),
  crack: () => { tone(1900, .05, { type: 'square', vol: .04 }); tone(1300, .09, { type: 'square', vol: .035, at: .04 }) },
  bump: () => tone(150, .25, { type: 'sawtooth', vol: .08, slide: .6 }),
  soft: () => tone(320, .14, { vol: .05, slide: .8 }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .32, { type: 'triangle', vol: .1, at: i * .11 })),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, .38, { type: 'triangle', vol: .09, at: i * .17 })),
  medal: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, .4, { vol: .08, at: .6 + i * .09 })),
};
const sfx = k => SND.fx && SFX[k] && SFX[k]();
// música: arpegio pentatónico con tónica y tempo propios de cada mundo (planificador con margen)
const ROOTS = [262, 294, 220, 330, 247, 349, 277, 196, 311, 233, 262], DEG = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2], PAT = [0, 2, 4, 2, 1, 3, 5, 3, 0, 2, 4, 5, 4, 2, 1, 2];
let musicT = 0, nextAt = 0, stepN = 0, musicW = 0;
const inGame = () => !done && !$('intro').classList.contains('open');
function startMusic() {
  stopMusic(); if (!SND.music || !ac || ac.state !== 'running' || document.hidden) return;
  musicW = wIdx(daily ? LAST : worldOf(level)) % ROOTS.length; nextAt = ac.currentTime + .15; stepN = 0;
  musicT = setInterval(() => { const beat = 60 / (88 + (musicW % 4) * 8) / 2, root = ROOTS[musicW];
    while (nextAt < ac.currentTime + .4) { const i = stepN % 16, at = nextAt - ac.currentTime;
      tone(root * DEG[PAT[(i + musicW * 3) % 16]], beat * 1.8, { vol: .028, at });
      if (i % 8 === 0) tone(root / 2, beat * 7, { type: 'triangle', vol: .03, at });
      nextAt += beat; stepN++ } }, 120);
}
function stopMusic() { clearInterval(musicT); musicT = 0 }
document.addEventListener('visibilitychange', () => document.hidden ? stopMusic() : inGame() && startMusic());

// ---------- mundos ----------
const worldOf = l => Math.floor((l - 1) / WORLD_LEN);
const wIdx = w => Math.min(w, LAST), dataOf = w => WORLD_DATA[wIdx(w)];
function applyTheme(w) {
  const [a, b, c] = dataOf(w).theme, r = document.documentElement.style;
  r.setProperty('--t1', a); r.setProperty('--t2', b); r.setProperty('--t3', c);
  $('backdrop').innerHTML = sceneSVG(wIdx(w));
}
let storyThen = null;
function story(w, kind, then) {
  const D = dataOf(w); applyTheme(w); storyThen = then || null;
  $('stScene').innerHTML = sceneSVG(wIdx(w), MASCOT(kind === 'outro'));
  $('stTag').textContent = w < LAST ? `Mundo ${w + 1}${kind === 'mid' ? ' · a mitad de camino' : ''}` : 'Epílogo';
  $('stTitle').textContent = D.name; $('stText').textContent = D[kind];
  $('bStory').textContent = kind === 'intro' ? '¡Vamos!' : 'Continuar';
  $('mStory').classList.add('open');
}
$('bStory').onclick = () => { $('mStory').classList.remove('open'); const t = storyThen; storyThen = null; t && t() };
// al pasar de nivel, la ficha del jugador salta por el mapa hasta el siguiente
let travelling = false;
function travel(from, to) {
  showLevels(worldOf(from));
  const A = $('levelList').querySelector(`[data-l="${from}"] circle`), B = $('levelList').querySelector(`[data-l="${to}"] circle`);
  if (reduce || !A || !B) return start(to);
  travelling = true;
  const [x0, y0, x1, y1] = [A.getAttribute('cx'), A.getAttribute('cy'), B.getAttribute('cx'), B.getAttribute('cy')].map(Number);
  const NS = 'http://www.w3.org/2000/svg', m = document.createElementNS(NS, 'g'), t = document.createElementNS(NS, 'text');
  m.setAttribute('class', 'marker'); m.innerHTML = `<circle r="17" fill="${colorOf(player)}"/>`; t.textContent = [...player][0].toUpperCase(); m.appendChild(t);
  A.ownerSVGElement.appendChild(m); B.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const t0 = performance.now() + 250;
  const step = now => { const k = Math.max(0, Math.min(1, (now - t0) / 800)), e = k * k * (3 - 2 * k);
    m.setAttribute('transform', `translate(${x0 + (x1 - x0) * e} ${y0 + (y1 - y0) * e - Math.sin(Math.PI * k) * 34})`);
    if (k < 1) return requestAnimationFrame(step);
    buzz(12); setTimeout(() => { travelling = false; start(to) }, 380) };
  requestAnimationFrame(step);
}

// ---------- extras: racha, medallas, aspectos, estadísticas ----------
const ST0 = { wins: 0, losses: 0, time: 0 };
for (const s of GAME.stats || []) ST0[s.key] = 0;
let ST = { ...ST0 }, t0 = 0;
const loadStats = () => ST = { ...ST0, ...store.get('stats', {}) };
const saveStats = () => store.set('stats', ST);
const getDays = () => store.get('days', []);
const starTotal = () => Object.values(store.get('stars', {})).reduce((a, x) => a + x, 0);
// medallas comunes + las del juego
const MEDALS = [
  { id: 'first', name: 'Primeros pasos', desc: 'Supera tu primer nivel', ok: s => s.max > 1 },
  { id: 'w1', name: 'Primer mundo', desc: 'Termina el mundo 1', ok: s => s.max > WORLD_LEN },
  { id: 'w5', name: 'A mitad de viaje', desc: 'Termina el mundo 5', ok: s => s.max > 5 * WORLD_LEN },
  { id: 'w10', name: 'Fin de la historia', desc: 'Termina la historia', ok: s => s.max > LAST * WORLD_LEN },
  { id: 'inf', name: 'Sin final', desc: `Llega al nivel ${LAST * WORLD_LEN + 60}`, ok: s => s.max >= LAST * WORLD_LEN + 60 },
  { id: 's100', name: 'Puñado de estrellas', desc: 'Consigue 100 estrellas', ok: s => s.stars >= 100 },
  { id: 's500', name: 'Constelación', desc: 'Consigue 500 estrellas', ok: s => s.stars >= 500 },
  { id: 'perfect', name: 'Mundo perfecto', desc: `Tres estrellas en los ${WORLD_LEN} niveles de un mundo`, ok: s => s.perfect },
  { id: 'd3', name: 'Constante', desc: 'Racha de 3 días en el reto diario', ok: s => s.streak >= 3 },
  { id: 'd7', name: 'Semana redonda', desc: 'Racha de 7 días en el reto diario', ok: s => s.streak >= 7 },
  { id: 'd30', name: 'Mes entero', desc: 'Racha de 30 días en el reto diario', ok: s => s.streak >= 30 },
  ...(GAME.medals || []),
];
const SKINS = GAME.skins;
const unlocked = (sk, stars, medals) => !sk.need || (sk.need.stars ? stars >= sk.need.stars : medals.includes(sk.need.medal));
const needText = sk => !sk.need ? '' : sk.need.stars ? `${sk.need.stars} estrellas` : 'Medalla «' + MEDALS.find(m => m.id === sk.need.medal).name + '»';
function medalState() {
  const max = store.get('max', 1), st = store.get('stars', {});
  const perfect = Array.from({ length: Math.min(worldOf(max) + 1, LAST) }, (_, w) => w).some(w => Array.from({ length: WORLD_LEN }, (_, i) => st[w * WORLD_LEN + i + 1] === 3).every(Boolean));
  return { ...ST, max, stars: starTotal(), perfect, streak: bestStreak(getDays()) };
}
// guarda medallas y aspectos ganados (no se pierden al cambiar de modo) y devuelve lo nuevo
function award() {
  const have = store.get('medals', []), fresh = MEDALS.filter(m => m.ok(medalState()) && !have.includes(m.id)).map(m => m.id), medals = [...have, ...fresh];
  const skins = store.get('skins', []), newSkins = SKINS.filter(k => k.need && !skins.includes(k.id) && unlocked(k, starTotal(), medals));
  store.set('medals', medals); store.set('skins', [...skins, ...newSkins.map(k => k.id)]);
  return { medals: fresh.map(id => MEDALS.find(m => m.id === id).name), skins: newSkins.map(k => k.name) };
}
const skinOf = () => SKINS.find(k => k.id === store.get('skin', SKINS[0].id) && (!k.need || store.get('skins', []).includes(k.id))) || SKINS[0];
const paintSkin = () => { const k = skinOf(); $('board').dataset.skin = k.style || ''; GAME.skin && GAME.skin(k) };

// ---------- partida ----------
function stageSize() { const r = $('board').getBoundingClientRect(); return { w: r.width, h: r.height, aspect: r.width > 50 && r.height > 50 ? r.height / r.width : 1.4 } }
const CLOCK = '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>';
function start(l, isDaily = false) {
  stopTimer(); GAME.leave && GAME.leave();
  level = l; daily = isDaily; done = false; hudState = {};
  const w = daily ? LAST : worldOf(l), k = (l - 1) % WORLD_LEN, tip = dataOf(w).tip;
  $('lvl').textContent = daily ? 'Diario' : 'Nivel ' + l;
  closeModals(); $('intro').classList.remove('open'); applyTheme(w);
  const base = daily ? (store.get('daily', 0) === todayKey() ? 'Reto de hoy ya superado. ¡Puedes repetirlo!' : 'Reto diario: un tablero nuevo cada día.')
    : l === 1 ? GAME.firstTip : tip && k < 3 && w < LAST ? tip : k === WORLD_LEN - 1 ? '¡Nivel final del mundo! Un reto un poco más difícil.' : '';
  $('tip').textContent = base;
  const sz = stageSize();
  info = GAME.build({ level: daily ? GAME.dailyLevel : l, daily, mode: daily ? 'medio' : modeKey(player), seed: daily ? todayKey() : l * 7919,
    aspect: sz.aspect, width: sz.w, height: sz.h, el: $('board'), world: w }) || {};
  if (info.tip) $('tip').textContent = info.tip;
  secs = info.seconds || 0; if (secs) timerId = setInterval(tick, 1000);
  paintSkin(); renderHud();
  loadStats(); startMusic(); t0 = Date.now();
  if (!daily) { const seen = store.get('seen', []);
    if (!seen.includes(wIdx(w))) { store.set('seen', [...seen, wIdx(w)]); story(w, 'intro') }
    else if (k === 14 && w < LAST && !seen.includes('m' + w)) { store.set('seen', [...seen, 'm' + w]); story(w, 'mid') } }
}
// el reloj se para mientras hay una ventana abierta (historia, mapa…)
function tick() { if (done || document.querySelector('.modal.open') || $('intro').classList.contains('open')) return;
  secs--; renderHud(); if (secs <= 0) end(false, { why: 'time' }) }
function stopTimer() { clearInterval(timerId); timerId = 0 }
// el juego llama a S.hud({ lives, maxLives, lost, progress (0..1), count, meter (html), low, badge, actionOff })
function hud(o) { hudState = { ...hudState, ...o }; renderHud(o && o.lost) }
function renderHud(lost) {
  const h = hudState, L = $('lives');
  L.hidden = h.maxLives == null;
  if (h.maxLives != null) { L.setAttribute('aria-label', `${h.lives} ${h.lives === 1 ? 'vida' : 'vidas'}`);
    L.innerHTML = Array.from({ length: h.maxLives }, (_, i) => `<svg class="${i < h.lives ? '' : 'off'}${lost && i === h.lives ? ' lost' : ''}"><use href="#heart"/></svg>`).join('') }
  $('prog').style.width = (100 * (h.progress || 0)) + '%'; $('count').textContent = h.count ?? '';
  $('hints').textContent = h.badge ?? ''; $('hints').hidden = h.badge == null; $('bAction').disabled = !!h.actionOff;
  const m = $('meter'), clock = secs ? `<span aria-label="Segundos">${CLOCK}${secs}</span>` : '';
  m.hidden = !clock && !h.meter; m.innerHTML = clock + (h.meter || ''); m.classList.toggle('low', !!(h.low || (secs && secs <= 10)));
}
function shake() { const b = $('board'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake') }
function confetti() {
  if (reduce) return;
  for (let i = 0; i < 70; i++) { const d = document.createElement('i'); d.className = 'confetti';
    d.style.cssText = `left:${Math.random() * 100}vw;background:${COLORS[i % COLORS.length]};--dx:${(Math.random() - .5) * 160}px;--r:${Math.random() * 900 - 450}deg;animation-duration:${1.6 + Math.random() * 1.4}s;animation-delay:${Math.random() * .4}s`;
    document.body.appendChild(d); setTimeout(() => d.remove(), 3600) }
}
const worldEnd = l => l % WORLD_LEN === 0 && worldOf(l) < LAST;
// fin de nivel: o = { stars (1-3 al ganar), why ('time'|'lives'|… al perder), title, sub }
function end(win, o = {}) {
  if (done) return; done = true; stopTimer(); stopMusic();
  ST.time += Math.min(3600, Math.round((Date.now() - t0) / 1000)); win ? ST.wins++ : ST.losses++; saveStats();
  const stars = win ? Math.max(1, Math.min(3, o.stars ?? 3)) : 0;
  if (win && !daily) { const best = store.get('stars', {}); best[level] = Math.max(best[level] || 0, stars); store.set('stars', best);
    store.set('max', Math.max(store.get('max', 1), level + 1)) }
  if (win && daily) { store.set('daily', todayKey()); store.set('days', [...new Set([...getDays(), todayKey()])]) }
  const got = award(), news = [...got.medals.map(n => 'Medalla: ' + n), ...got.skins.map(n => 'Aspecto ' + n + ' desbloqueado')];
  $('endMedal').textContent = news.join(' · ');
  const wEnd = win && !daily && worldEnd(level);
  $('endTag').textContent = daily ? 'Reto diario' : 'Nivel ' + level;
  $('endTitle').textContent = o.title || (wEnd ? '¡Mundo superado!' : win ? pickV(WIN_T[stars], level)
    : o.why === 'time' ? '¡Se acabó el tiempo!' : o.why === 'lives' ? pickV(['¡Ups! Sin vidas', '¡Vaya! Sin vidas', 'Sin vidas esta vez'], level) : pickV(['¡Casi!', '¡Por poco!', '¡Uy, casi!', 'Esta vez no ha salido'], level));
  $('endSub').textContent = wEnd ? 'Pulsa «Siguiente» para ver qué pasa ahora…' : o.sub || (win ? '' : o.why === 'time' ? 'Hay que ir un poco más rápido. Pulsa «Repetir»: el nivel es el mismo y ya lo conoces.' : 'Pulsa «Repetir»: el nivel es el mismo, así que ya sabes por dónde empezar.');
  $('endStars').innerHTML = [0, 1, 2].map(i => `<svg><use href="#${i < stars ? 'star' : 'star0'}"/></svg>`).join('');
  $('bNext').style.display = win && !daily ? '' : 'none';
  $('bRetry').className = win ? '' : 'primary'; $('bRetry').textContent = win ? 'Repetir' : 'Reintentar';
  setTimeout(() => { $('mEnd').classList.add('open'); if (win) confetti() }, win ? 250 : 400);
  buzz(win ? [20, 60, 20] : 200); sfx(win ? 'win' : 'lose'); if (news.length) sfx('medal');
}
function closeModals() { document.querySelectorAll('.modal').forEach(m => m.classList.remove('open')) }
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// camino suave entre puntos (Catmull-Rom a curvas de Bézier)
const smooth = P => P.map((p, i) => { if (!i) return `M${p}`; const a = P[i - 2] || P[i - 1], b = P[i - 1], d = P[i + 1] || p;
  return `C${b[0] + (p[0] - a[0]) / 6},${b[1] + (p[1] - a[1]) / 6} ${p[0] - (d[0] - b[0]) / 6},${p[1] - (d[1] - b[1]) / 6} ${p}` }).join(' ');
const miniStar = (x, y, on) => `<path class="${on ? 'sty' : 'stw'}" transform="translate(${x} ${y})" d="M0 -6 L1.8 -1.9 L6 -1.6 L2.8 1.2 L3.7 5.4 L0 3.2 L-3.7 5.4 L-2.8 1.2 L-6 -1.6 L-1.8 -1.9z"/>`;
// el mapa enseña un mundo cada vez; las flechas de arriba pasan de uno a otro
let mapPage = 0;
function showLevels(page) {
  const max = store.get('max', 1), best = store.get('stars', {}), top = worldOf(max);
  const w = mapPage = Math.max(0, Math.min(page ?? worldOf(level && !daily ? level : max), top + 1));
  const D = dataOf(w), from = w * WORLD_LEN + 1, to = from + WORLD_LEN - 1, locked = from > max, R = rng(w * 977 + 5), [t1, t2, t3] = D.theme;
  $('mapTitle').textContent = w < LAST ? `Mundo ${w + 1} de ${LAST}` : `Sin final · tramo ${w - LAST + 1}`;
  $('mPrev').disabled = w === 0; $('mNext').disabled = w >= top + 1;
  let html = `<section class="region${locked ? ' locked' : ''}" style="--t1:${t1};--t2:${t2};--t3:${t3}"><div class="regbg">${sceneSVG(wIdx(w))}</div>` +
    `<div class="banner" style="--c:${D.c}"><b>${esc(D.name)}</b><span>${locked ? 'Se abre al terminar el mundo anterior' : `Niveles ${from}–${to}${D.news ? ' · Novedad: ' + D.news : ''}`}</span></div>`;
  const pts = []; for (let i = 0; i < WORLD_LEN; i++) pts.push([150 + Math.sin(i * 1.15 + w) * 82, 56 + i * 80]);
  const H = pts[pts.length - 1][1] + 70, [lx, ly] = pts[pts.length - 1];
  const mark = D.landmark && D.landmark[1] ? [lx > 150 ? 62 : 238, ly - 6] : null;
  let deco = '';
  for (let y = 20; y < H - 10; y += 34) for (const side of [0, 1]) {
    const x = side ? 246 + R() * 40 : 14 + R() * 40, yy = y + R() * 20;
    if (pts.some(([px, py]) => Math.hypot(px - x, py - yy) < 46) || (mark && Math.hypot(mark[0] - x, mark[1] - yy) < 52) || R() < .25) continue;
    deco += `<g transform="translate(${x.toFixed(1)} ${yy.toFixed(1)}) scale(${(.85 + R() * .45).toFixed(2)})">${D.decos[Math.floor(R() * D.decos.length)]}</g>`;
  }
  for (let k = 0; k < 40; k++) deco += `<circle cx="${(R() * 300).toFixed(1)}" cy="${(R() * H).toFixed(1)}" r="${(1 + R() * 2).toFixed(1)}" fill="${w >= LAST ? '#fff' : 'var(--t1)'}" opacity=".35"/>`;
  const road = smooth([[pts[0][0], 0], ...pts, [pts[pts.length - 1][0], H]]);
  html += `<svg viewBox="0 0 300 ${H}" style="--c:${D.c}">${deco}<path class="road-edge" d="${road}"/><path class="road" d="${road}"/><path class="road-dash" d="${road}"/>` +
    (mark ? `<g transform="translate(${mark[0]} ${mark[1]}) scale(1.9)">${D.landmark[1]}</g><text class="landlabel" x="${mark[0]}" y="${mark[1] + 50}">${esc(D.landmark[0])}</text>` : '') +
    (w === top ? `<g class="mapgust" transform="translate(${mark ? mark[0] : 240} ${mark ? mark[1] - 78 : 40}) scale(.75)">${MASCOT()}</g>` : '') +
    pts.map(([x, y], i) => { const l = from + i, st = best[l] || 0, cls = l > max ? 'lock' : st ? 'done' : 'open';
      return `<g class="node ${cls}${l === max ? ' here' : ''}${(l - 1) % WORLD_LEN === WORLD_LEN - 1 ? ' boss' : ''}" data-l="${l}" role="button" aria-label="Nivel ${l}${st ? ', ' + st + ' estrellas' : ''}${l > max ? ', bloqueado' : ''}">` +
        `<ellipse class="nsh" cx="${x}" cy="${y + 6}" rx="27" ry="25"/><circle cx="${x}" cy="${y}" r="27"/>` +
        (l > max ? `<g class="padlock" transform="translate(${x} ${y})"><rect x="-8" y="-3" width="16" height="13" rx="3"/><path d="M-5 -3 v-4 a5 5 0 0 1 10 0 v4" fill="none" stroke-width="3" style="stroke:color-mix(in srgb, var(--t1) 40%, #555)"/></g>`
          : `<text x="${x}" y="${y + 1}">${l}</text>`) +
        (l < max || st ? [-15, 0, 15].map((dx, k) => miniStar(x + dx, y + 36 + (k === 1 ? 3 : 0), k < st)).join('') : '') +
        (l === max ? `<g class="pin" style="transform-box:fill-box"><g transform="translate(${x} ${y - 52})"><path d="M0 17 l-8 -10 a13 13 0 1 1 16 0z" fill="${colorOf(player)}" stroke="#fff" stroke-width="3"/><text y="-2">${esc([...player][0].toUpperCase())}</text></g></g>` : '') + '</g>' }).join('') + '</svg></section>';
  $('levelList').innerHTML = html;
  $('mLevels').classList.add('open');
  const here = $('levelList').querySelector('.here'); if (here) here.scrollIntoView({ block: 'center' }); else $('levelList').scrollTop = 0;
}
$('mPrev').onclick = () => showLevels(mapPage - 1);
$('mNext').onclick = () => showLevels(mapPage + 1);
$('levelList').addEventListener('click', e => { const g = e.target.closest('[data-l]'); if (g && !travelling && +g.dataset.l <= store.get('max', 1)) start(+g.dataset.l) });
$('bAction').onclick = () => !done && GAME.action && GAME.action();
$('bRestart').onclick = () => start(level, daily);
$('bLevels').onclick = () => showLevels();
$('bClose').onclick = closeModals;
$('bDaily').onclick = () => start(level, true);
$('bRetry').onclick = () => start(level, daily);
$('bNext').onclick = () => { const l = level;
  if (worldEnd(l)) { closeModals(); story(worldOf(l), 'outro', () => start(l + 1)) } else travel(l, l + 1) };
const colorOf = name => COLORS[[...name].reduce((h, ch) => h * 31 + ch.codePointAt(0) >>> 0, 7) % COLORS.length];
function avatar(el, name) { el.textContent = [...name][0].toUpperCase(); el.style.setProperty('--c', colorOf(name)) }
function showPlayers() {
  const list = raw.get('profiles', []);
  $('playerList').replaceChildren(...list.map(name => {
    const b = document.createElement('button'), av = document.createElement('span'), t = document.createElement('span'), sm = document.createElement('small');
    const stars = Object.values(raw.get(`p.${name}.stars`, {})).reduce((a, x) => a + x, 0);
    av.className = 'av'; avatar(av, name); t.textContent = name; sm.textContent = `${MODE_NAMES[modeKey(name)]} · Nivel ${raw.get(`p.${name}.max`, 1)} · ${stars} ★`;
    t.appendChild(sm); b.append(av, t); if (name === player) b.className = 'cur';
    b.onclick = () => choose(name); return b }));
  $('pErr').textContent = ''; $('bPClose').style.display = player ? '' : 'none';
  resetModeBox();
  $('mPlayers').classList.add('open');
}
function choose(name, play) {
  player = name; raw.set('current', name); shared.set(name);
  $('whoName').textContent = name; avatar($('whoAv'), name);
  $('iWhoName').textContent = name; avatar($('iWhoAv'), name);
  if (play || !$('intro').classList.contains('open')) start(store.get('max', 1)); else { closeModals(); showIntro() }
}
function showIntro() {
  stopTimer(); stopMusic(); done = true; GAME.leave && GAME.leave();
  const l = player ? store.get('max', 1) : 1, w = worldOf(l);
  applyTheme(w);
  $('introLand').innerHTML = sceneSVG(wIdx(w));
  $('introSky').innerHTML = (reduce ? '' : Array.from({ length: 4 }, (_, i) => { const c = COLORS[(i * 3) % COLORS.length];
    return `<div class="fly" style="top:${[9, 17, 60, 67][i]}%;animation-duration:${5 + (i * 1.7) % 4}s;animation-delay:-${i * 1.3}s;opacity:.85">${GAME.introSprite(c, i)}</div>` }).join('')) +
    `<svg style="position:absolute;left:0;top:${innerHeight > 600 ? 62 : 70}%;width:100%;height:70px;overflow:visible" viewBox="0 0 100 70" preserveAspectRatio="xMinYMid meet"><g transform="translate(0 35)">${MASCOT()}</g></svg>`;
  $('iPlaySub').textContent = player ? `${MODE_NAMES[modeKey(player)]} · Nivel ${l} · ${dataOf(w).name}` : 'Crea tu jugador para empezar';
  if (!player) { $('iWhoName').textContent = '¿Quién juega?'; $('iWhoAv').textContent = '?' }
  closeModals(); $('intro').classList.add('open');
}
$('iPlay').onclick = () => player ? start(store.get('max', 1)) : showPlayers();
$('iMap').onclick = () => player ? showLevels() : showPlayers();
$('iDaily').onclick = () => player ? start(store.get('max', 1), true) : showPlayers();
$('iWho').onclick = showPlayers;
$('home').onclick = showIntro;
$('home').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showIntro() } };
// vitrina: estadísticas, reto diario, medallas, aspectos y sonido
const MEDAL = on => `<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M11 0h7l4 15h-7zM29 0h-7l-4 15h7z" fill="${on ? '#F06595' : 'var(--btn-edge)'}"/><circle cx="20" cy="31" r="15" fill="${on ? 'var(--gold)' : 'var(--btn-edge)'}"/><path d="M20 22l2.6 5.4 5.9.7-4.4 4 1.2 5.8L20 35l-5.3 2.9 1.2-5.8-4.4-4 5.9-.7z" fill="${on ? '#fff' : 'var(--tray)'}"/></svg>`;
function showExtras() {
  loadStats(); award();
  const days = getDays(), n = streak(days), best = bestStreak(days), got = store.get('medals', []), mine = store.get('skins', []), cur = skinOf().id, today = new Date();
  const cal = Array.from({ length: 14 }, (_, i) => { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 13 + i), on = days.includes(dayKey(d));
    return `<span class="${on ? 'on' : ''}${i === 13 ? ' today' : ''}" aria-label="${d.getDate()}${on ? ', superado' : ''}">${d.getDate()}</span>` }).join('');
  const stars = store.get('stars', {}), max = store.get('max', 1), h = Math.floor(ST.time / 3600), mins = Math.round(ST.time % 3600 / 60), top = WORLD_LEN * 3;
  const perW = Array.from({ length: LAST }, (_, w) => Array.from({ length: WORLD_LEN }, (_, i) => stars[w * WORLD_LEN + i + 1] || 0).reduce((a, x) => a + x, 0));
  const tile = (v, l) => `<div class="tile"><b>${v}</b><small>${l}</small></div>`;
  // una sola serie (estrellas por mundo): un tono, sin leyenda; el valor exacto al tocar cada barra
  const bw = 288 / LAST;
  const bars = perW.map((v, w) => { const x = 10 + w * bw + bw * .15, bwid = bw * .7, bh = v / top * 96, y = 104 - bh, r = Math.min(4, bh);
    return `<g class="bar${w > worldOf(max) ? ' off' : ''}"><title>Mundo ${w + 1}: ${v} de ${top} estrellas</title><rect class="hitbar" x="${x - 3}" y="0" width="${bwid + 6}" height="122"/>` +
      (v ? `<path d="M${x} 104 V${y + r} a${r} ${r} 0 0 1 ${r} -${r} h${bwid - 2 * r} a${r} ${r} 0 0 1 ${r} ${r} V104 z"/>` : '') +
      `<text x="${x + bwid / 2}" y="118">${w + 1}</text></g>` }).join('');
  $('extrasBody').innerHTML =
    `<section><h3>Estadísticas</h3><div class="tiles">${tile(max - 1, 'niveles superados') + tile(starTotal(), 'estrellas') +
      (GAME.stats || []).map(s => tile((ST[s.key] || 0).toLocaleString('es'), s.label)).join('') +
      tile(ST.wins + ' / ' + ST.losses, 'partidas ganadas / perdidas') + tile(h ? `${h} h ${mins} min` : `${mins} min`, 'tiempo jugado')}</div>
      <figure class="chart"><figcaption>Estrellas por mundo <small>máximo ${top}</small></figcaption><svg viewBox="0 0 300 122" role="img" aria-label="${perW.map((v, w) => `Mundo ${w + 1}: ${v}`).join(', ')}"><path class="grid" d="M8 8 H296"/><text class="axis" x="296" y="5">${top}</text><path class="base" d="M8 104 H296"/>${bars}</svg></figure></section>` +
    `<section><h3>Reto diario</h3><p class="streak"><b>${n}</b> ${n === 1 ? 'día' : 'días'} de racha<small>Mejor racha: ${best}</small></p><div class="cal">${cal}</div>
      <button class="primary" id="xDaily">${days.includes(todayKey()) ? 'Repetir el reto de hoy' : 'Jugar el reto de hoy'}</button></section>` +
    `<section><h3>Medallas <small>${got.length} de ${MEDALS.length}</small></h3><div class="medals">${MEDALS.map(m => `<div class="medal${got.includes(m.id) ? '' : ' off'}">${MEDAL(got.includes(m.id))}<b>${m.name}</b><small>${m.desc}</small></div>`).join('')}</div></section>` +
    `<section><h3>Aspecto</h3><div class="skins">${SKINS.map(k => { const ok = !k.need || mine.includes(k.id);
      return `<button class="skin${k.id === cur ? ' cur' : ''}" data-skin="${k.id}" ${ok ? '' : 'disabled'} aria-pressed="${k.id === cur}"><span class="sw" aria-hidden="true">${k.colors.slice(0, 5).map(c => `<i style="background:${c}"></i>`).join('')}</span>${k.name}<small>${ok ? (k.id === cur ? 'En uso' : 'Usar') : needText(k)}</small></button>` }).join('')}</div></section>` +
    `<section><h3>Sonido</h3><div class="toggles"><label><input type="checkbox" id="xFx" ${SND.fx ? 'checked' : ''}>Efectos</label><label><input type="checkbox" id="xMusic" ${SND.music ? 'checked' : ''}>Música</label></div></section>`;
  $('xDaily').onclick = () => start(store.get('max', 1), true);
  $('extrasBody').querySelectorAll('[data-skin]').forEach(b => b.onclick = () => { store.set('skin', b.dataset.skin); showExtras() });
  $('xFx').onchange = e => { SND.fx = e.target.checked; raw.set('sound', SND); sfx('pop') };
  $('xMusic').onchange = e => { SND.music = e.target.checked; raw.set('sound', SND) };
  $('mExtras').classList.add('open');
}
$('iExtras').onclick = () => player ? showExtras() : showPlayers();
$('bXClose').onclick = closeModals;
$('fNew').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('newName').value.trim().replace(/\s+/g, ' '), list = raw.get('profiles', []);
  if (!name) return $('pErr').textContent = 'Escribe un nombre.';
  if (list.some(n => n.toLowerCase() === name.toLowerCase())) return $('pErr').textContent = 'Ese nombre ya existe.';
  raw.set(`p.${name}.mode`, new FormData($('fNew')).get('mode') || 'facil');
  raw.set('profiles', [...list, name]); $('newName').value = ''; choose(name, true);
});
function resetModeBox() {
  $('modeBox').hidden = !player; if (!player) return;
  $('modeLegend').textContent = `Modo de ${player}`;
  const cur = modeKey(player);
  document.querySelectorAll('input[name="cmode"]').forEach(r => r.checked = r.value === cur);
  $('modeWarn').textContent = ''; $('modeConfirm').hidden = true;
}
document.querySelectorAll('input[name="cmode"]').forEach(r => r.addEventListener('change', () => {
  if (r.value === modeKey(player)) return resetModeBox();
  $('modeWarn').textContent = `Pasar a ${MODE_NAMES[r.value]} reinicia la historia de ${player} desde el nivel 1 y borra sus estrellas. ¿Seguro?`;
  $('modeConfirm').hidden = false;
}));
$('bModeNo').onclick = resetModeBox;
$('bModeYes').onclick = () => {
  const m = document.querySelector('input[name="cmode"]:checked').value;
  raw.set(`p.${player}.mode`, m); raw.set(`p.${player}.max`, 1); raw.del(`p.${player}.stars`); raw.del(`p.${player}.seen`);
  choose(player, true);
};
$('bWho').onclick = showPlayers;
$('bPClose').onclick = closeModals;
// textos del juego en la página
document.title = GAME.title;
$('home').textContent = GAME.title; $('logo').innerHTML = GAME.logo; $('tagline').textContent = GAME.tagline;
$('actLabel').textContent = GAME.actionLabel || 'Pista';
if (GAME.actionIcon) $('bAction').querySelector('svg').innerHTML = GAME.actionIcon;
document.querySelectorAll('.seg label').forEach(l => { const v = l.querySelector('input').value; l.querySelector('small').textContent = GAME.modeInfo[v] });
if (player && raw.get('profiles', []).includes(player)) { $('whoName').textContent = player; avatar($('whoAv'), player); $('iWhoName').textContent = player; avatar($('iWhoAv'), player) } else player = null;
showIntro();
if ('serviceWorker' in navigator && location.protocol === 'https:' && location.hostname.endsWith('github.io')) navigator.serviceWorker.register('sw.js').catch(() => {});

// lo que el juego puede usar
return { hud, end, sfx, buzz, shake, reduce, COLORS, rng,
  get done() { return done }, get level() { return level }, get daily() { return daily },
  stat(k, d = 1) { ST[k] = (ST[k] || 0) + d }, statMax(k, v) { ST[k] = Math.max(ST[k] || 0, v) }, saveStats,
  tip(t) { $('tip').textContent = t || '' }, skin: skinOf };
})();
