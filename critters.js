// Vida selvagem do jardim: borboletas, passarinhos, formigas, mosquitos, vaga-lumes, mariposas e sapos.
// Cada bicho aparece conforme a hora, o clima e a estação, se mexe sozinho e foge quando o pet chega
// perto demais. O jogo (main.js) decide como o pet reage a eles.
import * as N from './nav.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const B = () => N.SCENES.garden.bounds;
const LIMIT = { butterfly: 2, bird: 2, ants: 1, mosquito: 1, firefly: 6, moth: 1, frog: 1, libelula: 1 };
// Decorações da loja mudam a vida do jardim: comedouro atrai pássaros, canteiro atrai borboletas,
// laguinho traz sapos e libélulas, lanterna atrai mariposas (inclusive a rara mariposa-lua).
export const FEEDER = { x: 24, y: 372, h: 46 }, POND = { x: 292, y: 392 }, LAMP = { x: 302, y: 438, h: 58 };
const limit = (type, env) => LIMIT[type] + (type === 'bird' && env.feeder ? 1 : 0) + (type === 'butterfly' && env.flowers ? 1 : 0) + (type === 'moth' && env.lantern ? 1 : 0);
const BUTTERFLY = { '#f6d34a': 'amarela', '#ffffff': 'branca', '#7fb5f0': 'azul', '#f39a3c': 'laranja', '#e79ad2': 'rosa' };
const BIRDS = [['#8a6a4a', '#c8a27a', 'marrom'], ['#6f7b86', '#c9ced3', 'cinza'], ['#9a5b3c', '#e0b48c', 'ruivo'], ['#3f6fb8', '#a9c8ef', 'azul']];
// Álbum: emoji, nome e dica de onde encontrar.
export const ALBUM_INFO = {
  borboleta_amarela: ['Borboleta amarela', 'De dia, quando está quente'], borboleta_branca: ['Borboleta branca', 'De dia, quando está quente'],
  borboleta_azul: ['Borboleta azul', 'De dia, quando está quente'], borboleta_laranja: ['Borboleta laranja', 'De dia, quando está quente'],
  borboleta_rosa: ['Borboleta rosa', 'De dia, quando está quente'], passarinho_marrom: ['Pardal', 'De dia, sem chuva'],
  passarinho_cinza: ['Passarinho cinza', 'De dia, sem chuva'], passarinho_ruivo: ['Sabiá', 'De dia, sem chuva'],
  passarinho_azul: ['Sanhaço azul', 'Só vem quando há comedouro'], formigas: ['Formigas', 'De dia, no calor'],
  mosquito: ['Mosquito', 'Fim de tarde e noite quente'], vagalume: ['Vaga-lume', 'Noites quentes, fora do inverno'],
  mariposa: ['Mariposa', 'À noite'], mariposa_lua: ['Mariposa-lua', 'À noite, atraída pela lanterna'],
  sapo: ['Sapo', 'Na chuva ou perto do laguinho'], libelula: ['Libélula', 'De dia, perto do laguinho'],
  mosca: ['Mosquinha', 'Dentro de casa, em dias quentes'],
};
// Dentro de casa: uma mosquinha de dia e uma mariposa perto da janela à noite.
export const WINDOW = { x: 160, y: 302, z: 132 };
const HOUSE_LIMIT = { mosca: 1, moth: 1 }, HOUSE_GAP = { mosca: [35000, 80000], moth: [30000, 70000] };
export function entryOf(c) {
  if (c.type === 'butterfly') return 'borboleta_' + (BUTTERFLY[c.color] || 'amarela');
  if (c.type === 'bird') return 'passarinho_' + (c.variant || 'marrom');
  if (c.type === 'moth') return c.variant === 'lua' ? 'mariposa_lua' : 'mariposa';
  return { ants: 'formigas', mosquito: 'mosquito', firefly: 'vagalume', frog: 'sapo', libelula: 'libelula', mosca: 'mosca' }[c.type] || null;
}
// Exemplo de cada bicho para desenhar no álbum.
export function sample(entry) {
  const [type, v] = entry.split('_'), c = { type: 'bird', x: 0, y: 446, z: 0, phase: 1.2, dir: 1, state: 'ground', t0: 0 };
  if (type === 'borboleta') Object.assign(c, { type: 'butterfly', color: Object.keys(BUTTERFLY).find(k => BUTTERFLY[k] === v), state: 'fly', phase: Math.PI / 24 });
  else if (type === 'passarinho') { const b = BIRDS.find(b => b[2] === v); Object.assign(c, { color: [b[0], b[1]], variant: v }); }
  else if (type === 'mariposa') Object.assign(c, { type: 'moth', color: v === 'lua' ? '#bfe6a6' : '#e9dcc2', variant: v, state: 'fly', phase: Math.PI / 32 });
  else Object.assign(c, { type: { formigas: 'ants', mosquito: 'mosquito', vagalume: 'firefly', sapo: 'frog', libelula: 'libelula', mosca: 'mosca' }[type] });
  if (c.type === 'ants') Object.assign(c, { x: -14, x2: 30, y2: 446, n: 4, prog: 40 });
  return c;
}

export function createWorld() { return { list: [], next: {}, reactAt: 0 }; }

// Quais bichos combinam com o momento.
function wanted(env) {
  const warm = env.temp == null || env.temp >= 14, dry = !env.raining;
  return {
    butterfly: !env.night && dry && warm && env.season !== 'winter',
    bird: !env.night && dry,
    ants: !env.night && dry && warm,
    mosquito: (env.night || env.dusk) && dry && (env.temp == null || env.temp >= 17),
    firefly: env.night && dry && (env.temp == null || env.temp >= 16) && env.season !== 'winter',
    moth: env.night && dry,
    frog: env.raining || env.wet || (env.pond && env.season !== 'winter'),
    libelula: env.pond && !env.night && dry && warm,
  };
}
const GAP = { butterfly: [9000, 22000], bird: [14000, 35000], ants: [30000, 70000], mosquito: [25000, 60000], firefly: [1500, 4000], moth: [15000, 35000], frog: [8000, 20000], libelula: [12000, 30000] };

export function spawn(type, t, env = {}) {
  const b = B(), side = Math.random() < .5 ? -1 : 1, edgeX = side < 0 ? -16 : 336;
  const ground = N.randomFree('garden');
  const c = { type, t0: t, x: edgeX, y: ground.y, z: 50, vx: 0, vy: 0, state: 'in', dir: -side, phase: rnd(0, 6), spooked: 0, dead: false };
  if (type === 'butterfly') Object.assign(c, { color: pick(['#f6d34a', '#ffffff', '#7fb5f0', '#f39a3c', '#e79ad2']), z: rnd(25, 60), goal: { x: ground.x, y: ground.y, z: rnd(15, 55) }, life: rnd(40000, 80000), state: 'fly' });
  if (type === 'moth') Object.assign(c, env.lantern && Math.random() < .4 ? { color: '#bfe6a6', variant: 'lua' } : { color: '#e9dcc2' }, { z: rnd(30, 70), goal: { x: ground.x, y: ground.y, z: rnd(25, 65) }, life: rnd(30000, 60000), state: 'fly' });
  if (type === 'bird') { const b = env.feeder && Math.random() < .3 ? BIRDS[3] : pick(BIRDS.slice(0, 3)), perch = env.feeder && Math.random() < .5;
    Object.assign(c, { z: 130, land: perch ? { x: FEEDER.x + rnd(-6, 6), y: FEEDER.y, z: (FEEDER.y - 321) / N.depthAt('garden', FEEDER.y) } : ground, perched: perch, life: rnd(18000, 40000), color: [b[0], b[1]], variant: b[2] }); }
  if (type === 'libelula') { const g = N.randomFree('garden'); Object.assign(c, { z: 40, life: rnd(25000, 50000), state: 'fly', goal: { x: POND.x + rnd(-20, 10), y: POND.y, z: 18 }, hover: 0 }); }
  if (type === 'ants') { const y = rnd(b.y0 + (b.y1 - b.y0) * .45, b.y1 - 10), y2 = Math.min(b.y1 - 6, Math.max(b.y0 + 20, y + rnd(-30, 30))); Object.assign(c, { x: side < 0 ? -10 : 330, y, x2: side < 0 ? 330 : -10, y2, z: 0, n: Math.round(rnd(7, 12)), prog: 0, speed: .011, state: 'walk' }); }
  if (type === 'mosquito') Object.assign(c, { z: 45, life: rnd(9000, 14000), state: 'buzz' });
  if (type === 'firefly') { const g = N.randomFree('garden'); Object.assign(c, { x: g.x, y: g.y, z: rnd(10, 70), life: rnd(15000, 35000), state: 'float', goal: { x: g.x, y: g.y, z: rnd(10, 70) } }); }
  if (type === 'frog') { const g = N.randomFree('garden'); const e = env.pond && !env.raining ? N.nearestFree('garden', b.x1 - 4, POND.y) : N.nearestFree('garden', side < 0 ? b.x0 + 6 : b.x1 - 6, g.y); Object.assign(c, { x: e.x, y: e.y, z: 0, life: rnd(45000, 90000), state: 'sit', hopAt: t + rnd(1500, 4000), goal: g }); }
  c.fx = c.x; c.fy = c.y;
  return c;
}

// Anda o mundo um passo. pets = cérebros dos animais na cena (o seu e as visitas).
let W_waste = [];
function spawnIndoor(type, t) {
  const g = N.randomFree('house');
  const c = { type, t0: t, x: Math.random() < .5 ? WINDOW.x - 40 : WINDOW.x + 40, y: WINDOW.y, z: WINDOW.z, dir: 1, phase: rnd(0, 6), spooked: 0, dead: false, indoor: true, state: 'fly', life: rnd(40000, 90000), goal: { x: g.x, y: g.y, z: rnd(40, 150) } };
  if (type === 'moth') Object.assign(c, { color: '#e9dcc2', life: rnd(30000, 60000) });
  c.fx = c.x; c.fy = c.y; return c;
}
function stepIndoor(c, t, dt, pets, sound, still) {
  const age = t - c.t0; c.phase += dt / 1000;
  const flyTo = (g, sp) => { const dx = g.x - c.x, dy = g.y - c.y, dz = g.z - c.z, d = Math.hypot(dx, dy * 1.5, dz) || 1, k = Math.min(1, sp * dt / d); c.x += dx * k; c.y += dy * k; c.z += dz * k; if (Math.abs(dx) > .3) c.dir = Math.sign(dx); return d < 3; };
  if ((!still || (c.life && age > c.life)) && c.state !== 'out') { c.state = 'out'; c.goal = { ...WINDOW, x: WINDOW.x + rnd(-30, 30) }; }
  if (c.state === 'out') { c.z += Math.sin(c.phase * 20) * .3; if (flyTo(c.goal, .08)) c.dead = true; c.fx = c.x; c.fy = c.y; return; }
  const p = near(c, pets, 44);
  if ((p && fast(p)) || c.spooked > t) { c.state = 'fly'; c.restUntil = 0; const g = N.randomFree('house'); c.goal = { x: g.x, y: g.y, z: rnd(110, 170) }; c.spooked = 0; }
  if (c.state === 'rest') { if (t > c.restUntil) { c.state = 'fly'; c.goal = null; } }
  else {
    const sp = c.type === 'mosca' ? .09 : .04;
    if (c.type === 'mosca' && c.goal && c.goal.waste == null && W_waste.length) { const w = W_waste[Math.floor(Math.random() * W_waste.length)]; c.goal = { x: w.x + rnd(-10, 10), y: w.y + rnd(-4, 4), z: rnd(6, 26), waste: 1 }; }   // ronda a sujeira
    if (!c.goal || flyTo(c.goal, sp)) {
      if (c.goal && Math.random() < (c.type === 'moth' ? .5 : .3)) { c.state = 'rest'; c.restUntil = t + rnd(2000, 5000); }
      const win = Math.random() < (c.type === 'moth' ? .6 : .3), g = N.randomFree('house');
      c.goal = win ? { x: WINDOW.x + rnd(-50, 50), y: WINDOW.y, z: WINDOW.z + rnd(-50, 40) } : { x: g.x, y: g.y, z: rnd(30, 150) };
    }
    if (c.type === 'mosca') { c.x += Math.sin(c.phase * 23) * .6; c.z += Math.cos(c.phase * 19) * .5; if (Math.random() < dt / 3500) sound?.('buzz'); }
    else c.z += Math.sin(c.phase * 9) * .3;
  }
  c.fx = c.x; c.fy = c.y;
}
export function stepWorld(W, t, dt, env, pets, sound) {
  if (env.scene === 'house') {
    if (W.where !== 'house') { W.list.length = 0; W.next = {}; W.where = 'house'; }
    // Mosquinha só aparece quando tem cocô ou xixi dentro de casa; limpou, ela vai embora pela janela.
    const want = { mosca: !!env.waste?.length && !env.night, moth: env.night };
    W.waste = env.waste || [];
    for (const type of Object.keys(HOUSE_LIMIT)) {
      if (!want[type]) continue; if (W.next[type] == null) W.next[type] = t + rnd(4000, 15000);
      if (W.list.filter(c => c.type === type).length < HOUSE_LIMIT[type] && t > W.next[type]) { W.list.push(spawnIndoor(type, t)); W.next[type] = t + rnd(...HOUSE_GAP[type]); }
    }
    W_waste = W.waste; for (const c of W.list) stepIndoor(c, t, dt, pets, sound, want[c.type]);
    W.list = W.list.filter(c => !c.dead); return;
  }
  if (env.scene !== 'garden') { W.list.length = 0; return; }
  if (W.where !== 'garden') { W.list.length = 0; W.next = {}; W.where = 'garden'; }
  const want = wanted(env);
  for (const type of Object.keys(LIMIT)) {
    const n = W.list.filter(c => c.type === type).length;
    if (!want[type]) continue;
    if (W.next[type] == null) W.next[type] = t + rnd(1500, 6000);
    if (n < limit(type, env) && t > W.next[type]) { W.list.push(spawn(type, t, env)); const g = GAP[type], k = (type === 'bird' && env.feeder) || (type === 'butterfly' && env.flowers) ? .55 : 1; W.next[type] = t + rnd(g[0] * k, g[1] * k); }
  }
  for (const c of W.list) step(c, t, dt, env, pets, sound, want[c.type]);
  W.list = W.list.filter(c => !c.dead);
}

const near = (c, pets, r) => pets.find(p => p && !p.hidden && Math.hypot(p.fx - c.x, (p.fy - c.y) * 2) < r);
const fast = p => p && (p.beh === 'run' || p.beh === 'chase' || p.beh === 'stalk' && p.stage === 2 || Math.hypot(p.vx || 0, p.vy || 0) > .06);

function step(c, t, dt, env, pets, sound, stillWanted) {
  const age = t - c.t0, b = B();
  c.phase += dt / 1000;
  const leave = () => { if (c.state !== 'out') { c.state = 'out'; c.goal = { x: c.x < 160 ? -30 : 350, y: c.y, z: 140 }; } };
  if (!stillWanted && c.type !== 'ants') leave();
  if (c.life && age > c.life) leave();
  const flyTo = (g, sp) => { const dx = g.x - c.x, dy = g.y - c.y, dz = g.z - c.z, d = Math.hypot(dx, dy * 1.5, dz) || 1; const k = Math.min(1, sp * dt / d); c.x += dx * k; c.y += dy * k; c.z += dz * k; if (Math.abs(dx) > .3) c.dir = Math.sign(dx); return d < 3; };

  if (c.type === 'butterfly' || c.type === 'moth') {
    const p = near(c, pets, 46);
    if ((p && fast(p)) || c.spooked > t) { c.state = 'fly'; c.goal = { x: c.x + (c.x > (p?.fx ?? c.x) ? 70 : -70), y: c.y + rnd(-20, 20), z: rnd(60, 90) }; c.spooked = 0; }
    if (c.state === 'out') { if (flyTo(c.goal, .06) || c.x < -25 || c.x > 345) c.dead = true; }
    else if (c.state === 'rest') { c.z = Math.max(0, c.z - dt * .05); if (t > c.restUntil) { c.state = 'fly'; c.goal = null; } }
    else {
      if (!c.goal || flyTo(c.goal, .035)) {
        if (c.type === 'butterfly' && c.goal && Math.random() < .35 && age > 4000) { c.state = 'rest'; c.restUntil = t + rnd(2500, 5500); }
        const g = N.randomFree('garden', { x: c.x, y: c.y }, 70); c.goal = { x: g.x, y: g.y, z: rnd(c.type === 'moth' ? 25 : 12, c.type === 'moth' ? 75 : 60) };
      }
      c.z += Math.sin(c.phase * 9) * .25;            // bater de asas: sobe e desce
    }
  }
  if (c.type === 'bird') {
    if (c.state === 'in') { if (flyTo({ x: c.land.x, y: c.land.y, z: c.land.z || 0 }, .11)) { c.state = 'ground'; c.z = c.land.z || 0; c.hopAt = t + rnd(600, 1600); if (Math.random() < .6) sound?.('tweet'); } }
    else if (c.state === 'ground') {
      const p = near(c, pets, 78);
      if ((p && fast(p)) || near(c, pets, 46) || c.spooked > t) { c.state = 'out'; c.goal = { x: c.x + (Math.random() < .5 ? -1 : 1) * 200, y: c.y - 40, z: 160 }; sound?.('tweet'); }
      else if (c.perched) { c.z = c.land.z; if (t > c.hopAt) { c.dir = -c.dir; c.hopAt = t + rnd(1200, 3000); } }
      else if (t > c.hopAt) { const g = N.nearestFree('garden', c.x + rnd(-14, 14), c.y + rnd(-5, 5)); c.hop = { from: { x: c.x, y: c.y }, to: g, t0: t }; c.hopAt = t + rnd(900, 2400); if (g.x !== c.x) c.dir = Math.sign(g.x - c.x); }
      if (c.hop) { const u = Math.min(1, (t - c.hop.t0) / 260); c.x = c.hop.from.x + (c.hop.to.x - c.hop.from.x) * u; c.y = c.hop.from.y + (c.hop.to.y - c.hop.from.y) * u; c.z = Math.sin(Math.PI * u) * 4; if (u >= 1) c.hop = null; }
      c.peck = !c.hop && Math.sin(c.phase * (c.perched ? 9 : 6)) > .6;
    } else if (c.state === 'out') { if (flyTo(c.goal, .14) || c.z > 150) c.dead = true; }
  }
  if (c.type === 'libelula') {                   // voo em trancos: para no ar, dispara, para de novo
    const p = near(c, pets, 50);
    if (c.state === 'out') { if (flyTo(c.goal, .16) || c.x > 345 || c.x < -25) c.dead = true; }
    else {
      if ((p && fast(p)) || c.spooked > t) { c.hover = 0; c.goal = { x: c.x + (Math.random() < .5 ? -90 : 90), y: c.y + rnd(-30, 30), z: rnd(40, 80) }; c.spooked = 0; }
      if (t < c.hover) c.z += Math.sin(c.phase * 30) * .15;
      else if (flyTo(c.goal, .13)) { c.hover = t + rnd(700, 2200); const g = Math.random() < .45 ? { x: POND.x + rnd(-22, 14), y: POND.y + rnd(-6, 6) } : N.randomFree('garden', { x: c.x, y: c.y }, 90); c.goal = { x: g.x, y: g.y, z: rnd(14, 60) }; }
    }
  }
  if (c.type === 'ants') { c.prog += c.speed * dt; const len = Math.hypot(c.x2 - c.x, c.y2 - c.y); if (c.prog > len + c.n * 9) c.dead = true; }
  if (c.type === 'mosquito') {
    const p = pets[0];
    if (c.state === 'out' || !p) { if (flyTo(c.goal || { x: -30, y: c.y, z: 120 }, .09)) c.dead = true; }
    else {
      if (c.spooked > t) { c.state = 'out'; c.goal = { x: c.x + rnd(-120, 120), y: c.y, z: 140 }; }
      const d = N.depthAt('garden', p.fy), g = { x: p.fx + Math.cos(c.phase * 2.3) * 22 * d, y: p.fy + 1, z: 34 * d + Math.sin(c.phase * 3.7) * 10 };
      flyTo(g, .07); c.x += Math.sin(c.phase * 17) * .5; c.z += Math.cos(c.phase * 13) * .4;
      if (Math.random() < dt / 2500) sound?.('buzz');
    }
  }
  if (c.type === 'firefly') {
    if (c.state === 'out') { c.glow = Math.max(0, (c.glow ?? 1) - dt / 1500); if (c.glow <= 0) c.dead = true; }
    if (flyTo(c.goal, .012)) { const g = N.randomFree('garden', { x: c.x, y: c.y }, 40); c.goal = { x: g.x, y: g.y, z: rnd(10, 70) }; }
  }
  if (c.type === 'frog') {
    const p = near(c, pets, 50);
    if (c.state === 'out') { if (!c.hop) { const g = { x: c.x < 160 ? b.x0 - 30 : b.x1 + 30, y: c.y }; c.hop = { from: { x: c.x, y: c.y }, to: { x: c.x + Math.sign(g.x - c.x) * 30, y: c.y }, t0: t }; } }
    else if ((p || c.spooked > t) && !c.hop) { const away = p ? Math.sign(c.x - p.fx) || 1 : 1; const g = N.nearestFree('garden', c.x + away * 36, c.y + rnd(-8, 8)); c.hop = { from: { x: c.x, y: c.y }, to: g, t0: t }; c.dir = away; c.spooked = 0; }
    else if (t > c.hopAt && !c.hop) { const g = N.nearestFree('garden', c.x + rnd(-30, 30), c.y + rnd(-10, 10)); c.hop = { from: { x: c.x, y: c.y }, to: g, t0: t }; c.hopAt = t + rnd(2500, 6000); if (g.x !== c.x) c.dir = Math.sign(g.x - c.x); }
    if (!c.hop && Math.random() < dt / 7000) sound?.('croak');
    if (c.hop) { const u = Math.min(1, (t - c.hop.t0) / 380); c.x = c.hop.from.x + (c.hop.to.x - c.hop.from.x) * u; c.y = c.hop.from.y + (c.hop.to.y - c.hop.from.y) * u; c.z = Math.sin(Math.PI * u) * 14; if (u >= 1) { c.hop = null; if (c.state === 'out' && (c.x < b.x0 - 20 || c.x > b.x1 + 20)) c.dead = true; } }
  }
  c.fx = c.x; c.fy = c.y;      // para os comportamentos de perseguição do pet
}

// Bicho mais interessante perto do pet (para ele reagir).
export function interesting(W, m, range = 215) {
  let best = null, bd = range;
  for (const c of W.list) {
    if (c.dead || c.state === 'out' || c.type === 'firefly' && Math.random() < .6) continue;
    const pos = c.type === 'ants' ? antHead(c) : c;
    const d = Math.hypot(pos.x - m.fx, (pos.y - m.fy) * 1.6);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
export function antHead(c) { const len = Math.hypot(c.x2 - c.x, c.y2 - c.y) || 1, k = Math.min(1, Math.max(0, (c.prog - 18) / len)); return { x: c.x + (c.x2 - c.x) * k, y: c.y + (c.y2 - c.y) * k }; }

// ---------- desenho (pixel art) ----------
function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }
function shadow(c, x, y, z, w) { if (z < 2) return; c.fillStyle = `rgba(40,50,30,${Math.max(.05, .18 - z / 600)})`; c.beginPath(); c.ellipse(x, y, w, w * .35, 0, 0, 7); c.fill(); }

const SIZE = { butterfly: 2.8, moth: 2.5, bird: 2.4, ants: 1.7, mosquito: 2.2, firefly: 1.8, frog: 2.3, libelula: 2.3, mosca: 2 };
export function drawCritter(c, cr, t) {
  const d = N.depthAt(cr.indoor ? 'house' : 'garden', cr.y), k = d * SIZE[cr.type], x = cr.x, y = cr.y - cr.z * d;
  c.save();
  if (cr.type === 'ants') {               // a trilha é desenhada no chão, formiga por formiga
    const len = Math.hypot(cr.x2 - cr.x, cr.y2 - cr.y) || 1, ux = (cr.x2 - cr.x) / len, uy = (cr.y2 - cr.y) / len, f = ux >= 0 ? 1 : -1;
    for (let i = 0; i < cr.n; i++) {
      const s = cr.prog - i * 11; if (s < 0 || s > len) continue;
      const ax = cr.x + ux * s, ay = cr.y + uy * s + Math.sin(t / 140 + i) * .5, wig = Math.floor(t / 90 + i) % 2;
      c.save(); c.translate(Math.round(ax), Math.round(ay)); c.scale(f * k, k);
      px(c, -3, -2, 2, 2, '#2a1d16'); px(c, -1, -2, 1, 1, '#2a1d16'); px(c, 0, -3, 2, 2, '#3b2a1f');
      px(c, -3, 0, 1, 1, '#2a1d16'); px(c, -1 + wig, 0, 1, 1, '#2a1d16'); px(c, 1 - wig, 0, 1, 1, '#2a1d16'); px(c, 2, -4, 1, 1, '#2a1d16');
      if (i === 2 && cr.n > 6) px(c, -1, -6, 3, 3, '#f4ead2');        // uma delas carrega uma migalha
      c.restore();
    }
    c.restore(); return;
  }
  if (cr.type !== 'mosquito' && cr.type !== 'firefly' && cr.type !== 'mosca' && !cr.perched && !cr.indoor) shadow(c, x, cr.y, cr.z, 4 * k);
  c.translate(Math.round(x), Math.round(y)); c.scale((cr.dir || 1) * k, k);
  if (cr.type === 'butterfly' || cr.type === 'moth') {
    const flap = cr.state === 'rest' ? .2 : Math.abs(Math.sin(cr.phase * (cr.type === 'moth' ? 16 : 12))), w = Math.max(1, Math.round(4 * flap)), col = cr.color;
    px(c, -w, -4, w, 3, col); px(c, 1, -4, w, 3, col); px(c, -Math.max(1, w - 1), -1, Math.max(1, w - 1), 2, col); px(c, 1, -1, Math.max(1, w - 1), 2, col);
    if (cr.type === 'butterfly' && w > 2) { px(c, -w + 1, -3, 1, 1, 'rgba(70,45,30,.6)'); px(c, w - 1, -3, 1, 1, 'rgba(70,45,30,.6)'); }
    px(c, 0, -4, 1, 5, '#3a2c22'); px(c, -1, -6, 1, 2, '#3a2c22'); px(c, 1, -6, 1, 2, '#3a2c22');
  }
  if (cr.type === 'bird') {
    const [body, belly] = cr.color;
    if (cr.z > 6) { const f = Math.sin(cr.phase * 18) > 0; px(c, -3, -4, 7, 3, body); px(c, -1, -3, 4, 2, belly); px(c, 4, -5, 2, 2, body); px(c, 6, -4, 1, 1, '#e3a23b'); px(c, -6, -5, 3, 1, body); px(c, -1, f ? -8 : -2, 3, 4, body); px(c, 1, f ? -9 : -1, 2, 2, body); }
    else { px(c, -4, -5, 7, 4, body); px(c, -2, -3, 4, 2, belly); px(c, -6, -6, 3, 2, body); const hy = cr.peck ? -3 : -8; px(c, 2, hy, 3, 3, body); px(c, 5, hy + 1, 1, 1, '#e3a23b'); px(c, 3, hy + 1, 1, 1, '#1d1712'); px(c, -1, -1, 1, 2, '#c08a4a'); px(c, 1, -1, 1, 2, '#c08a4a'); }
  }
  if (cr.type === 'mosquito') {
    const wing = Math.floor(t / 25) % 2 ? '#e6eef3' : 'rgba(230,238,243,.45)';
    px(c, -2, 0, 4, 1, '#2b2622'); px(c, 2, -1, 1, 1, '#2b2622'); px(c, 3, 0, 1, 1, '#2b2622'); px(c, -1, -2, 1, 2, wing); px(c, 0, -2, 1, 2, wing); px(c, -1, 1, 1, 1, '#2b2622'); px(c, 1, 1, 1, 1, '#2b2622');
  }
  if (cr.type === 'firefly') { px(c, 0, 0, 2, 1, '#3d3a22'); }
  if (cr.type === 'mosca') {
    const w = cr.state === 'rest' ? 'rgba(220,232,240,.8)' : Math.floor(t / 22) % 2 ? 'rgba(220,232,240,.9)' : 'rgba(220,232,240,.35)';
    px(c, -2, -1, 4, 2, '#2a2622'); px(c, 2, -1, 1, 1, '#7a2a22'); px(c, -1, -3, 2, 2, w); px(c, 1, -3, 1, 2, w); px(c, -2, 1, 1, 1, '#2a2622'); px(c, 1, 1, 1, 1, '#2a2622');
  }
  if (cr.type === 'libelula') {
    const w = Math.floor(t / 30) % 2 ? 'rgba(220,240,255,.85)' : 'rgba(220,240,255,.45)';
    px(c, -7, -1, 9, 1, '#2f8fa8'); px(c, 2, -2, 3, 3, '#2f8fa8'); px(c, 4, -2, 1, 1, '#1d1712');
    px(c, -3, -5, 2, 4, w); px(c, 0, -5, 2, 4, w); px(c, -3, 1, 2, 3, w); px(c, 0, 1, 2, 3, w);
  }
  if (cr.type === 'frog') {
    const jumping = cr.z > 2;
    px(c, -5, -5, 10, 5, '#5f9e4a'); px(c, -4, -2, 7, 2, '#b8d98a'); px(c, -3, -8, 3, 3, '#5f9e4a'); px(c, 2, -8, 3, 3, '#5f9e4a');
    px(c, -2, -7, 1, 1, '#1d1712'); px(c, 3, -7, 1, 1, '#1d1712'); px(c, 4, -3, 2, 1, '#3f6e31');
    if (jumping) { px(c, -8, -1, 4, 2, '#5f9e4a'); px(c, 5, -1, 4, 2, '#5f9e4a'); } else { px(c, -6, -1, 2, 2, '#4b8a3a'); px(c, 4, -1, 2, 2, '#4b8a3a'); }
  }
  c.restore();
}

// Brilho dos vaga-lumes: desenhado depois da luz da noite, para acender de verdade.
export function drawGlow(c, W, t) {
  for (const cr of W.list) {
    if (cr.type !== 'firefly') continue;
    const d = N.depthAt('garden', cr.y), x = cr.x, y = cr.y - cr.z * d, a = (cr.glow ?? 1) * Math.max(0, Math.sin(cr.phase * 2.2 + cr.t0)) ** 2;
    if (a < .05) continue;
    const g = c.createRadialGradient(x, y, 0, x, y, 9);
    g.addColorStop(0, `rgba(232,255,140,${.75 * a})`); g.addColorStop(1, 'rgba(232,255,140,0)');
    c.fillStyle = g; c.fillRect(x - 9, y - 9, 18, 18); c.fillStyle = `rgba(250,255,200,${a})`; c.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
}
