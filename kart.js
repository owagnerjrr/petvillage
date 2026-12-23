// Corrida de kart da Pet Village: pista em perspectiva (estilo "modo 7"), 3 voltas, botões na tela.
// Modos: Grande Prêmio da semana (contra os "fantasmas" dos amigos), desafios entre amigos e corrida livre.
// Pistas e personagens são originais da Pet Village. O servidor confere cada corrida antes de valer.
import { drawPet } from './sprites.js';
import { TRACKS, TRACK_IDS, buildTrack, nearest, progressTracker, gridSpot, HW, VMAX, VBOOST, VOFF, LAPS, SAMPLE_MS } from './kart-tracks.js';

const W = 320, R = 2, MW = 160, F = MW * .95, CAMH = 38, CAMD = 60, WORLD = 1024, WALL = HW + 14, KART_W = 24;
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
  const T = THEMES[theme], cv = document.createElement('canvas'); cv.width = cv.height = WORLD; const c = cv.getContext('2d');
  c.fillStyle = T.g1; c.fillRect(0, 0, WORLD, WORLD);
  c.fillStyle = T.g2; for (let y = 0; y < WORLD; y += 64) c.fillRect(0, y, WORLD, 32);           // faixas de grama aparada / areia
  let h = 7; const rnd = () => (h = (h * 1103515245 + 12345) >>> 0) / 4294967296;
  if (theme === 'farm') { c.strokeStyle = 'rgba(110,80,40,.35)'; c.lineWidth = 6; for (let x = 0; x < WORLD; x += 22) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, WORLD); c.stroke(); } }
  for (let i = 0; i < 1400; i++) {                                                                 // pontinhos: flores, conchas, brilhos de neve
    const x = rnd() * WORLD, y = rnd() * WORLD;
    c.fillStyle = theme === 'grass' ? ['#fff6a8', '#ffffff', '#f7a8c4', '#4f9a3c'][i % 4] : theme === 'sand' ? ['#fff3d6', '#e2c07e', '#f7c9b0'][i % 3] : theme === 'farm' ? ['#6e9e43', '#a7cf6e', '#7a5a36'][i % 3] : ['#ffffff', '#cfe0f2'][i % 2];
    c.fillRect(x, y, 3, 3);
  }
  const path = () => { c.beginPath(); tr.pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath(); };
  c.lineJoin = c.lineCap = 'round';
  path(); c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = HW * 2 + 26; c.stroke();
  path(); c.strokeStyle = T.curb; c.lineWidth = HW * 2 + 12; c.stroke();
  path(); c.strokeStyle = '#ffffff'; c.setLineDash([14, 14]); c.stroke(); c.setLineDash([]);
  path(); c.strokeStyle = T.road; c.lineWidth = HW * 2; c.stroke();
  for (let i = 0; i < 260; i++) { const p = tr.pts[(rnd() * tr.m) | 0], o = (rnd() - .5) * HW * 1.7; c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, 5, 5); }
  path(); c.strokeStyle = T.line; c.globalAlpha = .55; c.lineWidth = 2; c.setLineDash([18, 22]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
  // linha de chegada quadriculada
  const s = tr.pts[0]; c.save(); c.translate(s.x, s.y); c.rotate(s.a);
  for (let k = 0; k < 2; k++) for (let j = -5; j < 5; j++) { c.fillStyle = (j + k) % 2 ? '#222' : '#fff'; c.fillRect(-6 + k * 6, j * HW / 5, 6, HW / 5); }
  c.restore();
  // turbos: setas amarelas no meio da pista
  for (const p of pads(tr)) { const q = tr.pts[p]; c.save(); c.translate(q.x, q.y); c.rotate(q.a); c.fillStyle = '#ffcf3a'; c.fillRect(-12, -12, 24, 24); c.fillStyle = '#ff7b22'; for (const dx of [-8, 2]) { c.beginPath(); c.moveTo(dx, -9); c.lineTo(dx + 8, 0); c.lineTo(dx, 9); c.lineTo(dx + 3, 0); c.closePath(); c.fill(); } c.restore(); }
  const data = new Uint32Array(c.getImageData(0, 0, WORLD, WORLD).data.buffer);
  const o = document.createElement('canvas').getContext('2d'); o.fillStyle = T.out; o.fillRect(0, 0, 1, 1);
  return { data, out: new Uint32Array(o.getImageData(0, 0, 1, 1).data.buffer)[0] };
}
const pads = tr => [.2, .5, .78].map(f => Math.round(tr.m * f));

// ---------- desenhos (pré-renderizados uma vez) ----------
function kartSprite(look, col, ghost) {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 170; const c = cv.getContext('2d');
  c.save(); c.translate(64, 80); c.scale(1.15, 1.15); c.translate(-64, 0);
  try { drawPet(c, { ...look, x: 64, y: 0, dir: 1, facing: 'back', pose: 'sit', mood: 'happy', elapsed: 0 }); } catch { }
  c.restore();
  const ink = '#3a2a22', rr = (x, y, w, h, r, f) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = f; c.fill(); c.lineWidth = 3; c.strokeStyle = ink; c.stroke(); };
  rr(6, 132, 24, 30, 7, '#2b2b30'); rr(98, 132, 24, 30, 7, '#2b2b30');                          // rodas traseiras
  rr(20, 120, 88, 34, 12, col);                                                                // carroceria
  c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(28, 124, 72, 5);
  rr(34, 146, 60, 14, 5, '#3c3c44');                                                           // para-choque
  c.fillStyle = '#ffd34d'; c.fillRect(38, 150, 10, 6); c.fillRect(80, 150, 10, 6);              // lanternas
  rr(54, 108, 20, 16, 4, '#555a66');                                                           // escapamento / motor
  if (ghost) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(190,220,255,.35)'; c.fillRect(0, 0, 128, 170); }
  return cv;
}
function scenerySprite(kind) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 96; const c = cv.getContext('2d'), ink = '#3f3328';
  const ov = (x, y, rx, ry, f) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fillStyle = f; c.fill(); c.lineWidth = 2.5; c.strokeStyle = ink; c.stroke(); };
  const rect = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); c.lineWidth = 2.5; c.strokeStyle = ink; c.strokeRect(x, y, w, h); };
  const tri = (pts, f) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = f; c.fill(); c.lineWidth = 2.5; c.strokeStyle = ink; c.stroke(); };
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
const SCEN_H = { tree: 64, bush: 34, flowerbush: 34, palm: 70, umbrella: 52, shell: 22, sunflower: 58, carrot: 34, hay: 34, pine: 70, snowman: 46 };

function placeScenery(tr, theme) {
  const list = [], kinds = THEMES[theme].scen; let h = 99; const rnd = () => (h = (h * 1103515245 + 12345) >>> 0) / 4294967296;
  for (let k = 0; k < 140 && list.length < 70; k++) {
    const i = (rnd() * tr.m) | 0, p = tr.pts[i], side = rnd() < .5 ? -1 : 1, d = WALL + 22 + rnd() * 90;
    const x = p.x - Math.sin(p.a) * d * side, y = p.y + Math.cos(p.a) * d * side;
    if (x < 20 || y < 20 || x > WORLD - 20 || y > WORLD - 20 || nearest(tr, x, y).dist < WALL + 16) continue;
    if (list.some(s => Math.hypot(s.x - x, s.y - y) < 40)) continue;
    list.push({ x, y, kind: kinds[(rnd() * kinds.length) | 0] });
  }
  return list;
}

// ---------- jogo ----------
export function openKart({ pet, me = 'Você', online, call, petLook, onCoins, onInventory, sound, engine }) {
  const box = document.createElement('div'); box.className = 'mgbox';
  const cv = document.createElement('canvas'); cv.className = 'hd'; const c = cv.getContext('2d');
  const panel = document.createElement('div'); panel.className = 'mgpanel'; box.append(cv, panel); document.body.append(box);
  const toastEl = document.getElementById('toast'); if (toastEl) toastEl.style.visibility = 'hidden';   // avisos do jardim não cobrem a corrida
  const m7 = document.createElement('canvas'), mc = m7.getContext('2d');
  let LH = 568, MH = 284, HZ = 96, img = null, buf = null;
  const fit = () => {
    const r = box.getBoundingClientRect(); LH = Math.min(900, Math.max(480, Math.round(W * r.height / Math.max(1, r.width))));
    cv.width = W * R; cv.height = LH * R; c.setTransform(R, 0, 0, R, 0, 0);
    MH = Math.round(LH / 2); HZ = Math.round(MH * .28); m7.width = MW; m7.height = MH; img = mc.createImageData(MW, MH); buf = new Uint32Array(img.data.buffer);
  };
  fit(); addEventListener('resize', fit);
  const back = document.createElement('button'); back.className = 'mgback'; back.textContent = '✕ Sair'; back.hidden = true;
  back.style.cssText = 'top:calc(env(safe-area-inset-top) + 10px);bottom:auto;left:10px'; box.append(back);
  let st = 'menu', raf = 0, closed = false, home = null, race = null, keys = { l: 0, r: 0 }, touches = new Map();
  const close = () => { closed = true; if (toastEl) toastEl.style.visibility = ''; cancelAnimationFrame(raf); engine?.(-1); removeEventListener('resize', fit); removeEventListener('keydown', kd); removeEventListener('keyup', ku); box.remove(); };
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
  cv.addEventListener('pointerdown', e => { if (st !== 'race') return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { } touches.set(e.pointerId, side(e)); });
  cv.addEventListener('pointermove', e => { if (touches.has(e.pointerId)) touches.set(e.pointerId, side(e)); });
  const up = e => touches.delete(e.pointerId); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  const kd = e => { if (e.key === 'ArrowLeft' || e.key === 'a') keys.l = 1; if (e.key === 'ArrowRight' || e.key === 'd') keys.r = 1; };
  const ku = e => { if (e.key === 'ArrowLeft' || e.key === 'a') keys.l = 0; if (e.key === 'ArrowRight' || e.key === 'd') keys.r = 0; };
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  const input = () => { let l = keys.l, r = keys.r; for (const s of touches.values()) s === 'l' ? l = 1 : r = 1; return r - l; };

  // ----- menu -----
  async function menu() {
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
      racers.push({ kind: 'ghost', name: info.me ? 'Seu recorde' : info.pet, owner: info.me ? 'Você' : info.nick, samples: g.ghost, time: g.time, x: g.ghost[0][0], y: g.ghost[0][1], a: g.ghost[0][2], sprite: kartSprite(lk, '#8fb7e8', true) });
    }
    const cpuN = cfg.mode === 'free' ? 5 : cfg.mode === 'duel' ? 2 : Math.max(0, 3 - racers.length);
    for (let k = 0; k < cpuN; k++) {
      const [name, sp, fur] = CPU[k], g = gridSpot(tr, k);
      racers.push({ kind: 'cpu', name, owner: 'Vila', x: g.x, y: g.y, a: g.a, v: 0, skill: [.92, .89, .87, .85, .83][k] - (cfg.mode === 'free' ? 0 : .02), lane: (k % 2 ? 1 : -1) * (6 + k * 2), boost: 0, sprite: kartSprite({ species: sp, fur, age: 2, light: '#f8d69d', stripe: '#b57c52' }, KART_COL[(k + 1) % KART_COL.length]) });
    }
    const g0 = gridSpot(tr, cpuN);
    const player = { kind: 'me', name: pet.name, owner: me, x: g0.x, y: g0.y, a: g0.a, v: 0, steer: 0, boost: 0, bumpT: 0, sprite: kartSprite({ species: pet.kind, fur: pet.fur, ...pet.look, acc: pet.acc, age: pet.age }, KART_COL[0]) };
    racers.unshift(player);
    for (const r of racers) r.tr = progressTracker(tr, r.x, r.y);
    const mini = document.createElement('canvas'); mini.width = mini.height = 140; { const m = mini.getContext('2d'); m.scale(140 / WORLD, 140 / WORLD); m.beginPath(); tr.pts.forEach((p, i) => i ? m.lineTo(p.x, p.y) : m.moveTo(p.x, p.y)); m.closePath(); m.lineJoin = 'round'; m.strokeStyle = 'rgba(40,30,20,.55)'; m.lineWidth = 70; m.stroke(); m.strokeStyle = '#fff'; m.lineWidth = 36; m.stroke(); }
    race = { cfg, tr, theme, T: THEMES[theme], tex, scen, scenSp, racers, player, raceId, mini, t: 0, cd: 3.6, acc: 0, last: performance.now(), samples: [[+player.x.toFixed(1), +player.y.toFixed(1), +player.a.toFixed(2)]], camA: player.a, done: false, doneAt: 0, beeped: 4, padSet: new Set(pads(tr)) };
    panel.hidden = true; back.hidden = false; st = 'race'; touches.clear();
  }

  // ----- física (passo fixo de 1/120 s) -----
  const DT = 1 / 120;
  function lateral(tr, r) { const p = tr.pts[r.tr.i]; return (r.x - p.x) * -Math.sin(p.a) + (r.y - p.y) * Math.cos(p.a); }
  function stepKart(r, steer, dt, tr) {
    const off = r.tr.dist > HW, onPad = !off && Math.abs(lateral(tr, r)) < 16 && [...race.padSet].some(i => { let d = Math.abs(i - r.tr.i); d = Math.min(d, tr.m - d); return d <= 3; });
    if (onPad && r.boost <= 0) { r.boost = 1.1; if (r.kind === 'me') sound?.boost?.(); }
    r.boost = Math.max(0, r.boost - dt);
    let top = r.boost > 0 ? VBOOST : off ? VOFF : VMAX; if (r.kind === 'cpu') top *= r.skill; top *= 1 - .07 * Math.abs(steer);
    r.v += r.v < top ? Math.min(top - r.v, (r.boost > 0 ? 260 : 150) * dt) : -Math.min(r.v - top, 280 * dt);
    r.a += steer * 2.5 * Math.min(1, Math.max(.35, r.v / 100)) * dt;
    r.x += Math.cos(r.a) * r.v * dt; r.y += Math.sin(r.a) * r.v * dt;
    r.tr.step(r.x, r.y);
    const lat = lateral(tr, r);
    if (Math.abs(lat) > WALL) {   // cerca na beira da pista
      const p = tr.pts[r.tr.i], k = Math.sign(lat) * WALL; r.x = p.x - Math.sin(p.a) * k; r.y = p.y + Math.cos(p.a) * k; r.tr.step(r.x, r.y);
      if ((r.bumpT || 0) <= 0) { r.v *= .55; r.bumpT = .35; if (r.kind === 'me') sound?.bump?.(); }
    }
    r.bumpT = Math.max(0, (r.bumpT || 0) - dt);
  }
  function cpuSteer(r, tr, ahead = 14) {
    const p = tr.pts[(r.tr.i + ahead) % tr.m], tx = p.x - Math.sin(p.a) * r.lane, ty = p.y + Math.cos(p.a) * r.lane;
    return Math.max(-1, Math.min(1, angDiff(r.a, Math.atan2(ty - r.y, tx - r.x)) * 2.2));
  }
  function ghostAt(g, t) {
    const n = g.samples.length, f = Math.min(n - 1, t / SAMPLE_MS), i = Math.floor(f), j = Math.min(n - 1, i + 1), u = f - i, A = g.samples[i], B = g.samples[j];
    return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + angDiff(A[2], B[2]) * u];
  }
  function simulate(dt) {
    const { tr, player, racers } = race, total = LAPS * tr.len;
    race.acc += dt;
    while (race.acc >= DT) {
      race.acc -= DT;
      if (race.cd > 0) { race.cd -= DT; continue; }
      race.t += DT * 1000;
      const want = race.done || globalThis.__pvKartAuto ? (player.lane ??= 0, cpuSteer(player, tr)) : input();
      player.steer += (want - player.steer) * Math.min(1, DT * 9);
      stepKart(player, player.steer, DT, tr);
      for (const r of racers) {
        if (r.kind === 'cpu') {
          const rub = (player.tr.prog - r.tr.prog) / 600;                       // ajuda quem ficou para trás, um pouco
          r.skill = Math.max(.8, Math.min(.99, r.skill + Math.max(-.02, Math.min(.02, rub * .02)) * DT * 2));
          stepKart(r, cpuSteer(r, tr), DT, tr);
          if (!r.ftime && r.tr.prog >= total) r.ftime = race.t;
        } else if (r.kind === 'ghost') { const [x, y, a] = ghostAt(r, race.t); r.x = x; r.y = y; r.a = a; r.tr.step(x, y); }
      }
      for (const r of racers) if (r.kind === 'cpu') {                          // batidinhas entre karts
        for (const o of racers) if (o !== r && o.kind !== 'ghost') { const dx = r.x - o.x, dy = r.y - o.y, d = Math.hypot(dx, dy); if (d > 0 && d < 15) { const k = (15 - d) / 2 / d; r.x += dx * k; r.y += dy * k; o.x -= dx * k; o.y -= dy * k; if (o === player && (player.bumpT || 0) <= 0) { player.v *= .9; player.bumpT = .25; sound?.bump?.(); } } }
      }
      if (!race.done) {
        while (race.samples.length - 1 < Math.floor(race.t / SAMPLE_MS)) race.samples.push([+player.x.toFixed(1), +player.y.toFixed(1), +player.a.toFixed(2)]);
        if (player.tr.prog >= total) { race.done = true; race.doneAt = race.t; player.ftime = Math.round(race.t); race.samples.push([+player.x.toFixed(1), +player.y.toFixed(1), +player.a.toFixed(2)]); sound?.finish?.(); }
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
    const { data, out } = race.tex, fx = Math.cos(cam.a), fy = Math.sin(cam.a), rx = -fy, ry = fx;
    for (let y = HZ + 1; y < MH; y++) {
      const dz = CAMH * F / (y - HZ), k = dz / F;
      let wx = cam.x + fx * dz - rx * k * MW / 2, wy = cam.y + fy * dz - ry * k * MW / 2; const sx = rx * k, sy = ry * k;
      let o = y * MW;
      for (let x = 0; x < MW; x++, wx += sx, wy += sy) { const tx = wx | 0, ty = wy | 0; buf[o++] = (tx >>> 0) < WORLD && (ty >>> 0) < WORLD ? data[ty * WORLD + tx] : out; }
    }
    mc.putImageData(img, 0, 0, 0, HZ + 1, MW, MH - HZ - 1);
  }
  function hills(a, hzY, T) {
    const g = c.createLinearGradient(0, 0, 0, hzY); g.addColorStop(0, T.sky[0]); g.addColorStop(1, T.sky[1]); c.fillStyle = g; c.fillRect(0, 0, W, hzY + 1);
    for (const [col, par, amp, per] of [[T.hill2, 120, 26, 170], [T.hill, 220, 18, 110]]) {
      const off = ((-a / (2 * Math.PI)) * per * 6 * (par / 120)) % per;
      c.fillStyle = col; c.beginPath(); c.moveTo(0, hzY + 1);
      for (let x = -per; x <= W + per; x += 8) { const u = (x - off) / per * Math.PI * 2; c.lineTo(x, hzY - amp * (.55 + .45 * Math.sin(u) * Math.sin(u * .5 + 1))); }
      c.lineTo(W, hzY + 1); c.closePath(); c.fill();
    }
    for (let i = 0; i < 4; i++) { const x = ((i * 97 - a * 160) % (W + 80) + W + 80) % (W + 80) - 40, y = 26 + i * 14; c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.ellipse(x, y, 22, 7, 0, 0, 7); c.ellipse(x + 12, y - 5, 12, 7, 0, 0, 7); c.fill(); }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame); if (closed || !race) return;
    const dt = Math.min(.05, (now - race.last) / 1000); race.last = now;
    if (st === 'race') simulate(dt);
    const { player, tr, T } = race;
    race.camA += angDiff(race.camA, player.a) * Math.min(1, dt * 8);
    const cam = { x: player.x - Math.cos(race.camA) * CAMD, y: player.y - Math.sin(race.camA) * CAMD, a: race.camA };
    const SX = W / MW, SY = LH / MH, hzY = HZ * SY;
    renderGround(cam);
    c.imageSmoothingEnabled = false; c.drawImage(m7, 0, HZ + 1, MW, MH - HZ - 1, 0, (HZ + 1) * SY, W, (MH - HZ - 1) * SY); c.imageSmoothingEnabled = true;
    hills(cam.a, hzY + SY, T);
    const haze = c.createLinearGradient(0, hzY, 0, hzY + 40); haze.addColorStop(0, T.sky[1]); haze.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = haze; c.fillRect(0, hzY, W, 40);
    // objetos em perspectiva (do mais longe para o mais perto)
    const fx = Math.cos(cam.a), fy = Math.sin(cam.a), objs = [];
    const proj = (x, y) => { const dx = x - cam.x, dy = y - cam.y, z = dx * fx + dy * fy; if (z < 40 || z > 900) return null; const lx = dx * -fy + dy * fx, s = F / z; return { z, sx: (MW / 2 + lx * s) * SX, sy: (HZ + CAMH * s) * SY, s: s * SX }; };
    for (const o of race.scen) { const p = proj(o.x, o.y); if (p && p.sx > -80 && p.sx < W + 80) objs.push({ p, img: race.scenSp[o.kind], wu: SCEN_H[o.kind] * 64 / 96, hu: SCEN_H[o.kind] }); }
    for (const r of race.racers) { const p = proj(r.x, r.y); if (p) objs.push({ p, img: r.sprite, wu: KART_W, hu: KART_W * 170 / 128, r }); }
    objs.sort((a, b) => b.p.z - a.p.z);
    for (const o of objs) {
      const w = o.wu * o.p.s, h = o.hu * o.p.s; if (w < 1.5) continue;
      c.save(); c.translate(o.p.sx, o.p.sy);
      if (o.r) {
        c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(0, -h * .04, w * .45, w * .1, 0, 0, 7); c.fill();
        if (o.r.kind === 'ghost') c.globalAlpha = .55;
        const tilt = o.r === player ? player.steer * .08 : angDiff(cam.a, o.r.a) * .15; c.rotate(Math.max(-.2, Math.min(.2, tilt)));
        if (o.r === player && player.tr.dist > HW && player.v > 60) c.translate(0, Math.sin(race.t / 40) * 1.2);
        if (o.r.boost > 0) { c.fillStyle = Math.floor(race.t / 60) % 2 ? '#ffcf3a' : '#ff7b22'; c.beginPath(); c.ellipse(-w * .18, -h * .1, w * .07, h * .12, 0, 0, 7); c.ellipse(w * .18, -h * .1, w * .07, h * .12, 0, 0, 7); c.fill(); }
      }
      c.drawImage(o.img, -w / 2, -h, w, h);
      if (o.r && o.r !== player && o.p.z < 420) { c.globalAlpha = 1; c.rotate(0); c.font = '700 10px system-ui'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.55)'; c.strokeText(o.r.name, 0, -h - 4); c.fillStyle = o.r.kind === 'ghost' ? '#cfe4ff' : '#fff'; c.fillText(o.r.name, 0, -h - 4); }
      c.restore();
    }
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
    if (race.cd > 0) {
      const n = Math.ceil(race.cd - .6); if (n !== race.beeped && n >= 0) { race.beeped = n; n > 0 ? sound?.beep?.() : sound?.go?.(); }
      c.font = '900 64px system-ui'; c.textAlign = 'center'; c.lineWidth = 8; c.strokeStyle = 'rgba(30,24,20,.6)'; const txt = n > 0 ? String(n) : 'JÁ!';
      if (race.cd > .6 || n === 0) { c.strokeText(txt, W / 2, LH * .4); c.fillStyle = n > 0 ? '#fff' : '#ffd34d'; c.fillText(txt, W / 2, LH * .4); }
    } else if (race.t < 700) { c.font = '900 64px system-ui'; c.textAlign = 'center'; c.lineWidth = 8; c.strokeStyle = 'rgba(30,24,20,.6)'; c.strokeText('JÁ!', W / 2, LH * .4); c.fillStyle = '#ffd34d'; c.fillText('JÁ!', W / 2, LH * .4); }
    const lapNow = Math.floor(player.tr.prog / tr.len);
    if (lapNow > (race.lapShown ?? 0) && lapNow < LAPS) { race.lapShown = lapNow; race.lapAt = race.t; }
    if (race.lapAt != null && race.t - race.lapAt < 1500) { c.font = '900 26px system-ui'; c.textAlign = 'center'; c.lineWidth = 6; c.strokeStyle = 'rgba(30,24,20,.6)'; const t = race.lapShown === LAPS - 1 ? 'Última volta!' : `Volta ${race.lapShown + 1}`; c.strokeText(t, W / 2, LH * .3); c.fillStyle = '#fff'; c.fillText(t, W / 2, LH * .3); }
    if (race.done) { c.font = '900 40px system-ui'; c.textAlign = 'center'; c.lineWidth = 8; c.strokeStyle = 'rgba(30,24,20,.6)'; c.strokeText('Chegada!', W / 2, LH * .36); c.fillStyle = '#ffd34d'; c.fillText('Chegada!', W / 2, LH * .36); }
    if (st === 'race' && !race.done) engine?.(Math.min(1, player.v / VBOOST)); else engine?.(-1);
  }

  // ----- fim da corrida -----
  async function results() {
    st = 'results'; back.hidden = true; engine?.(-1);
    const { player, cfg } = race, S = standings().sort((a, b) => a.est - b.est), pos = S.findIndex(s => s.r === player) + 1;
    const list = el('div'); list.className = 'mgrank'; list.append(el('b', `${TRACKS[cfg.track].icon} ${TRACKS[cfg.track].name}`));
    S.forEach((s, i) => { const l = el('div'); l.append(el('span', `${['🥇', '🥈', '🥉'][i] || ord(i + 1)} ${s.r.name}${s.r.kind === 'ghost' ? ' 👻 ' + s.r.owner : s.r.kind === 'cpu' ? ' · vila' : ''}`), el('b', fmt(s.ft ?? s.est))); if (s.r === player) l.style.fontWeight = '700'; list.append(l); });
    show(pos === 1 ? '🏆 Você venceu!' : `${ord(pos)} lugar!`, 'Salvando o seu tempo…', [], list);
    let r = null, msg = '';
    if (race.raceId) { try { r = await call('kart_finish', { raceId: race.raceId, time: player.ftime, ghost: race.samples, ...(cfg.challenge ? { challengeId: cfg.challenge.id } : {}) }); } catch (e) { msg = e.message || 'Não foi possível salvar o tempo.'; } }
    if (closed) return;
    if (r) {
      if (Number.isFinite(r.coins)) onCoins?.(r.coins);
      const bits = [`Seu tempo: ${fmt(r.time)}${r.record ? ' · novo recorde nesta pista! 🎉' : ''}`];
      if (r.reward) bits.push(`+${r.reward} 🪙`);
      if (r.gpPos) bits.push(`GP da semana: você está em ${ord(r.gpPos)} de ${r.gpCount}.`);
      if (r.duel) { bits.push(r.duel.won ? `Você venceu o desafio (${fmt(r.time)} × ${fmt(r.duel.theirTime)})!` : `Não foi dessa vez: o tempo do seu amigo foi ${fmt(r.duel.theirTime)}.`); if (r.duel.won && r.duel.prize?.item) { bits.push('Ganhou o Capacete de corrida ⛑️! Está na mochila.'); onInventory?.(); } else if (r.duel.won && r.duel.prize?.coins) bits.push(`Você já tinha o capacete: +${r.duel.prize.coins} 🪙.`); }
      msg = bits.join(' ');
    } else if (!msg) msg = online ? 'Corrida terminada!' : `Seu tempo: ${fmt(player.ftime)}. Entre com sua conta para guardar os tempos e desafiar amigos.`;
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
  menu();
  return { close, _debug: () => race };
}
