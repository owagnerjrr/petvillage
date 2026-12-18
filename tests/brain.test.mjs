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
    if (!m.onBed && !['fly', 'wheel', 'roost'].includes(m.beh) && N.blockedAt(scene, m.fx, m.fy, { rx: 16, ry: 4 })) inside++;
    const mv = Math.hypot(m.fx - lx, m.fy - ly); lx = m.fx; ly = m.fy;
    if ((r.pose === 'walk' || r.pose === 'run') && mv < .01 && m.beh !== 'wheel') { still++; maxStill = Math.max(maxStill, still); } else still = 0;
  }
  if (inside > 30 || maxStill > 40) { bad++; console.log('PROBLEMA', kind, scene, age, 'dentro:', inside, 'andando parado:', maxStill); }
}
console.log(bad ? `brain: ${bad} falhas` : 'brain: ok'); process.exit(bad ? 1 : 0);
