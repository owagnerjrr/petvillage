// Vida selvagem: bichos aparecem conforme hora/clima, nunca viram NaN e o pet reage sem travar.
import assert from 'node:assert/strict';
import * as W from '../critters.js';
import * as B from '../brain.js';
const pet = B.createPet('garden'); B.enterScene(pet, 'garden', 0);
const cases = [[{ night: false, raining: false, temp: 25, season: 'summer' }, ['butterfly', 'bird', 'ants']], [{ night: true, raining: false, temp: 22, season: 'summer' }, ['firefly', 'moth']], [{ night: false, raining: true, temp: 20, season: 'summer' }, ['frog']]];
for (const [env, expect] of cases) {
  const w = W.createWorld(), seen = new Set(); let t = 0;
  for (let i = 0; i < 6000; i++) { t += 33; W.stepWorld(w, t, 33, { scene: 'garden', ...env }, [pet], () => {}); for (const c of w.list) { seen.add(c.type); for (const k of ['x', 'y', 'z']) assert.ok(Number.isFinite(c[k]), c.type + ' ' + k); } }
  for (const e of expect) assert.ok(seen.has(e), 'deveria aparecer ' + e);
  if (env.raining) assert.ok(!seen.has('butterfly') && !seen.has('ants'), 'sem borboletas nem formigas na chuva');
  W.stepWorld(w, t, 33, { scene: 'house', ...env }, [pet]); assert.equal(w.list.length, 0, 'dentro de casa não há bichos do jardim');
}
// Caçar uma presa real e observar: terminam sozinhos
for (const kind of ['cat', 'dog', 'fox', 'bat']) {
  const m = B.createPet('garden'); B.enterScene(m, 'garden', 0); let t = 0;
  const prey = W.spawn('mosquito', 0); prey.x = m.fx + 60; prey.y = m.fy; prey.fx = prey.x; prey.fy = prey.y;
  B.start(m, 'hunt', t, { scene: 'garden', kind, age: 2, prey, catchChance: 1 });
  for (let i = 0; i < 600 && m.beh === 'hunt'; i++) { t += 33; B.update(m, t, 33, { scene: 'garden', kind, age: 2 }); }
  assert.notEqual(m.beh, 'hunt', kind + ' terminou a caça'); assert.ok(prey.dead, kind + ' pegou o mosquito');
  const bird = W.spawn('bird', t); B.start(m, 'watch', t, { scene: 'garden', kind, age: 2, faceRef: bird, hold: 2000 });
  for (let i = 0; i < 200 && m.beh === 'watch'; i++) { t += 33; B.update(m, t, 33, { scene: 'garden', kind, age: 2 }); }
  assert.notEqual(m.beh, 'watch', kind + ' parou de observar');
}
console.log('critters ok');
// Boas-vindas, caixa e girar terminam sozinhos em todas as espécies
for (const kind of ['cat', 'dog', 'fox', 'rabbit', 'hamster', 'bird', 'bat']) {
  for (const [beh, extra, scene] of [['welcome', {}, 'garden'], ['spin', {}, 'garden'], ['box', { box: { x: 220, y: 428 } }, 'house']]) {
    if (beh === 'box' && (kind === 'bird' || kind === 'bat')) continue;
    const m = B.createPet(scene); B.enterScene(m, scene, 0); let t = 0;
    B.start(m, beh, t, { scene, kind, age: 2, ...extra });
    for (let i = 0; i < 900 && m.beh === beh; i++) { t += 33; B.update(m, t, 33, { scene, kind, age: 2 }); }
    assert.notEqual(m.beh, beh, kind + ' terminou ' + beh);
  }
}
console.log('comportamentos novos ok');
