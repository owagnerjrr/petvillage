// Pet Village — cenários, céu, clima e iluminação.
// O fundo estático é desenhado em canvases fora da tela e só é refeito quando
// o período do dia ou o clima mudam, para poupar CPU nos celulares.

import { HOUSE_DEFAULT, GARDEN_DEFAULT } from './nav.js';
const W = 320, H = 568, WX = 568 / 440;

// ---------- Utilidades de cor ----------
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, u) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * u).toString(16).padStart(2, '0')).join(''); };

// ---------- Clima ----------
export function weatherClass(code) {
  if (code == null) return 'clear';
  if (code === 0) return 'clear';
  if (code === 1 || code === 2) return 'partly';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  return 'overcast';
}
export const isWet = cls => cls === 'rain' || cls === 'drizzle' || cls === 'storm';

// ---------- Estações ----------
// Hemisfério sul por padrão (jogo brasileiro); com a localização, usa o hemisfério real.
export function season(date = new Date(), lat) {
  const m = date.getMonth(), south = lat == null || lat < 0;
  const n = ['summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter', 'winter', 'winter', 'spring', 'spring', 'spring', 'summer'][m];
  return south ? n : { summer: 'winter', winter: 'summer', autumn: 'spring', spring: 'autumn' }[n];
}
const SEASON_GRASS = { summer: ['#b1d78e', '#9bca81'], autumn: ['#c7cf86', '#b3b874'], winter: ['#b9cfa3', '#a7bd94'], spring: ['#b5dc8f', '#a0cf82'] };
const SEASON_TREE = { summer: ['#55945d', '#82bc6b', '#a3d17c'], autumn: ['#b8642f', '#d9893a', '#efb04a'], winter: ['#4f7a5a', '#6a9670', '#86ad86'], spring: ['#5a9a5f', '#86c06d', '#a7d47e'] };

// ---------- Hora do dia ----------
// Amanhecer 5–7, dia 7–16, entardecer 16–19, noite 19–5 (com transições suaves).
const SKY = [
  [0, '#1d2846', '#34476b'], [5, '#1d2846', '#34476b'], [6, '#6c76ad', '#f2b49b'], [7, '#8ccbe0', '#cfeef0'],
  [16, '#8ccbe0', '#cfeef0'], [17.5, '#7d72aa', '#f5b285'], [19, '#1d2846', '#34476b'], [24, '#1d2846', '#34476b'],
];
export function timeState(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60;
  let k = 0; while (SKY[k + 1][0] <= h) k++;
  const [h0, t0, b0] = SKY[k], [h1, t1, b1] = SKY[k + 1], u = (h - h0) / (h1 - h0);
  const period = h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'dusk' : 'night';
  // escuridão 0..1 e calor (tons alaranjados de amanhecer/entardecer)
  const dark = h < 5 || h >= 19.5 ? 1 : h < 7 ? Math.max(0, 1 - (h - 5) / 1.6) : h >= 17 ? Math.min(1, (h - 17) / 2.2) : 0;
  const warm = period === 'dawn' ? Math.sin(Math.PI * (h - 5) / 2) : period === 'dusk' ? Math.sin(Math.PI * (h - 16) / 3) : 0;
  return { h, period, top: mix(t0, t1, u), bottom: mix(b0, b1, u), dark, warm, night: period === 'night' };
}

const GRAY = { clear: 0, partly: .12, overcast: .5, fog: .55, drizzle: .55, rain: .65, storm: .8, snow: .45 };
function skyColors(ts, cls) {
  const g = GRAY[cls] || 0, gray = ts.dark > .5 ? '#2b3140' : cls === 'storm' ? '#5d6878' : cls === 'snow' || cls === 'fog' ? '#c9d0d6' : '#8f9ea8';
  return [mix(ts.top, gray, g), mix(ts.bottom, gray, g * .85)];
}

// ---------- Cache de camadas ----------
const cache = {};
let SCALE = 1;
export function setScale(k) { if (k !== SCALE) { SCALE = k; for (const x of Object.keys(cache)) { try { cache[x].width = cache[x].height = 0; } catch { } delete cache[x]; } } }
// Guarda até 2 versões de cada camada (a atual e a próxima, preparada antes): assim a troca de horário não trava.
const born = {};
function layer(key, draw) {
  if (cache[key]) return cache[key];
  const pre = key.split('|')[0], same = Object.keys(cache).filter(k => k.split('|')[0] === pre).sort((a, b) => born[a] - born[b]);
  while (same.length >= 2) { const k = same.shift(); try { cache[k].width = cache[k].height = 0; } catch { } delete cache[k]; delete born[k]; }   // libera a memória na hora (evita a faxina pesada depois)
  born[key] = performance.now();
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W * SCALE, H * SCALE) : Object.assign(document.createElement('canvas'), { width: W * SCALE, height: H * SCALE });
  const lc = cv.getContext('2d'); lc.scale(SCALE, SCALE); draw(lc);
  return (cache[key] = cv);
}

function tools(c) {
  const rect = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  const poly = (a, f, s) => { c.beginPath(); a.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = f; c.fill(); if (s) { c.strokeStyle = s; c.lineWidth = 2.5; c.stroke(); } };
  const oval = (x, y, a, b, f) => { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, Math.PI * 2); c.fillStyle = f; c.fill(); };
  return { rect, poly, oval };
}

// ---------- Jardim ----------
function gardenLand(c, ts, cls, sea = 'summer') {
  const { rect, poly } = tools(c), d = ts.dark, snow = cls === 'snow', G = SEASON_GRASS[sea];
  const col = (day, night) => mix(day, night, d);
  c.save(); c.scale(1, WX);
  poly([[0, 190], [55, 124], [123, 193], [180, 112], [254, 181], [320, 137], [320, 235], [0, 235]], col('#78b4a4', '#3f5868'));
  if (snow) { poly([[45, 136], [55, 124], [68, 137]], '#f4f6f8'); poly([[168, 126], [180, 112], [193, 126]], '#f4f6f8'); poly([[310, 145], [320, 137], [320, 147]], '#f4f6f8'); }
  poly([[0, 212], [70, 172], [127, 204], [218, 165], [320, 205], [320, 250], [0, 250]], col('#9cc99a', '#4e6e62'));
  rect(0, 212, 320, 228, col(snow ? '#c9dcc2' : G[0], '#3f6249'));
  poly([[0, 300], [72, 286], [145, 303], [220, 280], [320, 298], [320, 440], [0, 440]], col(snow ? '#bcd3b6' : G[1], '#395a44'));
  for (let i = 0; i < 90; i++) {
    const a = i * 67 % 320, b = 218 + i * 43 % 180;
    rect(a, b, 2, 2, col(i % 3 ? '#82b974' : '#c5e1a1', '#4f7656'));
    if (i % (sea === 'spring' ? 5 : sea === 'winter' ? 16 : 8) === 0 && !snow) {
      const pet = col(i % 2 ? '#ef9eac' : '#ffe18a', i % 2 ? '#8f6f86' : '#9a9070');
      rect(a, b - 4, 2, 7, col('#6ba264', '#3e6045')); rect(a - 3, b - 6, 8, 3, pet); rect(a, b - 8, 2, 7, pet); rect(a, b - 6, 2, 2, col('#fff4ce', '#b8b39a'));
    }
    if (snow && i % 3 === 0) rect(a + 3, b + 1, 3, 2, '#f7f9fb');
  }
  c.restore();
}

function skyLayer(c, ts, cls) {
  const [top, bottom] = skyColors(ts, cls), g = c.createLinearGradient(0, 0, 0, 320);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  c.fillStyle = g; c.fillRect(0, 0, W, 330);
}

function sunMoon(c, ts, cls, t) {
  const { rect } = tools(c), hidden = cls === 'overcast' || isWet(cls) || cls === 'fog' || cls === 'snow';
  c.save(); c.scale(1, WX);
  if (ts.h >= 5.6 && ts.h <= 18.6) {
    const u = (ts.h - 5.6) / 13, x = 30 + u * 240, y = 120 - Math.sin(Math.PI * u) * 85;
    c.globalAlpha = hidden ? .25 : 1;
    const sun = mix('#fff0a0', '#ffb46a', ts.warm);
    rect(x - 16, y - 20, 32, 40, sun); rect(x - 22, y - 12, 44, 24, sun);
    if (!hidden) { c.globalAlpha = .25 + Math.sin(t / 900) * .05; rect(x - 26, y - 4, 52, 8, sun); rect(x - 4, y - 26, 8, 52, sun); }
  } else {
    const hh = ts.h >= 18 ? ts.h - 18.6 : ts.h + 5.4, u = Math.min(1, Math.max(0, hh / 11)), x = 280 - u * 240, y = 115 - Math.sin(Math.PI * u) * 75;
    c.globalAlpha = hidden ? .3 : 1;
    // Lua crescente em pixel art: disco claro recortado por um disco da cor do céu.
    const [top, bottom] = skyColors(ts, cls), skyAt = mix(top, bottom, Math.min(1, y * WX / 320));
    const disc = (cx, cy, r, f) => { for (let k = -r; k <= r; k += 2) { const w = Math.round(Math.sqrt(r * r - k * k)); rect(cx - w, cy + k, w * 2, 2, f); } };
    c.globalAlpha = hidden ? .3 : .25; disc(x, y, 20, '#f1e6c3');
    c.globalAlpha = hidden ? .3 : 1; disc(x, y, 14, '#f1e6c3'); disc(x + 3, y + 1, 9, '#e2d5ad'); disc(x + 7, y - 3, 13, skyAt);
  }
  c.restore(); c.globalAlpha = 1;
}

function stars(c, ts, cls, t) {
  if (ts.dark < .35 || !(cls === 'clear' || cls === 'partly')) return;
  c.save(); c.globalAlpha = Math.min(1, (ts.dark - .35) * 2);
  for (let i = 0; i < 34; i++) {
    const x = (i * 97) % 320, y = 12 + (i * 53) % 200, tw = Math.sin(t / 700 + i * 1.7) > .55;
    c.fillStyle = '#f6efd2'; c.fillRect(x, y, tw ? 2 : 1, tw ? 2 : 1);
  }
  c.restore();
}

function clouds(c, ts, cls, t) {
  const n = { clear: 3, partly: 5, overcast: 9, fog: 5, drizzle: 8, rain: 10, storm: 11, snow: 8 }[cls] || 3;
  const dark = isWet(cls) || cls === 'storm', base = dark ? (cls === 'storm' ? '#6d7684' : '#a6b1ba') : cls === 'overcast' ? '#d5dbdf' : '#eef4e3';
  const col = mix(base, '#56617a', ts.dark * .8);
  c.save(); c.scale(1, WX);
  for (let i = 0; i < n; i++) {
    const s = 1 + (i % 3) * .35 + (n > 6 ? .4 : 0), a = (i * 117 + t / (380 + i * 40)) % 400 - 50, b = 30 + (i * 37) % 95;
    c.fillStyle = col; c.fillRect(a, b + 8 * s, 42 * s, 9 * s); c.fillRect(a + 8 * s, b, 23 * s, 10 * s);
    if (n > 6) c.fillRect(a + 22 * s, b + 3 * s, 18 * s, 8 * s);
  }
  c.restore();
}

// ---------- Casa ----------
// Papéis de parede e pisos da loja (o padrão é a parede creme listrada e o assoalho de madeira).
export const WALLS = { parede_listras: 'Listras pastel', parede_flores: 'Florzinhas', parede_ceu: 'Céu com nuvens', parede_rosa: 'Rosa', parede_azul: 'Azul', parede_menta: 'Verde-menta', parede_lilas: 'Lilás', parede_amarela: 'Amarelinha', parede_tijolo: 'Tijolinhos', parede_madeira: 'Madeira', parede_estrelas: 'Estrelinhas', parede_preta: 'Preta' };
// Paredes de uma cor só: [cor, cor das linhas finas]
const PLAIN_WALL = { parede_rosa: ['#f7d9e3', '#efc8d6'], parede_azul: ['#d6e7f6', '#c3d9ee'], parede_menta: ['#d5efdf', '#c0e3cd'], parede_lilas: ['#e6ddf5', '#d6caee'], parede_amarela: ['#fbefbb', '#f2e0a0'], parede_preta: ['#2e2b31', '#3a363e'] };
// Cortinas: [cor do pano, cor das dobras]
export const CURTAINS = { cortina_azul: ['#8fb3dc', '#7499c6'], cortina_verde: ['#9ccc95', '#80b479'], cortina_amarela: ['#f3d36e', '#dfbb4f'], cortina_lilas: ['#bda6e3', '#a28acf'], cortina_rosa: ['#f2a9bf', '#de8ea7'], cortina_branca: ['#f7f3ea', '#e2dccf'], cortina_preta: ['#3a3740', '#2a2830'], cortina_bolinhas: ['#e8726f', '#cf5b59'] };
export const FLOORS = { piso_escuro: 'Madeira escura', piso_xadrez: 'Azulejo xadrez', piso_carpete: 'Carpete verde', piso_claro: 'Madeira clara', piso_marmore: 'Mármore', piso_cimento: 'Cimento queimado', piso_rosa: 'Azulejo rosa', piso_azul: 'Carpete azul', piso_preto: 'Porcelanato preto' };
function roomLayer(c, ts, wall, floor) {
  const { rect, oval } = tools(c), d = ts.dark * .35, col = (a) => mix(a, '#3a3550', d);
  // parede
  if (wall === 'parede_listras') { rect(0, 0, 320, 264, col('#f6e6ee')); for (let x = 0; x < 320; x += 32) rect(x, 0, 14, 264, col('#e3f0f6')); for (let x = 14; x < 320; x += 32) rect(x, 0, 2, 264, col('#ffffff')); }
  else if (wall === 'parede_flores') { rect(0, 0, 320, 264, col('#eef5df')); for (let r = 0; r < 9; r++) for (let k = 0; k < 9; k++) { const y = 14 + r * 30, x = (r % 2) * 20 + 10 + k * 40, pc = col(['#f3a8bf', '#f6d36b', '#b9a2ea'][(r + k) % 3]); for (const [a, b] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) oval(x + a, y + b, 2.6, 2.6, pc); oval(x, y, 1.6, 1.6, col('#fff6d0')); } }
  else if (wall === 'parede_ceu') { rect(0, 0, 320, 264, col('#cfe7f7')); for (const [x, y] of [[40, 40], [200, 26], [120, 120], [260, 150], [30, 200], [180, 220]]) { oval(x, y, 18, 7, col('#ffffff')); oval(x - 10, y + 2, 10, 5, col('#ffffff')); oval(x + 11, y + 2, 11, 5, col('#ffffff')); } }
  else if (PLAIN_WALL[wall]) { const [a, b] = PLAIN_WALL[wall]; rect(0, 0, 320, 264, col(a)); for (let y = 0; y < 270; y += 24) rect(0, y, 320, 2, col(b)); }
  else if (wall === 'parede_tijolo') { rect(0, 0, 320, 264, col('#f4e1d4')); for (let r = 0; r * 16 < 264; r++) for (let x = (r % 2) * -18; x < 320; x += 36) { rect(x + 1, r * 16 + 1, 34, 14, col(r % 3 === 1 && (x / 36 | 0) % 2 ? '#dca98f' : '#e6b59c')); rect(x + 2, r * 16 + 2, 32, 2, col('#efc6b0')); } }
  else if (wall === 'parede_madeira') { rect(0, 0, 320, 264, col('#ddb07e')); for (let x = 0; x < 320; x += 20) { rect(x, 0, 2, 264, col('#c4935f')); rect(x + 3, 0, 2, 264, col('#e8c194')); } for (const [x, y] of [[46, 60], [128, 170], [210, 40], [290, 200], [86, 230]]) oval(x, y, 3, 5, col('#c69a6a')); }
  else if (wall === 'parede_estrelas') { rect(0, 0, 320, 264, col('#4b5b9a')); for (let k = 0; k < 46; k++) { const x = (k * 131 + 17) % 314, y = (k * 71 + 9) % 250, big = k % 3 === 0, c2 = col(k % 4 ? '#ffe27a' : '#ffffff'); if (big) { rect(x, y - 3, 2, 8, c2); rect(x - 3, y, 8, 2, c2); } else rect(x, y, 2, 2, c2); } }
  else { rect(0, 0, 320, 264, col('#f3dfba')); for (let y = 0; y < 270; y += 24) rect(0, y, 320, 2, col('#e7cba4')); }
  // piso
  if (floor === 'piso_escuro') { rect(0, 264, 320, 304, col('#7a4f36')); for (let y = 270; y < 568; y += 26) { rect(0, y, 320, 2, col('#5d3a27')); for (let x = (y % 52 ? 30 : 0); x < 320; x += 70) rect(x, y, 2, 26, col('#5d3a27')); } }
  else if (floor === 'piso_xadrez') { rect(0, 264, 320, 304, col('#f4efe6')); for (let r = 0; r < 11; r++) for (let x = (r % 2) * 28; x < 320; x += 56) rect(x, 264 + r * 28, 28, 28, col('#9cc3d8')); }
  else if (floor === 'piso_carpete') { rect(0, 264, 320, 304, col('#8fbf86')); for (let k = 0; k < 900; k++) { const x = (k * 97) % 320, y = 266 + (k * 53) % 300; rect(x, y, 1, 2, col(k % 2 ? '#7cae74' : '#a3cf98')); } }
  else if (floor === 'piso_claro') { rect(0, 264, 320, 304, col('#e6c38f')); for (let y = 270; y < 568; y += 30) { rect(0, y, 320, 2, col('#caa36e')); for (let x = (y % 60 ? 40 : 0); x < 320; x += 80) rect(x, y, 2, 30, col('#caa36e')); } }
  else if (floor === 'piso_marmore') { rect(0, 264, 320, 304, col('#f2efea')); for (let y = 264; y < 568; y += 40) rect(0, y, 320, 2, col('#dcd6ce')); for (let x = 0; x < 320; x += 40) rect(x, 264, 2, 304, col('#dcd6ce')); for (let k = 0; k < 14; k++) { const x = (k * 89) % 300, y = 280 + (k * 47) % 270; for (let j = 0; j < 6; j++) rect(x + j * 3, y + j * 2, 4, 1, col('#cfc8c0')); } }
  else if (floor === 'piso_cimento') { rect(0, 264, 320, 304, col('#c3beb7')); for (let k = 0; k < 700; k++) { const x = (k * 97) % 320, y = 266 + (k * 61) % 300; rect(x, y, 2, 1, col(k % 2 ? '#b2ada6' : '#d0cbc5')); } for (let y = 344; y < 568; y += 80) rect(0, y, 320, 1, col('#a9a39c')); for (let x = 106; x < 320; x += 106) rect(x, 264, 1, 304, col('#a9a39c')); }
  else if (floor === 'piso_rosa') { rect(0, 264, 320, 304, col('#ffffff')); for (let r = 0; r < 11; r++) for (let x = 0; x < 320; x += 28) rect(x + 1, 264 + r * 28 + 1, 26, 26, col((x / 28 + r) % 2 ? '#f9e3e9' : '#f2c9d4')); }
  else if (floor === 'piso_preto') { rect(0, 264, 320, 304, col('#4a4850')); for (let r = 0; r * 40 < 304; r++) for (let x = 0; x < 320; x += 40) { rect(x + 1, 264 + r * 40 + 1, 38, 38, col('#302f35')); rect(x + 4, 264 + r * 40 + 4, 10, 2, col('#423f47')); rect(x + 4, 264 + r * 40 + 6, 2, 6, col('#3b3940')); } }   // porcelanato preto brilhante, com rejunte cinza para o bichinho escuro não sumir
  else if (floor === 'piso_azul') { rect(0, 264, 320, 304, col('#94b5dc')); for (let k = 0; k < 900; k++) { const x = (k * 97) % 320, y = 266 + (k * 53) % 300; rect(x, y, 1, 2, col(k % 2 ? '#82a5cf' : '#a8c5e8')); } }
  else { rect(0, 264, 320, 304, col('#b78356')); for (let y = 270; y < 568; y += 30) { rect(0, y, 320, 2, col('#936340')); for (let x = (y % 60 ? 40 : 0); x < 320; x += 80) rect(x, y, 2, 30, col('#936340')); } }
  rect(0, 252, 320, 12, col('#82583e'));   // rodapé
}
function roomWindow(c, ts, cls, t, curtain) {
  const { rect } = tools(c), [top, bottom] = skyColors(ts, cls), g = c.createLinearGradient(0, 73, 0, 182);
  rect(101, 65, 118, 125, '#79553d'); g.addColorStop(0, top); g.addColorStop(1, bottom); c.fillStyle = g; c.fillRect(109, 73, 102, 109);
  if (ts.dark > .4) for (let i = 0; i < 9; i++) rect(112 + (i * 37) % 96, 78 + (i * 23) % 60, 1, 1, '#f6efd2');
  if (isWet(cls)) for (let i = 0; i < 18; i++) rect(110 + (i * 29 + t / 12) % 98, 75 + (i * 17 + t / 4) % 100, 1, 8, '#dce8ef');
  if (cls === 'snow') for (let i = 0; i < 14; i++) rect(110 + (i * 29 + Math.sin(t / 900 + i) * 6 + 6) % 98, 75 + (i * 17 + t / 25) % 100, 2, 2, '#ffffff');
  rect(156, 73, 7, 109, '#79553d'); rect(109, 124, 102, 7, '#79553d'); rect(92, 190, 136, 8, '#a4754c');
  const [cA, cB] = CURTAINS[curtain] || ['#c98d78', '#b87968'];
  rect(24, 70, 55, 120, cA); rect(241, 70, 55, 120, cA);
  for (const x of [30, 42, 54, 66, 247, 259, 271, 283]) rect(x, 75, 3, 108, cB);
  if (curtain === 'cortina_bolinhas') for (let r = 0; r < 8; r++) for (const x0 of [24, 241]) for (let k = 0; k < 4; k++) rect(x0 + 6 + k * 13 + (r % 2) * 6, 78 + r * 14, 3, 3, '#ffffff');
  if (curtain === 'cortina_branca') { rect(24, 186, 55, 4, '#e2dccf'); rect(241, 186, 55, 4, '#e2dccf'); }
  rect(20, 64, 280, 6, '#82583e');
}

// ---------- Objetos com profundidade (desenhados junto com o animal) ----------
export function props(sceneName, env) {
  const GL = () => env.glayout || GARDEN_DEFAULT, gat = (k, x0, y0, f) => c => { const P = GL()[k]; c.save(); c.translate(P.x - x0, P.y - y0); f(c); c.restore(); };   // enfeites do jardim no lugar escolhido
  if (sceneName === 'garden') return [
    ...(env.ny ? [{ id: 'nyballoons', y: 262, draw: c => nyGardenBalloons(c, env.t || 0) }] : []),   // balões entram na ordem de profundidade (antes ficavam por cima do bichinho)
    { y: 303, draw: c => { const { rect, poly, oval } = tools(c), d = env.ts.dark, col = (a, b) => mix(a, b, d);
      c.save(); c.globalAlpha = .22; oval(54, 302, 26, 6, '#2e3a2a'); c.restore();
      c.save(); c.scale(1, WX);
      rect(44, 165, 15, 70, col('#9d6b43', '#5b4636')); rect(46, 170, 5, 62, col('#bc8b54', '#6d5440'));
      const sway = Math.sin(env.t / 1400) * (isWet(env.cls) || env.cls === 'storm' ? 2 : .8);
      c.translate(sway, 0);
      const T = SEASON_TREE[env.season || 'summer'];
      poly([[14, 140], [25, 118], [44, 110], [66, 110], [84, 126], [92, 145], [92, 168], [76, 187], [30, 187], [14, 170]], col(T[0], '#2f5340'));
      poly([[20, 142], [32, 121], [48, 117], [65, 117], [82, 132], [85, 153], [72, 175], [32, 178], [20, 164]], col(T[1], '#3e6a4c'));
      poly([[24, 142], [34, 126], [53, 120], [67, 124], [74, 136], [61, 143], [38, 149], [24, 155]], col(T[2], '#4f7c56'));
      if (env.season === 'spring') for (const [x, y] of [[30, 132], [50, 124], [70, 134], [40, 160], [62, 152], [80, 160], [28, 150]]) { rect(x, y, 4, 4, col('#f6b5cc', '#7c5868')); rect(x + 1, y + 1, 2, 2, '#fff0f5'); }
      if (env.cls === 'snow') { poly([[24, 128], [44, 113], [66, 113], [82, 128], [60, 122]], '#f4f6f8'); }
      if (!env.ts.night && env.season !== 'winter' && env.season !== 'autumn') for (const [x, y] of [[40, 150], [62, 138], [72, 160]]) { rect(x, y, 5, 5, col('#e8584f', '#6b3a3a')); rect(x + 1, y, 2, 1, '#ffd2c4'); }
      if (env.xmas || env.ny) for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, x = 53 + Math.cos(a) * 34, y = 148 + Math.sin(a) * 26, on = Math.sin(env.t / 300 + k * 1.7) > -.2; rect(x - 1.5, y - 1.5, 3.5, 3.5, on ? (env.xmas ? ['#ff5a5a', '#ffd34d', '#5ad0ff', '#7dff8a'] : ['#ffd34d', '#fff6d0', '#f2b84b', '#ffffff'])[k % 4] : '#5a4a3a'); }   // Natal: colorido · Ano Novo: dourado
      c.restore();
      // Galho lateral: a calopsita pousa em cima e o morcego dorme pendurado embaixo.
      poly([[55, 257], [110, 245], [113, 250], [56, 266]], col('#8b5e3c', '#4f3a2c'), '#5a3d28');
      poly([[92, 249], [100, 240], [103, 242], [96, 250]], col('#8b5e3c', '#4f3a2c'));
      for (const [x, y] of [[108, 239], [114, 243], [101, 236]]) { rect(x, y, 7, 5, col('#6fae62', '#355a40')); rect(x + 1, y, 4, 2, col('#9fd27e', '#4b7553')); }
    } },
    { id: 'bush', y: GL().bush.y, draw: gat('bush', 222, 330, c => { const { rect, oval } = tools(c), d = env.ts.dark, col = (a, b) => mix(a, b, d);
      c.save(); c.globalAlpha = .22; oval(222, 331, 24, 5, '#2e3a2a'); c.restore();
      oval(222, 318, 24, 15, col('#4f8a57', '#2c4a39')); oval(210, 314, 13, 11, col('#6aa964', '#3a5f45')); oval(232, 312, 14, 12, col('#79b96b', '#41694b')); oval(221, 306, 11, 9, col('#8fca78', '#4b7553'));
      for (const [x, y] of [[208, 316], [226, 309], [236, 320], [216, 324]]) rect(x, y, 3, 3, col('#f0a0b8', '#7c5868'));
    }) },
    { id: 'rocks', y: GL().rocks.y, draw: gat('rocks', 102, 426, c => { const { rect, oval } = tools(c), col = a => mix(a, '#3a4050', env.ts.dark * .6);
      c.save(); c.globalAlpha = .22; oval(102, 428, 18, 5, '#2e3a2a'); c.restore();
      oval(96, 421, 11, 8, col('#9a9a92')); oval(110, 424, 8, 6, col('#b4b3a9')); rect(92, 416, 5, 2, col('#cfcdc3')); rect(107, 420, 4, 2, col('#d9d7cd'));
      rect(118, 424, 2, 5, col('#6ba264')); rect(85, 425, 2, 4, col('#6ba264'));
    }) },
    ...[[150, 318], [262, 352], [196, 440], [60, 395], [240, 410], [132, 372]].map(([x, y], k) => ({ y: y - 1, draw: c => {   // flores que balançam com o vento
      if (env.season === 'winter' || env.cls === 'snow') return; const { rect } = tools(c), s = Math.sin(env.t / 700 + k) * 1.5, col = (a) => mix(a, '#3a4050', env.ts.dark * .6), pet = col(['#ef9eac', '#ffe18a', '#c9a0ef', '#ffffff'][k % 4]);
      rect(x, y - 7, 2, 7, col('#6ba264')); rect(x + s - 3, y - 11, 8, 3, pet); rect(x + s, y - 14, 2, 9, pet); rect(x + s, y - 11, 2, 2, col('#fff4ce')); } })),
    ...(env.flowers ? [{ id: 'flowers', y: GL().flowers.y, draw: gat('flowers', 250, 452, c => { const { rect, oval } = tools(c), col = a => mix(a, '#3a4050', env.ts.dark * .6);   // canteiro da loja
      oval(250, 452, 30, 7, col('#8a5b3c')); oval(250, 450, 27, 5, col('#6b4630'));
      for (let k = 0; k < 9; k++) { const x = 228 + k * 5.5, s = Math.sin(env.t / 650 + k) * 1.2, pc = col(['#ef6b8a', '#ffd34d', '#b07ae8', '#ff9a4d'][k % 4]); rect(x, 438 + (k % 2) * 3, 2, 10, col('#4f8a57')); rect(x + s - 2, 434 + (k % 2) * 3, 6, 5, pc); rect(x + s, 435 + (k % 2) * 3, 2, 2, '#fff4ce'); }
    }) }] : []),
    ...(env.feeder ? [{ id: 'feeder', y: GL().feeder.y - 1, draw: gat('feeder', 24, 374, c => { const { rect, poly, oval } = tools(c), col = a => mix(a, '#3a4050', env.ts.dark * .6);   // comedouro de pássaros (canto esquerdo)
      c.save(); c.translate(-267, 50); c.save(); c.globalAlpha = .22; oval(291, 324, 12, 3, '#2e3a2a'); c.restore();
      rect(289, 280, 4, 44, col('#8b5e3c')); rect(290, 282, 1, 40, col('#a9784c'));
      poly([[274, 266], [308, 266], [304, 272], [278, 272]], col('#c9a26a'), '#7a5a3a'); rect(278, 272, 26, 4, col('#8b5e3c'));
      for (let k = 0; k < 7; k++) rect(279 + k * 3.5, 270 - (k % 2), 2, 2, col(['#e7c56a', '#d9a94e', '#f1dca0'][k % 3]));
      poly([[272, 256], [291, 244], [310, 256], [306, 258], [291, 249], [276, 258]], col('#c0524a'), '#7d3530');
      rect(278, 257, 2, 10, col('#8b5e3c')); rect(302, 257, 2, 10, col('#8b5e3c'));
      c.restore();
    }) }] : []),
    ...(env.pond ? [{ id: 'pond', y: GL().pond.y - 8, draw: gat('pond', 292, 392, c => { const { rect, oval } = tools(c), dk = env.ts.dark, col = a => mix(a, '#2c3550', dk * .7), ice = env.season === 'winter' && env.cls === 'snow';   // laguinho
      oval(292, 393, 27, 10, col('#8f8a7c')); oval(292, 392, 24, 8.5, col(ice ? '#cfe3ee' : '#4f8fb0')); oval(288, 390, 16, 5, col(ice ? '#e6f1f7' : '#6aa9c6'));
      if (!ice) { const s = Math.sin(env.t / 600); rect(282 + s * 3, 389, 6, 1, 'rgba(255,255,255,.5)'); rect(296 - s * 2, 394, 4, 1, 'rgba(255,255,255,.35)'); }
      oval(301, 395, 4, 2, col('#5f9e4a')); oval(280, 393, 3.5, 1.8, col('#6aae55')); rect(301, 393, 1, 1, col('#f6b5cc'));
      for (const [x, h] of [[268, 16], [271, 12], [314, 14], [317, 10]]) { rect(x, 392 - h, 2, h, col('#4f8a57')); rect(x, 392 - h, 2, 4, col('#7a5536')); }
    }) }] : []),
    ...(env.lantern ? [{ id: 'lantern', y: GL().lantern.y, draw: gat('lantern', 302, 439, c => { const { rect, poly, oval } = tools(c), on = env.ts.dark > .25, col = a => mix(a, '#3a4050', env.ts.dark * .6);   // lanterna do jardim
      c.save(); c.globalAlpha = .22; oval(302, 440, 8, 2.5, '#2e3a2a'); c.restore();
      rect(300, 392, 4, 47, col('#4b4f58')); rect(296, 436, 12, 4, col('#3a3e47'));
      poly([[294, 380], [310, 380], [308, 394], [296, 394]], on ? '#ffe08a' : col('#d8dfe4'), '#3a3e47'); rect(301, 381, 2, 13, '#3a3e47');
      poly([[292, 380], [302, 372], [312, 380]], col('#3a3e47'));
    }) }] : []),
  ];
  // Casa
  const ny = env.ny ? [{ id: 'balloons', y: 268, draw: c => { c.save(); c.translate(160 - 232, 270 - 312); nyBalloons(c, env); c.restore(); } }] : [];   // balões encostados na parede, embaixo da janela (no canto atrapalhavam o galho do morcego e da calopsita)
  const xmas = env.xmas ? [{ id: 'tree', y: (env.layout || HOUSE_DEFAULT).tree.y, draw: c => { const T = (env.layout || HOUSE_DEFAULT).tree; c.save(); c.translate(T.x - 232, T.y - 312); xmasTree(c, env); c.restore(); } }] : [];
  const fed = env.foodFresh, d = env.ts.dark * .3, col = a => mix(a, '#3a3550', d);
  const L = env.layout || HOUSE_DEFAULT, at = (k, x0, y0, f) => c => { c.save(); c.translate(L[k].x - x0, L[k].y - y0); f(c); c.restore(); };   // móveis no lugar escolhido pelo jogador
  return [
    { id: 'carpet', y: 290, draw: at('carpet', 150, 400, c => { const { oval, rect } = tools(c), cl = a => mix(a, '#3a3550', env.ts.dark * .35);   // tapete grande da sala
      oval(150, 404, 104, 52, cl('#875d54')); oval(150, 400, 100, 48, cl('#d9a49a')); oval(150, 400, 82, 36, cl('#e9c1a7'));
      for (let i = 0; i < 8; i++) rect(70 + i * 22, 398, 8, 4, cl('#d9a49a'));
    }) },
    { id: 'drawer', y: L.drawer.y, draw: at('drawer', 275, 294, c => { const { rect, oval } = tools(c), cl = a => mix(a, '#3a3550', env.ts.dark * .35);   // gaveteiro com vasinho e abajur
      c.save(); c.globalAlpha = .22; oval(275, 295, 32, 4, '#3b2a20'); c.restore();
      rect(246, 228, 58, 66, cl('#82583e')); rect(250, 233, 50, 22, cl('#d7ac76')); rect(250, 260, 50, 28, cl('#d7ac76'));
      rect(272, 242, 6, 3, '#674939'); rect(272, 272, 6, 3, '#674939');
      rect(256, 214, 10, 14, cl('#c8764f')); rect(254, 204, 14, 10, cl('#9bbb7d'));
      rect(286, 216, 6, 12, cl('#8a6a4c')); rect(279, 204, 20, 12, env.ts.dark > .3 ? '#ffe3a0' : cl('#f4dcae')); rect(281, 202, 16, 2, cl('#e7c68f'));
    }) },
    ...(env.rug ? [{ y: 300, draw: at('rug', 150, 400, c => { const { oval, rect } = tools(c);   // tapete da loja (sempre por baixo de tudo)
      oval(150, 400, 66, 20, col('#b85a4e')); oval(150, 400, 60, 17, col('#e6b35a')); oval(150, 400, 48, 13, col('#c96a56')); oval(150, 400, 34, 9, col('#f1d18a'));
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; rect(150 + Math.cos(a) * 54 - 1, 400 + Math.sin(a) * 15 - 1, 3, 2, col('#fbf1d8')); }
    }) }] : []),
    { id: 'wallbranch', y: 299, draw: c => { const { rect, poly } = tools(c);   // galho preso na parede (poleiro de aves e morcego)
      rect(36, 206, 8, 16, col('#82583e')); rect(38, 208, 4, 12, col('#a4754c'));
      poly([[40, 211], [118, 205], [120, 210], [41, 218]], col('#8b5e3c'), '#5a3d28');
      poly([[96, 207], [104, 198], [107, 200], [100, 208]], col('#8b5e3c'));
      for (const [x, y] of [[112, 199], [118, 203], [105, 195]]) { rect(x, y, 7, 5, col('#6fae62')); rect(x + 1, y, 4, 2, col('#9fd27e')); }
    } },
    { id: 'bed', y: L.bed.y, draw: at('bed', 58, 334, c => { const { rect, oval } = tools(c);
      c.save(); c.globalAlpha = .25; oval(58, 340, 48, 9, '#3b2a20'); c.restore();
      // Caminha com borda fofa em volta, almofada e (na de luxo) acabamento dourado. Antes o miolo tinha
      // um oval e listras amarelas soltos que pareciam manchas de xixi.
      const lux = env.luxBed, P = lux ? ['#34507c', '#5b84c4', '#86a8db', '#e6eefa', '#cfdcf0'] : ['#7d4f4a', '#c8807a', '#dba29b', '#f6e4d3', '#e9cdb6'];
      const ring = (y, rx, ry, w, color) => { c.save(); c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.ellipse(58, y, rx, ry, 0, 0, Math.PI * 2); c.stroke(); c.restore(); };
      oval(58, 335, 44, 15, col(P[0]));                 // base
      oval(58, 330, 42, 14, col(P[1]));                 // borda
      oval(58, 330, 31, 9, col(P[4])); oval(58, 329, 29, 8, col(P[3]));   // colchãozinho
      for (const [x, y] of [[50, 331], [62, 333], [74, 330], [64, 326]]) rect(x, y, 2, 1, col(P[4]));   // botõezinhos do estofado
      c.save(); c.beginPath(); c.rect(0, 336, 120, 30); c.clip(); oval(58, 333, 42, 11, col(P[1])); oval(58, 332, 40, 9, col(P[2])); c.restore();   // frente da borda por cima
      // almofada no canto esquerdo
      rect(33, 323, 16, 9, col(P[0])); rect(34, 322, 14, 9, col('#fffaf2')); rect(33, 323, 1, 7, col('#fffaf2')); rect(48, 323, 1, 7, col('#fffaf2')); rect(34, 329, 14, 2, col(P[4])); rect(36, 323, 4, 2, col('#ffffff'));
      if (lux) {
        ring(330, 42, 14, 1.2, col('#f2c14e'));
        rect(56, 339, 5, 4, col('#f2c14e')); rect(57, 338, 3, 1, col('#fff0b0')); rect(55, 340, 1, 2, col('#c99a2e')); rect(61, 340, 1, 2, col('#c99a2e'));   // medalhinha dourada
      } else for (let k = 0; k < 9; k++) rect(24 + k * 8, 339 + Math.round(Math.sin(k / 8 * Math.PI) * 2), 4, 1, col('#f7e2d6'));   // costura
    }) },
    { id: 'bowls', y: L.bowls.y, draw: at('bowls', 197, 334, c => { const { oval, rect } = tools(c);
      for (const [x, fill] of [[180, fed ? '#b4733e' : '#7a5a44'], [215, '#9bcddd']]) {
        oval(x, 336, 15, 5, '#5c4436'); oval(x, 333, 13, 5, x < 200 ? '#d06a5a' : '#5b8fb8'); oval(x, 331, 10, 3, fill);
        if (x < 200 && fed) for (let i = 0; i < 4; i++) rect(x - 6 + i * 3, 329, 2, 2, '#e0a466');
      }
    }) },
    ...xmas, ...ny,
    { id: 'plant', y: L.plant.y, draw: at('plant', 34, 438, c => { const { rect, oval } = tools(c);
      c.save(); c.globalAlpha = .25; oval(34, 440, 15, 4, '#3b2a20'); c.restore();
      rect(25, 420, 18, 20, col('#c8764f')); rect(23, 418, 22, 5, col('#a85f3e'));
      for (const [x, y, w, h] of [[30, 398, 4, 22], [24, 404, 8, 4], [36, 402, 9, 4], [20, 410, 8, 3], [38, 410, 9, 3], [32, 392, 3, 8]]) rect(x, y, w, h, col('#5f9a5a'));
    }) },
  ];
}

// Lâmpada pendurada no teto (tocar nela apaga/acende a luz da casa).
export const LAMP_SPOT = { x: 160, y: 44 };   // no meio do teto, acima da janela (os cantos ficam atrás do topo da tela)
function ceilingLamp(c, ts, on, t) {
  const { rect, oval } = tools(c), x = LAMP_SPOT.x, sw = Math.sin(t / 1400) * .6;
  rect(x - 1 + sw * .3, 0, 2, 26, '#5a463a');                                        // fio
  rect(x - 6, 0, 12, 3, '#6b5242');                                                  // canopla
  c.save(); c.translate(x + sw, 26); c.scale(1.45, 1.45);
  c.fillStyle = '#e9d2a6'; c.beginPath(); c.moveTo(-6, 0); c.lineTo(6, 0); c.lineTo(17, 14); c.lineTo(-17, 14); c.closePath(); c.fill();   // cúpula
  c.fillStyle = '#d4b47e'; c.fillRect(-17, 12, 34, 3); c.fillStyle = '#c99a5e'; c.fillRect(-6, -2, 12, 3);
  oval(0, 16, 6, 4.5, on ? '#fff3b8' : '#8c8a84');                                    // lâmpada
  if (on) oval(-2, 15, 2, 1.5, '#ffffff');
  c.restore();
}
// Em telas mais altas que 568, estica a última faixa do chão até o fim da tela.
// Escala real deste desenho (o jardim usa SCALE; os minijogos desenham em 1x): antes usava SCALE sempre e,
// nos minijogos, o fim da tela ficava sem fundo e os petiscos deixavam rastro.
const ctxScale = c => { try { return c.getTransform().d || 1; } catch { return SCALE; } };
function extend(c, L) { const FH = c.canvas.height / ctxScale(c); if (FH > H) { c.save(); c.imageSmoothingEnabled = false; c.drawImage(L, 0, (H - 2) * SCALE, W * SCALE, 2 * SCALE, 0, H, W, FH - H); c.restore(); } }
// Prepara (num momento livre) a camada do próximo horário, para a troca de 10 em 10 minutos não dar travadinha.
let warmCv = null;
const warm = L => { try { warmCv ??= Object.assign(document.createElement('canvas'), { width: 2, height: 2 }); warmCv.getContext('2d').drawImage(L, 0, 0, 2, 2); } catch { } return L; };   // já manda a imagem para a placa de vídeo
export function prewarmBackdrop(sceneName, env, part) {
  const { ts, cls } = env, bucket = Math.floor(ts.h * 6);
  if (sceneName === 'house') { const wl = env.room?.wall || '', fl = env.room?.floor || ''; warm(layer(`room|${bucket}|${wl}|${fl}`, cc => roomLayer(cc, ts, wl, fl))); return; }
  if (part !== 'land') warm(layer(`sky|${bucket}|${cls}`, cc => skyLayer(cc, ts, cls)));
  if (part !== 'sky') warm(layer(`land|${bucket}|${cls}|${env.season}`, cc => gardenLand(cc, ts, cls, env.season)));
}
// ---------- API principal ----------
export function drawBackdrop(c, sceneName, t, env) {
  const { ts, cls } = env, bucket = Math.floor(ts.h * 6);   // refaz a cada 10 minutos
  if (sceneName === 'house') {
    const wl = env.room?.wall || '', fl = env.room?.floor || '';
    const L = layer(`room|${bucket}|${wl}|${fl}`, cc => roomLayer(cc, ts, wl, fl)); c.drawImage(L, 0, 0, W, H); extend(c, L);
    roomWindow(c, ts, cls, t, env.room?.curtain);
    if (env.ny) { newYearBanner(c, a => mix(a, '#3a3550', ts.dark * .35), env.ny); nyStars(c, t); }   // por cima da janela e das cortinas
    ceilingLamp(c, ts, !env.lightsOff, t);
    if (env.fw) drawWindowFireworks(c, env.fw);
    return;
  }
  c.drawImage(layer(`sky|${bucket}|${cls}`, cc => skyLayer(cc, ts, cls)), 0, 0, W, H);
  stars(c, ts, cls, t); sunMoon(c, ts, cls, t); clouds(c, ts, cls, t);
  const L = layer(`land|${bucket}|${cls}|${env.season}`, cc => gardenLand(cc, ts, cls, env.season)); c.drawImage(L, 0, 0, W, H); extend(c, L);
  skyBirds(c, ts, cls, t);
}

// Partículas de clima e iluminação geral (por cima de tudo).
export function drawAtmosphere(c, sceneName, t, env) {
  const FH = Math.max(H, c.canvas.height / ctxScale(c));   // telas altas: a luz cobre até o fim
  if (env.carnival) drawCarnival(c, sceneName, t, c.canvas.height / ctxScale(c));
  const { ts, cls } = env;
  if (sceneName === 'garden') {
    if (isWet(cls)) {
      const n = cls === 'drizzle' ? 35 : cls === 'storm' ? 110 : 75, len = cls === 'drizzle' ? 4 : 8;
      c.fillStyle = '#c0d9e8';
      for (let i = 0; i < n; i++) { const x = (i * 71 + t / 9) % 330 - 5, y = (i * 47 + t / (cls === 'drizzle' ? 5 : 3)) % 568; c.fillRect(x, y, 1, len); }
      c.fillStyle = 'rgba(220,235,245,.55)';
      for (let i = 0; i < 10; i++) { const u = ((t / 600) + i * .37) % 1, x = (i * 89) % 300 + 10, y = 300 + (i * 53) % 140; c.fillRect(x - u * 4, y, 2 + u * 8, 1); }
    }
    if (cls === 'snow') { c.fillStyle = '#ffffff'; for (let i = 0; i < 70; i++) { const y = (i * 47 + t / 22) % 568, x = (i * 71 + Math.sin(t / 1100 + i) * 10 + 10) % 330 - 5; c.fillRect(x, y, i % 4 ? 2 : 3, i % 4 ? 2 : 3); } }
    if (cls === 'fog') { c.fillStyle = 'rgba(235,238,240,.18)'; for (let i = 0; i < 4; i++) c.fillRect(((t / (60 + i * 25)) % 640) - 320, 180 + i * 70, 640, 34); c.fillStyle = 'rgba(235,238,240,.18)'; c.fillRect(0, 0, W, FH); }
    if (cls === 'storm' && (t % 9000) < 140) { c.fillStyle = 'rgba(255,255,240,.45)'; c.fillRect(0, 0, W, FH); }
    if ((env.season === 'autumn' || env.season === 'spring') && !isWet(cls)) {   // folhas secas no outono, pétalas na primavera
      const pc = env.season === 'autumn' ? ['#d9893a', '#b8642f', '#efb04a'] : ['#f6b5cc', '#ffffff', '#f9d0de'];
      for (let k = 0; k < 9; k++) { const u = ((t / (5200 + k * 400)) + k * .37) % 1, x = 30 + k * 31 + Math.sin(t / 800 + k) * 14 + u * 40, y = 150 + u * 330; c.fillStyle = pc[k % 3]; c.save(); c.translate(x, y); c.rotate(t / 500 + k); c.fillRect(-2, -1.5, 4, 3); c.restore(); }
    }
    if (ts.dark > .5 && (cls === 'clear' || cls === 'partly')) {    // vaga-lumes
      for (let i = 0; i < 7; i++) { const x = 40 + (i * 53 + Math.sin(t / 1300 + i) * 18) % 220, y = 300 + (i * 37 + Math.cos(t / 1700 + i) * 14) % 130, on = Math.sin(t / 500 + i * 2) > .2;
        if (on) { c.fillStyle = 'rgba(250,240,140,.35)'; c.fillRect(x - 2, y - 2, 5, 5); c.fillStyle = '#fff6a8'; c.fillRect(x, y, 2, 2); } }
    }
  }
  if (sceneName === 'garden' && env.ny) nyGarden(c, t);
  // Iluminação: noite azulada, amanhecer/entardecer alaranjados. Dentro de casa, abajur.
  const inside = sceneName === 'house';
  if (ts.dark > 0) { c.fillStyle = `rgba(18,24,60,${(inside ? .18 : .38) * ts.dark})`; c.fillRect(0, 0, W, FH); }
  if (ts.warm > 0) { c.fillStyle = `rgba(255,150,90,${.12 * ts.warm})`; c.fillRect(0, 0, W, FH); }
  // Luz apagada: a sala fica escura (azul de noite) por igual. O abajur também desliga.
  if (inside && env.lightsOff) {
    const u = Math.min(1, env.lightsOff), win = c.createRadialGradient(160, 128, 20, 160, 230, 260);
    win.addColorStop(0, `rgba(10,14,40,${.28 * u})`); win.addColorStop(1, `rgba(8,10,32,${.68 * u})`); c.fillStyle = win; c.fillRect(0, 0, W, FH);
    return;
  }
  if (inside && ts.dark > .15) { const g = c.createRadialGradient(LAMP_SPOT.x, 48, 4, LAMP_SPOT.x, 140, 240); g.addColorStop(0, `rgba(255,226,150,${.22 * ts.dark})`); g.addColorStop(1, 'rgba(255,226,150,0)'); c.fillStyle = g; c.fillRect(0, 0, W, FH); }   // luz da lâmpada do teto
  if (inside && ts.dark > .3) {
    const D = (env.layout || HOUSE_DEFAULT).drawer, lx = D.x + 14, ly = D.y - 84;   // o abajur acompanha o gaveteiro
    const g = c.createRadialGradient(lx, ly, 4, lx, ly, 200);
    g.addColorStop(0, `rgba(255,214,140,${.35 * ts.dark})`); g.addColorStop(1, 'rgba(255,214,140,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, FH);
  }
  // Fogos por cima do escurecer da noite (brilham de verdade), só no céu, acima das montanhas.
  if (env.fw && !inside) { c.save(); c.beginPath(); c.rect(0, 0, W, 168); c.clip(); c.globalCompositeOperation = 'lighter'; drawFireworks(c, env.fw); c.restore(); }
}

// Ícone do clima para a interface (inclui variações noturnas).
export function weatherIcon(code, isDay) {
  const cls = weatherClass(code), day = isDay ?? (new Date().getHours() >= 5 && new Date().getHours() < 19);
  return { clear: day ? '☀️' : '🌙', partly: day ? '🌤️' : '☁️', overcast: '☁️', fog: '🌫️', drizzle: '🌦️', rain: '🌧️', storm: '⛈️', snow: '🌨️' }[cls];
}

// Passarinhos ao longe (de dia, sem chuva): pequenos "v" atravessando o céu.
function skyBirds(c, ts, cls, t) {
  if (ts.dark > .4 || isWet(cls) || cls === 'snow') return;
  c.strokeStyle = 'rgba(70,80,90,.55)'; c.lineWidth = 1.2;
  for (let k = 0; k < 3; k++) {
    const per = 26000 + k * 7000, u = ((t + k * 9000) % per) / per; if (u > .55) continue;
    const x = -20 + u / .55 * 360, y = 80 + k * 26 + Math.sin(t / 900 + k) * 6, f = Math.sin(t / 120 + k) * 2;
    for (const dx of [0, 9, 16].slice(0, k + 1)) { c.beginPath(); c.moveTo(x - dx - 4, y + dx * .4 - f); c.lineTo(x - dx, y + dx * .4 + 1); c.lineTo(x - dx + 4, y + dx * .4 - f); c.stroke(); }
  }
}

// Árvore de Natal (dentro de casa, perto do gaveteiro) com luzes piscando e presente a partir de 24/12.
// ---------- Ano Novo: bandeirinhas "FELIZ 2027" na parede e balões no lugar da árvore ----------
function newYearBanner(c, col, year) {
  const { rect, poly } = tools(c), words = [['F', 'E', 'L', 'I', 'Z'], String(year).split('')];
  const flags = [['#f2c14e', '#5a4300'], ['#dfe6ee', '#3d4a5c'], ['#4f6fc0', '#ffffff']];
  // um varal só, pendurado logo abaixo do lustre e na frente da janela (em cima ficava escondido atrás das moedas e do nome do jogo)
  const letters = [...words[0], ' ', ...words[1]], n = letters.length, x0 = 6, x1 = 314, y0 = 70, sag = 16;
  const yAt = x => y0 + sag * (1 - ((x - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 2);
  for (let x = x0; x < x1; x += 2) rect(x, Math.round(yAt(x)), 2, 1, col('#8a6a4a'));   // cordão
  letters.forEach((ch, i) => {
    if (ch === ' ') return;
    const cx = x0 + (i + .5) * (x1 - x0) / n, top = yAt(cx), [bg, fg] = flags[i % 3];
    poly([[cx - 12, top], [cx + 12, top], [cx, top + 26]], col(bg)); poly([[cx - 12, top], [cx + 12, top], [cx + 10, top + 3], [cx - 10, top + 3]], col('#ffffff'));
    c.save(); c.fillStyle = col(fg); c.font = 'bold 12px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, cx, top + 10); c.restore();
  });
  for (let k = 0; k < 26; k++) { const x = k % 2 ? 4 + (k * 37) % 18 : 300 + (k * 29) % 16, y = 100 + (k * 59) % 140; rect(x, y, 2, 2, col(['#f2c14e', '#ffffff', '#7aa2e0', '#f28fb0'][k % 4])); }   // confetes
}
// Estrelas douradas e prateadas penduradas do teto, girando devagar
function nyStars(c, t) {
  const { rect, poly } = tools(c);
  for (const [x, len, k] of [[12, 118, 0], [44, 140, 1], [86, 108, 2], [236, 112, 3], [276, 138, 4], [308, 120, 5]]) {   // compridas, para aparecerem abaixo do nome do jogo e das moedas
    rect(x, 0, 1, len, '#b9a58a');
    const y = len + 8, s = 8 + (k % 2) * 2, sq = Math.abs(Math.cos(t / 900 + k)) * .8 + .2, col = k % 2 ? '#dfe6ee' : '#f2c14e';   // "gira" achatando a estrela
    poly([[x, y - s], [x + s * .3 * sq, y - s * .3], [x + s * sq, y - s * .25], [x + s * .45 * sq, y + s * .2], [x + s * .6 * sq, y + s], [x, y + s * .5], [x - s * .6 * sq, y + s], [x - s * .45 * sq, y + s * .2], [x - s * sq, y - s * .25], [x - s * .3 * sq, y - s * .3]], col);
    if (Math.sin(t / 400 + k * 2) > .7) rect(x + 2, y - 3, 2, 2, '#ffffff');
  }
}
// Jardim de Ano Novo: varal de bandeirinhas da árvore até a beira, balões presos no tronco e confetes na grama
function nyGarden(c, t) {
  const { rect, poly, oval } = tools(c);
  // dois varais de bandeirinhas, de uma ponta à outra da tela, presos num poste no meio (logo abaixo das moedas e do nome do jogo)
  const swag = (x0, x1, y0, sag) => {
    const yAt = x => y0 + sag * (1 - ((x - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 2);
    for (let x = x0; x < x1; x += 2) rect(x, Math.round(yAt(x)), 2, 1, '#7a5a3a');
    const n = Math.round((x1 - x0) / 17);
    for (let i = 0; i < n; i++) { const cx = x0 + (i + .5) * (x1 - x0) / n, top = yAt(cx), sw = Math.sin(t / 700 + i + x0) * 1.2; poly([[cx - 6.5, top], [cx + 6.5, top], [cx + sw, top + 13]], ['#fbf8f1', '#d63b3b', '#f2c14e', '#7aa2e0'][i % 4]); rect(cx - 6, top, 12, 1, 'rgba(255,255,255,.5)'); }
  };
  swag(-4, 160, 62, 18); swag(160, 324, 62, 18);
  const sx = 160, sy = 60; poly([[sx, sy - 6], [sx + 2, sy - 2], [sx + 6, sy - 1.5], [sx + 3, sy + 1.5], [sx + 4, sy + 6], [sx, sy + 3.5], [sx - 4, sy + 6], [sx - 3, sy + 1.5], [sx - 6, sy - 1.5], [sx - 2, sy - 2]], '#f2c14e');   // estrelinha no meio
  for (let k = 0; k < 16; k++) { const u = ((t / (7000 + k * 500)) + k * .41) % 1, x = (k * 61 + Math.sin(t / 900 + k) * 10 + u * 30) % 320, y = 90 + u * 460; c.save(); c.translate(x, y); c.rotate(t / 400 + k); c.fillStyle = ['#f2c14e', '#fbf8f1', '#d63b3b', '#7aa2e0'][k % 4]; c.fillRect(-1.5, -1, 3, 2); c.restore(); }   // confete caindo devagar
}
function nyGardenBalloons(c, t) {
  const { rect, oval } = tools(c);
  // buquê de balões no gramado, entre a árvore e o arbusto (no tronco atrapalhava o galho dos passarinhos)
  const bx0 = 150, by0 = 262;
  c.save(); c.globalAlpha = .22; oval(bx0, by0 + 2, 12, 3, '#2d3b1c'); c.restore();
  rect(bx0 - 4, by0 - 5, 8, 6, '#c99a2e'); rect(bx0 - 3, by0 - 6, 6, 2, '#f2c14e');
  for (const [dx, dy, a, hi, k] of [[-10, -44, '#f2c14e', '#fff0b0', 0], [4, -54, '#fbf8f1', '#ffffff', 1], [14, -40, '#d63b3b', '#ff9a9a', 2], [-2, -66, '#7aa2e0', '#c4d6f6', 3]]) {
    const bx = bx0 + dx + Math.sin(t / 900 + k) * 1.5, by = by0 + dy + Math.sin(t / 700 + k) * 1.2;
    c.save(); c.strokeStyle = '#8a7a6a'; c.lineWidth = .8; c.beginPath(); c.moveTo(bx0, by0 - 5); c.lineTo(bx, by + 10); c.stroke(); c.restore();
    oval(bx, by, 8, 10, a); rect(bx - 1.5, by + 9, 3, 2, a); oval(bx - 2.5, by - 3, 2, 3, hi);
  }
}
function nyBalloons(c, env) {
  const { rect, oval } = tools(c), x = 232, y = 312, t = env.t || 0;
  c.save(); c.globalAlpha = .25; oval(x, y + 2, 18, 4, '#3b2a20'); c.restore();
  rect(x - 5, y - 6, 10, 7, '#c99a2e'); rect(x - 4, y - 7, 8, 2, '#f2c14e');   // pesinho dourado
  const B = [[-14, -58, '#f2c14e', '#fff0b0'], [8, -66, '#dfe6ee', '#ffffff'], [-2, -80, '#4f6fc0', '#9db6ee'], [16, -46, '#f28fb0', '#ffd0e0'], [-20, -36, '#dfe6ee', '#ffffff']];
  B.forEach(([dx, dy, a, hi], i) => {
    const bx = x + dx + Math.sin(t / 900 + i * 1.3) * 1.5, by = y + dy + Math.sin(t / 700 + i) * 1.2;
    c.save(); c.strokeStyle = '#8a7a6a'; c.lineWidth = .8; c.beginPath(); c.moveTo(x, y - 6); c.quadraticCurveTo(x + dx * .4, y - 20, bx, by + 12); c.stroke(); c.restore();
    oval(bx, by, 10, 12, a); rect(bx - 2, by + 11, 4, 3, a); oval(bx - 3, by - 4, 2.5, 4, hi);
  });
}

function xmasTree(c, env) {
  const { rect, poly, oval } = tools(c), x = 232, y = 312, t = env.t;
  c.save(); c.globalAlpha = .25; oval(x, y + 2, 22, 5, '#3b2a20'); c.restore();
  rect(x - 4, y - 10, 8, 10, '#7a4f33'); rect(x - 9, y - 4, 18, 6, '#c45b4a');
  for (const [w, yy] of [[30, y - 12], [24, y - 30], [17, y - 46], [10, y - 60]]) poly([[x - w, yy], [x + w, yy], [x, yy - 26]], '#2f7a4a', '#1f5634');
  for (const [w, yy] of [[24, y - 16], [18, y - 34], [12, y - 50]]) poly([[x - w * .8, yy], [x + w * .8, yy], [x, yy - 14]], '#3d9a5c');
  const L = [[-18, -18], [-6, -22], [8, -17], [20, -20], [-12, -37], [2, -40], [14, -36], [-7, -53], [6, -55], [0, -66]];
  L.forEach(([dx, dy], k) => { const on = Math.sin(t / 280 + k * 1.3) > -.1, col = ['#ff5a5a', '#ffd34d', '#5ad0ff', '#ff8be0'][k % 4];
    if (on) { c.fillStyle = col + '55'; c.fillRect(x + dx - 3, y + dy - 3, 7, 7); } rect(x + dx - 1.5, y + dy - 1.5, 3.5, 3.5, on ? col : '#4a3a2a'); });
  poly([[x, y - 92], [x + 3, y - 85], [x + 10, y - 85], [x + 4, y - 80], [x + 6, y - 73], [x, y - 77], [x - 6, y - 73], [x - 4, y - 80], [x - 10, y - 85], [x - 3, y - 85]], '#ffd34d', '#c79a1f');
  if (env.gift) {   // presente embaixo da árvore
    const gx = x - 22, gy = y + 4, b = Math.sin(t / 300) * 1;
    rect(gx - 9, gy - 14 + b, 18, 14, '#d23b3b'); rect(gx - 2, gy - 14 + b, 4, 14, '#ffd34d'); rect(gx - 9, gy - 9 + b, 18, 3, '#ffd34d');
    poly([[gx, gy - 14 + b], [gx - 7, gy - 20 + b], [gx - 2, gy - 14 + b]], '#ffd34d'); poly([[gx, gy - 14 + b], [gx + 7, gy - 20 + b], [gx + 2, gy - 14 + b]], '#ffd34d');
  }
}

// ---------- Réveillon: fogos de artifício ----------
// Tudo sai do relógio (sem estado): cada fatia de 450 ms pode ter um fogo, com chance que depende da hora.
// 31/12: alguns a partir das 20h, mais a partir das 23h30 e uma chuva deles na virada; no dia 1º vão diminuindo até as 2h.
// Ano Novo: de 26/12 até as 6h do dia 1º (depois da virada a decoração sai e os adereços deixam de ser vendidos).
export const isNewYearSeason = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 26) || (d.getMonth() === 0 && d.getDate() === 1 && d.getHours() < 6);
export function fireworkRate(d) {
  const m = d.getMonth(), D = d.getDate(), h = d.getHours() + d.getMinutes() / 60;
  if (m === 11 && D === 31) return h >= 23 + 59 / 60 ? 450 : h >= 23.5 ? 1800 : h >= 20 ? 6000 : 0;
  if (m === 0 && D === 1) return h < 10 / 60 ? 450 : h < .5 ? 1200 : h < 2 ? 4000 : 0;
  return 0;
}
const FW_SLOT = 450, FW_LIFE = 2700, FW_RISE = 560;
const FW_COLORS = [['#ffd75e', '#fff3b8'], ['#ff6b8b', '#ffd0dc'], ['#7fd6ff', '#e0f6ff'], ['#9cf07a', '#e4ffd6'], ['#c99bff', '#efe2ff'], ['#ff9a4a', '#ffe0c4']];
const fh = (n, k) => { let x = Math.imul(n ^ (k * 0x9e3779b9), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
export function fireworkAt(slot) {
  const rate = fireworkRate(new Date(slot * FW_SLOT));
  if (!rate || fh(slot, 1) >= FW_SLOT / rate) return null;
  return { slot, x: 95 + fh(slot, 2) * 195, y: 44 + fh(slot, 3) * 72, size: 32 + fh(slot, 4) * 22, col: FW_COLORS[Math.floor(fh(slot, 5) * FW_COLORS.length)], ring: fh(slot, 6) < .3, at: slot * FW_SLOT };
}
export const fireworkSlot = now => Math.floor(now / FW_SLOT);
// Desenha os fogos (coordenadas do céu do jardim). `now` é a hora real em ms.
export function drawFireworks(c, now) {
  const s1 = fireworkSlot(now);
  for (let s = fireworkSlot(now - FW_LIFE); s <= s1; s++) {
    const b = fireworkAt(s); if (!b) continue;
    const age = now - b.at;
    if (age < FW_RISE) {                                     // subindo: um pontinho com rastro
      const u = age / FW_RISE, e = 1 - (1 - u) * (1 - u), y = 175 + (b.y - 175) * e;
      for (let k = 0; k < 6; k++) { c.globalAlpha = (1 - k / 6) * .8; c.fillStyle = b.col[1]; c.fillRect(b.x - 1 + Math.sin(k + s) * .6, y + k * 5, 2, 3); }
      c.globalAlpha = 1; continue;
    }
    const u = (age - FW_RISE) / (FW_LIFE - FW_RISE), r = b.size * (1 - Math.pow(1 - Math.min(1, u * 1.6), 3)), fall = u * u * 18, fade = Math.max(0, 1 - u);
    if (u < .1) { const g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.size * 1.6); g.addColorStop(0, `rgba(255,250,230,${.35 * (1 - u / .1)})`); g.addColorStop(1, 'rgba(255,250,230,0)'); c.fillStyle = g; c.fillRect(b.x - b.size * 1.6, b.y - b.size * 1.6, b.size * 3.2, b.size * 3.2); }
    const n = b.ring ? 22 : 30;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + fh(s, 7), rr = r * (b.ring ? 1 : .55 + fh(s * 31 + i, 8) * .45);
      const x = b.x + Math.cos(a) * rr, y = b.y + Math.sin(a) * rr + fall, tw = u > .55 && fh(s * 7 + i, Math.floor(age / 90)) < .35;
      if (tw) continue;                                       // pisca no fim
      c.globalAlpha = fade; c.fillStyle = b.col[0]; c.fillRect(x - 2, y - 2, 4, 4);
      c.globalAlpha = fade * .6; c.fillRect(b.x + Math.cos(a) * rr * .78 - 1.5, b.y + Math.sin(a) * rr * .78 + fall * .8 - 1.5, 3, 3); c.globalAlpha = fade * .3; c.fillRect(b.x + Math.cos(a) * rr * .58 - 1, b.y + Math.sin(a) * rr * .58 + fall * .6 - 1, 2, 2);
      if (u < .5) { c.globalAlpha = fade; c.fillStyle = b.col[1]; c.fillRect(x - 1, y - 1, 2, 2); }
    }
    c.globalAlpha = 1;
  }
}
// Pela janela da sala: os mesmos fogos, pequenininhos.
export function drawWindowFireworks(c, now) {
  c.save(); c.beginPath(); c.rect(109, 73, 102, 109); c.clip(); c.translate(80, 62); c.scale(.42, .42); c.globalCompositeOperation = 'lighter'; drawFireworks(c, now); c.restore();
  c.fillStyle = '#79553d'; c.fillRect(156, 73, 7, 109); c.fillRect(109, 124, 102, 7);   // a moldura fica na frente
}

// ---------- Carnaval: datas pela Páscoa, bandeirinhas e confete caindo ----------
function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, da); }
export function carnivalTuesday(y) { const e = easter(y); return new Date(e.getFullYear(), e.getMonth(), e.getDate() - 47); }
const dayDiff = (d, ref) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - ref) / 864e5);
export const isCarnival = (d = new Date()) => { const k = dayDiff(d, carnivalTuesday(d.getFullYear())); return k >= -3 && k <= 1; };        // sábado até a quarta de cinzas
export const isCarnivalSeason = (d = new Date()) => { const k = dayDiff(d, carnivalTuesday(d.getFullYear())); return k >= -14 && k <= 1; }; // loja: duas semanas antes
const CONF = ['#ff6b8b', '#ffd75e', '#7fd6ff', '#9cf07a', '#c99bff', '#ff9a4a', '#ffffff'];
export function drawCarnival(c, sceneName, t, H) {
  // bandeirinhas atravessando o cenário
  const y0 = sceneName === 'house' ? 46 : 138, sag = 16;
  c.strokeStyle = 'rgba(90,60,40,.7)'; c.lineWidth = 1; c.beginPath(); for (let x = 0; x <= 320; x += 8) { const y = y0 + Math.sin(x / 320 * Math.PI) * sag; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
  for (let i = 0; i < 14; i++) { const x = 10 + i * 23, y = y0 + Math.sin(x / 320 * Math.PI) * sag, sw = Math.sin(t / 500 + i) * 1.5; c.fillStyle = CONF[i % 6]; c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x + 7, y); c.lineTo(x + sw, y + 13); c.closePath(); c.fill(); }
  // confete caindo devagar (sem estado: sai do relógio)
  for (let i = 0; i < 46; i++) { const sp = 18 + (i * 37 % 23), ph = (i * 0.137) % 1, u = ((t / 1000 / (H / sp)) + ph) % 1, x = (i * 71 % 320) + Math.sin(t / 700 + i) * 9, y = -10 + u * (H + 20);
    c.save(); c.translate(x, y); c.rotate(t / 300 + i); c.fillStyle = CONF[i % 7]; c.globalAlpha = .9; c.fillRect(-2, -1, 4, 2.4); c.restore(); }
}
