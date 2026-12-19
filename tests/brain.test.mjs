// Comportamento: 10 minutos simulados por espécie, cenário e idade, sem erros, sem atravessar objetos.
import * as N from '../nav.js';
import * as B from '../brain.js';
let bad = 0;
for (const kind of ['cat', 'dog', 'fox', 'rabbit', 'hamster', 'bird', 'bat']) for (const scene of ['garden', 'house']) for (const age of [0, 2]) {
  const m = B.createPet(scene); let t = 1000; B.enterScene(m, scene, t);
  const ctx = { scene, kind, age, raining: false, night: age === 2, sick: false, cold: false, personality: { energy: Math.random(), curiosity: .8, affection: .9 }, mood: 'happy' };
  let inside = 0, still = 0, maxStill = 0, lx = m.fx, ly = m.fy;
  for (let i = 0; i < 36000; i++) {
    t += 16.7; if (i === 20000) ctx.raining = scene === 'garden'; if (i === 26000) ctx.raining = false;
    if (i % 9000 === 4500) B.trigger(m, 'play', t, ctx); if (i % 13000 === 7000) B.trigger(m, 'love', t, ctx); if (i % 17000 === 9000) B.trigger(m, 'food', t, ctx);
    const r = B.update(m, t, 16.7, ctx);
    if (!Number.isFinite(m.fx + m.fy + r.jump)) { console.log('NaN', kind, scene, m.beh); bad++; break; }
    if (!m.onBed && !['fly', 'wheel', 'roost'].includes(m.beh) && !(m.beh === 'airball' && m.stage < 2) && N.blockedAt(scene, m.fx, m.fy, { rx: 16, ry: 4 })) inside++;
    const mv = Math.hypot(m.fx - lx, m.fy - ly); lx = m.fx; ly = m.fy;
    if ((r.pose === 'walk' || r.pose === 'run') && mv < .01 && m.beh !== 'wheel') { still++; maxStill = Math.max(maxStill, still); } else still = 0;
  }
  if (inside > 30 || maxStill > 40) { bad++; console.log('PROBLEMA', kind, scene, age, 'dentro:', inside, 'andando parado:', maxStill); }
}
// Necessidades, cumprimento e pega-pega: terminam, não atravessam objetos e não geram NaN.
for (const kind of ['cat', 'dog', 'fox', 'rabbit', 'hamster']) for (const scene of ['garden', 'house']) {
  const ctx = { scene, kind, age: 1, raining: false, night: false, personality: { energy: .5, curiosity: .5, affection: .5 } };
  const a = B.createPet(scene), b = B.createPet(scene); let t = 1000; B.enterScene(a, scene, t); B.enterScene(b, scene, t);
  const q = N.randomFree(scene); b.fx = q.x; b.fy = q.y;
  for (let i = 0; i < 300; i++) { t += 16.7; B.update(a, t, 16.7, ctx); B.update(b, t, 16.7, ctx); }
  B.start(a, 'potty', t, ctx); let done = false;
  for (let i = 0; i < 900 && !done; i++) { t += 16.7; B.update(a, t, 16.7, ctx); done = a.pottyDone; }
  if (!done) { bad++; console.log('PROBLEMA potty não terminou', kind, scene); }
  B.start(b, 'run', t, ctx); B.start(a, 'chase', t, { ...ctx, target: b }); let greeted = false;
  for (let i = 0; i < 700; i++) { t += 16.7; B.update(a, t, 16.7, ctx); B.update(b, t, 16.7, ctx); if (a.beh === 'greet') greeted = true; if (!Number.isFinite(a.fx + a.fy + b.fx + b.fy)) { bad++; console.log('NaN social', kind); break; } if (!['wheel', 'fly', 'roost'].includes(a.beh) && !a.onBed && N.blockedAt(scene, a.fx, a.fy, { rx: 16, ry: 4 })) { bad++; console.log('PROBLEMA dentro de objeto (chase)', kind, scene); break; } }
  if (!greeted) { bad++; console.log('PROBLEMA chase não virou cumprimento', kind, scene); }
}
// Brincadeira no ar (morcego e calopsita): a bolinha aparece, é pega, solta e a brincadeira termina.
for (const kind of ['bat', 'bird']) for (const scene of ['garden', 'house']) {
  const ctx = { scene, kind, age: 2, raining: false, night: false, personality: { energy: .5, curiosity: .5, affection: .5 } };
  const m = B.createPet(scene); let t = 1000; B.enterScene(m, scene, t);
  B.start(m, 'nap', t, ctx); for (let i = 0; i < 400; i++) { t += 16.7; B.update(m, t, 16.7, ctx); }
  B.trigger(m, 'play', t, ctx); let carried = false, ended = false;
  for (let i = 0; i < 2400; i++) { t += 16.7; B.update(m, t, 16.7, ctx); if (m.carry) carried = true; if (m.beh !== 'airball') { ended = true; break; } if (!Number.isFinite(m.fx + m.fy + (m.ball?.x ?? 0) + (m.ball?.z ?? 0))) { bad++; console.log('NaN airball', kind); break; } }
  if (!carried || !ended) { bad++; console.log('PROBLEMA airball', kind, scene, { carried, ended }); }
}
console.log(bad ? `brain: ${bad} falhas` : 'brain: ok'); process.exit(bad ? 1 : 0);
