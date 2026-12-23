// Corrida de kart da Pet Village: pista em perspectiva (estilo "modo 7"), botões na tela.
// Modos: Grande Prêmio da semana (contra os "fantasmas" dos amigos), desafios entre amigos e corrida livre.
// Pistas e personagens são originais da Pet Village. O servidor confere cada corrida antes de valer.
import { drawPet } from './sprites.js';
import { connectLive } from './kart-live.js';
// Versão do código da corrida carregada neste aparelho. Antes de entrar numa sala ao vivo, confere se o servidor
// tem uma mais nova: com o app aberto há muito tempo, um celular ficava com o código antigo e não conectava.
const LIVE_FILES = ['/kart.js', '/kart-live.js', '/vendor/ably.min.js'];
const liveTags = () => Promise.all(LIVE_FILES.map(u => fetch(u, { method: 'HEAD', cache: 'no-store' }).then(r => r.ok ? (r.headers.get('etag') || r.headers.get('last-modified') || '') : '').catch(() => ''))).then(t => t.join('|'));
const loadedTags = liveTags();
import { TRACKS, TRACK_IDS, buildTrack, nearest, progressTracker, gridSpot, HW, VMAX, VBOOST, VOFF, LAPS, SAMPLE_MS, WORLD } from './kart-tracks.js';

const TEX = 1536, TS = WORLD / TEX, W = 320;
let R = 2;   // pixels por ponto da tela; aparelhos lentos usam 1,5
let MW = 240, F = MW * .95;   // resolução do chão (cai para 160 em aparelhos lentos)
const CAMH = 44, CAMD = 84, WALL = HW + 16, RUNOFF = 160, KART_W = 16, KART_H = KART_W * 150 / 128, HIT = 12;
const DUST = { grass: '#8fbf6a', sand: '#e9d29c', farm: '#a88458', snow: '#ffffff' };
const THEMES = {
  grass: { sky: ['#7cc8f2', '#d6f0ff'], hill: '#5d9e4a', hill2: '#7dbb5c', g1: '#6db24e', g2: '#66a948', out: '#5a9a41', road: '#8d8f98', line: '#e9e9ef', curb: '#d94b3f', scen: ['tree', 'tree', 'bush', 'flowerbush'] },
  sand: { sky: ['#5fc0ef', '#e2f6ff'], hill: '#e3c48a', hill2: '#7ccbe0', g1: '#f0d9a0', g2: '#ebd197', out: '#49b2d8', road: '#a59f97', line: '#fff7e6', curb: '#2f8fd1', scen: ['palm', 'palm', 'umbrella', 'shell'] },
  farm: { sky: ['#8fcff0', '#fff0d6'], hill: '#9fc46a', hill2: '#c9a86a', g1: '#8cbf5b', g2: '#7cae4e', out: '#8a6a42', road: '#b98e5c', line: '#f3e2bf', curb: '#f2a12f', scen: ['sunflower', 'carrot', 'hay', 'sunflower'] },
  snow: { sky: ['#a9c9e6', '#eef5fb'], hill: '#cfdced', hill2: '#ffffff', g1: '#eef4fb', g2: '#e4edf6', out: '#dae6f1', road: '#98a3b4', line: '#ffffff', curb: '#4a8fd8', scen: ['pine', 'pine', 'snowman', 'pine'] },
};
const CPU = [['Pipoca', 'dog', '#c98d55'], ['Fumaça', 'cat', '#9a9a9a'], ['Algodão', 'rabbit', '#f2ece2'], ['Brasa', 'fox', '#e0884a'], ['Tico', 'hamster', '#c99b69']];
const KART_COL = ['#e8463c', '#3f7fc9', '#4caf50', '#f2a12f', '#9b59d0', '#e05a9a'];
const fmt = ms => (ms / 1000).toFixed(2) + ' s';
const ord = n => n + 'º';
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// ---------- textura do chão (vista de cima) ----------
function buildTexture(tr, theme) {
  const T = THEMES[theme], cv = document.createElement('canvas'); cv.width = cv.height = TEX; const c = cv.getContext('2d'); c.scale(1 / TS, 1 / TS);   // 1 pixel da textura = 2 unidades do mundo
  c.fillStyle = T.g1; c.fillRect(0, 0, WORLD, WORLD);
  c.fillStyle = T.g2; for (let y = 0; y < WORLD; y += 128) c.fillRect(0, y, WORLD, 64);           // faixas de grama aparada / areia
  let h = 7; const rnd = () => (h = (Math.imul(h, 1103515245) + 12345) >>> 0) / 4294967296;
  if (theme === 'farm') { c.strokeStyle = 'rgba(110,80,40,.35)'; c.lineWidth = 10; for (let x = 0; x < WORLD; x += 36) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, WORLD); c.stroke(); } }
  // manchas suaves de cor (o chão deixa de ser liso)
  for (let i = 0; i < 260; i++) { const x = rnd() * WORLD, y = rnd() * WORLD, r = 40 + rnd() * 140; const g = c.createRadialGradient(x, y, 0, x, y, r); const dk = rnd() < .5; g.addColorStop(0, dk ? 'rgba(0,40,0,.07)' : 'rgba(255,255,220,.08)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  if (theme === 'sand') { c.strokeStyle = 'rgba(190,150,90,.18)'; c.lineWidth = 4; for (let i = 0; i < 900; i++) { const x = rnd() * WORLD, y = rnd() * WORLD; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 20, y - 8, x + 40, y); c.stroke(); } }   // ondinhas na areia
  if (theme === 'snow') { for (let i = 0; i < 140; i++) { const x = rnd() * WORLD, y = rnd() * WORLD; c.fillStyle = 'rgba(170,205,235,.25)'; c.beginPath(); c.ellipse(x, y, 30 + rnd() * 60, 14 + rnd() * 26, rnd() * 3, 0, 7); c.fill(); } }   // gelo
  if (theme === 'grass' || theme === 'farm') { c.strokeStyle = theme === 'grass' ? 'rgba(60,120,40,.5)' : 'rgba(90,130,50,.5)'; c.lineWidth = 3; for (let i = 0; i < 5000; i++) { const x = rnd() * WORLD, y = rnd() * WORLD; c.beginPath(); c.moveTo(x - 4, y - 6); c.lineTo(x, y + 2); c.lineTo(x + 4, y - 6); c.stroke(); } }   // tufinhos de grama
  for (let i = 0; i < 7000; i++) {                                                                 // pontinhos: flores, conchas, brilhos de neve
    const x = rnd() * WORLD, y = rnd() * WORLD;
    c.fillStyle = theme === 'grass' ? ['#fff6a8', '#ffffff', '#f7a8c4', '#4f9a3c'][i % 4] : theme === 'sand' ? ['#fff3d6', '#e2c07e', '#f7c9b0'][i % 3] : theme === 'farm' ? ['#6e9e43', '#a7cf6e', '#7a5a36'][i % 3] : ['#ffffff', '#cfe0f2'][i % 2];
    c.fillRect(x, y, 5, 5);
  }
  const path = () => { c.beginPath(); tr.pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath(); };
  c.lineJoin = c.lineCap = 'round';
  path(); c.strokeStyle = 'rgba(0,0,0,.08)'; c.lineWidth = HW * 2 + 70; c.stroke();
  path(); c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = HW * 2 + 34; c.stroke();
  path(); c.strokeStyle = '#f2f2f2'; c.lineWidth = HW * 2 + 12; c.stroke();
  // zebra vermelha e branca só nas curvas (nas retas a borda é branca)
  const curv = curvature(tr); c.lineCap = 'butt';
  for (let i = 0; i < tr.m; i++) {
    if (Math.abs(curv[i]) < 1 / 420) continue;
    const a = tr.pts[i], b = tr.pts[(i + 1) % tr.m];
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.strokeStyle = Math.floor(a.d / 16) % 2 ? T.curb : '#ffffff'; c.lineWidth = HW * 2 + 18; c.stroke();
  }
  c.lineCap = 'round';
  path(); c.strokeStyle = T.road; c.lineWidth = HW * 2; c.stroke();
  // asfalto com granulado, bordas mais escuras e marcas de pneu no traçado
  for (let i = 0; i < 26000; i++) { const p = tr.pts[(rnd() * tr.m) | 0], o = (rnd() - .5) * HW * 1.95; c.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)'; c.fillRect(p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, 4, 4); }
  for (const [o, al, lw] of [[HW - 6, .1, 12], [-(HW - 6), .1, 12], [22, .06, 8], [-22, .06, 8], [34, .05, 8], [-34, .05, 8]]) { c.beginPath(); tr.pts.forEach((p, i) => { const x = p.x - Math.sin(p.a) * o, y = p.y + Math.cos(p.a) * o; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.strokeStyle = `rgba(0,0,0,${al})`; c.lineWidth = lw; c.stroke(); }
  path(); c.strokeStyle = T.line; c.globalAlpha = .55; c.lineWidth = 2; c.setLineDash([24, 30]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
  // linha de chegada quadriculada
  const s = tr.pts[0]; c.save(); c.translate(s.x, s.y); c.rotate(s.a);
  for (let k = 0; k < 2; k++) for (let j = -6; j < 6; j++) { c.fillStyle = (j + k + 12) % 2 ? '#222' : '#fff'; c.fillRect(-8 + k * 8, j * HW / 6, 8, HW / 6); }
  c.restore();
  // turbos: setas amarelas no meio da pista
  for (const p of pads(tr)) { const q = tr.pts[p]; c.save(); c.translate(q.x, q.y); c.rotate(q.a); c.scale(1.4, 1.4); c.fillStyle = '#ffcf3a'; c.fillRect(-16, -18, 32, 36); c.fillStyle = '#ff7b22'; for (const dx of [-12, 1]) { c.beginPath(); c.moveTo(dx, -14); c.lineTo(dx + 11, 0); c.lineTo(dx, 14); c.lineTo(dx + 4, 0); c.closePath(); c.fill(); } c.restore(); }
  // "mipmaps": versões menores da textura para o chão lá longe não ficar chuviscando
  const mips = [{ data: new Uint32Array(c.getImageData(0, 0, TEX, TEX).data.buffer), n: TEX, k: 1 / TS }];
  let src = cv;
  for (let l = 1; l <= 3; l++) { const n = TEX >> l, m = document.createElement('canvas'); m.width = m.height = n; const mc = m.getContext('2d'); mc.imageSmoothingQuality = 'high'; mc.drawImage(src, 0, 0, n, n); mips.push({ data: new Uint32Array(mc.getImageData(0, 0, n, n).data.buffer), n, k: n / WORLD }); src = m; }
  const o = document.createElement('canvas').getContext('2d'); o.fillStyle = T.out; o.fillRect(0, 0, 1, 1);
  return { mips, out: new Uint32Array(o.getImageData(0, 0, 1, 1).data.buffer)[0] };
}
const pads = tr => [.14, .36, .58, .8].map(f => Math.round(tr.m * f));
// Curvatura (1/raio, com sinal: positivo = curva para a direita) em cada ponto da linha central.
const curvCache = new WeakMap();
function curvature(tr) {
  if (curvCache.has(tr)) return curvCache.get(tr);
  const k = 10, out = tr.pts.map((p, i) => { const a = tr.pts[(i - k + tr.m) % tr.m].a, b = tr.pts[(i + k) % tr.m].a; return angDiff(a, b) / (2 * k * 4); });
  curvCache.set(tr, out); return out;
}

// ---------- desenhos (pré-renderizados uma vez) ----------
// Kart baixinho visto de trás (piloto aparecendo do peito para cima, rodas grandes atrás),
// com 3 posições de volante (esquerda, reto, direita) e 2 fases das rodas girando.
function kartFrame(look, col, steer, phase, ghost) {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 150; const c = cv.getContext('2d');
  const ink = '#3a2a22', rr = (x, y, w, h, r, f) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = f; c.fill(); c.lineWidth = 3; c.strokeStyle = ink; c.stroke(); };
  const dark = shade(col, -.28);
  // rodas da frente (atrás do piloto), viradas para o lado da curva
  for (const sx of [-1, 1]) { c.save(); c.translate(64 + sx * 44 + steer * 4, 100); c.transform(1, 0, steer * .35, 1, 0, 0); rr(-8, -10, 16, 20, 5, '#2b2b30'); c.restore(); }
  // volante e piloto, inclinando para o lado da curva
  c.save(); c.translate(64 + steer * 5, 122); c.rotate(steer * .17); c.scale(.86, .86);
  try { drawPet(c, { ...look, x: 0, y: -62, dir: 1, facing: 'back', pose: 'sit', mood: 'happy', elapsed: 0 }); } catch { }
  c.restore();
  for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(64 + sx * 22, 128); c.lineTo(64 + sx * 22, 98); c.quadraticCurveTo(64 + sx * 30, 88, 64 + sx * 40, 92); c.lineTo(64 + sx * 40, 128); c.closePath(); c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = ink; c.stroke(); }   // laterais
  rr(38, 100, 52, 14, 6, dark);                                                               // encosto do banco
  rr(24, 106, 80, 28, 10, col);                                                               // carroceria traseira
  c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(34, 112, 60, 4);
  c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 121, 6, 0, 7); c.fill(); c.fillStyle = col; c.fillRect(62, 117, 4, 8);   // número
  // rodas traseiras grandes com a banda de rodagem girando
  for (const x of [4, 98]) {
    rr(x, 102, 26, 42, 8, '#2b2b30');
    c.save(); c.beginPath(); c.roundRect(x + 2, 104, 22, 38, 6); c.clip(); c.fillStyle = '#4a4a52';
    for (let y = 100 + phase * 6; y < 146; y += 12) c.fillRect(x, y, 26, 4); c.restore();
  }
  rr(22, 128, 84, 10, 4, '#5b5f6b');                                                          // para-choque
  for (const x of [46, 82]) { c.beginPath(); c.arc(x, 140, 5, 0, 7); c.fillStyle = '#8c909b'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = ink; c.stroke(); c.fillStyle = '#2b2b30'; c.beginPath(); c.arc(x, 140, 2, 0, 7); c.fill(); }   // escapamentos
  deco(c, look.species, col, dark, phase, steer, rr, ink);
  if (ghost) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(190,220,255,.35)'; c.fillRect(0, 0, 128, 150); }
  return cv;
}
// Personalidade de cada kart: enfeites da espécie e emblema na traseira.
const EMBLEM = { cat: '🐟', dog: '🦴', fox: '🔥', rabbit: '🥕', hamster: '🌻', bird: '🪶', bat: '🦇' };
function deco(c, kind, col, dark, phase, steer, rr, ink) {
  const poly = (pts, f) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = f; c.fill(); c.lineWidth = 2.5; c.strokeStyle = ink; c.stroke(); };
  c.textAlign = 'center'; c.textBaseline = 'middle';
  // emblema da espécie no lugar do número
  c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 121, 8, 0, 7); c.fill(); c.lineWidth = 2; c.strokeStyle = ink; c.stroke();
  c.font = '10px system-ui'; c.fillText(EMBLEM[kind] || '⭐', 64, 122);
  if (kind === 'cat') { for (const sx of [-1, 1]) poly([[64 + sx * 26, 108], [64 + sx * 40, 108], [64 + sx * 37, 92]], col); }                       // orelhinhas atrás
  else if (kind === 'dog') { rr(18, 127, 92, 11, 5, '#f3ead8'); for (const x of [18, 110]) { c.beginPath(); c.arc(x, 128, 5, 0, 7); c.arc(x, 137, 5, 0, 7); c.fillStyle = '#f3ead8'; c.fill(); c.stroke(); } }   // para-choque de osso
  else if (kind === 'fox') { for (const sx of [-1, 1]) { c.fillStyle = '#ffcf3a'; c.beginPath(); c.moveTo(64 + sx * 26, 128); c.quadraticCurveTo(64 + sx * 34, 112, 64 + sx * 30, 100); c.quadraticCurveTo(64 + sx * 38, 112, 64 + sx * 40, 126); c.closePath(); c.fill(); } }   // chamas nas laterais
  else if (kind === 'rabbit') { for (const sx of [-1, 1]) { c.save(); c.translate(64 + sx * 34, 104); c.rotate(sx * .25); rr(-4, -20, 8, 22, 4, col); c.fillStyle = '#f7b6c8'; c.fillRect(-1.5, -16, 3, 14); c.restore(); }   // aerofólio de orelhas
    for (const x of [46, 82]) poly([[x - 5, 136], [x + 5, 136], [x, 148]], '#f0892e'); }                                                       // escapamentos de cenoura
  else if (kind === 'hamster') { c.save(); c.translate(64, 96); rr(-30, -4, 60, 8, 4, dark); c.restore(); for (const sx of [-1, 1]) rr(64 + sx * 26 - 3, 96, 6, 12, 2, dark); }   // aerofólio
  else if (kind === 'bird') { for (const sx of [-1, 1]) { c.save(); c.translate(64 + sx * 32, 110); c.scale(sx, 1); poly([[0, 0], [16, -12], [12, -4], [20, -6], [14, 2], [20, 2], [8, 8]], '#fff6e0'); c.restore(); } }   // asinhas
  else if (kind === 'bat') { c.save(); c.translate(64, 98); poly([[-44, 0], [-30, -12], [-22, -4], [-12, -10], [0, -2], [12, -10], [22, -4], [30, -12], [44, 0], [30, 4], [-30, 4]], '#3a3346'); c.restore(); }   // aerofólio de asa de morcego
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v + (k < 0 ? v * k : (255 - v) * k)))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join(''); }
function kartFrame3D(look, col, yaw, phase, ghost) {
  const cv = document.createElement('canvas'); cv.width = 200; cv.height = 150; const c = cv.getContext('2d');
  const ink = '#3a2a22', dark = shade(col, -.3), light = shade(col, .25), kind = look.species;
  const S = 70, PH = .42, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(PH), sp = Math.sin(PH), OX = 100, OY = 128;
  const P = (x, y, z) => { const X = x * cy + y * sy, Y = -x * sy + y * cy; return [OX + X * S, OY - (z * cp + Y * sp) * S, Y]; };
  const items = [];
  // caixa [x0,x1]×[y0,y1]×[z0,z1] (x: direita, y: frente, z: para cima), com cores de cima, lados e traseira/frente
  const box = (x0, x1, y0, y1, z0, z1, top, side, end, extra) => {
    const v = (x, y, z) => P(x, y, z), faces = [
      { n: [0, 0, 1], q: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], f: top },
      { n: [0, -1, 0], q: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], f: end, back: true },
      { n: [0, 1, 0], q: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], f: end },
      { n: [-1, 0, 0], q: [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], f: side },
      { n: [1, 0, 0], q: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], f: side }];
    for (const fc of faces) {
      const nY = -fc.n[0] * sy + fc.n[1] * cy; if (fc.n[2] <= 0 && nY > -0.02) continue;
      const pts = fc.q.map(q => v(...q)), d = pts.reduce((a, p) => a + p[2], 0) / 4 - (fc.n[2] > 0 ? .001 : 0);
      items.push({ d, draw: () => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fillStyle = fc.f; c.fill(); c.lineWidth = 2.2; c.lineJoin = 'round'; c.strokeStyle = ink; c.stroke(); if (fc.back && extra) extra(pts); } });
    }
  };
  // roda: cilindro deitado (eixo x), desenhado como a face lateral (elipse) + banda de rodagem
  const wheel = (x, y, r, w) => {
    const side = x > 0 ? 1 : -1, ox = x + side * w / 2, ix = x - side * w / 2;
    const ring = (xx) => Array.from({ length: 14 }, (_, k) => { const a = k / 14 * Math.PI * 2; return P(xx, y + Math.cos(a) * r, r + Math.sin(a) * r); });
    const outer = ring(ox), inner = ring(ix), d = (outer.reduce((a, p) => a + p[2], 0) + inner.reduce((a, p) => a + p[2], 0)) / 28;
    items.push({ d: d + .02, draw: () => {
      // banda: casca convexa das duas elipses
      const all = [...outer, ...inner].map(p => [p[0], p[1]]), hull = convexHull(all);
      c.beginPath(); hull.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fillStyle = '#2b2b30'; c.fill(); c.lineWidth = 2.2; c.strokeStyle = ink; c.stroke();
      c.strokeStyle = '#4a4a52'; c.lineWidth = 2; for (let k = phase; k < 14; k += 3) { const a = outer[k], b = inner[k]; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      if (Math.abs(sy) > .12) { const f = sy * side > 0 ? outer : inner; c.beginPath(); f.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fillStyle = '#3a3a42'; c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.stroke();
        const cx = f.reduce((a, p) => a + p[0], 0) / 14, cyy = f.reduce((a, p) => a + p[1], 0) / 14; c.fillStyle = '#b9bdc8'; c.beginPath(); c.ellipse(cx, cyy, Math.max(1.5, r * S * .35 * Math.abs(sy)), r * S * .35, 0, 0, 7); c.fill(); }
    } });
  };
  const emblem = pts => { const x = (pts[0][0] + pts[1][0]) / 2, y = (pts[0][1] + pts[3][1]) / 2, w = Math.abs(pts[1][0] - pts[0][0]); if (w < 14) return; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); c.lineWidth = 2; c.strokeStyle = ink; c.stroke(); c.font = '9px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(EMBLEM[kind] || '⭐', x, y + .5); };
  const sidePod = kind === 'fox' ? '#ffb02e' : kind === 'bird' ? '#fff6e0' : col;
  box(-.52, .52, -.8, .8, .1, .2, '#4b4f5a', '#3b3e47', '#3b3e47');                               // chassi
  box(-.48, .48, -.72, -.12, .14, .4, col, dark, col, emblem);                                      // carroceria traseira com o emblema
  for (const sx of [-1, 1]) box(sx > 0 ? .3 : -.5, sx > 0 ? .5 : -.3, -.12, .42, .14, .34, light, sidePod, sidePod);   // laterais
  box(-.22, .22, .42, .84, .14, .3, col, dark, light);                                              // bico
  box(-.6, .6, -.88, -.76, .1, .24, kind === 'dog' ? '#f3ead8' : '#6b6f7a', '#55585f', kind === 'dog' ? '#f3ead8' : '#8c909b');   // para-choque
  box(-.24, .24, -.2, -.1, .36, .52, dark, shade(col, -.45), dark);                                 // encosto
  for (const sx of [-1, 1]) { wheel(sx * .72, -.45, .3, .3); wheel(sx * .62, .58, .2, .2); }
  for (const sx of [-1, 1]) box(sx * .18 - .05, sx * .18 + .05, -.94, -.86, .12, .22, '#8c909b', '#6b6f7a', '#2b2b30');   // escapamentos
  if (kind === 'cat') for (const sx of [-1, 1]) box(sx * .26 - .06, sx * .26 + .06, -.7, -.6, .52, .66, col, dark, dark);
  if (kind === 'rabbit') for (const sx of [-1, 1]) box(sx * .2 - .05, sx * .2 + .05, -.74, -.66, .52, .95, col, dark, '#f7b6c8');
  if (kind === 'hamster' || kind === 'bat') { for (const sx of [-1, 1]) box(sx * .25 - .03, sx * .25 + .03, -.82, -.76, .3, .6, '#55585f', '#55585f', '#55585f'); box(-.55, .55, -.88, -.7, .6, .66, kind === 'bat' ? '#3a3346' : dark, kind === 'bat' ? '#2b2533' : shade(col, -.45), kind === 'bat' ? '#3a3346' : dark); }
  if (kind === 'bird') for (const sx of [-1, 1]) box(sx > 0 ? .5 : -.72, sx > 0 ? .72 : -.5, -.2, .2, .3, .34, '#fff6e0', '#e9dcc0', '#e9dcc0');
  // piloto sentado bem dentro do kart, de costas (como no desenho reto)
  const [px, py, pd] = P(0, -.02, .36);
  items.push({ d: pd, draw: () => { c.save(); c.translate(px, py); c.scale(.86, .86); try { drawPet(c, { ...look, x: 0, y: -50, dir: 1, facing: 'back', pose: 'sit', mood: 'happy', elapsed: 0 }); } catch { } c.restore(); } });
  items.sort((a, b) => b.d - a.d); for (const it of items) it.draw();
  if (ghost) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(190,220,255,.35)'; c.fillRect(0, 0, 128, 150); }
  const an = P(0, -.45, 0); cv.anchor = [an[0], an[1]]; cv.wheels = [-1, 1].map(sx => { const q = P(sx * .74, -.45 - .26, .04); return [q[0], q[1]]; });
  return cv;
}
function convexHull(p) {
  p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
const DYAWS = [-.62, -.36, .36, .62];   // ângulos do kart virado durante a derrapagem
function kartSprites(look, col, ghost) {
  const flat = [-1, 0, 1].map(st => [0, 1].map(ph => { const cv = kartFrame(look, col, st, ph, ghost); cv.anchor = [64, 145.5]; cv.wheels = [[17, 145], [111, 145]]; return cv; }));
  flat.turned = DYAWS.map(y => [0, 1].map(ph => kartFrame3D(look, col, y, ph, ghost)));
  return flat;
}
// Itens desenhados uma vez numa imagem (assim nunca saem transparentes, qualquer que seja a cor de preenchimento atual).
const EMO = {};
// Nome do piloto em cima do kart: desenhado uma vez (em 3x) e reaproveitado.
const TAGS = {};
function nameTag(name, ghost) { const k = (ghost ? 'g|' : 'n|') + name; if (TAGS[k]) return TAGS[k]; const cv = document.createElement('canvas'), c = cv.getContext('2d'); c.font = '700 30px system-ui';
  cv.width = Math.ceil(c.measureText(name).width + 18); cv.height = 42; c.font = '700 30px system-ui'; c.textAlign = 'center'; c.lineWidth = 9; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,.55)'; c.strokeText(name, cv.width / 2, 33); c.fillStyle = ghost ? '#cfe4ff' : '#fff'; c.fillText(name, cv.width / 2, 33); return (TAGS[k] = cv); }
function emoji(ch) { if (EMO[ch]) return EMO[ch]; const cv = document.createElement('canvas'); cv.width = cv.height = 72; const c = cv.getContext('2d'); c.fillStyle = '#000'; c.font = '58px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 36, 40); return (EMO[ch] = cv); }
// Caixa-surpresa: cubinho colorido com uma patinha, brilhando.
function boxSprite() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 96; const c = cv.getContext('2d'), ink = '#3f3328';
  const g = c.createLinearGradient(0, 8, 0, 88); g.addColorStop(0, '#ffe58a'); g.addColorStop(.5, '#ffb84d'); g.addColorStop(1, '#ff7fa8');
  c.beginPath(); c.roundRect(8, 8, 80, 80, 16); c.fillStyle = g; c.fill(); c.lineWidth = 5; c.strokeStyle = ink; c.stroke();
  c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.roundRect(16, 14, 64, 18, 8); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(48, 58, 15, 12, 0, 0, 7); c.fill(); for (const [x, y] of [[30, 38], [42, 32], [55, 32], [67, 38]]) { c.beginPath(); c.ellipse(x, y, 6, 7, 0, 0, 7); c.fill(); }   // patinha
  c.fillStyle = '#e8463c'; c.font = '900 22px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 48, 60);
  return cv;
}
function scenerySprite(kind) {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 192; const c = cv.getContext('2d'), ink = '#3f3328'; c.scale(2, 2);   // desenhado em resolução dobrada (mais nítido de perto)
  const ov = (x, y, rx, ry, f) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fillStyle = f; c.fill(); c.lineWidth = 2.5; c.strokeStyle = ink; c.stroke(); };
  const rect = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); c.lineWidth = 2.5; c.strokeStyle = ink; c.strokeRect(x, y, w, h); };
  const tri = (pts, f) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = f; c.fill(); c.lineWidth = 2.5; c.strokeStyle = ink; c.stroke(); };
  if (kind === 'chevL' || kind === 'chevR') {
    cv.width = 128; cv.height = 128; c.scale(2, 2); const dir = kind === 'chevR' ? 1 : -1;
    rect(29, 40, 6, 24, '#6b6f7a'); c.beginPath(); c.roundRect(4, 6, 56, 36, 6); c.fillStyle = '#ffd34d'; c.fill(); c.lineWidth = 3; c.strokeStyle = ink; c.stroke();
    c.fillStyle = '#2b2b30'; for (const ox of [-12, 4]) { c.beginPath(); c.moveTo(32 + dir * (ox - 6), 12); c.lineTo(32 + dir * (ox + 6), 24); c.lineTo(32 + dir * (ox - 6), 36); c.lineTo(32 + dir * (ox - 1), 24); c.closePath(); c.fill(); }
    return cv;
  }
  if (kind === 'gantry') {
    cv.width = 512; cv.height = 192; c.scale(2, 2);
    for (const x of [8, 236]) rect(x, 24, 12, 72, '#e9e9ef');
    c.beginPath(); c.roundRect(4, 6, 248, 30, 8); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3; c.strokeStyle = ink; c.stroke();
    c.save(); c.clip(); for (let x = 0; x < 256; x += 12) for (let y = 0; y < 2; y++) { c.fillStyle = (x / 12 + y) % 2 ? '#2b2b30' : '#fff'; c.fillRect(x, 6 + y * 6, 12, 6); } c.restore();
    c.fillStyle = '#e8463c'; c.fillRect(70, 20, 116, 14); c.fillStyle = '#fff'; c.font = '900 12px system-ui'; c.textAlign = 'center'; c.fillText('PET VILLAGE GP', 128, 31);
    return cv;
  }
  if (kind === 'tree') { rect(27, 58, 10, 36, '#8a5a35'); ov(32, 38, 26, 26, '#4f9a3c'); ov(22, 30, 11, 10, '#6bb84f'); ov(40, 46, 9, 7, '#43862f'); }
  else if (kind === 'bush' || kind === 'flowerbush') { ov(32, 76, 28, 18, '#4f9a3c'); if (kind === 'flowerbush') for (const [x, y, f] of [[20, 70, '#f7a8c4'], [36, 64, '#fff6a8'], [46, 76, '#f7a8c4'], [28, 82, '#ffffff']]) ov(x, y, 4, 4, f); }
  else if (kind === 'palm') { c.strokeStyle = ink; c.lineWidth = 9; c.beginPath(); c.moveTo(30, 94); c.quadraticCurveTo(26, 50, 36, 22); c.stroke(); c.strokeStyle = '#a7743f'; c.lineWidth = 5; c.stroke(); for (const a of [-2.6, -2, -1.2, -.5, .2]) tri([[36, 22], [36 + Math.cos(a) * 28, 22 + Math.sin(a) * 18 + 10], [36 + Math.cos(a + .25) * 22, 22 + Math.sin(a + .25) * 14 + 4]], '#4fa64a'); ov(34, 26, 4, 4, '#7a5230'); }
  else if (kind === 'umbrella') { rect(30, 40, 4, 54, '#ddd'); tri([[4, 42], [32, 14], [60, 42]], '#f06a5a'); tri([[18, 42], [32, 14], [32, 42]], '#fff6e6'); tri([[46, 42], [32, 14], [60, 42]], '#fff6e6'); }
  else if (kind === 'shell') { ov(32, 80, 18, 12, '#f7c9b0'); for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(32, 90); c.lineTo(32 + k * 8, 70); c.strokeStyle = '#d99a80'; c.lineWidth = 2; c.stroke(); } }
  else if (kind === 'sunflower') { rect(30, 40, 4, 54, '#5f9e4a'); tri([[32, 70], [14, 60], [30, 76]], '#5f9e4a'); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; ov(32 + Math.cos(a) * 13, 30 + Math.sin(a) * 13, 6, 6, '#f6c73a'); } ov(32, 30, 9, 9, '#7a4a25'); }
  else if (kind === 'carrot') { tri([[22, 62], [42, 62], [32, 94]], '#f0892e'); for (const dx of [-8, 0, 8]) tri([[32, 62], [32 + dx - 4, 40], [32 + dx + 4, 42]], '#5fae4a'); }
  else if (kind === 'hay') { c.beginPath(); c.roundRect(6, 60, 52, 34, 8); c.fillStyle = '#e8c35a'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = ink; c.stroke(); c.fillStyle = '#c99b3a'; c.fillRect(6, 72, 52, 4); c.fillRect(6, 84, 52, 3); }
  else if (kind === 'pine') { rect(28, 78, 8, 16, '#7a5230'); tri([[6, 82], [32, 44], [58, 82]], '#2f7a52'); tri([[12, 60], [32, 24], [52, 60]], '#358a5c'); tri([[18, 38], [32, 6], [46, 38]], '#3c9866'); c.fillStyle = '#fff'; c.fillRect(24, 10, 16, 5); c.fillRect(14, 50, 12, 4); c.fillRect(38, 70, 14, 4); }
  else if (kind === 'snowman') { ov(32, 76, 20, 18, '#ffffff'); ov(32, 48, 14, 13, '#ffffff'); c.fillStyle = ink; c.fillRect(27, 45, 3, 3); c.fillRect(35, 45, 3, 3); tri([[32, 50], [44, 52], [32, 53]], '#f0892e'); rect(22, 30, 20, 6, '#3a3a44'); rect(26, 18, 12, 12, '#3a3a44'); }
  return cv;
}
const SCEN_H = { chevL: 22, chevR: 22, gantry: 52, tree: 80, bush: 40, flowerbush: 40, palm: 90, umbrella: 62, shell: 26, sunflower: 66, carrot: 40, hay: 40, pine: 92, snowman: 54 };

// Até onde o kart pode sair da pista de cada lado (área de escape até as árvores). Onde dois trechos da pista
// ficam perto, o limite para no meio do caminho, para ninguém atravessar para o outro trecho.
const wallCache = new WeakMap();
function walls(tr) {
  if (wallCache.has(tr)) return wallCache.get(tr);
  const cell = 120, grid = new Map(), key = (x, y) => (x / cell | 0) * 4096 + (y / cell | 0), far = HW + RUNOFF;
  tr.pts.forEach((p, i) => { const k = key(p.x, p.y); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const other = (x, y, i) => { let best = 1e9; const cx = x / cell | 0, cy = y / cell | 0;
    for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) for (const j of grid.get((cx + dx) * 4096 + cy + dy) || []) { let a = Math.abs(tr.pts[i].d - tr.pts[j].d); a = Math.min(a, tr.len - a); if (a < 900) continue; const d = Math.hypot(tr.pts[j].x - x, tr.pts[j].y - y); if (d < best) best = d; }
    return best; };
  const out = new Float32Array(tr.m * 2);
  for (let i = 0; i < tr.m; i += 4) {
    const p = tr.pts[i], nx = -Math.sin(p.a), ny = Math.cos(p.a);
    for (const [si, s2] of [[0, -1], [1, 1]]) { let w = far; for (let d = HW; d <= far; d += 12) { if (other(p.x + nx * d * s2, p.y + ny * d * s2, i) <= d + 6) { w = Math.max(HW + 20, d - 26); break; } } out[i * 2 + si] = w; }
  }
  for (let i = 0; i < tr.m; i++) if (i % 4) { const a = i - i % 4, b = (a + 4) % tr.m, u = (i % 4) / 4; for (const si of [0, 1]) out[i * 2 + si] = Math.min(out[a * 2 + si], out[b * 2 + si]) + 0 * u; }
  wallCache.set(tr, out); return out;
}
const wallAt = (tr, i, lat) => walls(tr)[i * 2 + (lat > 0 ? 1 : 0)];
function placeScenery(tr, theme) {
  const list = [], kinds = THEMES[theme].scen, curv = curvature(tr);
  // placas de seta no lado de fora das curvas, avisando para onde a pista vira
  let lastD = -1e9;
  for (let i = 0; i < tr.m; i += 2) {
    const k = curv[i]; if (Math.abs(k) < 1 / 260) continue;
    const p = tr.pts[i]; if (p.d - lastD < 110) continue; lastD = p.d;
    const side = k > 0 ? -1 : 1, d = HW + 46, x = p.x - Math.sin(p.a) * d * side, y = p.y + Math.cos(p.a) * d * side;
    if (nearest(tr, x, y).dist < HW + 36) continue;
    list.push({ x, y, kind: k > 0 ? 'chevR' : 'chevL' });
  }
  { const p = tr.pts[0]; list.push({ x: p.x, y: p.y, kind: 'gantry', a: p.a }); }   // pórtico da largada
  let h = 99; const rnd = () => (h = (Math.imul(h, 1103515245) + 12345) >>> 0) / 4294967296;
  for (let k = 0, base = list.length; k < 900 && list.length < base + 320; k++) {
    const i = (rnd() * tr.m) | 0, p = tr.pts[i], side = rnd() < .5 ? -1 : 1, d = wallAt(tr, i, side) + 18 + (rnd() < .5 ? rnd() * 40 : rnd() * 240);   // árvores começam onde acaba a área de escape
    const x = p.x - Math.sin(p.a) * d * side, y = p.y + Math.cos(p.a) * d * side;
    if (x < 20 || y < 20 || x > WORLD - 20 || y > WORLD - 20) continue; { const nn = nearest(tr, x, y), pp = tr.pts[nn.i], lt = (x - pp.x) * -Math.sin(pp.a) + (y - pp.y) * Math.cos(pp.a); if (Math.abs(lt) < wallAt(tr, nn.i, lt) + 12) continue; }
    if (list.some(s => Math.hypot(s.x - x, s.y - y) < 55)) continue;
    list.push({ x, y, kind: kinds[(rnd() * kinds.length) | 0] });
  }
  return list;
}

// ---------- jogo ----------
export function openKart({ pet, me = 'Você', online, call, petLook, onCoins, onInventory, sound, engine, liveRoom }) {
  const box = document.createElement('div'); box.className = 'mgbox';
  const cv = document.createElement('canvas'); cv.className = 'hd'; const c = cv.getContext('2d');
  const panel = document.createElement('div'); panel.className = 'mgpanel'; box.append(cv, panel); document.body.append(box);
  const toastEl = document.getElementById('toast'); if (toastEl) toastEl.style.visibility = 'hidden';   // avisos do jardim não cobrem a corrida
  const m7 = document.createElement('canvas'), mc = m7.getContext('2d');
  let LH = 568, MH = 284, HZ = 96, img = null, buf = null, lowQ = (() => { try { return localStorage.getItem('pv-kart-lq') === '1'; } catch { return false; } })(), slowT = 0;
  const fit = () => {
    const r = box.getBoundingClientRect(); LH = Math.min(900, Math.max(480, Math.round(W * r.height / Math.max(1, r.width))));
    R = lowQ ? 1.5 : 2; cv.width = Math.round(W * R); cv.height = Math.round(LH * R); c.setTransform(R, 0, 0, R, 0, 0);
    MW = lowQ ? 160 : 240; F = MW * .95; MH = Math.round(LH * MW / W); HZ = Math.round(MH * .28); m7.width = MW; m7.height = MH; img = mc.createImageData(MW, MH); buf = new Uint32Array(img.data.buffer);
  };
  fit(); addEventListener('resize', fit);
  const back = document.createElement('button'); back.className = 'mgback'; back.textContent = '✕ Sair'; back.hidden = true;
  back.style.cssText = 'top:calc(env(safe-area-inset-top) + 10px);bottom:auto;left:10px'; box.append(back);
  let liveNet = null;
  let st = 'menu', raf = 0, closed = false, home = null, race = null, keys = { l: 0, r: 0 }, touches = new Map();
  const close = () => { closed = true; try { leaveRoom(); } catch { } try { liveNet?.close(); } catch { } liveNet = null; if (toastEl) toastEl.style.visibility = ''; cancelAnimationFrame(raf); engine?.(-1); removeEventListener('resize', fit); removeEventListener('keydown', kd); removeEventListener('keyup', ku); box.remove(); };
  const btn = (txt, fn, main) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = fn; if (main) b.style.cssText = 'background:#5aa55a;color:#fff;font-weight:700;flex:1'; return b; };
  const el = (tag, txt, css) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (css) e.style.cssText = css; return e; };
  function show(title, text, buttons, extra) {
    panel.replaceChildren(); panel.hidden = false; const d = el('div'), row = el('div', null, 'display:flex;gap:8px;flex-wrap:wrap');
    d.style.cssText = 'max-height:calc(100% - 20px);overflow:auto'; d.append(el('h2', title)); if (text) d.append(el('p', text)); if (extra) d.append(extra); row.append(...buttons); d.append(row); panel.append(d);
  }
  back.onclick = () => {
    if (!race || st !== 'race') return; st = 'paused'; engine?.(-1);
    show('Sair da corrida?', 'A corrida não vai valer se você sair agora.', [btn('Continuar', () => { panel.hidden = true; st = 'race'; race.last = performance.now(); }, true), btn('Sair', () => { race = null; menu(); })]);
  };
  // ----- controles: metade esquerda/direita da tela (com botões desenhados) e setas do teclado -----
  const side = e => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width < .5 ? 'l' : 'r'; };
  const itemBtn = () => [W / 2, LH - 74];
  cv.addEventListener('pointerdown', e => { if (st !== 'race') return; e.preventDefault();
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * LH, [bx, by] = itemBtn();
    if (Math.hypot(x - bx, y - by) < 40) { if (race) race.useItem = true; return; }   // botão do item, no meio embaixo
    try { cv.setPointerCapture(e.pointerId); } catch { } touches.set(e.pointerId, side(e)); });
  cv.addEventListener('pointermove', e => { if (touches.has(e.pointerId)) touches.set(e.pointerId, side(e)); });
  const up = e => touches.delete(e.pointerId); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  const kd = e => { if ((e.key === ' ' || e.key === 'ArrowUp') && race) race.useItem = true; if (e.key === 'ArrowLeft' || e.key === 'a') keys.l = 1; if (e.key === 'ArrowRight' || e.key === 'd') keys.r = 1; };
  const ku = e => { if (e.key === 'ArrowLeft' || e.key === 'a') keys.l = 0; if (e.key === 'ArrowRight' || e.key === 'd') keys.r = 0; };
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  const input = () => { let l = keys.l, r = keys.r; for (const s of touches.values()) s === 'l' ? l = 1 : r = 1; return r - l; };

  // ----- menu -----
  async function menu() {
    if (liveNet) { liveNet.close(); liveNet = null; }
    st = 'menu'; back.hidden = true; race = null; drawIdle();
    if (online) {
      show('🏎️ Corrida de Kart', 'Carregando…', []);
      try { home = await call('kart_home'); } catch (e) { home = null; }
      if (closed || st !== 'menu') return;
      if (home?.prize) { const p = home.prize, name = { capacete_ouro: 'Capacete dourado 🏆', oculos: 'Óculos de piloto 🥽', capacete: 'Capacete de corrida ⛑️' }[p.item] || '';
        onInventory?.(); show(`${ord(p.place)} lugar no GP da semana passada!`, p.item ? `Você ganhou o ${name}. Ele já está na mochila, em Itens.` : `Você já tinha esse prêmio, então ganhou +${p.coins} 🪙.`, [btn('Oba!', () => { home.prize = null; menu(); }, true)]); return; }
    }
    const extra = el('div', null, 'display:grid;gap:8px');
    const card = (bg, html, fn) => { const b = el('button', null, `display:grid;gap:2px;text-align:left;background:${bg};border-radius:14px;padding:10px 12px`); b.innerHTML = html; b.onclick = fn; return b; };
    const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    if (home) {
      const T = TRACKS[home.track];
      extra.append(card('#fff1c9', `<strong>🏆 Grande Prêmio da semana</strong><small>${T.icon} ${esc(T.name)} · até domingo · pódio entre amigos ganha acessório exclusivo</small>`, () => gpScreen()));
      const n = home.challenges.length;
      extra.append(card('#ffe1dc', `<strong>⚔️ Desafios${n ? ' (' + n + ')' : ''}</strong><small>${n ? 'Tem amigo te esperando na pista!' : 'Termine uma corrida e desafie um amigo'} · quem vencer leva o capacete de corrida</small>`, () => duelScreen()));
      if (home.results?.length) { const r = home.results[0]; extra.append(el('small', `${r.won ? '🏆 Você venceu' : '🏁 Você perdeu'} o desafio contra ${r.nick} (${fmt(r.from_time)} × ${fmt(r.to_time)}).`, 'color:#6b5540')); }
    }
    if (home?.liveOn) {
      for (const inv of home.live || []) extra.append(card('#ffd9d9', `<strong>🔴 ${esc(inv.nick)} te chamou para correr ao vivo!</strong><small>${TRACKS[inv.track]?.icon || ''} ${esc(TRACKS[inv.track]?.name || '')} · toque para entrar na sala</small>`, () => joinLive(inv.id)));
      extra.append(card('#ffe9e9', `<strong>🔴 Corrida ao vivo</strong><small>Chame amigos e corram juntos agora, ao mesmo tempo</small>`, () => liveScreen()));
    }
    extra.append(card('#e6f4dc', `<strong>🏁 Corrida livre</strong><small>Escolha a pista e corra contra os bichinhos da vila</small>`, () => freeScreen()));
    show('🏎️ Corrida de Kart', online ? (home ? (home.coinsLeft ? `Cada corrida terminada vale ${4} 🪙 (mais ${home.coinsLeft} hoje).` : 'As moedas de hoje já saíram, mas os tempos continuam valendo.') : 'Sem conexão agora: só a corrida livre.') : 'Entre com sua conta para correr contra os amigos.', [btn('Voltar para casa', close)], extra);
  }
  function freeScreen() {
    const extra = el('div', null, 'display:grid;grid-template-columns:1fr 1fr;gap:8px');
    for (const id of TRACK_IDS) { const T = TRACKS[id], b = el('button', null, 'display:grid;gap:2px;padding:10px;border-radius:14px'); b.innerHTML = `<b style="font-size:26px">${T.icon}</b><small>${T.name}</small>`; b.onclick = () => start({ mode: 'free', track: id }); extra.append(b); }
    show('🏁 Escolha a pista', null, [btn('Voltar', menu)], extra);
  }
  function gpScreen() {
    const T = TRACKS[home.track], list = el('div'); list.className = 'mgrank';
    list.append(el('b', `${T.icon} ${T.name} · melhores tempos da semana`));
    if (!home.gp.length) list.append(el('div', 'Ninguém correu ainda. Seja o primeiro!'));
    home.gp.forEach((r, i) => { const l = el('div'); l.append(el('span', `${['🥇', '🥈', '🥉'][i] || ord(i + 1)} ${r.me ? 'Você' : r.nick} · ${r.pet}`), el('b', fmt(r.time))); if (r.me) l.style.fontWeight = '700'; list.append(l); });
    const n = Math.min(5, home.gp.length);
    show('🏆 Grande Prêmio da semana', `Corra contra os ${n ? 'fantasmas dos melhores tempos' : 'bichinhos da vila'}. Na segunda-feira, o 1º lugar ganha o Capacete dourado e o 2º e o 3º ganham os Óculos de piloto (com pelo menos 2 amigos correndo).`,
      [btn('Correr!', () => start({ mode: 'gp', track: home.track, ghostsOf: home.gp.slice(0, 5) }), true), btn('Voltar', menu)], list);
  }
  // ---------- corrida ao vivo: sala de espera ----------
  function liveScreen() {
    const wrap = el('div', null, 'display:grid;gap:8px'), sel = new Set(); let track = home.track;
    const tl = el('div', null, 'display:flex;gap:6px;flex-wrap:wrap');
    const drawT = () => { tl.replaceChildren(); for (const id of TRACK_IDS) { const b = el('button', `${TRACKS[id].icon} ${TRACKS[id].name}`, `padding:6px 10px;border-radius:12px;font-size:13px;${id === track ? 'background:#ffd9a8;font-weight:700' : ''}`); b.onclick = () => { track = id; drawT(); }; tl.append(b); } };
    drawT(); wrap.append(el('b', 'Pista'), tl, el('b', 'Quem você quer chamar? (até 5)'));
    const list = el('div', null, 'display:grid;gap:6px;max-height:34vh;overflow:auto');
    for (const f of home.friends || []) { const b = el('button', `⬜ ${f.nick} · ${f.pet}`, 'text-align:left;padding:9px 12px;border-radius:12px'); b.onclick = () => { if (sel.has(f.id)) sel.delete(f.id); else if (sel.size < 5) sel.add(f.id); b.textContent = `${sel.has(f.id) ? '✅' : '⬜'} ${f.nick} · ${f.pet}`; }; list.append(b); }
    if (!home.friends?.length) list.append(el('p', 'Você ainda não tem amigos no jogo. Adicione amigos na tela de Amigos.'));
    const err = el('p', '', 'color:#b3402f;margin:0'); wrap.append(list, err);
    const go = btn('Chamar e abrir a sala', async () => { if (!sel.size) { err.textContent = 'Escolha pelo menos um amigo.'; return; } go.disabled = true; go.textContent = 'Abrindo…';
      try { lobby(await call('kart_live_create', { friendIds: [...sel], track })); } catch (e) { err.textContent = e.message || 'Não foi possível abrir a sala.'; go.disabled = false; go.textContent = 'Chamar e abrir a sala'; } }, true);
    show('🔴 Corrida ao vivo', 'Seus amigos recebem um aviso e entram na sala. Quando todos estiverem prontos, você começa a corrida.', [go, btn('Voltar', menu)], wrap);
  }
  async function joinLive(roomId) {
    show('🔴 Entrando na sala…', 'Só um instante.', []);
    try { lobby(await call('kart_live_join', { roomId })); } catch (e) { show('Não deu para entrar', e.message || 'A sala não está mais disponível.', [btn('Menu', menu, true)]); }
  }
  // Sala que eu abri e ainda não começou: se eu sair, ela fecha (os convites somem para os amigos).
  let myOpenRoom = null;
  const leaveRoom = () => { const id = myOpenRoom; myOpenRoom = null; if (id) call('kart_live_leave', { roomId: id }).catch(() => { }); };
  async function lobby(resp) {
    const { room, me: myId } = resp; let present = [], started = false;
    if (room.host === myId) myOpenRoom = room.id;
    show('🔴 Conectando…', 'Abrindo a conexão ao vivo.', []);
    try { const [a, b] = await Promise.all([loadedTags, liveTags()]); if (a && b && !a.split('|').includes('') && !b.split('|').includes('') && a !== b) {
      show('Atualização da corrida', 'Saiu uma versão nova da corrida ao vivo. Toque em Atualizar e você volta direto para a sala.', [btn('Atualizar', () => { location.href = '/?corrida=' + room.id; }, true), btn('Menu', menu)]); return; } } catch { }
    if (closed) return;
    try { liveNet = await connectLive({ roomId: room.id, me: myId, token: resp.token, info: { pet: pet.name }, call }); }
    catch (e) {
      if (e.brave) { const box = el('div', null, 'display:grid;gap:6px;font-size:14px;color:#6b5240');
        for (const t of ['1. Toque no leão 🦁 do Brave (ao lado do endereço; no app, abra o menu ⋮ do Brave).', '2. Desligue o escudo para o Pet Village.', '3. Volte aqui e toque em Tentar de novo.']) box.append(el('div', t));
        show('🦁 O Brave bloqueou a corrida ao vivo', 'O escudo do navegador Brave impede a conexão com os amigos. O resto do jogo funciona normal; só a corrida ao vivo precisa dele desligado.',
          [btn('Tentar de novo', () => { show('🔴 Conectando…', 'Abrindo a conexão ao vivo.', []); call('kart_live_token', { roomId: room.id }).then(lobby, () => menu()); }, true), btn('Menu', () => { leaveRoom(); menu(); })], box); return; }
      show('Sem conexão ao vivo', e.message || 'Não foi possível conectar. Tente de novo.', [btn('Tentar de novo', () => { show('🔴 Conectando…', 'Abrindo a conexão ao vivo.', []); call('kart_live_token', { roomId: room.id }).then(lobby, () => menu()); }, true), btn('Menu', () => { leaveRoom(); menu(); })]); return; }
    if (closed) { liveNet.close(); return; }
    const isHost = room.host === myId, byId = Object.fromEntries(room.members.map(m => [m.id, m]));
    const render = () => {
      if (started || st !== 'lobby') return;
      const list = el('div'); list.className = 'mgrank'; list.append(el('b', `${TRACKS[room.track].icon} ${TRACKS[room.track].name}`));
      for (const m of room.members) { const on = present.includes(m.id) || m.id === myId, l = el('div'); l.append(el('span', `${on ? '🟢' : '⏳'} ${m.id === myId ? 'Você' : m.nick} · ${m.pet}`), el('b', on ? 'na sala' : 'chamado')); list.append(l); }
      const n = new Set([...present, myId]).size, buttons = [];
      if (isHost) { const b = btn(n >= 2 ? `Começar (${n} pilotos)` : 'Esperando amigos…', () => { if (n < 2) return; const order = room.members.map(m => m.id).filter(id => id === myId || present.includes(id)); call('kart_live_start', { roomId: room.id }).catch(() => { }); const at = liveNet.serverNow() + 5000; liveNet.publish('start', { order, at }); begin(order, at); }, true); b.disabled = n < 2; buttons.push(b); }
      buttons.push(btn('Sair da sala', () => { liveNet?.close(); liveNet = null; leaveRoom(); menu(); }));
      show('🔴 Sala ao vivo', isHost ? 'Quando seus amigos aparecerem com 🟢, toque em Começar.' : 'Esperando quem abriu a sala começar…', buttons, list);
    };
    const begin = (order, at) => { if (started) return; started = true; myOpenRoom = null; start({ mode: 'live', track: room.track, live: { room, myId, order, byId, at } }); };
    liveNet.onPresence(list => { present = list.map(p => p.id); render(); });
    liveNet.onMessage((name, data) => { if (name === 'start' && !started) begin(data.order || [], data.at); else if (race?.cfg?.mode === 'live') liveMsg(name, data); });
    st = 'lobby'; render();
  }
  // mensagens durante a corrida ao vivo
  function liveMsg(name, d, from) {
    if (!race) return;
    if (name === 'p') { const r = race.byId?.[d[12]]; if (r) { (r.buf ??= []).push({ at: performance.now(), d }); if (r.buf.length > 40) r.buf.shift(); } return; }
    if (name === 'fin') { const r = race.byId?.[d.id]; if (r && !r.ftime) { r.ftime = d.time; emote(r, '😁', true); } return; }
    if (name === 'ev') {
      const src = race.byId?.[d.from];
      if (d.k === 'hit' && d.to === race.live.myId) hitKart(race.player, d.how, true);
      else if (d.k === 'banana') race.things.push({ kind: 'banana', id: d.id, x: d.x, y: d.y, owner: src, safe: 0 });
      else if (d.k === 'nob') { for (const t of race.things) if (t.id === d.id) t.dead = true; }
      else if (d.k === 'thunder') { race.flash = .5; (sound?.thunder || sound?.firework)?.(); const pl = race.player; if (!pl.ftime) { if (pl.shield > 0) hitKart(pl, 'trovoada', true); else { pl.scared = 3.2; pl.zap = .45; pl.drift = 0; emote(pl, '😱', true); } } for (const o of race.racers) if (o.kind === 'remote' && o !== src) o.zap = .45; }
      else if (d.k === 'shot' && src) { const tg = race.byId?.[d.target] || (d.target === race.live.myId ? race.player : null); race.things.push({ kind: d.kind, owner: src, target: tg, prog: src.tr.prog + 14, lat: 0, life: d.kind === 'abelha' ? 25 : 9, speed: d.kind === 'abelha' ? 640 : 560, x: src.x, y: src.y, h: d.kind === 'abelha' ? 16 : 3, visual: true }); }
      if (src && d.emo) emote(src, d.emo, true);
    }
  }
  const livePub = (name, data) => { if (race?.cfg?.mode === 'live' && liveNet) liveNet.publish(name, data); };
  function duelScreen() {
    const list = el('div', null, 'display:grid;gap:8px');
    if (!home.challenges.length) list.append(el('p', 'Nenhum desafio por enquanto. Termine uma corrida e toque em "Desafiar amigo" para mandar o seu tempo.'));
    for (const ch of home.challenges) {
      const T = TRACKS[ch.track], b = el('button', null, 'display:grid;gap:2px;text-align:left;border-radius:14px;padding:10px 12px;background:#ffe1dc');
      b.append(el('strong', `${ch.nick} (${ch.pet}) te desafiou`), el('small', `${T.icon} ${T.name} · tempo dele: ${fmt(ch.time)}`));
      b.onclick = () => start({ mode: 'duel', track: ch.track, ghostsOf: [ch], challenge: ch }); list.append(b);
    }
    show('⚔️ Desafios', null, [btn('Voltar', menu)], list);
  }

  // ----- montar a corrida -----
  async function start(cfg) {
    const tr = buildTrack(cfg.track), theme = TRACKS[cfg.track].theme;
    show('🏎️ Preparando a pista…', 'Só um instante.', []);
    let raceId = null, ghosts = [];
    if (online) {
      try { raceId = (await call('kart_start', { track: cfg.track })).raceId; } catch { raceId = null; }
      const runs = (cfg.ghostsOf || []).map(g => g.run).filter(Boolean);
      if (runs.length) try { ghosts = (await call('kart_ghosts', { runs })).ghosts || []; } catch { ghosts = []; }
    }
    if (closed) return;
    await new Promise(r => setTimeout(r, 30));   // deixa a mensagem aparecer antes do trabalho pesado
    const tex = buildTexture(tr, theme), scen = placeScenery(tr, theme), scenSp = {};
    for (const s of scen) scenSp[s.kind] ??= scenerySprite(s.kind);
    const racers = [], ghostInfo = cfg.ghostsOf || [];
    for (const g of ghosts) {
      const info = ghostInfo.find(x => x.run === g.run); if (!info || g.track !== cfg.track || !Array.isArray(g.ghost)) continue;
      const lk = petLook(info.species, info.color, info.acc);
      racers.push({ kind: 'ghost', name: info.me ? 'Seu recorde' : info.pet, owner: info.me ? 'Você' : info.nick, samples: g.ghost, time: g.time, x: g.ghost[0][0], y: g.ghost[0][1], a: g.ghost[0][2], sprites: kartSprites(lk, '#8fb7e8', true) });
    }
    let mySlot = null;
    if (cfg.mode === 'live') {   // os amigos da sala entram no grid na ordem da sala
      const { order, byId, myId } = cfg.live;
      order.forEach((id, k) => { if (id === myId) { mySlot = k; return; } const m = byId[id]; if (!m) return; const g = gridSpot(tr, k), lk = petLook(m.species, m.color, m.acc);
        racers.push({ kind: 'remote', id, name: m.pet, owner: m.nick, x: g.x, y: g.y, a: g.a, v: 0, boost: 0, sprites: kartSprites(lk, KART_COL[(k + 1) % KART_COL.length]) }); });
    }
    const cpuN = cfg.mode === 'live' ? 0 : cfg.mode === 'free' ? 5 : cfg.mode === 'duel' ? 2 : Math.max(0, 3 - racers.length);
    for (let k = 0; k < cpuN; k++) {
      const [name, sp, fur] = CPU[k], g = gridSpot(tr, k);
      racers.push({ kind: 'cpu', name, owner: 'Vila', x: g.x, y: g.y, a: g.a, v: 0, skill: [.9, .87, .85, .83, .81][k] - (cfg.mode === 'free' ? 0 : .02), lane: (k % 2 ? 1 : -1) * (18 + k * 10), boost: 0, sprites: kartSprites({ species: sp, fur, age: 2, light: '#f8d69d', stripe: '#b57c52' }, KART_COL[(k + 1) % KART_COL.length]) });
    }
    const g0 = gridSpot(tr, mySlot ?? cpuN);
    const player = { kind: 'me', name: pet.name, owner: me, x: g0.x, y: g0.y, a: g0.a, v: 0, steer: 0, boost: 0, bumpT: 0, sprites: kartSprites({ species: pet.kind, fur: pet.fur, ...pet.look, acc: pet.acc, age: pet.age }, KART_COL[0]) };
    racers.unshift(player);
    for (const r of racers) Object.assign(r, { px: r.x, py: r.y, pa: r.a, tr: progressTracker(tr, r.x, r.y), st: 0, odo: 0, hop: 0, hv: 0, spin: 0, squash: 0, v: r.v || 0 });
    const mini = document.createElement('canvas'); mini.width = mini.height = 140; { const m = mini.getContext('2d'); m.scale(140 / WORLD, 140 / WORLD); m.beginPath(); tr.pts.forEach((p, i) => i ? m.lineTo(p.x, p.y) : m.moveTo(p.x, p.y)); m.closePath(); m.lineJoin = 'round'; m.strokeStyle = 'rgba(40,30,20,.55)'; m.lineWidth = WORLD * .07; m.stroke(); m.strokeStyle = '#fff'; m.lineWidth = WORLD * .038; m.stroke(); }
    // caixas-surpresa: 3 fileiras de 5 por volta
    const boxes = []; for (const f of [.07, .44, .7]) { const i = Math.round(tr.m * f), q = tr.pts[i]; for (const l of [-.66, -.33, 0, .33, .66]) boxes.push({ x: q.x - Math.sin(q.a) * l * HW, y: q.y + Math.cos(q.a) * l * HW, on: 0 }); }
    const byId = {}; for (const r of racers) if (r.kind === 'remote') byId[r.id] = r;
    race = { byId, live: cfg.live, boxes, things: [], boxSp: boxSprite(), flash: 0, cfg, tr, theme, T: THEMES[theme], tex, scen, scenSp, racers, player, raceId, mini, t: 0, cd: 3.6, acc: 0, last: performance.now(), samples: [[+player.x.toFixed(1), +player.y.toFixed(1), +player.a.toFixed(2)]], camA: player.a, done: false, doneAt: 0, beeped: 4, padSet: new Set(pads(tr)), fx: [], shake: 0, puffT: 0 };
    panel.hidden = true; back.hidden = false; st = 'race'; touches.clear();
  }

  // ----- física (passo fixo de 1/120 s) -----
  const DT = 1 / 120;
  function lateral(tr, r) { const p = tr.pts[r.tr.i]; return (r.x - p.x) * -Math.sin(p.a) + (r.y - p.y) * Math.cos(p.a); }
  // Partículas: poeira, fumacinha de curva, faíscas e estrelinhas da batida (no mundo, em perspectiva).
  function puff(x, y, col, size, life, vh = 18, spread = 10) { if (race.fx.length < 160) race.fx.push({ x: x + (Math.random() - .5) * 4, y: y + (Math.random() - .5) * 4, h: 1, vx: (Math.random() - .5) * spread, vy: (Math.random() - .5) * spread, vh, life, max: life, size, col }); }
  function rearWheels(r) { const bx = r.x - Math.cos(r.a) * 6, by = r.y - Math.sin(r.a) * 6, px = -Math.sin(r.a) * 6, py = Math.cos(r.a) * 6; return [[bx + px, by + py], [bx - px, by - py]]; }
  function emote(r, txt, force) { if (r.kind === 'ghost') return; if (force || !r.emo || race.t - r.emo.t > 1500) r.emo = { txt, t: race.t }; }
  function bump(r, hard) {
    emote(r, hard ? '😵' : '😬', hard);
    r.hv = hard ? 32 : 18; r.hop = Math.max(r.hop, .2);
    if (hard && r.spin <= 0) r.spin = .7;
    for (let k = 0; k < (hard ? 7 : 4); k++) puff(r.x, r.y, ['#ffd34d', '#fff6a8', '#ffffff'][k % 3], 2.2, .55, 45 + Math.random() * 30, 60);
    if (r === race.player) { race.shake = hard ? .3 : .15; sound?.bump?.(); }
  }
  // Derrapagem (só o seu kart): segure a curva em velocidade, o kart dá um pulinho e escorrega; ao soltar, ganha um miniturbo
  // (azul depois de 0,7 s, laranja depois de 1,5 s). Também há "escorregada": o kart aponta para um lado e anda um pouco para o outro.
  const driftLvl = t => t > 1.9 ? 3 : t > 1.1 ? 2 : t > .5 ? 1 : 0;   // tempo de derrapagem para cada cor de faísca
  function drift(r, dt, off) {
    const inp = Math.abs(r.inp) === 1 ? r.inp : 0;
    r.idleT = inp ? 0 : (r.idleT || 0) + dt;
    if (!r.drift) {
      r.holdT = inp && inp === r.holdDir ? (r.holdT || 0) + dt : 0; r.holdDir = inp;   // (depois de cancelar uma derrapagem, holdT começa negativo: é preciso segurar mais para emendar outra)
      if (inp && r.holdT > (r.kind === 'cpu' ? .12 : .22) && r.v > VMAX * .5 && !off && r.spin <= 0 && r.hop <= 0) { r.drift = .001; r.dDir = inp; }
      return null;
    }
    // continua derrapando enquanto o lado da curva estiver apertado; soltando, sai o turbo.
    // Mudou de ideia? Apertar o outro lado contraesterça na hora e, segurando um instante, sai da derrapagem
    // (com o turbo que já tinha juntado) e o kart vira livre para o outro lado — dá até para emendar outra derrapagem.
    const opp = r.kind !== 'cpu' && inp === -r.dDir; r.oppT = opp ? (r.oppT || 0) + dt : 0;
    if (r.idleT > .25 || r.oppT > .14 || r.v < VMAX * .35 || r.spin > 0) {   // passar um pouco da zebra não corta a derrapagem
      const lvl = driftLvl(r.drift); if (r.oppT > .14) r.recover = .7; r.drift = 0; r.holdT = r.oppT > .14 ? -.3 : 0; r.oppT = 0; r.holdDir = inp; r.mv = r.a + angDiff(r.a, r.mv ?? r.a) * .4;   // recupera a aderência rápido
      if (lvl && !off) {   // miniturbo: azul (curto), laranja (médio) e roxo (super, derrapando bastante)
        r.boost = Math.max(r.boost, [0, .7, 1.25, 1.9][lvl]); r.boostK = [0, .75, 1, 1.15][lvl]; if (r === race.player || Math.hypot(r.x - race.player.x, r.y - race.player.y) < 220) { (sound?.miniturbo || sound?.boost)?.(); if (lvl === 3 && r === race.player) sound?.boost?.(); } emote(r, ['', '💨', '🔥', '🚀'][lvl]);
        if (r === race.player) { race.banner = { txt: ['', 'Miniturbo!', 'Turbo!', 'SUPER TURBO!'][lvl], t: race.t, lvl }; race.driftScore = (race.driftScore || 0) + lvl; race.driftCount = (race.driftCount || 0) + 1; race.superCount = (race.superCount || 0) + (lvl === 3 ? 1 : 0); }
      }
      return null;
    }
    const before = r.drift; r.drift += dt; if (r === race.player && driftLvl(before) !== driftLvl(r.drift)) sound?.tap?.();
    return inp === r.dDir ? r.dDir * .56 : inp ? (r.kind === 'cpu' ? r.dDir * .16 : -r.dDir * .9) : r.dDir * .4;   // apertar o outro lado contraesterça e corrige a direção   // segurando para dentro: arco do tamanho das curvas da pista (não fecha demais); para fora: abre
  }
  // ---------- itens ----------
  const ITEMS = { banana: '🍌', bolinha: '🎾', abelha: '🐝', trovoada: '⛈️', cenoura: '🥕', bolha: '🫧' };
  const ITEM_NAME = { banana: 'Casca de banana', bolinha: 'Bolinha teleguiada', abelha: 'Abelha', trovoada: 'Trovoada', cenoura: 'Cenoura turbo', bolha: 'Bolha de sabão' };
  function place(r) { const S = standings().sort((a, b) => b.prog - a.prog); return S.findIndex(x => x.r === r) / Math.max(1, S.length - 1); }   // 0 = 1º, 1 = último
  function rollItem(r) {
    const f = place(r), tab = f < .34 ? { banana: 35, bolha: 25, cenoura: 25, bolinha: 15 } : f < .67 ? { bolinha: 30, banana: 20, cenoura: 25, bolha: 15, abelha: 5, trovoada: 5 } : { cenoura: 30, bolinha: 25, abelha: 20, trovoada: 15, bolha: 10 };
    let x = Math.random() * Object.values(tab).reduce((a, b) => a + b, 0); for (const [k, w] of Object.entries(tab)) if ((x -= w) < 0) return k; return 'cenoura';
  }
  function hitKart(r, how, fromNet) {
    if (r.kind === 'ghost' || r.ftime) return false;
    if (r.kind === 'remote') { livePub('ev', { k: 'hit', to: r.id, how, from: race.live.myId }); emote(r, how === 'abelha' ? '😭' : '😵', true); if (Math.hypot(r.x - race.player.x, r.y - race.player.y) < 300) sound?.splat?.(); return true; }   // quem decide a batida no amigo é o celular dele
    if (r.shield > 0) { r.shield = 0; for (let k = 0; k < 8; k++) puff(r.x, r.y, 'rgba(200,235,255,.9)', 2, .4, 30, 50); if (r === race.player) sound?.pop?.(); return false; }   // a bolha estoura no lugar
    (race.log ??= []).push(['hit', r.name, how, Math.round(race.t)]); r.spin = how === 'abelha' ? 1.2 : .9; r.v *= how === 'abelha' ? .3 : .45; r.drift = 0; r.hv = 26; r.hop = Math.max(r.hop, .2);
    emote(r, how === 'abelha' ? '😭' : how === 'banana' ? '😵‍💫' : '😵', true);
    if (r === race.player) { race.shake = .3; sound?.bump?.(); sound?.spin?.(); } else if (Math.hypot(r.x - race.player.x, r.y - race.player.y) < 300) sound?.splat?.();
    return true;
  }
  function useItem(r) {
    const it = r.item; if (!it || r.rolling > 0) return; r.item = null; (race.log ??= []).push(['use', r.name, it, Math.round(race.t)]);
    const tr = race.tr, lat = lateral(tr, r);
    if (it === 'banana') { if (r === race.player) sound?.splat?.(); const bn = { kind: 'banana', id: Math.random().toString(36).slice(2, 9), x: r.x - Math.cos(r.a) * 16, y: r.y - Math.sin(r.a) * 16, owner: r, safe: .6 }; race.things.push(bn); if (r === race.player) livePub('ev', { k: 'banana', id: bn.id, x: +bn.x.toFixed(1), y: +bn.y.toFixed(1), from: race.live?.myId }); }
    else if (it === 'bolinha' || it === 'abelha') {
      let target = null;
      const rivals = race.racers.filter(o => o !== r && o.kind !== 'ghost' && !o.ftime);
      if (it === 'abelha') { const S = rivals.slice().sort((a, b) => b.tr.prog - a.tr.prog); target = S[0] || null; }
      else target = rivals.filter(o => o.tr.prog > r.tr.prog).sort((a, b) => a.tr.prog - b.tr.prog)[0] || null;
      if (r === race.player) livePub('ev', { k: 'shot', kind: it, target: target?.kind === 'remote' ? target.id : null, from: race.live?.myId });
      race.things.push({ kind: it, owner: r, target, prog: r.tr.prog + 14, lat, life: it === 'abelha' ? 25 : 9, speed: it === 'abelha' ? 640 : 560, x: r.x, y: r.y, h: it === 'abelha' ? 16 : 3 });
      if (Math.hypot(r.x - race.player.x, r.y - race.player.y) < 400) (it === 'abelha' ? sound?.bee : sound?.throw)?.();
    } else if (it === 'trovoada') {
      race.flash = .5; (sound?.thunder || sound?.firework)?.(); if (r === race.player) livePub('ev', { k: 'thunder', from: race.live?.myId });
      for (const o of race.racers) if (o !== r && o.kind !== 'ghost' && o.kind !== 'remote' && !o.ftime) { if (o.shield > 0) { hitKart(o, 'trovoada'); continue; } o.scared = 3.2; o.zap = .45; o.drift = 0; emote(o, '😱', true); }
    } else if (it === 'cenoura') { r.boost = Math.max(r.boost, 1.3); r.boostK = 1; if (r === race.player) sound?.boost?.(); emote(r, '🥕'); }
    else if (it === 'bolha') { r.shield = 10; if (r === race.player) sound?.shield?.(); }
  }
  // posição na linha central a partir do progresso "desenrolado" (para bolinha e abelha seguirem a pista)
  function atProg(prog, lat) { const tr = race.tr, d = ((prog % tr.len) + tr.len) % tr.len; let i = Math.min(tr.m - 1, Math.floor(d / tr.len * tr.m)); while (i > 0 && tr.pts[i].d > d) i--; while (i < tr.m - 1 && tr.pts[i + 1].d <= d) i++; const p = tr.pts[i]; return [p.x - Math.sin(p.a) * lat, p.y + Math.cos(p.a) * lat]; }
  function stepItems(dt) {
    const tr = race.tr;
    for (const b of race.boxes) if (b.on > 0) b.on -= dt;
    for (const r of race.racers) {
      if (r.kind === 'ghost') continue;
      r.shield = Math.max(0, (r.shield || 0) - dt); r.scared = Math.max(0, (r.scared || 0) - dt); r.zap = Math.max(0, (r.zap || 0) - dt);
      if (r.rolling > 0) { const before = r.rolling; r.rolling -= dt; if (r === race.player && Math.floor(before * 14) !== Math.floor(r.rolling * 14)) sound?.tick?.(); if (r.rolling <= 0 && r === race.player) sound?.coin?.(); }
      if (r.kind === 'remote') { for (const b of race.boxes) if (b.on <= 0 && Math.hypot(b.x - r.x, b.y - r.y) < 16) b.on = 3; continue; }   // o amigo pegou a caixa (o item dele é sorteado no celular dele)
      if (!r.item && !r.ftime) for (const b of race.boxes) if (b.on <= 0 && Math.hypot(b.x - r.x, b.y - r.y) < 16) {   // pegou a caixa-surpresa
        b.on = 3; r.item = rollItem(r); r.rolling = r === race.player ? 1.1 : .3; if (r === race.player) sound?.itemGet?.(); r.cpuUse = 1 + Math.random() * 3;
        for (let k = 0; k < 6; k++) puff(b.x, b.y, ['#ffd34d', '#7fd6ff', '#ff8fb1'][k % 3], 1.8, .5, 40, 50); if (r === race.player) sound?.tap?.(); break;
      }
      if (r.kind === 'cpu' && r.item && r.rolling <= 0 && (r.cpuUse -= dt) <= 0) useItem(r);   // os bichinhos da vila também usam
    }
    if (globalThis.__pvKartAuto && race.player.item && race.player.rolling <= 0 && Math.random() < dt * .7) race.useItem = true;   // (só nos testes automáticos)
    if (race.useItem) { race.useItem = false; if (!race.done) useItem(race.player); }
    for (const t of race.things) {
      if (t.kind === 'banana') {
        t.safe = Math.max(0, t.safe - dt);
        for (const r of race.racers) if (r.kind !== 'ghost' && r.kind !== 'remote' && !(r === t.owner && t.safe > 0) && Math.hypot(r.x - t.x, r.y - t.y) < 11) { hitKart(r, 'banana'); t.dead = true; if (t.id) livePub('ev', { k: 'nob', id: t.id, from: race.live?.myId }); break; }
        continue;
      }
      t.life -= dt; if (t.life <= 0) { t.dead = true; continue; }
      if (t.target && (t.target.ftime || t.target.spin > 0 && t.kind === 'bolinha')) t.target = t.kind === 'abelha' ? null : null;
      t.prog += t.speed * dt;
      if (t.target) {
        const tl = lateral(tr, t.target), gap = t.target.tr.prog - t.prog;
        t.lat += (tl - t.lat) * Math.min(1, dt * (gap < 220 ? 7 : 2));
        if (gap < 8 && t.visual) t.dead = true;   // tiro de um amigo: só aparece; quem decide se acertou é o celular de quem atirou
        else if (gap < 8) { if (Math.abs(tl - t.lat) < 22 || t.kind === 'abelha') { hitKart(t.target, t.kind); if (t.kind === 'abelha') for (const o of race.racers) if (o !== t.target && o !== t.owner && Math.hypot(o.x - t.target.x, o.y - t.target.y) < 30) hitKart(o, 'abelha'); t.dead = true; } else t.target = null; }
      }
      [t.x, t.y] = atProg(t.prog, t.lat);
      if (t.kind === 'bolinha' && !t.dead && !t.visual) for (const r of race.racers) if (r !== t.owner && r.kind !== 'ghost' && Math.hypot(r.x - t.x, r.y - t.y) < 11) { hitKart(r, 'bolinha'); t.dead = true; break; }   // acerta quem estiver no caminho
      if (t.kind === 'bolinha' && !t.dead) for (const b of race.things) if (b.kind === 'banana' && !b.dead && Math.hypot(b.x - t.x, b.y - t.y) < 12) { b.dead = t.dead = true; }
    }
    race.things = race.things.filter(t => !t.dead);
    race.flash = Math.max(0, race.flash - dt);
  }
  function stepKart(r, steer, dt, tr) {
    if (r.spin > 0) { r.spin -= dt; steer = 0; }
    const off = r.tr.dist > HW, onPad = !off && Math.abs(lateral(tr, r)) < 30 && [...race.padSet].some(i => { let d = Math.abs(i - r.tr.i); d = Math.min(d, tr.m - d); return d <= 6; });
    if (r.kind !== 'ghost') { const d = drift(r, dt, off); if (d != null) { r.dSt = (r.dSt ?? d) + (d - (r.dSt ?? d)) * Math.min(1, dt * (d * (r.dSt ?? d) < 0 ? 16 : 9)); steer = r.dSt; } else r.dSt = null; }   // jogador e bichinhos da vila derrapam (volante suave, sem trancos)
    if (onPad && r.boost <= 0) { r.boostK = 1; r.boost = 1.1; if (r.kind === 'me') sound?.boost?.(); if (Math.random() < .5) emote(r, '🔥'); }
    r.boost = Math.max(0, r.boost - dt);
    let top = r.spin > 0 ? VOFF * .6 : r.boost > 0 ? VMAX + (VBOOST - VMAX) * (r.boostK ?? 1) : off ? VOFF : VMAX; if (r.kind === 'cpu') { top *= r.skill; if (!r.drift) { const cv = curvature(tr); let k = 0; for (let j = 0; j < 60; j += 6) k = Math.max(k, Math.abs(cv[(r.tr.i + j) % tr.m])); if (k > 0) top = Math.min(top, Math.max(170, 1.9 / k)); } }   // sem derrapar, a vila freia antes das curvas fechadas
    if (r.scared > 0) top *= .6; if (!r.drift) top *= 1 - .06 * Math.abs(steer);
    r.v += r.v < top ? Math.min(top - r.v, (r.boost > 0 ? 440 : 235) * dt) : -Math.min(r.v - top, 360 * dt);
    r.recover = Math.max(0, (r.recover || 0) - dt);
    const grip = r.drift || r.recover > 0 ? 1 : 1 - .5 * Math.min(1, Math.max(0, (r.v - 180) / 160));   // logo depois de desistir da derrapagem, o kart vira com tudo para corrigir   // em alta velocidade, sem derrapar, o kart vira menos: curva fechada pede drift
    r.a += steer * 2.9 * Math.min(1, Math.max(.6, r.v / 100)) * grip * dt;
    r.mv ??= r.a; r.mv += angDiff(r.mv, r.a) * Math.min(1, dt * (r.drift ? 5 : off ? 7 : 15));   // direção em que o kart realmente anda (escorrega um pouco)
    r.x += Math.cos(r.mv) * r.v * dt; r.y += Math.sin(r.mv) * r.v * dt; r.odo += r.v * dt;
    r.st += (steer - r.st) * Math.min(1, dt * 10);
    r.dVis = (r.dVis || 0) + ((r.spin > 0 ? Math.sin(r.spin * Math.PI * 5) * .62 : r.drift ? r.dDir * .62 : 0) - (r.dVis || 0)) * Math.min(1, dt * 12);
    r.tr.step(r.x, r.y);
    const lat = lateral(tr, r);
    const lim = wallAt(tr, r.tr.i, lat);
    if (Math.abs(lat) > lim) {   // bateu nas árvores (fim da área de escape): o kart pula e, se vier rápido, rodopia
      const p = tr.pts[r.tr.i], ex = lat - Math.sign(lat) * lim; r.x += Math.sin(p.a) * ex; r.y -= Math.cos(p.a) * ex; r.tr.step(r.x, r.y);   // empurra só para o lado (não "anda" junto da cerca)
      r.mv = r.a; r.drift = 0; if ((r.bumpT || 0) <= 0) { const ang = Math.abs(angDiff(p.a, r.a)), glance = Math.min(ang, Math.PI - ang) < .3, hard = r.v > VMAX * .8 && !glance && ang > .45; if (glance) { r.v *= .88; r.a += angDiff(r.a, Math.abs(angDiff(p.a, r.a)) < Math.PI / 2 ? p.a : p.a + Math.PI) * .5; r.mv = r.a; r.bumpT = .2; if (r === race.player) sound?.bump?.(); } else { r.v *= hard ? .4 : .6; r.bumpT = .35; bump(r, hard); } }   // raspão de lado só desliza e alinha com a pista
    }
    r.bumpT = Math.max(0, (r.bumpT || 0) - dt);
    // pulinho (gravidade) e "amassadinha" ao cair
    if (r.hop > 0 || r.hv > 0) { r.hv -= 650 * dt; r.hop += r.hv * dt; if (r.hop <= 0) { r.hop = 0; if (r.hv < -25) r.squash = .18; r.hv = 0; } }
    r.squash = Math.max(0, r.squash - dt);
    // poeira fora da pista, fumacinha em curva forte, faísca do turbo
    r.puffT = (r.puffT || 0) - dt;
    if (r.puffT <= 0 && r.kind !== 'ghost' && r.v > 50) {
      const w = rearWheels(r);
      if (r.drift) { if (driftLvl(r.drift) >= 2) for (const [x, y] of w) puff(x, y, driftLvl(r.drift) === 3 ? '#c77dff' : '#ff9a3a', 1.1, .3, 25, 40); r.puffT = .05; }
      else if (off) { for (const [x, y] of w) puff(x, y, DUST[race.theme], 2.6, .5); r.puffT = .06; }
      else if (r.boost > 0) { for (const [x, y] of w) puff(x, y, Math.random() < .5 ? '#ffcf3a' : '#ff7b22', 1, .25, 10); r.puffT = .05; }
    }
  }
  function cpuSteer(r, tr, ahead = 18) {
    const p = tr.pts[(r.tr.i + ahead) % tr.m], tx = p.x - Math.sin(p.a) * r.lane, ty = p.y + Math.cos(p.a) * r.lane;
    return Math.max(-1, Math.min(1, angDiff(r.a, Math.atan2(ty - r.y, tx - r.x)) * 2.2));
  }
  // Piloto automático que derrapa (só para os testes automáticos).
  function driftBot(r, tr) {
    const a = cpuSteer(r, tr), k = curvature(tr)[(r.tr.i + 25) % tr.m];
    if (globalThis.__pvKartAuto === 'hold') { const k2 = curvature(tr)[(r.tr.i + 8) % tr.m]; return Math.abs(k) > 1 / 360 || (r.drift && Math.abs(k2) > 1 / 500) ? Math.sign(r.drift ? r.dDir : k) : a; }   // como uma pessoa: só segura o botão a curva toda
    if (!r.drift) return Math.abs(k) > 1 / 330 && a * Math.sign(k) > -.2 ? Math.sign(k) : a;
    if (Math.abs(k) < 1 / 700) return 0;
    return a * r.dDir > .25 ? r.dDir : -r.dDir;
  }
  function ghostAt(g, t) {
    const n = g.samples.length, f = Math.min(n - 1, t / SAMPLE_MS), i = Math.floor(f), j = Math.min(n - 1, i + 1), u = f - i, A = g.samples[i], B = g.samples[j];
    return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + angDiff(A[2], B[2]) * u];
  }
  function simulate(dt) {
    const { tr, player, racers } = race, total = LAPS * tr.len;
    race.acc += dt;
    // Corrida ao vivo: se este celular ficou para trás do relógio combinado (demorou a montar a pista, travou), recupera aos poucos.
    if (race.live?.at && liveNet && race.cd <= 0 && !race.done) { const lag = liveNet.serverNow() - race.live.at - race.t; if (lag > 120) race.acc += Math.min(lag, 400) / 1000; }
    if (race.cfg.mode === 'live') {   // karts dos amigos: posição recebida pela rede, desenhada ~150 ms atrás (movimento liso)
      const now = performance.now() - 150;
      for (const r of racers) if (r.kind === 'remote' && r.buf?.length) {
        let i = r.buf.length - 1; while (i > 0 && r.buf[i - 1].at > now) i--;
        const B = r.buf[i], A = r.buf[Math.max(0, i - 1)], u = B.at === A.at ? 1 : Math.max(0, Math.min(1, (now - A.at) / (B.at - A.at)));
        const a = A.d, b = B.d; r.px = r.x = a[1] + (b[1] - a[1]) * u; r.py = r.y = a[2] + (b[2] - a[2]) * u; r.pa = r.a = a[3] + angDiff(a[3], b[3]) * u;
        r.st = b[4]; r.drift = b[5] ? Math.abs(b[5]) : 0; r.dDir = Math.sign(b[5]) || r.dDir; const f = b[6]; r.boost = f & 1 ? .2 : 0; r.spin = f & 2 ? .3 : 0; r.shield = f & 4 ? 3 : 0; r.scared = f & 8 ? .3 : 0;
        r.dVis = (r.dVis || 0) + ((r.spin > 0 ? Math.sin(performance.now() / 60) * .62 : r.drift ? r.dDir * .5 : 0) - (r.dVis || 0)) * Math.min(1, dt * 12);
        r.odo += Math.hypot(b[1] - a[1], b[2] - a[2]) * dt * 10; r.tr.step(r.x, r.y);
      }
      if (race.cd <= 0 && !race.done && race.t - (race.sentT ?? -1e9) >= 70) { race.sentT = race.t; const p = player;   // manda a minha posição ~14 vezes por segundo
        livePub('p', [Math.round(race.t), +p.x.toFixed(1), +p.y.toFixed(1), +p.a.toFixed(3), +p.st.toFixed(2), p.drift ? +(p.dDir * p.drift).toFixed(2) : 0, (p.boost > 0) | (p.spin > 0) << 1 | (p.shield > 0) << 2 | (p.scared > 0) << 3, 0, 0, 0, 0, 0, race.live.myId]); }
    }
    while (race.acc >= DT) {
      race.acc -= DT;
      for (const r of racers) { r.px = r.x; r.py = r.y; r.pa = r.a; }   // estado anterior, para desenhar entre dois passos (movimento liso em telas de 90/120 Hz)
      if (race.cd > 0) { race.cdT = (race.cdT || 0) + DT * 1000; if (race.live?.at && liveNet) race.cd = Math.max(0, (race.live.at - liveNet.serverNow()) / 1000); else race.cd -= DT; if (race.cd <= 0) for (const r of racers) emote(r, ['😆', '💪', '😼', '🤩', '😤'][Math.floor(Math.random() * 5)], true); continue; }
      race.t += DT * 1000;
      const want = race.done || globalThis.__pvKartAuto ? (player.lane ??= 0, (globalThis.__pvKartAuto === 'drift' || globalThis.__pvKartAuto === 'hold') && !race.done ? driftBot(player, tr) : cpuSteer(player, tr)) : input();
      player.inp = Math.sign(Math.round(want * 1.6)) * (Math.abs(want) > .6 ? 1 : .5);
      const dirNow = Math.sign(want); player.pressT = dirNow && dirNow === player.pressDir ? (player.pressT || 0) + DT : 0; player.pressDir = dirNow;
      const tgt = globalThis.__pvKartAuto ? want : want * Math.min(1, .4 + player.pressT * 3);   // toque = corrigir de leve; segurar = virar tudo (em ~0,2 s)
      player.steer += (tgt - player.steer) * Math.min(1, DT * (tgt * player.steer < 0 ? 22 : 14));
      if (race.done && player.hop <= 0 && player.hv <= 0 && Math.random() < DT * 2) player.hv = 70;   // comemora pulando
      stepKart(player, player.steer, DT, tr);
      for (const r of racers) {
        if (r.kind === 'cpu') {
          const rub = (player.tr.prog - r.tr.prog) / 600;                       // ajuda quem ficou para trás, um pouco
          r.skill = Math.max(.8, Math.min(.99, r.skill + Math.max(-.02, Math.min(.02, rub * .02)) * DT * 2));
          { // a vila também derrapa: segura o lado da curva, controla abrindo/fechando e solta no fim para o turbo
            const a = cpuSteer(r, tr), cv = curvature(tr), kIn = cv[(r.tr.i + 22) % tr.m], kNow = cv[(r.tr.i + 6) % tr.m];
            if (!r.drift) r.inp = Math.abs(kIn) > 1 / 360 && r.v > VMAX * .45 && Math.sign(kIn) * a > -.2 ? Math.sign(kIn) : 0;
            else r.inp = Math.abs(kNow) < 1 / 650 && Math.abs(kIn) < 1 / 650 ? 0 : a * r.dDir > .35 ? r.dDir : -r.dDir;
            stepKart(r, a, DT, tr);
          }
          if (!r.ftime && r.tr.prog >= total) { r.ftime = race.t; emote(r, '😁', true); }
        } else if (r.kind === 'ghost') { const [x, y, a] = ghostAt(r, race.t); r.st += (Math.max(-1, Math.min(1, angDiff(r.a, a) / DT / 2.3)) - r.st) * Math.min(1, DT * 10); r.odo += Math.hypot(x - r.x, y - r.y); r.x = x; r.y = y; r.a = a; r.tr.step(x, y); }
      }
      stepItems(DT);
      for (const o of racers) if (o.kind === 'remote') { const dx = player.x - o.x, dy = player.y - o.y, d = Math.hypot(dx, dy); if (d > 0 && d < HIT) { const k = (HIT - d) / d * .5; player.x += dx * k; player.y += dy * k; if ((player.bumpT || 0) <= 0) { player.v *= .95; player.bumpT = .9; bump(player, false); race.shake = .06; } } }   // encostou no kart do amigo: empurrão suave (a posição dele chega com atraso), sem sacudir a tela a cada instante
      for (const r of racers) if (r.kind === 'cpu') {                          // batidinhas entre karts
        for (const o of racers) if (o !== r && o.kind !== 'ghost') { const dx = r.x - o.x, dy = r.y - o.y, d = Math.hypot(dx, dy); if (d > 0 && d < HIT) { const k = (HIT - d) / 2 / d; r.x += dx * k; r.y += dy * k; o.x -= dx * k; o.y -= dy * k; if ((o.bumpT || 0) <= 0) { o.v *= .9; o.bumpT = .3; r.bumpT = .3; bump(o, false); r.hv = Math.max(r.hv, 14); } } }
      }
      // ultrapassagens: quem passa provoca, quem foi passado reclama
      if ((race.otT = (race.otT || 0) - DT) <= 0) { race.otT = .25; race.ahead ??= new Map();
        for (const r of racers) if (r.kind === 'cpu') { const now = player.tr.prog > r.tr.prog, was = race.ahead.get(r); race.ahead.set(r, now);
          if (was !== undefined && was !== now && Math.hypot(r.x - player.x, r.y - player.y) < 90 && !race.done) { if (now) { emote(player, ['😎', '😜', '✌️'][Math.floor(Math.random() * 3)]); emote(r, ['😤', '😾', '😱'][Math.floor(Math.random() * 3)]); } else { emote(r, ['😜', '😝', '👋'][Math.floor(Math.random() * 3)]); emote(player, '😮'); } } } }
      for (const f of race.fx) { f.life -= DT; f.x += f.vx * DT; f.y += f.vy * DT; f.h = Math.max(0, f.h + f.vh * DT); f.vh -= 60 * DT; }
      race.fx = race.fx.filter(f => f.life > 0);
      if (!race.done) {
        while (race.samples.length - 1 < Math.floor(race.t / SAMPLE_MS)) race.samples.push([+player.x.toFixed(1), +player.y.toFixed(1), +player.a.toFixed(2)]);
        if (player.tr.prog >= total) { race.done = true; race.doneAt = race.t; player.ftime = Math.round(race.t); livePub('fin', { id: race.live?.myId, time: player.ftime }); emote(player, '🎉', true); race.samples.push([+player.x.toFixed(1), +player.y.toFixed(1), +player.a.toFixed(2)]); sound?.finish?.(); }
      }
    }
  }
  function standings() {
    const { tr, racers } = race, total = LAPS * tr.len;
    return racers.map(r => {
      let ft = r.ftime;
      if (r.kind === 'ghost') ft = r.time;
      const est = ft ?? race.t + Math.max(0, total - r.tr.prog) / ((r.kind === 'cpu' ? r.skill : 1) * VMAX * .92) * 1000;
      return { r, ft, est, prog: ft && ft <= race.t ? total + 1e6 - ft : r.tr.prog };
    });
  }

  // ----- desenho -----
  function drawIdle() { const g = c.createLinearGradient(0, 0, 0, LH); g.addColorStop(0, '#7cc8f2'); g.addColorStop(1, '#6db24e'); c.fillStyle = g; c.fillRect(0, 0, W, LH); }
  function renderGround(cam) {
    const { mips, out } = race.tex, fx = Math.cos(cam.a), fy = Math.sin(cam.a), rx = -fy, ry = fx;
    for (let y = HZ + 1; y < MH; y++) {
      const dz = CAMH * F / (y - HZ), k = dz / F, step = k / TS, lv = step < 1.5 ? 0 : step < 3 ? 1 : step < 6 ? 2 : 3, { data, n, k: tk } = mips[lv];
      let wx = (cam.x + fx * dz - rx * k * MW / 2) * tk, wy = (cam.y + fy * dz - ry * k * MW / 2) * tk; const sx = rx * k * tk, sy = ry * k * tk;
      let o = y * MW;
      if (step < .7) {   // perto da câmera: filtro bilinear (sem "quadradões" no asfalto)
        for (let x = 0; x < MW; x++, wx += sx, wy += sy) {
          const tx = wx - .5 | 0, ty = wy - .5 | 0;
          if ((tx >>> 0) >= n - 1 || (ty >>> 0) >= n - 1) { buf[o++] = out; continue; }
          const u = ((wx - .5 - tx) * 256) | 0, v = ((wy - .5 - ty) * 256) | 0, i0 = ty * n + tx, a = data[i0], b = data[i0 + 1], cc = data[i0 + n], d = data[i0 + n + 1];
          const mix = (sh) => { const t = (((a >>> sh) & 255) * (256 - u) + ((b >>> sh) & 255) * u) >> 8, bb = (((cc >>> sh) & 255) * (256 - u) + ((d >>> sh) & 255) * u) >> 8; return ((t * (256 - v) + bb * v) >> 8) << sh; };
          buf[o++] = (0xff000000 | mix(16) | mix(8) | mix(0)) >>> 0;
        }
      } else for (let x = 0; x < MW; x++, wx += sx, wy += sy) { const tx = wx | 0, ty = wy | 0; buf[o++] = (tx >>> 0) < n && (ty >>> 0) < n ? data[ty * n + tx] : out; }
    }
    mc.putImageData(img, 0, 0, 0, HZ + 1, MW, MH - HZ - 1);
  }
  // Céu com sol, nuvens, montanhas ao longe (com neve no topo) e morros mais perto, cada camada girando num ritmo.
  const SKY = {};
  function skyLayer(theme, kind) {
    const key = theme + kind; if (SKY[key]) return SKY[key];
    const T = THEMES[theme], cv = document.createElement('canvas'), Wd = 1280, Hd = 120; cv.width = Wd; cv.height = Hd; const c2 = cv.getContext('2d');
    let h = kind === 'far' ? 3 : 11; const rnd = () => (h = (Math.imul(h, 1103515245) + 12345) >>> 0) / 4294967296;
    const ridge = (amp, base, n, f, g) => { const pts = []; for (let x = 0; x <= Wd; x += 8) { let y = 0; for (let k = 1; k <= n; k++) y += Math.sin((x / Wd) * Math.PI * 2 * k * f + k * 1.7) / k; pts.push([x, base - amp * (.55 + .45 * y)]); } c2.beginPath(); c2.moveTo(0, Hd); for (const [x, y] of pts) c2.lineTo(x, y); c2.lineTo(Wd, Hd); c2.closePath(); c2.fillStyle = g; c2.fill(); return pts; };
    if (kind === 'far') {
      const col = theme === 'sand' ? '#b9d7ea' : theme === 'snow' ? '#b8c8dd' : theme === 'farm' ? '#a9c3d8' : '#9cc0d6';
      const g = c2.createLinearGradient(0, 20, 0, Hd); g.addColorStop(0, col); g.addColorStop(1, shade(col, .35));
      const pts = ridge(70, 100, 4, 3, g);
      if (theme !== 'sand') { c2.save(); c2.beginPath(); c2.moveTo(0, Hd); for (const [x, y] of pts) c2.lineTo(x, y); c2.lineTo(Wd, Hd); c2.closePath(); c2.clip();   // neve no topo
        c2.beginPath(); c2.moveTo(0, 0); for (let x = 0; x <= Wd; x += 6) c2.lineTo(x, 50 + 5 * Math.sin(x * .07) + 3 * Math.sin(x * .23)); c2.lineTo(Wd, 0); c2.closePath(); c2.fillStyle = 'rgba(255,255,255,.9)'; c2.fill(); c2.restore(); }
    } else {
      if (theme === 'sand') { c2.fillStyle = '#4fb6d8'; c2.fillRect(0, 86, Wd, Hd); c2.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 120; i++) c2.fillRect(rnd() * Wd, 90 + rnd() * 28, 6 + rnd() * 10, 2); }   // mar
      else { const g = c2.createLinearGradient(0, 50, 0, Hd); g.addColorStop(0, T.hill); g.addColorStop(1, shade(T.hill, -.15)); ridge(34, 110, 3, 5, g);
        for (let i = 0; i < 90; i++) { const x = rnd() * Wd; c2.fillStyle = theme === 'snow' ? '#2f7a52' : shade(T.hill, -.25); c2.beginPath(); c2.arc(x, 104 + rnd() * 10, 4 + rnd() * 5, 0, 7); c2.fill(); } }   // arvorezinhas no morro
    }
    return (SKY[key] = cv);
  }
  function hills(a, hzY, T) {
    const g = c.createLinearGradient(0, 0, 0, hzY); g.addColorStop(0, T.sky[0]); g.addColorStop(1, T.sky[1]); c.fillStyle = g; c.fillRect(0, 0, W, hzY + 1);
    // sol com brilho, fixo no céu (gira com a câmera)
    const sunX = W / 2 + angDiff(a, -2.2) * F * (W / MW), sunY = hzY * .32;
    if (sunX > -80 && sunX < W + 80) { const sg = c.createRadialGradient(sunX, sunY, 4, sunX, sunY, 60); sg.addColorStop(0, 'rgba(255,250,215,.95)'); sg.addColorStop(.25, 'rgba(255,240,180,.5)'); sg.addColorStop(1, 'rgba(255,240,180,0)'); c.fillStyle = sg; c.fillRect(sunX - 60, sunY - 60, 120, 120); c.fillStyle = '#fff8dc'; c.beginPath(); c.arc(sunX, sunY, 11, 0, 7); c.fill(); }
    // nuvens fofas em duas alturas
    for (let i = 0; i < 6; i++) { const span = W + 160, x = ((i * 131 - a * 260 * (i % 2 ? .8 : 1.1) + performance.now() * .004 * (1 + i % 3)) % span + span) % span - 80, y = 22 + (i % 3) * 18, s2 = .7 + (i % 3) * .25;
      c.fillStyle = 'rgba(160,190,215,.35)'; c.beginPath(); c.ellipse(x + 4, y + 6, 30 * s2, 7 * s2, 0, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.ellipse(x, y, 26 * s2, 8 * s2, 0, 0, 7); c.ellipse(x - 12 * s2, y - 3 * s2, 12 * s2, 9 * s2, 0, 0, 7); c.ellipse(x + 8 * s2, y - 7 * s2, 14 * s2, 11 * s2, 0, 0, 7); c.fill(); }
    // camadas: montanhas longe (giram devagar) e morros/mar perto (giram mais)
    for (const [kind, par, hgt] of [['far', 1, 58], ['near', 1.6, 34]]) {
      const im = skyLayer(race.theme, kind), wv = W * 4, off = (((-a / (2 * Math.PI)) * wv * par) % wv + wv) % wv, hh = hgt * 120 / (kind === 'far' ? 100 : 120) * (kind === 'far' ? 1 : 1);
      for (let x = -off; x < W; x += wv) c.drawImage(im, x, hzY + 2 - hh, wv, hh);
    }
  }
  // Raio de faísca (estrela pontuda) que pisca na roda: branco/amarelo no começo, azul depois de 0,7 s, laranja depois de 1,5 s.
  function sparkBurst(x, y, w, t) {
    const lvl = driftLvl(t), cols = [['#fff6c2', '#ffd34d'], ['#d8f0ff', '#4fa8ff'], ['#fff1b0', '#ff6a1a'], ['#ffd6ff', '#b44dff']][lvl];
    const R = w * (.22 + lvl * .08) * (.8 + Math.random() * .45), n = 7 + lvl * 2, rot = Math.random() * 7;
    for (const [col, sc] of [[cols[1], 1], [cols[0], .55]]) {
      c.beginPath();
      for (let i = 0; i < n * 2; i++) { const a = rot + i / (n * 2) * Math.PI * 2, rr = i % 2 ? R * sc * .28 : R * sc * (.6 + Math.random() * .6); const px = x + Math.cos(a) * rr, py = y - Math.abs(Math.sin(a)) * rr * .9 + (Math.sin(a) > 0 ? rr * .2 : 0); i ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.closePath(); c.fillStyle = col; c.fill();
    }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame); if (closed || !race) return;
    const dt = Math.max(0, Math.min(.12, (now - race.last) / 1000)); race.last = Math.max(race.last, now);   // nunca tempo negativo (o quadro pode ter começado antes de a pista ficar pronta) e, em celular lento (até ~8 quadros/s), a corrida não fica em câmera lenta
    if (st === 'race') simulate(dt);
    const { player, tr, T } = race;
    const al = st === 'race' ? Math.max(0, Math.min(1, race.acc / DT)) : 1, ip = r => r.px == null ? [r.x, r.y, r.a] : [r.px + (r.x - r.px) * al, r.py + (r.y - r.py) * al, r.pa + angDiff(r.pa, r.a) * al];
    const [pxi, pyi, pai] = ip(player), camT = pai + angDiff(pai, player.mv ?? pai) * .45;   // a câmera olha para onde o kart está indo (mais estável na derrapagem)
    race.camA += angDiff(race.camA, camT) * Math.min(1, dt * 7.5);
    const cam = { x: pxi - Math.cos(race.camA) * CAMD, y: pyi - Math.sin(race.camA) * CAMD, a: race.camA };
    const SX = W / MW, SY = LH / MH, hzY = HZ * SY;
    race.shake = Math.max(0, race.shake - dt); c.save(); if (race.shake > 0) c.translate((Math.random() - .5) * 6 * race.shake / .3, (Math.random() - .5) * 6 * race.shake / .3);
    renderGround(cam);
    c.drawImage(m7, 0, HZ + 1, MW, MH - HZ - 1, 0, (HZ + 1) * SY, W, (MH - HZ - 1) * SY);
    hills(cam.a, hzY + SY, T);
    const haze = c.createLinearGradient(0, hzY, 0, hzY + 40); haze.addColorStop(0, T.sky[1]); haze.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = haze; c.fillRect(0, hzY, W, 40);
    // objetos em perspectiva (do mais longe para o mais perto)
    const fx = Math.cos(cam.a), fy = Math.sin(cam.a), objs = [];
    const proj = (x, y) => { const dx = x - cam.x, dy = y - cam.y, z = dx * fx + dy * fy; if (z < 30 || z > 1500) return null; const lx = dx * -fy + dy * fx, s = F / z; return { z, sx: (MW / 2 + lx * s) * SX, sy: (HZ + CAMH * s) * SY, s: s * SX }; };
    for (const b of race.boxes) if (b.on <= 0) { const p = proj(b.x, b.y); if (p) objs.push({ p, box: true }); }
    for (const t of race.things) { const p = proj(t.x, t.y); if (p) objs.push({ p, thing: t }); }
    for (const o of race.scen) { const p = proj(o.x, o.y); if (p && (o.kind === 'gantry' || p.sx > -80 && p.sx < W + 80)) { const im = race.scenSp[o.kind], wu = o.kind === 'gantry' ? (HW + 40) * 2 : SCEN_H[o.kind] * im.width / im.height; objs.push({ p, img: im, wu, hu: wu * im.height / im.width }); } }
    for (const r of race.racers) { const [rx, ry] = ip(r), p = proj(rx, ry); if (p) { const ph = Math.floor(r.odo / 7) % 2, yv = r.dVis || 0; let img;
        if (Math.abs(yv) < .2) img = r.sprites[r.st < -.35 ? 0 : r.st > .35 ? 2 : 1][ph];
        else { let k = 0; for (let q = 1; q < DYAWS.length; q++) if (Math.abs(DYAWS[q] - yv) < Math.abs(DYAWS[k] - yv)) k = q; img = r.sprites.turned[k][ph]; }
        objs.push({ p, img, wu: KART_W * img.width / 128, hu: KART_H, r }); } }
    for (const f of race.fx) { const p = proj(f.x, f.y); if (p && p.z > CAMD * .7) objs.push({ p, f }); }
    objs.sort((a, b) => b.p.z - a.p.z); const bubbles = [];
    for (const o of objs) {
      if (o.box) { const w = 14 * o.p.s, bob = Math.sin(performance.now() / 260 + o.p.sx) * w * .12; if (w > 1) { c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.ellipse(o.p.sx, o.p.sy, w * .45, w * .12, 0, 0, 7); c.fill(); c.drawImage(race.boxSp, o.p.sx - w / 2, o.p.sy - w * 1.35 + bob, w, w); } continue; }
      if (o.thing) { const t = o.thing, fs = (t.kind === 'banana' ? 12 : t.kind === 'abelha' ? 13 : 11) * o.p.s; if (fs > 2) { c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.ellipse(o.p.sx, o.p.sy, fs * .4, fs * .1, 0, 0, 7); c.fill(); const yy = o.p.sy - (t.h || 0) * o.p.s - (t.kind === 'abelha' ? Math.sin(performance.now() / 60) * fs * .1 : 0); c.drawImage(emoji(ITEMS[t.kind]), o.p.sx - fs * .6, yy - fs * 1.05, fs * 1.2, fs * 1.2); } continue; }
      if (o.f) { const f = o.f, a = f.life / f.max, rr = f.size * o.p.s * (1.6 - a * .6); c.globalAlpha = Math.min(1, a * 1.5); c.fillStyle = f.col; c.beginPath(); c.arc(o.p.sx, o.p.sy - f.h * o.p.s, Math.max(.6, rr), 0, 7); c.fill(); c.globalAlpha = 1; continue; }
      const w = o.wu * o.p.s, h = o.hu * o.p.s; if (w < 1.5) continue;
      c.save(); c.translate(o.p.sx, o.p.sy);
      if (!o.r && o.img !== race.boxSp && o.p.z < CAMD) { if (o.p.z < CAMD * .55) { c.restore(); continue; } c.globalAlpha = (o.p.z - CAMD * .55) / (CAMD * .45); }   // árvore entre a câmera e o kart: some suavemente
      if (!o.r && o.img.width !== 512) { c.fillStyle = 'rgba(0,0,0,.16)'; c.beginPath(); c.ellipse(0, 0, w * .38, w * .1, 0, 0, 7); c.fill(); }   // sombra no chão
      if (o.r) {
        const r = o.r;
        c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(0, -h * .015, w * .5, w * .085, 0, 0, 7); c.fill();   // sombra colada no chão
        if (r.kind === 'ghost') c.globalAlpha = .55;
        const vib = race.cd > 0 ? 0 : r.tr.dist > HW && r.v > 60 ? Math.abs(Math.sin(r.odo / 3)) * -.8 : 0;   // parado antes da largada; trepida só na grama
        c.translate(0, -r.hop * o.p.s + vib);
        const sq = r.squash > 0 ? 1 - r.squash * .9 : 1; if (sq !== 1) c.scale(1 / Math.sqrt(sq), sq);
        if (r.scared > 0) { c.scale(.72, .72); }   // encolhido de medo do trovão
        if (r.boost > 0) { c.fillStyle = Math.floor(race.t / 50) % 2 ? '#ffcf3a' : '#ff7b22'; for (const sx of [-.14, .14]) { c.beginPath(); c.ellipse(w * sx, -h * .02, w * .06, h * (.08 + Math.random() * .05), 0, 0, 7); c.fill(); } }
      }
      if (o.r) {   // a base das rodas encosta no chão
        const k = w / o.img.width, ax = o.img.anchor[0] * k, ay = o.img.anchor[1] * k; c.drawImage(o.img, -ax, -ay, w, o.img.height * k);
        if (o.r.drift > .05) for (const [wx, wy] of o.img.wheels) sparkBurst(wx * k - ax, wy * k - ay, w, o.r.drift);   // raios de faísca nas duas rodas de trás
        if (o.r.shield > 0 && (o.r.shield > 2 || Math.floor(race.t / 120) % 2)) { const g = c.createRadialGradient(-w * .1, -h * .65, w * .05, 0, -h * .45, w * .7); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(.7, 'rgba(170,225,255,.18)'); g.addColorStop(1, 'rgba(255,180,240,.45)'); c.fillStyle = g; c.beginPath(); c.ellipse(0, -h * .45, w * .62, h * .55, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.5; c.stroke(); }   // bolha de sabão
      } else c.drawImage(o.img, -w / 2, -h, w, h);
      if (o.r?.zap > 0) { const top = -o.p.sy - 10; c.save(); c.strokeStyle = '#fff6a0'; c.shadowColor = '#ffd34d'; c.shadowBlur = 10; c.lineWidth = Math.max(2, w * .06); c.beginPath(); let y = top, x = 0; c.moveTo(x, y); while (y < -h * .6) { y += 16 + Math.random() * 14; x = (Math.random() - .5) * w * .6; c.lineTo(x, Math.min(y, -h * .6)); } c.stroke(); c.restore(); }   // raio do trovão caindo no kart
      if (o.r?.emo && race.t - o.r.emo.t < 1300 && o.p.z < 700) bubbles.push({ x: o.p.sx, y: o.p.sy - (h + o.r.hop * o.p.s), e: o.r.emo, w });
      if (o.r && o.r !== player && o.p.z < 520) { c.globalAlpha = 1; c.rotate(0); const lb = nameTag(o.r.name, o.r.kind === 'ghost'); c.drawImage(lb, -lb.width / 6, -h - 4 - 11, lb.width / 3, lb.height / 3); }
      c.restore();
    }
    for (const b of bubbles) {   // balõezinhos com a reação de cada piloto
      const age = (race.t - b.e.t) / 1300, pop = age < .12 ? age / .12 : 1, fs = Math.max(11, Math.min(20, b.w * .45)) * (0.6 + .4 * pop), y = b.y - 4 - fs * .7 - age * 6;
      c.globalAlpha = age > .8 ? (1 - age) / .2 : 1; c.fillStyle = '#fff'; c.beginPath(); c.arc(b.x, y, fs * .78, 0, 7); c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(58,42,34,.6)'; c.stroke();
      c.beginPath(); c.moveTo(b.x - 3, y + fs * .7); c.lineTo(b.x, y + fs * .7 + 5); c.lineTo(b.x + 3, y + fs * .7); c.fill();
      { const im = emoji(b.e.txt), z = fs * 1.24; c.drawImage(im, b.x - z / 2, y + 1 - z * 40 / 72, z, z); } c.globalAlpha = 1;   // emoji desenhado uma vez e reaproveitado (texto de emoji a cada quadro pesa no celular)
    }
    c.restore();
    if (race.flash > 0) { c.fillStyle = `rgba(255,255,230,${race.flash * 1.2})`; c.fillRect(0, 0, W, LH); }   // clarão da trovoada
    // linhas de velocidade quando o kart está no turbo
    if ((player.boost > 0 || player.v > VMAX * .93) && st === 'race') { c.strokeStyle = player.boost > 0 ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.2)'; c.lineWidth = 2; for (let i = 0; i < (player.boost > 0 ? 7 : 3); i++) { const side = i % 2 ? 1 : -1, y = LH * (.35 + Math.random() * .55), x0 = W / 2 + side * (W * .32 + Math.random() * 40); c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + side * 40, y + (y - LH * .45) * .25); c.stroke(); } }
    // aparelho lento: reduz a resolução do chão (e lembra para a próxima vez)
    if (!lowQ && st === 'race') { slowT = dt > .028 ? slowT + dt : Math.max(0, slowT - dt * .5); if (slowT > 2.5) { lowQ = true; try { localStorage.setItem('pv-kart-lq', '1'); } catch { } fit(); } }
    hud(now);
    if (race.done && st === 'race' && race.t - race.doneAt > 1800) results();
  }
  function hud() {
    const { tr, player } = race, total = LAPS * tr.len, lap = Math.min(LAPS, Math.max(1, Math.floor(player.tr.prog / tr.len) + 1));
    const top = 14;
    const pill = (x, y, w, h) => { c.fillStyle = 'rgba(30,24,20,.55)'; c.beginPath(); c.roundRect(x, y, w, h, 10); c.fill(); };
    c.textAlign = 'left'; pill(76, top, 92, 40); c.fillStyle = '#fff'; c.font = '800 13px system-ui'; c.fillText(`Volta ${lap}/${LAPS}`, 86, top + 16); c.font = '600 12px system-ui'; c.fillText(fmt(player.ftime ?? race.t), 86, top + 32);
    const S = standings().sort((a, b) => b.prog - a.prog), pos = S.findIndex(s => s.r === player) + 1;
    pill(174, top, 52, 40); c.fillStyle = pos === 1 ? '#ffd34d' : '#fff'; c.font = '900 22px system-ui'; c.textAlign = 'center'; c.fillText(ord(pos), 200, top + 28);
    c.drawImage(race.mini, W - 76, top - 4, 70, 70);
    for (const r of race.racers) { c.fillStyle = r === player ? '#e8463c' : r.kind === 'ghost' ? 'rgba(120,170,235,.9)' : '#3a3a44'; c.beginPath(); c.arc(W - 76 + r.x / WORLD * 70, top - 4 + r.y / WORLD * 70, r === player ? 3.5 : 2.5, 0, 7); c.fill(); }
    // botões de direção
    const inp = st === 'race' ? input() : 0, by = LH - 74;
    for (const [x, dir, on] of [[50, -1, inp < 0], [W - 50, 1, inp > 0]]) {
      c.fillStyle = on ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.28)'; c.beginPath(); c.arc(x, by, 36, 0, 7); c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(30,24,20,.35)'; c.stroke();
      c.fillStyle = 'rgba(30,24,20,.75)'; c.beginPath(); c.moveTo(x + dir * 14, by); c.lineTo(x - dir * 9, by - 15); c.lineTo(x - dir * 9, by + 15); c.closePath(); c.fill();
    }
    { // botão do item (meio, embaixo) e roleta da caixa-surpresa
      const [bx, by2] = itemBtn(), pl = race.player, has = pl.item && !race.done;
      c.fillStyle = has ? 'rgba(255,246,214,.92)' : 'rgba(255,255,255,.22)'; c.beginPath(); c.arc(bx, by2, 30, 0, 7); c.fill(); c.lineWidth = 3; c.strokeStyle = has ? '#e8a23a' : 'rgba(30,24,20,.3)'; c.stroke();
      if (has) { const keys2 = Object.keys(ITEMS), ic = pl.rolling > 0 ? ITEMS[keys2[Math.floor(race.t / 70) % keys2.length]] : ITEMS[pl.item]; c.drawImage(emoji(ic), bx - 22, by2 - 23, 44, 44);
        if (pl.rolling <= 0) { c.font = '700 10px system-ui'; c.fillStyle = 'rgba(30,24,20,.75)'; c.fillText('toque!', bx, by2 + 44); } }
      else { c.save(); c.setLineDash([5, 5]); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.arc(bx, by2, 22, 0, 7); c.stroke(); c.restore(); c.font = '700 9px system-ui'; c.textAlign = 'center'; c.fillStyle = 'rgba(30,24,20,.55)'; c.fillText('sem item', bx, by2 + 3); }   // vazio: só o contorno tracejado
    }
    if (race.cd > 3.6) { c.font = '900 34px system-ui'; c.textAlign = 'center'; c.lineWidth = 7; c.strokeStyle = 'rgba(30,24,20,.6)'; c.strokeText('Prontos?', W / 2, LH * .4); c.fillStyle = '#fff'; c.fillText('Prontos?', W / 2, LH * .4); }   // esperando a largada combinada
    else if (race.cd > 0) {
      const n = Math.ceil(race.cd - .6); if (n !== race.beeped && n >= 0) { race.beeped = n; n > 0 ? sound?.beep?.() : sound?.go?.(); }
      c.font = '900 64px system-ui'; c.textAlign = 'center'; c.lineWidth = 8; c.strokeStyle = 'rgba(30,24,20,.6)'; const txt = n > 0 ? String(n) : 'JÁ!';
      if (race.cd > .6 || n === 0) { c.strokeText(txt, W / 2, LH * .4); c.fillStyle = n > 0 ? '#fff' : '#ffd34d'; c.fillText(txt, W / 2, LH * .4); }
    } else if (race.t < 700) { c.font = '900 64px system-ui'; c.textAlign = 'center'; c.lineWidth = 8; c.strokeStyle = 'rgba(30,24,20,.6)'; c.strokeText('JÁ!', W / 2, LH * .4); c.fillStyle = '#ffd34d'; c.fillText('JÁ!', W / 2, LH * .4); }
    if (race.banner && race.t - race.banner.t < 900) {   // aviso do miniturbo ao soltar a derrapagem
      const b = race.banner, age = (race.t - b.t) / 900, sc = age < .15 ? .6 + age / .15 * .4 : 1; c.save(); c.translate(W / 2, LH * .73); c.scale(sc, sc); c.globalAlpha = age > .7 ? (1 - age) / .3 : 1;
      c.font = `900 ${[0, 18, 22, 28][b.lvl]}px system-ui`; c.textAlign = 'center'; c.lineWidth = 6; c.strokeStyle = 'rgba(30,24,20,.6)'; c.strokeText(b.txt, 0, 0); c.fillStyle = ['', '#7fd0ff', '#ffb347', '#d68cff'][b.lvl]; c.fillText(b.txt, 0, 0); c.restore();
    }
    const lapNow = Math.floor(player.tr.prog / tr.len);
    if (lapNow > (race.lapShown ?? 0) && lapNow < LAPS) { race.lapShown = lapNow; race.lapAt = race.t; }
    if (race.lapAt != null && race.t - race.lapAt < 1500) { c.font = '900 26px system-ui'; c.textAlign = 'center'; c.lineWidth = 6; c.strokeStyle = 'rgba(30,24,20,.6)'; const t = race.lapShown === LAPS - 1 ? 'Última volta!' : `Volta ${race.lapShown + 1}`; c.strokeText(t, W / 2, LH * .3); c.fillStyle = '#fff'; c.fillText(t, W / 2, LH * .3); }
    if (race.done) { c.font = '900 40px system-ui'; c.textAlign = 'center'; c.lineWidth = 8; c.strokeStyle = 'rgba(30,24,20,.6)'; c.strokeText('Chegada!', W / 2, LH * .36); c.fillStyle = '#ffd34d'; c.fillText('Chegada!', W / 2, LH * .36); }
    if (st === 'race' && !race.done) engine?.(Math.min(1, player.v / VBOOST), { drift: player.drift ? Math.max(.5, driftLvl(player.drift)) : 0, near: race.racers.reduce((m, r) => r.kind === 'cpu' && r.drift ? Math.max(m, 1 - Math.hypot(r.x - player.x, r.y - player.y) / 260) : m, 0), off: player.tr.dist > HW, boost: player.boost > 0 }); else engine?.(-1);
  }

  // ----- fim da corrida -----
  async function results() {
    st = 'results'; back.hidden = true; engine?.(-1);
    const { player, cfg } = race, S = standings().sort((a, b) => a.est - b.est), pos = S.findIndex(s => s.r === player) + 1;
    const list = el('div'); list.className = 'mgrank'; list.append(el('b', `${TRACKS[cfg.track].icon} ${TRACKS[cfg.track].name}`));
    S.forEach((s, i) => { const l = el('div'); l.append(el('span', `${['🥇', '🥈', '🥉'][i] || ord(i + 1)} ${s.r.name}${s.r.kind === 'ghost' ? ' 👻 ' + s.r.owner : s.r.kind === 'cpu' ? ' · vila' : ''}`), el('b', fmt(s.ft ?? s.est))); if (s.r === player) l.style.fontWeight = '700'; list.append(l); });
    show(pos === 1 ? '🏆 Você venceu!' : `${ord(pos)} lugar!`, 'Salvando o seu tempo…', [], list);
    let r = null, msg = '';
    if (race.raceId) { try { r = await call('kart_finish', { raceId: race.raceId, time: player.ftime, ghost: race.samples, ...(cfg.challenge ? { challengeId: cfg.challenge.id } : {}), ...(cfg.live ? { roomId: cfg.live.room.id } : {}) }); } catch (e) { msg = e.message || 'Não foi possível salvar o tempo.'; } }
    if (closed) return;
    if (r) {
      if (Number.isFinite(r.coins)) onCoins?.(r.coins);
      const bits = [`Seu tempo: ${fmt(r.time)}${r.record ? ' · novo recorde nesta pista! 🎉' : ''}`];
      if (r.reward) bits.push(`+${r.reward} 🪙`);
      if (r.livePrize?.item) { bits.push('Você venceu a corrida ao vivo e ganhou o Capacete de corrida ⛑️!'); onInventory?.(); } else if (r.livePrize?.coins) bits.push(`Você venceu a corrida ao vivo! +${r.livePrize.coins} 🪙`);
      if (r.gpPos) bits.push(`GP da semana: você está em ${ord(r.gpPos)} de ${r.gpCount}.`);
      if (r.duel) { bits.push(r.duel.won ? `Você venceu o desafio (${fmt(r.time)} × ${fmt(r.duel.theirTime)})!` : `Não foi dessa vez: o tempo do seu amigo foi ${fmt(r.duel.theirTime)}.`); if (r.duel.won && r.duel.prize?.item) { bits.push('Ganhou o Capacete de corrida ⛑️! Está na mochila.'); onInventory?.(); } else if (r.duel.won && r.duel.prize?.coins) bits.push(`Você já tinha o capacete: +${r.duel.prize.coins} 🪙.`); }
      msg = bits.join(' ');
    } else if (!msg) msg = online ? 'Corrida terminada!' : `Seu tempo: ${fmt(player.ftime)}. Entre com sua conta para guardar os tempos e desafiar amigos.`;
    if (race.driftCount) msg += ` 💨 ${race.driftCount} ${race.driftCount > 1 ? 'miniturbos' : 'miniturbo'} na corrida${race.superCount ? ` (${race.superCount} super 🚀)` : ''}.`;
    if (cfg.mode === 'live') {   // corrida ao vivo: mostra a classificação da sala e vai atualizando até todos chegarem
      const box = el('div'); box.className = 'mgrank';
      const draw = room => { box.replaceChildren(el('b', '🔴 Corrida ao vivo')); const ms = (room?.members || []).filter(m => m.joined).sort((a, b) => (a.time ?? 1e12) - (b.time ?? 1e12));
        ms.forEach((m, i) => { const l = el('div'); l.append(el('span', `${m.time != null ? ['🥇', '🥈', '🥉'][i] || ord(i + 1) : '⏳'} ${m.id === cfg.live.myId ? 'Você' : m.nick} · ${m.pet}`), el('b', m.time != null ? fmt(m.time) : 'correndo…')); if (m.id === cfg.live.myId) l.style.fontWeight = '700'; box.append(l); }); };
      draw(null); const tries = { n: 0 };
      const poll = async () => { if (closed || st !== 'results' || race?.cfg !== cfg) return; try { const rr = await call('kart_live_result', { roomId: cfg.live.room.id }); draw(rr.room); if (rr.room.members.some(m => m.joined && m.time == null) && ++tries.n < 45) setTimeout(poll, 2000); } catch { } };
      if (online) poll();
      show(pos === 1 ? '🏆 Você chegou primeiro!' : `${ord(pos)} lugar!`, msg, [btn('Menu', menu, true), btn('Voltar para casa', close)], box);
      return;
    }
    const again = btn('Correr de novo', () => start(cfg), true), buttons = [again];
    if (r?.runId && home?.friends?.length) buttons.push(btn('⚔️ Desafiar amigo', () => pickFriend(r.runId, r.time, cfg.track)));
    buttons.push(btn('Menu', menu), btn('Voltar para casa', close));
    show(pos === 1 ? '🏆 Você venceu!' : `${ord(pos)} lugar!`, msg, buttons, list);
  }
  function pickFriend(runId, time, track) {
    const list = el('div', null, 'display:grid;gap:6px;max-height:44vh;overflow:auto');
    const err = el('p', '', 'color:#b3402f;margin:0');
    for (const f of home.friends) {
      const b = el('button', `${f.nick} · ${f.pet}`, 'text-align:left;padding:10px 12px;border-radius:12px');
      b.onclick = async () => { for (const x of list.querySelectorAll('button')) x.disabled = true; b.textContent = 'Enviando…';
        try { await call('kart_challenge', { runId, friendId: f.id }); show('Desafio enviado! ⚔️', `${f.nick} vai receber o seu tempo de ${fmt(time)} em ${TRACKS[track].name}. Se ganhar de você, leva o capacete; se não conseguir, o capacete é seu.`, [btn('Menu', menu, true), btn('Voltar para casa', close)]); }
        catch (e) { err.textContent = e.message || 'Não foi possível enviar.'; for (const x of list.querySelectorAll('button')) x.disabled = false; b.textContent = `${f.nick} · ${f.pet}`; } };
      list.append(b);
    }
    const wrap = el('div'); wrap.append(list, err);
    show('Quem você quer desafiar?', `Seu tempo de ${fmt(time)} vira o fantasma que o amigo vai enfrentar.`, [btn('Voltar', () => results0())], wrap);
    const results0 = () => show('Corrida terminada', null, [btn('Menu', menu, true), btn('Voltar para casa', close)]);
  }

  raf = requestAnimationFrame(frame);
  // Aberto por um convite da corrida ao vivo (aviso no jogo ou notificação): vai direto para a sala.
  if (online && liveRoom) joinLive(String(liveRoom)); else menu();
  return { close, _debug: () => race };
}
