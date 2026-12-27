// Pet Village — rotina e comportamento autônomo do animal.
// Cada comportamento é uma pequena máquina de estados com transições (ir até o
// lugar → preparar → agir → terminar), usando a navegação de nav.js.
import * as N from './nav.js';
import { pawReach, REACH_MS, REACH_CONTACT } from './sprites.js';

const BAGS = {
  cat: ['walk', 'walk', 'walk', 'run', 'hunt', 'ball', 'groom', 'nap', 'sit', 'stretch', 'lie', 'roll', 'yawn', 'scratch', 'explore'],
  dog: ['walk', 'walk', 'walk', 'run', 'ball', 'ball', 'wag', 'nap', 'sit', 'scratch', 'explore', 'sniffwalk', 'stand'],
  fox: ['walk', 'run', 'hunt', 'ball', 'groom', 'sniff', 'nap', 'explore'],
  rabbit: ['hop', 'hop', 'walk', 'groom', 'nap', 'sit', 'binky', 'stand'],
  hamster: ['walk', 'dash', 'groom', 'nap', 'sit', 'explore', 'stand', 'stand', 'wheel', 'dash'],
  bird: ['fly', 'fly', 'fly', 'perch', 'perch', 'hop', 'peck', 'walk', 'nap'],
  bat: ['fly', 'fly', 'hop', 'walk', 'nap'],
};
const HOLD = { stand: [2500, 3800], sit: [1200, 2600], lie: [3500, 6000], roll: [2800, 2800], yawn: [1600, 1600], stretch: [2200, 2200], scratch: [3000, 3000], groom: [5600, 7000], wag: [3000, 3500], sniff: [2500, 3500], peck: [2500, 3200], purr: [4200, 4200], alert: [1300, 1300] };
const rnd = (a, b) => a + Math.random() * (b - a);
const SLEEP = ['nap'];

// Personalidade: traços fixos por animal mudam a frequência dos comportamentos.
function bagFor(ctx) {
  const bag = [...(BAGS[ctx.kind] || BAGS.dog)], P = ctx.personality, flier = ctx.kind === 'bird' || ctx.kind === 'bat';
  if (!P) return bag;
  if (P.energy > .6) bag.push(...(flier ? ['hop', 'fly'] : ['ball', 'run']), ...(ctx.kind === 'cat' || ctx.kind === 'fox' ? ['hunt'] : []));
  if (P.energy < .4) bag.push('nap', 'lie', 'sit');
  if (P.curiosity > .6) bag.push('explore', 'explore', ...(flier ? ['peck'] : ['sniff']));
  if (P.affection > .6) bag.push('seek', 'seek');
  if (ctx.kind === 'rabbit' && ctx.mood === 'happy') bag.push('binky', 'binky');
  return bag;
}

export function createPet(scene) {
  const p = N.nearestFree(scene, 150, 380);
  return { wokeAt: 0, fx: p.x, fy: p.y, vx: 0, vy: 0, dir: 1, facing: 'side', dist: 0, beh: 'sit', stage: 0, start: 0, hold: 2000, path: [], queue: [], scene };
}

// Coloca o animal em um cenário (ao entrar/sair de casa ele chega pela frente).
export function enterScene(m, scene, t) {
  m.scene = scene; m.onBed = false; m.ball = m.toy = null; m.insect = null;
  const p = N.nearestFree(scene, 150, 446);
  m.fx = p.x; m.fy = p.y; m.vx = m.vy = 0; m.path = [];
  start(m, 'walkTo', t, { to: N.nearestFree(scene, 150, 395) });
}

// ---------- movimento ----------
function goTo(m, to) { m.goal = N.nearestFree(m.scene, to.x, to.y); m.path = N.findPath(m.scene, { x: m.fx, y: m.fy }, m.goal); m.repaths = 0; }
function move(m, dt, speed, ctx) {
  const k = (ctx.age === 0 ? .85 : 1) * (ctx.sick || ctx.cold ? .55 : 1) * (ctx.personality ? .85 + ctx.personality.energy * .3 : 1);
  const done = N.follow(m.scene, m, dt, speed * k, speed > .08 ? .0006 : .0004);
  if (!done && m.stuck > 260) {               // encostou em algo: recalcula o caminho
    m.stuck = 0; if (++m.repaths > 3) { m.path = []; return true; }
    m.path = N.findPath(m.scene, { x: m.fx, y: m.fy }, m.goal || { x: m.fx, y: m.fy });
  }
  return done;
}
const moving = m => Math.hypot(m.vx, m.vy) > .006;
const gaitPose = m => Math.hypot(m.vx, m.vy) > .075 ? 'run' : 'walk';

// ---------- escolha do próximo comportamento ----------
function next(m, t, ctx) {
  if (m.chain?.length) return start(m, m.chain.shift(), t, ctx);
  if (ctx.scene === 'garden' && ctx.raining && !m.sheltered) return start(m, 'shelter', t, ctx);
  const night = ctx.kind === 'bat' ? !ctx.night : ctx.night;   // morcego é noturno
  if (night && t - (m.wokeAt ?? -1e9) > 180000 && Math.random() < (ctx.personality && ctx.personality.energy < .4 ? .6 : .45)) return start(m, 'nap', t, ctx);
  if (!m.queue.length) m.queue = bagFor(ctx).sort(() => Math.random() - .5);
  let b = m.queue.shift();
  if (b === m.lastBeh && m.queue.length) { m.queue.push(b); b = m.queue.shift(); }
  // Cochilos de 3–5 min só depois de um tempo acordado (de dia, ~10 min; à noite, ~3 min).
  if (b === 'nap' && t - (m.wokeAt ?? -1e9) < (night ? 180000 : 900000)) b = 'walk';
  if (b === 'wheel' && ctx.scene !== 'house') b = 'dash';
  if (b === 'hunt' && ctx.scene === 'house') b = 'explore';
  if (b === 'fly' && ctx.age === 0) b = 'hop';
  if ((ctx.sick || ctx.cold) && ['run', 'ball', 'hunt', 'fly', 'hop'].includes(b)) b = Math.random() < .5 ? 'lie' : 'sit';
  if (ctx.kind === 'bird' || ctx.kind === 'bat') { if (b === 'ball') b = 'hop'; if ((b === 'walk' || b === 'explore' || b === 'seek') && Math.random() < .6 && ctx.age > 0) b = 'fly'; if (b === 'perch' && ctx.age === 0) b = 'hop'; }
  return start(m, b, t, ctx);
}

const PERCH = { garden: { x: 84, y: 306, h: 48 }, house: { x: 70, y: 300, h: 85 } };   // morcego: embaixo do galho
// Poleiros da calopsita: galho da árvore, telhado e entrada da casinha (dentro de casa).
// Comedouro (quando comprado): a calopsita pousa no telhadinho e o morcego se pendura embaixo da bandeja.
export const FEEDER_ROOF = { x: 24, y: 374, h: 77 }, FEEDER_HANG = { x: 24, y: 374, h: 48 };
const BIRD = { garden: { branch: { x: 94, y: 306, h: 57 } }, house: { roof: { x: 22, y: 300, h: 116 }, hole: { x: 22, y: 300, h: 74 }, branch: { x: 100, y: 300, h: 93 } } };

export function start(m, beh, t, ctx = {}) {
  if (beh === 'nap' && ctx.kind === 'bat') beh = 'roost';
  if (beh === 'nap' && ctx.kind === 'bird' && ctx.age > 0) { beh = 'roost'; m.perch = m.scene === 'house' ? { ...BIRD.house.hole, nest: true } : { ...BIRD.garden.branch, pose: 'nap' }; }
  if (beh === 'perch') { beh = 'roost'; m.perch = m.scene === 'house' ? { ...(Math.random() < .5 ? BIRD.house.roof : BIRD.house.branch), pose: 'sit' } : { ...(ctx.feeder && Math.random() < .5 ? FEEDER_ROOF : BIRD.garden.branch), pose: 'sit' }; m.perchMs = rnd(6000, 12000); }
  if (beh === 'roost' && ctx.kind === 'bat') m.perch = m.scene === 'garden' && ctx.feeder && Math.random() < .4 ? { ...FEEDER_HANG, pose: 'hang' } : null;
  if ((m.beh === 'nap' || m.beh === 'roost') && beh !== 'nap' && beh !== 'roost') m.wokeAt = t;
  if (m.beh === 'wheel' && beh !== 'wheel' && m.stage > 0) { const W = N.SCENES.house.wheel.stand; m.fx = W.x; m.fy = W.y; }
  if ((m.beh === 'fly' || m.beh === 'roost') && !['fly', 'roost'].includes(beh) && N.blockedAt(m.scene, m.fx, m.fy)) { const q = N.nearestFree(m.scene, m.fx, m.fy); m.fx = q.x; m.fy = q.y; }   // voo interrompido sobre um obstáculo
  if (ctx.chain) m.chain = [...ctx.chain]; else if (!m.chain?.length) m.chain = null;
  m.tilt = 0; m.inWheel = false;
  m.lastBeh = m.beh === 'nap' && beh !== 'nap' ? 'wake' : m.beh;
  m.beh = beh; m.stage = 0; m.start = t; m.path = []; m.jump = 0;
  if (beh !== 'shelter' && beh !== 'watch') m.sheltered = false;   // olhar um bicho do abrigo não tira da proteção   // saiu do abrigo: na chuva, volta para ele
  if (beh !== 'ball' && beh !== 'airball' && m.ball) { m.toy = m.ball; m.toyUntil = t + 15000; m.ball = null; }
  if (beh !== 'hunt') { m.insect = null; m.prey = null; }
  if (beh !== 'watch') m.watchRef = null;
  if (HOLD[beh]) { m.hold = rnd(...HOLD[beh]); if (beh !== 'sit' && beh !== 'lie' && beh !== 'stand') m.facing = 'side'; }
  if (beh === 'walkTo') goTo(m, ctx.to);
  // Necessidades: anda até um cantinho perto, agacha e se concentra (o jogo coloca o xixi/cocô quando pottyDone fica true).
  if (beh === 'potty') { goTo(m, N.randomFree(m.scene, { x: m.fx, y: m.fy }, 55)); m.pottyDone = false; }
  // Cumprimento entre animais: vai até o lado do outro, ficam frente a frente e se cheiram.
  if (beh === 'greet') { goTo(m, ctx.to || { x: m.fx, y: m.fy }); m.faceRef = ctx.faceRef || null; m.hold = ctx.hold || rnd(2600, 3400); }
  // Pega-pega: persegue outro animal por alguns segundos.
  if (beh === 'chase') { m.target = ctx.target; m.retarget = 0; m.hold = rnd(3200, 4400); }
  if (beh === 'walk') goTo(m, N.randomFree(m.scene, { x: m.fx, y: m.fy }, 130));
  if (beh === 'explore') goTo(m, N.randomFree(m.scene));
  if (beh === 'sniffwalk') goTo(m, N.randomFree(m.scene, { x: m.fx, y: m.fy }, 120));
  if (beh === 'sprint') goTo(m, N.randomFree(m.scene, { x: m.fx, y: m.fy }, 90));
  if (beh === 'dash') { m.chain = ['sprint', 'sprint', 'sprint']; beh = m.beh = 'sit'; m.hold = 300; }
  if (beh === 'binky') { m.reps = Math.random() < .5 ? 2 : 3; }
  if (beh === 'frolic') { m.chain = ['hop', 'binky', 'hop', 'binky', 'hop']; beh = m.beh = 'binky'; m.reps = 2; }
  if (beh === 'wheel') goTo(m, N.SCENES.house.wheel.stand);
  if (m.beh === 'roost' && beh !== 'roost') { m.hidden = false; }
  if (beh === 'roost') { const P = m.perch || PERCH[m.scene]; m.from = { x: m.fx, y: m.fy }; m.to = { x: P.x, y: P.y }; const P0 = m.perch || PERCH[m.scene]; m.flyMs = Math.max(700, Math.min(2200, (Math.hypot(P0.x - m.fx, P0.y - m.fy) + P0.h) / .13)); m.sleepMs = m.perchMs || rnd(180000, 300000); m.perchMs = 0; m.hidden = false; }
  if (beh === 'seek') { const b = N.SCENES[m.scene].bounds; goTo(m, N.nearestFree(m.scene, rnd(120, 190), b.y1 - rnd(4, 14))); }
  if (beh === 'run') { let p; for (let k = 0; k < 6; k++) { p = N.randomFree(m.scene); if (Math.hypot(p.x - m.fx, p.y - m.fy) > 90) break; } goTo(m, p); }
  if (beh === 'hop') goTo(m, N.randomFree(m.scene, { x: m.fx, y: m.fy }, 110));
  if (beh === 'nap') {
    m.sleepMs = rnd(180000, 300000);                           // 3 a 5 minutos
    const S = N.SCENES[m.scene];
    if (m.scene === 'house') goTo(m, S.bed.approach);
    else if (ctx.raining) goTo(m, S.shelter);
    else { const spots = [...S.napSpots].sort((a, b) => Math.hypot(a.x - m.fx, a.y - m.fy) - Math.hypot(b.x - m.fx, b.y - m.fy)); goTo(m, spots[Math.random() < .7 ? 0 : 1]); }
  }
  if (beh === 'shelter') goTo(m, N.SCENES.garden.shelter);
  if (beh === 'fly') { const to = N.randomFree(m.scene); m.from = { x: m.fx, y: m.fy }; m.to = to; m.flyH = rnd(55, 110); m.flyMs = Math.max(1800, Math.hypot(to.x - m.fx, to.y - m.fy) / .065); if (ctx.kind === 'bird' && !m.chain?.length && Math.random() < .4) m.chain = ['fly']; }
  if (beh === 'hunt' && ctx.prey) { m.prey = ctx.prey; m.insect = null; m.preyCatch = ctx.catchChance || 0; }   // caça um bicho de verdade do jardim
  else if (beh === 'hunt') {
    const p = N.randomFree(m.scene, { x: m.fx, y: m.fy }, 120);
    m.insect = { x: p.x, y: p.y, h: rnd(14, 26), born: t, flee: 0 };
  }
  // Observar um bicho: para, vira para ele e acompanha com o olhar.
  if (beh === 'watch') { m.watchRef = ctx.faceRef || null; m.hold = ctx.hold || rnd(2600, 4200); m.facing = 'side'; m.reachy = !!ctx.reach; m.watchBack = !!ctx.back; if (ctx.to) goTo(m, ctx.to); }
  // Caixa de papelão: entra, fica escondido só com a cabeça para fora e depois pula para fora.
  if (beh === 'box') { m.box = ctx.box; goTo(m, { x: ctx.box.x, y: ctx.box.y + 14 }); m.hold = rnd(6000, 11000); }
  if (beh !== 'box') m.inBox = false;
  // Boas-vindas: corre até a frente da tela e pula de alegria quando o dono volta.
  if (beh === 'welcome') { const B = N.SCENES[m.scene].bounds; goTo(m, N.nearestFree(m.scene, (B.x0 + B.x1) / 2, B.y1 - 12)); m.hold = 1900; }
  // Truque girar: dá duas voltinhas no lugar com pulinhos.
  if (beh === 'spin') { m.facing = 'side'; m.hold = 1500; }
  if (beh === 'ball') {
    const side = m.dir || 1, d = N.depthAt(m.scene, m.fy);
    const bx = Math.max(N.ballBounds(m.scene).x0 + 4, Math.min(N.ballBounds(m.scene).x1 - 4, m.fx + side * 70 * d));
    const ball = m.toy && t < m.toyUntil ? { ...m.toy, vx: 0, vy: 0, z: 0, vz: 0 } : { x: bx, y: m.fy, z: 0, vx: 0, vy: 0, vz: 0, spin: 0 }; m.toy = null;
    if (N.blockedAt(m.scene, ball.x, ball.y, { rx: 8, ry: 4 })) { const q = N.nearestFree(m.scene, ball.x, ball.y); ball.x = q.x; ball.y = q.y; }
    m.ball = ball; m.throwAt = 0; m.hits = 0; m.maxHits = ctx.fromPlayer ? 15 : Math.round(rnd(8, 15)); m.retarget = 0; m.pounced = false;
  }
  // Brincadeira das aves e do morcego: voa até a bolinha, pega com os pés, leva lá para cima e solta.
  if (beh === 'airball') {
    const d = N.depthAt(m.scene, m.fy), B = N.ballBounds(m.scene), side = m.dir || 1;
    const ball = m.toy && t < m.toyUntil ? { ...m.toy, vx: 0, vy: 0, z: 0, vz: 0 } : { x: Math.max(B.x0 + 4, Math.min(B.x1 - 4, m.fx + side * 80 * d)), y: Math.min(B.y1 - 4, m.fy + 10), z: 0, vx: 0, vy: 0, vz: 0, spin: 0 }; m.toy = null;
    if (N.blockedAt(m.scene, ball.x, ball.y, { rx: 8, ry: 4 })) { const q = N.nearestFree(m.scene, ball.x, ball.y); ball.x = q.x; ball.y = q.y; }
    if (m.onBed) leaveBed(m);
    m.ball = ball; m.hits = 0; m.reps = 3; m.carry = false; m.hidden = false;
    m.from = { x: m.fx, y: m.fy }; m.to = { x: ball.x, y: ball.y }; m.flyH = rnd(35, 60); m.flyMs = Math.max(900, Math.hypot(ball.x - m.fx, ball.y - m.fy) / .08);
  }
  if (['food', 'water', 'medicine'].includes(beh)) {
    const S = N.SCENES[m.scene];
    if (m.scene === 'house' && beh !== 'medicine') goTo(m, S[beh].stand); else m.stage = 1;
  }
  if (beh === 'purr') { m.vx = m.vy = 0; }
  return m;
}

// Interações do jogador.
export function trigger(m, action, t, ctx) {
  if (action === 'love') {
    if (m.beh === 'roost' && m.stage < 2) { m.stage = 2; m.start = t; m.afterLand = 'purr'; m.from = { x: m.fx, y: m.fy }; m.to = N.randomFree(m.scene, { x: m.fx, y: m.fy }, 60); return m; }
    m.wasAsleep = m.beh === 'nap'; return start(m, 'purr', t, ctx);
  }
  if (action === 'play') { m.h0 = 0; if (m.beh === 'roost') { m.h0 = m.stage >= 1 ? (m.perch || PERCH[m.scene]).h : 0; m.hidden = false; m.perch = null; } return start(m, ctx.kind === 'bird' || ctx.kind === 'bat' ? 'airball' : ctx.kind === 'rabbit' ? 'frolic' : 'ball', t, { ...ctx, fromPlayer: true }); }
  if (['food', 'water', 'medicine'].includes(action)) { if (m.onBed) leaveBed(m); return start(m, action, t, ctx); }
}
function leaveBed(m) { const a = N.SCENES.house.bed.approach; m.fx = a.x; m.fy = a.y; m.onBed = false; }
// Jogador ausente à noite: o animal já aparece dormindo no seu lugar de dormir (cama, galho, casinha...).
export function sleepNow(m, t, ctx) {
  start(m, 'nap', t, ctx);
  if (m.beh === 'roost') { const P = m.perch || PERCH[m.scene]; m.fx = P.x; m.fy = P.y; m.stage = 1; m.start = t - 600; m.hidden = !!P.nest; }
  else {
    if (m.scene === 'house') { const b = N.SCENES.house.bed; m.fx = b.x; m.fy = b.y; m.onBed = true; m.dir = -1; }
    else if (m.goal) { m.fx = m.goal.x; m.fy = m.goal.y; }
    m.path = []; m.vx = m.vy = 0; m.stage = 3; m.start = t; m.facing = 'side';
  }
  m.sleepMs = 1e9; m.idleSleep = true;
}
// Acorda mostrando o despertar: espreguiça e boceja (ou sai do galho/casinha voando).
export function wakeUp(m, t) {
  m.idleSleep = false;
  if (m.beh === 'nap' && m.stage <= 3) { if (m.stage < 2) { m.sleepMs = 0; return; } m.stage = 4; m.start = t; m.facing = 'side'; }
  else if (m.beh === 'roost') m.sleepMs = Math.min(m.sleepMs, t - m.start);
}
export const isAsleep = m => (m.beh === 'nap' && m.stage === 3) || (m.beh === 'roost' && m.stage === 1 && (!m.perch || m.perch.pose === 'nap' || m.perch.pose === 'hang' || m.perch.nest));

// ---------- atualização por quadro ----------
// Retorna o que desenhar: pose, salto, objetos extras (bola, inseto, tigela).
export function update(m, t, dt, ctx) {
  // Começou a chover: interrompe a atividade e procura abrigo sob a árvore.
  if (ctx.scene === 'garden' && ctx.raining && !m.sheltered && !['shelter', 'nap', 'purr', 'food', 'water', 'medicine', 'watch'].includes(m.beh) && m.jump === 0 && !(m.beh === 'ball' && m.stage === 1)) start(m, 'shelter', t, ctx);
  if (!ctx.raining && m.sheltered && m.beh !== 'shelter') m.sheltered = false;
  const e = t - m.start;
  let pose = 'sit', jump = 0, sortY = m.fy;
  switch (m.beh) {
    case 'walk': case 'explore': case 'run': case 'walkTo': case 'shelter': case 'seek': case 'sniffwalk': case 'sprint': {
      if (m.stage === 0) {
        const sp = m.beh === 'sprint' ? .15 : m.beh === 'run' ? .1 : m.beh === 'explore' ? .055 : m.beh === 'sniffwalk' ? .03 : .05;
        pose = gaitPose(m);
        if (m.beh === 'sniffwalk' && moving(m)) { m.tilt = .14 * m.dir; }
        if (move(m, dt, sp, ctx)) { m.tilt = 0; m.stage = 1; m.start = t; m.hold = m.beh === 'shelter' ? 1e9 : m.beh === 'seek' ? rnd(3500, 5500) : m.beh === 'sprint' ? rnd(300, 600) : rnd(500, 1500); if (m.beh === 'shelter') m.sheltered = true; if (m.beh === 'seek') m.facing = 'front'; }
        if (!moving(m) && m.stage === 0) pose = 'sit';
        // segurança: se um caminho nunca termina (algo no meio do caminho), desiste e escolhe outra coisa
        if (m.stage === 0 && e > 25000) { m.path = []; m.vx = m.vy = 0; next(m, t, ctx); break; }
      } else {
        pose = m.beh === 'shelter' && e > 2500 ? 'lie' : 'sit';
        if (m.beh === 'explore' && e < 1600) pose = 'sniff';
        if (m.beh === 'shelter' && !ctx.raining) { m.sheltered = false; next(m, t, ctx); }
        else if (e > m.hold) next(m, t, ctx);
      }
      break;
    }
    case 'hop': {
      // Locomoção por saltinhos (coelho e aves): só avança enquanto está no ar.
      const cyc = 560, u = (e % cyc) / cyc, air = u < .7;
      if (air) { const v = u / .7; jump = Math.sin(Math.PI * v) * (ctx.kind === 'rabbit' ? 16 : 10); pose = 'jump'; if (move(m, dt, .085, ctx) && v > .9) { next(m, t, ctx); break; } }
      else { pose = 'crouch'; m.vx *= .5; m.vy *= .5; }
      if ((!m.path.length || e > 12000) && !air) next(m, t, ctx);   // segurança: nunca fica pulando no mesmo lugar para sempre
      break;
    }
    case 'fly': {
      const u = Math.min(1, e / m.flyMs), k = u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
      const px = m.fx; m.fx = m.from.x + (m.to.x - m.from.x) * k; m.fy = m.from.y + (m.to.y - m.from.y) * k;
      if (Math.abs(m.fx - px) > .01) m.dir = Math.sign(m.fx - px);
      jump = Math.sin(Math.PI * u) * (m.flyH || 80) + Math.sin(u * Math.PI * 3) * 8 + (u > .05 && u < .95 ? 6 : 0); pose = 'jump'; m.facing = 'side';
      if (u >= 1) next(m, t, ctx);
      break;
    }
    case 'nap': {
      if (m.stage === 0) {                             // procura o lugar
        pose = gaitPose(m);
        if (!moving(m)) pose = 'sit';
        if (move(m, dt, .04, ctx)) {
          m.stage = m.scene === 'house' ? 1 : 2; m.start = t;
          if (m.scene === 'house') { m.from = { x: m.fx, y: m.fy }; m.dir = -1; m.facing = 'side'; }
        }
      } else if (m.stage === 1) {                      // sobe na caminha com um pulinho
        const b = N.SCENES.house.bed, u = Math.min(1, e / 650);
        m.fx = m.from.x + (b.x - m.from.x) * u; m.fy = m.from.y + (b.y - m.from.y) * u; m.onBed = true;
        jump = Math.sin(Math.PI * u) * 10; pose = u < .2 ? 'crouch' : 'jump'; m.facing = 'side';
        if (u >= 1) { m.stage = 2; m.start = t; }
      } else if (m.stage === 2) {                      // ajeita-se e deita
        pose = e < 500 ? 'sit' : 'lie'; if (m.onBed) m.facing = 'side';
        if (e > 1300) { m.stage = 3; m.start = t; }
      } else if (m.stage === 3) {                      // dorme 3–5 min sem interrupções
        pose = 'nap';
        if (e >= m.sleepMs) { m.stage = 4; m.start = t; m.facing = 'side'; }
      } else if (m.stage === 4) {                      // acorda: espreguiça e boceja
        pose = e < 2200 ? 'stretch' : 'yawn';
        if (e > 3800) { if (m.onBed) { m.stage = 5; m.start = t; m.from = { x: m.fx, y: m.fy }; m.dir = 1; } else next(m, t, ctx); }
      } else {                                         // desce da cama
        const a = N.SCENES.house.bed.approach, u = Math.min(1, e / 550);
        m.fx = m.from.x + (a.x - m.from.x) * u; m.fy = m.from.y + (a.y - m.from.y) * u;
        jump = Math.sin(Math.PI * u) * 9; pose = 'jump';
        if (u >= 1) { m.onBed = false; next(m, t, ctx); }
      }
      if (m.onBed) sortY = N.SCENES.house.bed.y + .5;
      break;
    }
    case 'hunt': {
      const prey = m.prey, ins = prey || m.insect || { x: m.fx + m.dir * 30, y: m.fy }, side = ins.x >= m.fx ? 1 : -1;
      if (prey && m.stage < 2 && (prey.dead || prey.state === 'out')) { m.prey = null; start(m, 'sit', t, ctx); break; }
      if (m.stage === 0) {                             // aproxima-se devagar
        if (!m.path.length || (t - (m.retarget || 0) > 700)) { goTo(m, { x: ins.x - side * 52, y: ins.y }); m.retarget = t; }
        pose = moving(m) ? 'walk' : 'sit';
        if (move(m, dt, .032, ctx) || Math.hypot(m.fx - (ins.x - side * 52), m.fy - ins.y) < 4 || e > 9000) { m.stage = 1; m.start = t; m.dir = side; m.facing = 'side'; }
      } else if (m.stage === 1) {                      // agacha e prepara o bote
        pose = 'crouch'; m.dir = side;
        if (e > 1100) { m.stage = 2; m.start = t; m.from = { x: m.fx, y: m.fy }; const land = N.nearestFree(m.scene, ins.x - side * 10, ins.y); m.to = N.lineFree(m.scene, m.from, land) ? land : m.from; m.caught = Math.random() < (prey ? m.preyCatch : .35); }
      } else if (m.stage === 2) {                      // salto
        const fox = ctx.kind === 'fox', u = Math.min(1, e / (fox ? 950 : 700));
        m.fx = m.from.x + (m.to.x - m.from.x) * u; m.fy = m.from.y + (m.to.y - m.from.y) * u;
        jump = 4 * (fox ? 78 : 44) * u * (1 - u); pose = 'jump';
        if (fox) m.tilt = u > .5 ? side * 1.35 * Math.min(1, (u - .5) / .4) : -side * .25 * Math.sin(Math.PI * u / .5);   // mergulho de focinho
        if (!m.caught && !prey) ins.flee = Math.max(ins.flee, u);
        if (prey && !m.caught && u > .35) prey.spooked = t + 1200;   // o bicho percebe o bote e escapa
        if (u >= 1) { m.stage = 3; m.start = t; if (m.caught) { m.insect = null; if (prey) { prey.dead = true; m.ate = t; } } }
      } else {
        pose = m.caught ? 'love' : 'sit';
        if (ctx.kind === 'fox') { const k = Math.max(0, 1 - Math.max(0, e - 550) / 300); m.tilt = side * 1.35 * k; if (k > .2) pose = 'crouch'; }
        if (m.insect) m.insect.flee = Math.min(1, m.insect.flee + dt / 900);
        if (e > 1600) next(m, t, ctx);
      }
      break;
    }
    case 'ball': pose = ctx.kind === 'dog' ? updateFetch(m, t, dt, ctx, e) : updateBall(m, t, dt, ctx, e); jump = m.jump || 0; break;
    case 'binky': {                                    // pulinho de alegria do coelho, com giro no ar
      const cyc = 1000, k = Math.floor(e / cyc), u = (e % cyc) / cyc;
      if (k >= m.reps) { m.tilt = 0; next(m, t, ctx); break; }
      if (u < .2 || u > .78) { pose = 'crouch'; m.tilt = 0; }
      else { const v = (u - .2) / .58; jump = Math.sin(Math.PI * v) * 40; pose = 'jump'; m.tilt = Math.sin(Math.PI * 2 * v) * .45; if (v > .5 && !m.flipped) { m.dir = -m.dir; m.flipped = true; } }
      if (u < .2) m.flipped = false;
      m.facing = 'side';
      break;
    }
    case 'wheel': {                                    // hamster correndo na rodinha
      const W = N.SCENES.house.wheel;
      if (m.stage === 0) { pose = moving(m) ? gaitPose(m) : 'sit'; if (move(m, dt, .06, ctx)) { m.stage = 1; m.start = t; m.from = { x: m.fx, y: m.fy }; m.dir = -1; m.facing = 'side'; } }
      else if (m.stage === 1) { const u = Math.min(1, e / 420); m.fx = m.from.x + (W.x - m.from.x) * u; m.fy = m.from.y + (W.y - m.from.y) * u; jump = Math.sin(Math.PI * u) * 10; pose = 'jump'; if (u >= 1) { m.stage = 2; m.start = t; m.wheelMs = rnd(6000, 9000); } }
      else if (m.stage === 2) { pose = 'run'; m.facing = 'side'; m.dir = -1; m.dist += .15 * dt; m.wheelSpin = (m.wheelSpin || 0) + .009 * dt; jump = 7 / N.depthAt(m.scene, W.y); /* pés no fundo da roda */ if (e > m.wheelMs) { m.stage = 3; m.start = t; m.from = { x: m.fx, y: m.fy }; m.dir = 1; } }
      else { const u = Math.min(1, e / 420); m.fx = m.from.x + (W.stand.x - m.from.x) * u; m.fy = m.from.y + (W.stand.y - m.from.y) * u; jump = Math.sin(Math.PI * u) * 10; pose = 'jump'; if (u >= 1) next(m, t, ctx); }
      if (m.stage >= 1) sortY = W.y + .5;
      m.inWheel = m.stage === 2;
      break;
    }
    case 'roost': {                                    // morcego pendurado; calopsita no poleiro ou na casinha
      sortY = (m.perch || PERCH[m.scene]).y + .6;
      const P = m.perch || PERCH[m.scene], d = N.depthAt(m.scene, P.y), restPose = P.nest ? 'sit' : P.pose || 'hang';
      if (m.stage === 0) {
        const u = Math.min(1, e / m.flyMs), k = u * u * (3 - 2 * u);
        m.fx = m.from.x + (m.to.x - m.from.x) * k; m.fy = m.from.y + (m.to.y - m.from.y) * k;
        jump = (P.h / d) * k + Math.sin(Math.PI * u) * 20; pose = 'jump'; m.dir = Math.sign(m.to.x - m.from.x) || m.dir; m.facing = 'side';
        if (u >= 1) { m.stage = 1; m.start = t; m.facing = 'side'; }
      } else if (m.stage === 1) { jump = P.h / d; pose = restPose; m.hidden = !!P.nest && e > 500; if (P.nest && e < 500) pose = 'jump'; if (e >= m.sleepMs) { m.hidden = false; m.stage = 2; m.start = t; m.from = { x: m.fx, y: m.fy }; m.to = N.randomFree(m.scene, { x: m.fx, y: m.fy }, 80); } }
      else {
        const u = Math.min(1, e / 1500), k = u * u * (3 - 2 * u);
        m.fx = m.from.x + (m.to.x - m.from.x) * k; m.fy = m.from.y + (m.to.y - m.from.y) * k;
        jump = (P.h / d) * (1 - k) + Math.sin(Math.PI * u) * 18; pose = 'jump'; m.hidden = false;
        if (u >= 1) { m.perch = null; const a = m.afterLand; m.afterLand = null; m.wokeAt = t; if (a) start(m, a, t, ctx); else next(m, t, ctx); }
      }
      break;
    }
    case 'food': case 'water': case 'medicine': {
      if (m.stage === 0) { pose = moving(m) ? gaitPose(m) : 'sit'; if (move(m, dt, .05, ctx)) { m.stage = 1; m.start = t; m.facing = 'back'; } }
      else { pose = 'crouch'; if (m.scene !== 'house' || m.beh === 'medicine') m.facing = 'side'; if (t - m.start > 3500) { m.facing = 'side'; next(m, t, ctx); } }
      break;
    }
    case 'airball': {
      const b = m.ball; if (b && !m.carry) N.stepBall(m.scene, b, dt);
      if (m.stage < 2) {
        const u = Math.min(1, e / m.flyMs), k = u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        if (m.stage === 0 && b) m.to = { x: b.x, y: Math.max(N.SCENES[m.scene].bounds.y0, b.y) };   // acompanha a bolinha que ainda rola (sem ir para trás dos móveis, encostado na parede)
        const px = m.fx; m.fx = m.from.x + (m.to.x - m.from.x) * k; m.fy = m.from.y + (m.to.y - m.from.y) * k;
        if (Math.abs(m.fx - px) > .01) m.dir = Math.sign(m.fx - px);
        jump = Math.sin(Math.PI * u) * m.flyH + (m.stage === 0 && u > .85 ? 0 : 7) + (m.stage === 0 ? (m.h0 || 0) * (1 - k) : 0); pose = 'jump'; m.facing = 'side';
        if (m.carry && b) { b.x = m.fx; b.y = m.fy + .5; b.z = Math.max(0, jump - 6); b.vx = b.vy = b.vz = 0;
          if (m.stage === 1 && u > .55) { m.carry = false; b.vx = m.dir * .045; b.vy = rnd(-.01, .01); b.vz = .02; } }   // solta lá do alto
        if (u >= 1) {
          if (m.stage === 0) { m.h0 = 0; m.carry = true; m.hits++; m.stage = 1; m.start = t; const to = N.randomFree(m.scene, { x: m.fx, y: m.fy }, 150); m.from = { x: m.fx, y: m.fy }; m.to = to; m.flyH = rnd(75, 115); m.flyMs = Math.max(1500, Math.hypot(to.x - m.fx, to.y - m.fy) / .07); }
          else { m.stage = 2; m.start = t; }
        }
      } else {
        pose = 'sit'; m.facing = 'side'; if (b) m.dir = b.x > m.fx ? 1 : -1;
        const still = !b || (Math.hypot(b.vx, b.vy) < .012 && b.z < .5);
        if (e > 700 && still) {
          if (--m.reps <= 0 || !b) next(m, t, ctx);
          else { m.stage = 0; m.start = t; m.carry = false; m.from = { x: m.fx, y: m.fy }; m.to = { x: b.x, y: Math.max(N.SCENES[m.scene].bounds.y0, b.y) }; m.flyH = rnd(30, 55); m.flyMs = Math.max(800, Math.hypot(b.x - m.fx, b.y - m.fy) / .08); }
        }
      }
      break;
    }
    case 'potty': {
      if (m.stage === 0) { pose = moving(m) ? gaitPose(m) : 'sit'; if (move(m, dt, .045, ctx)) { m.stage = 1; m.start = t; m.facing = 'side'; } }
      else if (m.stage === 1) { pose = 'crouch'; m.facing = 'side'; m.tilt = Math.sin(e / 55) * .03; if (e > 2300) { m.tilt = 0; m.pottyDone = true; m.stage = 2; m.start = t; } }
      else { pose = 'sniff'; if (e > 1100) start(m, 'walk', t, ctx); }   // cheira e se afasta
      break;
    }
    case 'greet': {
      if (m.stage === 0) { pose = moving(m) ? gaitPose(m) : 'sit'; if (move(m, dt, .05, ctx)) { m.stage = 1; m.start = t; } }
      else { m.facing = 'side'; if (m.faceRef) m.dir = m.faceRef.fx > m.fx ? 1 : -1; const close = !m.faceRef || Math.hypot(m.faceRef.fx - m.fx, (m.faceRef.fy - m.fy) * 2) < 95; pose = close && e < m.hold * .6 ? 'sniff' : 'sit'; if (e > m.hold) { m.faceRef = null; next(m, t, ctx); } }
      break;
    }
    case 'chase': {
      const T = m.target;
      if (T && t > m.retarget) { m.retarget = t + 400; goTo(m, { x: T.fx + (T.fx > m.fx ? -66 : 66), y: T.fy }); }
      move(m, dt, .1, ctx); pose = moving(m) ? gaitPose(m) : 'sit';
      if (!T || e > m.hold || Math.hypot(T.fx - m.fx, (T.fy - m.fy) * 2) < 72) { m.target = null; start(m, 'greet', t, { faceRef: T, hold: 2400 }); }
      break;
    }
    case 'watch': {                                    // olha o bicho, segue com o corpo, às vezes dá uma patada no ar
      if (m.stage === 0 && m.path.length) { pose = gaitPose(m); move(m, dt, .045, ctx); if (!m.path.length) { m.start = t; } break; }
      m.stage = 1;
      if (m.watchBack) { m.facing = 'back'; pose = 'sit'; if (e > m.hold) { m.watchBack = false; m.watchRef = null; m.facing = 'side'; next(m, t, ctx); } break; }
      const R = m.watchRef; m.facing = 'side';
      if (R) m.dir = R.x > m.fx + 3 ? 1 : R.x < m.fx - 3 ? -1 : m.dir;
      pose = m.reachy && R && (R.z || 0) > 12 && Math.hypot(R.x - m.fx, (R.y - m.fy) * 2) < 70 && (e % 1400) < 500 ? 'reach' : e < 600 ? 'sit' : ((e / 900 | 0) % 3 === 2 ? 'sniff' : 'sit');
      if (e > m.hold || !R || R.dead || R.state === 'out') { m.watchRef = null; if (m.sheltered && ctx.raining) start(m, 'shelter', t, ctx); else next(m, t, ctx); }
      break;
    }
    case 'box': {
      const B = m.box;
      if (!B) { next(m, t, ctx); break; }
      if (m.stage === 0) { pose = moving(m) ? gaitPose(m) : 'sit'; if (move(m, dt, .05, ctx) || e > 9000) { m.stage = 1; m.start = t; m.from = { x: m.fx, y: m.fy }; m.facing = 'side'; } }
      else if (m.stage === 1) { const u = Math.min(1, e / 450); m.fx = m.from.x + (B.x - m.from.x) * u; m.fy = m.from.y + (B.y - 1 - m.from.y) * u; jump = Math.sin(Math.PI * u) * 26; pose = 'jump'; if (u >= 1) { m.stage = 2; m.start = t; m.inBox = true; } }
      else if (m.stage === 2) { m.inBox = true; pose = (e / 1800 | 0) % 3 === 2 ? 'sniff' : 'sit'; m.facing = (e / 2600 | 0) % 2 ? 'front' : 'side'; if (e > m.hold) { m.stage = 3; m.start = t; m.inBox = false; m.from = { x: m.fx, y: m.fy }; m.to = N.nearestFree(m.scene, B.x + (Math.random() < .5 ? -50 : 50), B.y + 10); m.facing = 'side'; m.dir = m.to.x > m.fx ? 1 : -1; } }
      else { const u = Math.min(1, e / 500); m.fx = m.from.x + (m.to.x - m.from.x) * u; m.fy = m.from.y + (m.to.y - m.from.y) * u; jump = Math.sin(Math.PI * u) * 30; pose = 'jump'; if (u >= 1) next(m, t, ctx); }
      break;
    }
    case 'welcome': {
      if (m.stage === 0) { pose = moving(m) ? gaitPose(m) : 'stand'; if (move(m, dt, .13, ctx) || e > 4500) { m.stage = 1; m.start = t; } break; }
      m.facing = 'front'; jump = Math.abs(Math.sin(e / 300 * Math.PI)) * 16; pose = jump > 3 ? 'jump' : 'sit';
      if (e > m.hold) { m.facing = 'side'; next(m, t, ctx); }
      break;
    }
    case 'spin': {
      const k = Math.floor(e / 190); m.facing = 'side'; m.dir = k % 2 ? -1 : 1; jump = Math.abs(Math.sin(e / 190 * Math.PI)) * 9; pose = jump > 3 ? 'jump' : 'sit';
      if (e > 1520) { m.dir = 1; next(m, t, ctx); }
      break;
    }
    case 'purr': {
      pose = 'purr'; m.facing = 'side';
      if (e > m.hold) { if (m.onBed && m.wasAsleep) { m.stage = 5; m.beh = 'nap'; m.start = t; m.from = { x: m.fx, y: m.fy }; m.dir = 1; } else start(m, 'alert', t, ctx); }
      if (m.onBed) sortY = N.SCENES.house.bed.y + .5;
      break;
    }
    default: {                                         // poses paradas (sentar, deitar, higiene...)
      pose = m.beh === 'alert' ? 'sit' : m.beh;
      if (!HOLD[m.beh]) pose = 'sit';
      if (e > (m.hold || 3000)) next(m, t, ctx);
    }
  }
  // Parado: depois de um instante, vira de lado/de frente em vez de ficar de costas.
  if (moving(m)) m.stillSince = t; else if (m.facing === 'back' && !['crouch', 'lie', 'nap'].includes(pose) && t - (m.stillSince || t) > 600) m.facing = Math.random() < .5 ? 'side' : 'front';
  if (!moving(m) && !['walk', 'run', 'sit', 'lie', 'nap', 'stand'].includes(pose) && m.facing !== 'back') m.facing = 'side';
  // Transição suave entre sentar e deitar (ida e volta).
  let ease = 1;
  if (m.beh === 'lie') ease = Math.min(1, e / 650, Math.max(0, (m.hold - e) / 550));
  if (m.beh === 'nap' && m.stage === 2) ease = Math.max(0, Math.min(1, (e - 500) / 750));
  if (m.beh === 'shelter' && pose === 'lie') ease = Math.min(1, (e - 2500) / 700);
  if (m.beh === 'nap' && m.stage === 4 && pose !== 'stretch' && pose !== 'yawn') ease = 0;
  const stuffed = ctx.kind === 'hamster' && m.beh === 'food' && m.stage === 1 ? Math.min(1, (t - m.start) / 1400) : 0;
  return { pose, jump, sortY, tilt: m.tilt || 0, stuffed, ease };
}

// ---------- brincadeira com a bolinha ----------
function updateBall(m, t, dt, ctx, e) {
  const b = m.ball, d = N.depthAt(m.scene, m.fy), reach = pawReach(ctx.kind, ctx.age) * d;
  N.stepBall(m.scene, b, dt);
  const speed = Math.hypot(b.vx, b.vy);
  m.jump = 0;
  if (m.stage === 0) {                                  // persegue
    // Ponto de golpe: ao lado da bola (vista lateral), do lado mais próximo e livre.
    const ahead = Math.min(450, speed * 900), px = b.x + b.vx * ahead, py = b.y + b.vy * ahead;
    const sides = [Math.sign(m.fx - px) || 1]; sides.push(-sides[0]);
    let target = null, side = sides[0];
    for (const s of sides) { const q = { x: px + s * reach, y: py }; if (!N.blockedAt(m.scene, q.x, q.y)) { target = q; side = s; break; } }
    if (!target) target = N.nearestFree(m.scene, px + side * reach, py);
    if (t - m.retarget > 220 || !m.path.length) { goTo(m, target); m.retarget = t; }
    const dist = Math.hypot(m.fx - target.x, m.fy - target.y);
    // Bote: só quando a bola ainda rola, a uma distância curta, uma vez por jogada.
    if (!m.pounced && speed > .05 && dist > 34 && dist < 80 && N.lineFree(m.scene, { x: m.fx, y: m.fy }, target) && Math.random() < .03) {
      m.stage = 3; m.start = t; m.from = { x: m.fx, y: m.fy }; m.to = target; m.pounced = true; m.dir = Math.sign(target.x - m.fx) || m.dir; m.facing = 'side';
      return 'crouch';
    }
    move(m, dt, dist > 50 ? .12 : .06, ctx);
    const bx = b.x + (-side) * 0, close = Math.hypot(m.fx - (b.x + side * reach), m.fy - b.y);
    if (close < 7 && speed < .07 && b.z < 2) {
      m.stage = 1; m.start = t; m.dir = -side; m.facing = 'side'; m.vx = m.vy = 0;
      m.hookFrom = { x: b.x, y: b.y }; b.vx = b.vy = 0;
      return 'reach';
    }
    if (e > 14000) { m.stage = 2; m.start = t; }       // segurança: não fica preso para sempre
    return moving(m) ? gaitPose(m) : 'sit';
  }
  if (m.stage === 1) {                                  // golpe de pata
    const contactT = REACH_MS * REACH_CONTACT, cx = m.fx + m.dir * reach, cy = m.fy;
    if (e < contactT) {                                 // a bola encaixa sob a pata até o contato
      const u = Math.min(1, e / contactT); b.vx = b.vy = 0;
      b.x = m.hookFrom.x + (cx - m.hookFrom.x) * u; b.y = m.hookFrom.y + (cy - m.hookFrom.y) * u;
    } else if (!m.kicked) {
      b.x = cx; b.y = cy;
      const k = N.kickDirection(m.scene, b, m.dir), power = rnd(.15, .34) * (k.room < 50 ? .6 : 1);
      b.vx = k.vx * power; b.vy = k.vy * power;
      if (Math.random() < .25) b.vz = rnd(.12, .2);
      m.kicked = true; m.hits++;
    }
    if (e > REACH_MS) {
      m.kicked = false; m.pounced = false; m.start = t;
      m.stage = m.hits >= m.maxHits ? 2 : 0; m.path = [];
    }
    return 'reach';
  }
  if (m.stage === 3) {                                  // bote em direção à bola
    const prep = 260, u = Math.max(0, Math.min(1, (e - prep) / 520));
    if (e < prep) return 'crouch';
    m.fx = m.from.x + (m.to.x - m.from.x) * u; m.fy = m.from.y + (m.to.y - m.from.y) * u;
    m.jump = 4 * 30 * u * (1 - u);
    if (u >= 1) { m.stage = 0; m.start = t; m.path = []; m.vx = m.vy = 0; }
    return 'jump';
  }
  // Fim: observa a bola parar e fica contente.
  m.dir = Math.sign(b.x - m.fx) || m.dir; m.facing = 'side';
  if (e > 2600 && speed < .01) { start(m, 'purr', t, ctx); m.hold = 2200; return 'purr'; }
  return e > 900 ? 'sit' : 'crouch';
}

// ---------- cachorro: buscar a bolinha ----------
function mouthOffset(m, ctx) {
  const d = N.depthAt(m.scene, m.fy), s = ([.76, .89, 1][ctx.age] || 1);
  return { dx: m.facing === 'side' ? m.dir * 30 * s * d : 0, z: (m.facing === 'back' ? 30 : 34) * s };
}
function throwBall(m, ctx) {
  const B = N.ballBounds(m.scene), b = m.ball;
  if (!b.thrown) { b.x = rnd(120, 200); b.y = B.y1 - 3; b.z = 24; }
  const tx = rnd(B.x0 + 20, B.x1 - 20), ty = rnd(B.y0 + 5, B.y0 + (B.y1 - B.y0) * .55), dx = tx - b.x, dy = ty - b.y, l = Math.hypot(dx, dy) || 1, sp = rnd(.2, .3);
  b.vx = dx / l * sp; b.vy = dy / l * sp * .8; b.vz = rnd(.18, .26); b.thrown = true;
}
function updateFetch(m, t, dt, ctx, e) {
  const b = m.ball;
  if (m.stage === 0) {                                  // "você" joga a bolinha
    if (!m.throwAt) { m.throwAt = t + 500; m.facing = 'front'; }
    if (t >= m.throwAt) { throwBall(m, ctx); m.throwAt = 0; m.stage = 4; m.start = t; m.path = []; }
    N.stepBall(m.scene, b, dt);
    return 'sit';
  }
  if (m.stage === 4) {                                  // corre atrás
    N.stepBall(m.scene, b, dt);
    const s = ([.76, .89, 1][ctx.age] || 1), d = N.depthAt(m.scene, b.y), side = Math.sign(m.fx - b.x) || 1;
    const target = N.nearestFree(m.scene, b.x + side * 30 * s * d, b.y);
    if (t - (m.retarget || 0) > 250 || !m.path.length) { goTo(m, target); m.retarget = t; }
    move(m, dt, .13, ctx);
    if (Math.hypot(m.fx - target.x, m.fy - target.y) < 8 && Math.hypot(b.vx, b.vy) < .06 && b.z < 3) { m.stage = 5; m.start = t; m.dir = -side; m.facing = 'side'; m.vx = m.vy = 0; }
    if (e > 12000) { m.stage = 5; m.start = t; }
    return moving(m) ? gaitPose(m) : 'sit';
  }
  if (m.stage === 5) {                                  // abaixa e pega com a boca
    const o = mouthOffset(m, ctx), u = Math.min(1, e / 380);
    b.vx = b.vy = 0; b.x += (m.fx + o.dx - b.x) * u; b.y = m.fy + .6; b.z = o.z * Math.max(0, (u - .6) / .4);
    if (u >= 1) { m.stage = 6; m.start = t; const B = N.SCENES[m.scene].bounds; goTo(m, N.nearestFree(m.scene, rnd(130, 190), B.y1 - 6)); }
    return 'crouch';
  }
  if (m.stage === 6) {                                  // traz de volta até você
    const done = move(m, dt, .09, ctx), o = mouthOffset(m, ctx);
    b.x = m.fx + o.dx; b.y = m.fy + (m.facing === 'back' ? -.6 : .6); b.z = o.z;
    if (done) { m.stage = 7; m.start = t; m.facing = 'front'; m.hits++; }
    return moving(m) ? gaitPose(m) : 'sit';
  }
  if (m.stage === 7) {                                  // solta na sua frente e espera abanando
    const u = Math.min(1, e / 300), B = N.ballBounds(m.scene);
    b.x = m.fx; b.y = Math.min(B.y1, m.fy + 4); b.z = 34 * (1 - u) * ([.76, .89, 1][ctx.age] || 1);
    if (e > 1300) { if (m.hits >= Math.min(m.maxHits, 6)) { start(m, 'purr', t, ctx); m.hold = 2200; return 'purr'; } m.stage = 0; m.start = t; }
    return 'sit';
  }
  return 'sit';
}
