// Navegação: caminhos nunca atravessam obstáculos e o animal sempre chega ao destino.
import * as N from '../nav.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FALHOU:', m); } };
for (const sc of ['garden', 'house']) for (let k = 0; k < 400; k++) {
  const a = N.randomFree(sc), b = N.randomFree(sc), p = N.findPath(sc, a, b);
  ok(p.length > 0, `${sc}: sem caminho`);
  let cur = a; for (const q of p) { ok(N.lineFree(sc, cur, q), `${sc}: trecho bloqueado`); cur = q; }
  const ag = { fx: a.x, fy: a.y, vx: 0, vy: 0, path: [...p], dir: 1, facing: 'side' }; let t = 0;
  while (!N.follow(sc, ag, 16, .12) && t < 20000) { t += 16; if (ag.stuck > 200) { ag.path = N.findPath(sc, { x: ag.fx, y: ag.fy }, p.at(-1)); ag.stuck = 0; } ok(!N.blockedAt(sc, ag.fx, ag.fy), `${sc}: animal dentro de obstáculo`); if (fails > 5) break; }
  ok(Math.hypot(ag.fx - p.at(-1).x, ag.fy - p.at(-1).y) < 2, `${sc}: não chegou`);
}
console.log(fails ? `nav: ${fails} falhas` : 'nav: ok'); process.exit(fails ? 1 : 0);
