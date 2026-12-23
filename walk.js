// Passeio: o bichinho sai do jardim e caminha por um parque ou pela praia durante um minuto.
// Pelo caminho aparecem coisinhas para coletar (toque nelas) e outros bichos que vêm cumprimentar.
// O que foi coletado vai para a "Coleção dos passeios"; as moedas são decididas pelo servidor.
import { drawPet } from './sprites.js';

const W = 320, SECONDS = 60, SPEED = .045;   // px/ms do mundo
let R = 2;   // resolução dobrada (traços mais lisos); celulares mais lentos caem para 1,5 ou 1 sozinhos
export const WALK_ITEMS = {
  parque: { folha: ['🍂', 'Folha de outono'], flor: ['🌼', 'Flor do campo'], pinha: ['🌰', 'Pinha'], pena: ['🪶', 'Pena colorida'], trevo: ['🍀', 'Trevo de quatro folhas', true] },
  praia: { concha: ['🐚', 'Concha'], estrela: ['⭐', 'Estrela-do-mar'], pedra: ['🪨', 'Pedrinha lisa'], caracol: ['🌀', 'Conchinha caracol'], perola: ['⚪', 'Pérola', true] },
};
const NPC = [['dog', '#c98d55'], ['cat', '#9a9a9a'], ['rabbit', '#f2ece2'], ['fox', '#e0884a'], ['dog', '#5b4a3e'], ['cat', '#f0b46a']];

export function openWalk({ pet, kind, onStart, onFinish, sound }) {
  const box = document.createElement('div'); box.className = 'mgbox';
  const cv = document.createElement('canvas'); cv.className = 'hd'; const c = cv.getContext('2d');
  const panel = document.createElement('div'); panel.className = 'mgpanel'; box.append(cv, panel); document.body.append(box);
  let LH = 568;   // altura lógica: acompanha o formato da tela (sem esticar nem cortar)
  const fit = () => { const r = box.getBoundingClientRect(); LH = Math.min(900, Math.max(568, Math.round(W * r.height / Math.max(1, r.width)))); cv.width = W * R; cv.height = LH * R; c.setTransform(R, 0, 0, R, 0, 0); c.imageSmoothingEnabled = false; };
  fit(); addEventListener('resize', fit);
  // Botão de voltar durante o passeio
  const back = document.createElement('button'); back.className = 'mgback'; back.textContent = '← Voltar'; back.hidden = true; box.append(back);
  back.onclick = () => { if (st !== 'walk') return; const was = pause, stopAt = performance.now(); pause = 1e15; st = 'ask'; show('Voltar para casa?', `${pet.name} leva para casa o que já coletou. As moedas do passeio só valem quando ele vai até o fim.`, [btn('Continuar passeio', () => { panel.hidden = true; st = 'walk'; const now = performance.now(); t0 += now - stopAt; nextItem += now - stopAt; nextNpc += now - stopAt; pause = was; last = now; }), btn('Voltar agora', () => finish(true), true)]); };
  let slow = 16.7, slowN = 0;
  let st = 'intro', place = 'parque', raf = 0, closed = false, t0 = 0, last = 0, wx = 0, items = [], npcs = [], got = [], pops = [], nextItem = 0, nextNpc = 0, pause = 0, greet = null, walkId = null, crabs = [], gulls = [];
  const H = () => LH, G = () => Math.round(H() * .64);   // linha do chão (pés): um pouco abaixo do meio, com céu e chão equilibrados
  const close = () => { closed = true; cancelAnimationFrame(raf); removeEventListener('resize', fit); box.remove(); };
  const btn = (txt, fn, main) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = fn; if (main) b.style.cssText = 'background:#5aa55a;color:#fff;font-weight:700;flex:1'; return b; };
  function show(title, text, buttons, extra) {
    panel.replaceChildren(); panel.hidden = false; const d = document.createElement('div'), h = document.createElement('h2'), p = document.createElement('p'), row = document.createElement('div');
    h.textContent = title; p.textContent = text; row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap'; row.append(...buttons); d.append(h, p); if (extra) d.append(extra); d.append(row); panel.append(d);
  }
  async function go(where) {
    place = where; panel.hidden = true; st = 'loading'; walkId = null;
    try { walkId = (await onStart(where))?.walkId || null; } catch { walkId = null; }
    if (closed) return;
    wx = 0; items = []; npcs = []; got = []; pops = []; crabs = []; gulls = []; greet = null; pause = 0; t0 = last = performance.now(); nextItem = t0 + 1500; nextNpc = t0 + 9000; st = 'walk'; back.hidden = false;
  }
  async function finish(early) {
    st = 'done'; back.hidden = true; panel.hidden = true; let msg = '', r = null;
    try { r = await onFinish(walkId, place, got.map(g => g.id), early); } catch (e) { msg = e.message || 'Não foi possível salvar o passeio.'; }
    if (closed) return;
    const list = document.createElement('div'); list.className = 'mgrank';
    const counts = {}; for (const g of got) counts[g.id] = (counts[g.id] || 0) + 1;
    const b = document.createElement('b'); b.textContent = got.length ? '🧺 O que ' + pet.name + ' trouxe' : 'Desta vez não pegou nada 😅'; list.append(b);
    for (const [id, n] of Object.entries(counts)) { const [ic, name] = WALK_ITEMS[place][id]; const l = document.createElement('div'); const a = document.createElement('span'); a.textContent = ic + ' ' + name + (r?.fresh?.includes(id) ? ' · novo na coleção!' : ''); const s = document.createElement('span'); s.textContent = '×' + n; l.append(a, s); if (r?.fresh?.includes(id)) l.className = 'me'; list.append(l); }
    if (!msg) msg = r?.reward ? `+${r.reward} 🪙 para ${pet.name}!` : early ? 'Voltaram mais cedo: o que foi coletado ficou guardado na coleção.' : r?.offline ? 'Entre com sua conta para guardar a coleção e ganhar moedas.' : 'Passeio guardado! As moedas do passeio voltam daqui a algumas horas.';
    show(early ? 'De volta para casa 🏡' : 'Que passeio gostoso! 🐾', msg, [btn('Voltar para casa', close, true)], list);
  }
  const toXY = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H() }; };
  cv.addEventListener('pointerdown', e => {
    if (st !== 'walk') return; const q = toXY(e), t = performance.now();
    const it = items.find(i => !i.taken && Math.hypot(i.x - wx - q.x, i.y - q.y) < 26);
    if (!it) return; it.taken = t; got.push({ id: it.id }); sound?.coin?.(); pops.push({ x: it.x - wx, y: it.y - 20, t0: t, txt: WALK_ITEMS[place][it.id][0] }); pause = t + 700;
  });

  // ----- cenários (desenhados em resolução dobrada, com camadas que andam em velocidades diferentes) -----
  const hsh = (i, k) => { let x = Math.imul(i ^ (k * 0x9e3779b9), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
  // repete elementos pelo mundo: chama f(xNaTela, índice) para os que estão visíveis nesta camada
  const each = (spacing, par, pad, f) => { const off = wx * par, i0 = Math.floor((off - pad) / spacing), i1 = Math.ceil((off + W + pad) / spacing); for (let i = i0; i <= i1; i++) f(i * spacing - off + (hsh(i, 9) - .5) * spacing * .5, i); };
  const ell = (x, y, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
  function cloud(x, y, s) { c.save(); c.translate(x, y); c.scale(s, s); ell(0, 4, 30, 9, 'rgba(160,190,215,.35)'); for (const [a, b, r] of [[-18, 0, 12], [0, -6, 16], [18, -1, 12], [8, 2, 13]]) ell(a, b, r, r * .85, '#ffffff'); ell(-4, -9, 8, 5, 'rgba(255,255,255,.9)'); c.restore(); }
  function sky(top, bottom, g) { const k = c.createLinearGradient(0, 0, 0, g); k.addColorStop(0, top); k.addColorStop(1, bottom); c.fillStyle = k; c.fillRect(0, 0, W, g + 2); }
  function sun(x, y, r, glow) { const k = c.createRadialGradient(x, y, r * .4, x, y, r * 3); k.addColorStop(0, glow); k.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = k; c.fillRect(x - r * 3, y - r * 3, r * 6, r * 6); ell(x, y, r, r, '#fff1b0'); ell(x - r * .25, y - r * .25, r * .55, r * .55, '#fffbe2'); }
  function roundTree(x, base, s, i) {
    const tone = hsh(i, 3), dk = tone < .5 ? '#4f8a57' : '#5d9a52', md = tone < .5 ? '#6aa964' : '#79b558', lt = tone < .5 ? '#8fca78' : '#a3d27a';
    ell(x, base + 2, 22 * s, 5 * s, 'rgba(40,70,40,.25)'); c.fillStyle = '#7a5536'; c.fillRect(x - 4 * s, base - 34 * s, 8 * s, 34 * s); c.fillStyle = '#946a45'; c.fillRect(x - 4 * s, base - 34 * s, 3 * s, 34 * s);
    ell(x, base - 50 * s, 30 * s, 26 * s, dk); ell(x - 13 * s, base - 56 * s, 18 * s, 16 * s, md); ell(x + 12 * s, base - 60 * s, 18 * s, 17 * s, md); ell(x - 2 * s, base - 70 * s, 16 * s, 13 * s, lt); ell(x + 8 * s, base - 74 * s, 7 * s, 5 * s, '#c4e59a');
  }
  function pine(x, base, s) { ell(x, base + 2, 16 * s, 4 * s, 'rgba(40,70,40,.25)'); c.fillStyle = '#6b4a30'; c.fillRect(x - 3 * s, base - 14 * s, 6 * s, 14 * s); for (let k = 0; k < 3; k++) { const y = base - 12 * s - k * 16 * s, w = (24 - k * 6) * s; c.fillStyle = ['#3f7a4f', '#4d8c58', '#5c9e62'][k]; c.beginPath(); c.moveTo(x - w, y); c.lineTo(x + w, y); c.lineTo(x, y - 26 * s); c.closePath(); c.fill(); } }
  function bench(x, g) { ell(x, g - 25, 30, 4, 'rgba(60,50,30,.22)'); c.fillStyle = '#6b4a30'; c.fillRect(x - 24, g - 42, 4, 18); c.fillRect(x + 20, g - 42, 4, 18); for (const [y, col] of [[-58, '#a8754a'], [-51, '#b98556'], [-44, '#a8754a']]) { c.fillStyle = col; c.fillRect(x - 28, g + y, 56, 5); } c.fillStyle = '#5a3d28'; c.fillRect(x - 28, g - 40, 56, 3); }
  function lamp(x, g, t) { ell(x, g - 25, 8, 3, 'rgba(60,50,30,.22)'); c.fillStyle = '#3a3e47'; c.fillRect(x - 2, g - 100, 4, 76); c.fillRect(x - 6, g - 28, 12, 4); c.fillStyle = '#ffe9a8'; c.fillRect(x - 6, g - 112, 12, 12); c.fillStyle = '#3a3e47'; c.beginPath(); c.moveTo(x - 9, g - 112); c.lineTo(x, g - 120); c.lineTo(x + 9, g - 112); c.fill(); }
  function bushF(x, y, i) { ell(x, y + 3, 20, 4, 'rgba(40,70,40,.22)'); ell(x, y - 8, 20, 12, '#4f8a57'); ell(x - 9, y - 12, 11, 9, '#6aa964'); ell(x + 9, y - 13, 12, 9, '#79b96b'); for (let k = 0; k < 4; k++) ell(x - 12 + k * 8, y - 15 + (k % 2) * 6, 2.2, 2.2, ['#f3a8bf', '#ffe18a', '#ffffff', '#c9a0ef'][(i + k) % 4]); }
  function drawPark(t) {
    const h = H(), g = G(); sky('#8fcbef', '#dff2f8', g - 50); sun(262, 70, 16, 'rgba(255,240,180,.45)');
    each(170, .06, 60, (x, i) => cloud(x, 54 + hsh(i, 1) * 60, .8 + hsh(i, 2) * .5));
    // morros ao longe
    for (const [par, yy, col, amp] of [[.12, g - 112, '#a9d39a', 26], [.22, g - 92, '#8fc485', 20]]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= W; x += 8) c.lineTo(x, yy - Math.sin((x + wx * par) / 70) * amp - Math.sin((x + wx * par) / 31) * amp * .3); c.lineTo(W, h); c.fill(); }
    each(64, .38, 60, (x, i) => (hsh(i, 4) < .3 ? pine(x, g - 72, .8) : roundTree(x, g - 70, .7 + hsh(i, 5) * .25, i)));
    // gramado e caminho
    const lawn = c.createLinearGradient(0, g - 72, 0, h); lawn.addColorStop(0, '#a9d887'); lawn.addColorStop(1, '#86c06c'); c.fillStyle = lawn; c.fillRect(0, g - 72, W, h);
    c.fillStyle = '#e9d6ad'; c.beginPath(); c.moveTo(0, g - 34); for (let x = 0; x <= W; x += 10) c.lineTo(x, g - 34 + Math.sin((x + wx) / 60) * 2); c.lineTo(W, g + 22); for (let x = W; x >= 0; x -= 10) c.lineTo(x, g + 22 + Math.sin((x + wx) / 50) * 2); c.fill();
    c.fillStyle = '#d9c293'; c.fillRect(0, g - 34, W, 3); c.fillStyle = '#cbb281'; c.fillRect(0, g + 20, W, 3);
    each(26, 1, 20, (x, i) => { ell(x, g - 18 + hsh(i, 6) * 34, 3 + hsh(i, 7) * 3, 1.6 + hsh(i, 8), '#d4bd8e'); });
    each(110, .9, 80, (x, i) => { const k = hsh(i, 11); if (k < .35) bench(x, g); else if (k < .6) lamp(x, g, t); else bushF(x, g - 42, i); });
    each(90, 1.15, 40, (x, i) => { const y = g + 60 + hsh(i, 15) * (h - g - 90), k = hsh(i, 16); if (k < .5) { ell(x, y + 3, 14, 3, 'rgba(40,70,40,.2)'); for (let q = 0; q < 5; q++) { const fx = x - 10 + q * 5, fy = y - 6 - (q % 2) * 4; c.fillStyle = '#5f9a5a'; c.fillRect(fx, fy, 1.5, 8); ell(fx + .7, fy, 3, 3, ['#f3a8bf', '#ffe18a', '#c9a0ef', '#ffffff', '#ff9a4a'][(i + q) % 5]); ell(fx + .7, fy, 1.1, 1.1, '#fff6d0'); } } else if (k < .7) { ell(x, y, 9, 6, '#a9a89e'); ell(x + 7, y + 2, 6, 4, '#c1c0b6'); ell(x - 2, y - 2, 3, 1.5, '#d9d7cd'); } });
    each(14, 1, 10, (x, i) => { const y = g + 34 + hsh(i, 12) * (h - g - 40); c.fillStyle = hsh(i, 13) < .5 ? '#6ba264' : '#5e9658'; c.fillRect(x, y - 5, 1.5, 5); c.fillRect(x + 3, y - 4, 1.5, 4); if (hsh(i, 14) < .25) ell(x + 1, y - 6, 2.2, 2.2, ['#f3a8bf', '#ffe18a', '#ffffff'][i % 3]); });
  }
  function palm(x, base, s, i) {
    ell(x + 10 * s, base + 2, 26 * s, 5 * s, 'rgba(120,90,40,.22)'); const lean = (hsh(i, 2) - .5) * 30 * s;
    for (let k = 0; k < 9; k++) { const u = k / 9, px = x + lean * u * u, py = base - u * 92 * s; c.fillStyle = k % 2 ? '#9c7a4e' : '#b18b5b'; c.fillRect(px - 5 * s, py - 11 * s, 10 * s, 11 * s); }
    const tx = x + lean, ty = base - 96 * s;
    for (const a of [-2.6, -2.0, -1.3, -.6, -.1]) { c.strokeStyle = '#4c9a55'; c.lineWidth = 6 * s; c.lineCap = 'round'; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(a) * 30 * s, ty + Math.sin(a) * 26 * s - 6 * s, tx + Math.cos(a) * 44 * s, ty + Math.sin(a) * 18 * s + 14 * s); c.stroke(); c.strokeStyle = '#6cba6a'; c.lineWidth = 2.5 * s; c.stroke(); }
    ell(tx - 4 * s, ty + 4 * s, 4 * s, 4 * s, '#6b4a2b'); ell(tx + 4 * s, ty + 5 * s, 4 * s, 4 * s, '#7a5532');
  }
  function umbrella(x, g, i) { const col = ['#ff6b8b', '#7fd6ff', '#ffd75e'][i % 3]; ell(x, g - 20, 36, 7, 'rgba(120,90,40,.2)'); c.fillStyle = '#f4f1e8'; c.fillRect(x - 30, g - 24, 34, 12); c.fillStyle = col; c.fillRect(x - 30, g - 20, 34, 3);   // toalha
    c.fillStyle = '#8a6a4c'; c.fillRect(x + 8, g - 92, 3, 72); for (let k = 0; k < 5; k++) { c.fillStyle = k % 2 ? '#ffffff' : col; c.beginPath(); c.moveTo(x + 9, g - 98); c.lineTo(x + 9 - 44 + k * 18, g - 78); c.lineTo(x + 9 - 44 + (k + 1) * 18, g - 78); c.closePath(); c.fill(); } }
  function castle(x, g) { c.fillStyle = '#e2c27f'; c.fillRect(x - 16, g - 42, 32, 18); c.fillRect(x - 10, g - 54, 20, 12); for (let k = -16; k < 16; k += 8) c.fillRect(x + k, g - 46, 4, 4); c.fillStyle = '#c9a868'; c.fillRect(x - 3, g - 34, 6, 10); c.fillStyle = '#ff6b8b'; c.fillRect(x - 1, g - 66, 2, 12); c.beginPath(); c.moveTo(x + 1, g - 66); c.lineTo(x + 9, g - 63); c.lineTo(x + 1, g - 60); c.fill(); }
  function drawBeach(t) {
    const h = H(), g = G(), sea = g - 96; sky('#6ec0ef', '#f2e9cf', sea); sun(250, 76, 18, 'rgba(255,225,150,.55)');
    each(190, .05, 60, (x, i) => cloud(x, 48 + hsh(i, 1) * 50, .7 + hsh(i, 2) * .4));
    // mar
    const sg = c.createLinearGradient(0, sea - 26, 0, sea + 24); sg.addColorStop(0, '#2f86c4'); sg.addColorStop(.5, '#3fa2d8'); sg.addColorStop(1, '#6cc4e8'); c.fillStyle = sg; c.fillRect(0, sea - 26, W, 52);
    c.fillStyle = '#2a76ad'; c.fillRect(0, sea - 26, W, 2);
    each(140, .08, 40, (x, i) => { if (hsh(i, 3) < .5) return; const y = sea - 20; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 8, y - 12); c.lineTo(x + 8, y); c.fill(); c.fillStyle = '#c0533f'; c.fillRect(x - 3, y, 14, 3); });   // barquinho
    for (let k = 0; k < 18; k++) { const x = ((k * 41 - wx * .2 + t / 30) % 360 + 360) % 360 - 20, y = sea - 14 + (k % 4) * 9; c.globalAlpha = .45 + .35 * Math.sin(t / 300 + k); c.fillStyle = '#ffffff'; c.fillRect(x, y, 10 + (k % 3) * 4, 1.5); c.globalAlpha = 1; }
    // areia molhada, espuma e areia seca
    const fo = Math.sin(t / 1100) * 7; c.fillStyle = '#d9c08a'; c.fillRect(0, sea + 20, W, 40);
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.moveTo(0, sea + 18); for (let x = 0; x <= W; x += 6) c.lineTo(x, sea + 24 + fo + Math.sin((x + wx) / 18 + t / 400) * 2.4); c.lineTo(W, sea + 18); c.fill();
    const dry = c.createLinearGradient(0, sea + 50, 0, h); dry.addColorStop(0, '#f3dfa8'); dry.addColorStop(1, '#ecd296'); c.fillStyle = dry; c.beginPath(); c.moveTo(0, sea + 52); for (let x = 0; x <= W; x += 10) c.lineTo(x, sea + 50 + Math.sin((x + wx) / 40) * 3); c.lineTo(W, h); c.lineTo(0, h); c.fill();
    each(9, 1, 10, (x, i) => { const y = sea + 58 + hsh(i, 4) * (h - sea - 60); c.fillStyle = hsh(i, 5) < .5 ? '#dcc183' : '#fff3d0'; c.fillRect(x, y, 2, 1.5); });
    each(70, 1.1, 30, (x, i) => { const y = g + 50 + hsh(i, 8) * (h - g - 80), k = hsh(i, 9); if (k < .25) { c.fillStyle = 'rgba(190,160,100,.5)'; for (let q = 0; q < 4; q++) { ell(x + q * 9, y + (q % 2) * 5, 2.4, 1.6, 'rgba(190,160,100,.5)'); } } else if (k < .4) { c.strokeStyle = '#d98a5a'; c.lineWidth = 2; c.beginPath(); for (let q = 0; q < 5; q++) { const a = q / 5 * 6.283 - 1.57; c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); } c.stroke(); } else if (k < .55) { ell(x, y, 4, 3, '#f6e4d8'); ell(x, y - .5, 2.5, 1.5, '#e9c6b4'); } });
    each(150, .55, 80, (x, i) => palm(x, g - 64, .75 + hsh(i, 6) * .2, i));
    each(130, .95, 80, (x, i) => { const k = hsh(i, 7); if (k < .45) umbrella(x, g, i); else if (k < .6) castle(x, g); });
  }
  function drawItem(it, x) {
    const [ic] = WALK_ITEMS[place][it.id], bob = Math.sin(performance.now() / 300 + it.x) * 1.5;
    c.save(); c.globalAlpha = .25; c.fillStyle = '#2e3a2a'; c.beginPath(); c.ellipse(x, it.y + 9, 10, 3, 0, 0, 7); c.fill(); c.restore();
    c.save(); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(x, it.y - 2 + bob, 13, 0, 7); c.fill(); if (it.rare) { c.strokeStyle = '#f6c945'; c.lineWidth = 2; c.stroke(); }
    c.font = '18px system-ui,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ic, x, it.y - 1 + bob); c.restore();
  }
  function drawCrab(x, y, t) { c.save(); c.translate(x, y); c.fillStyle = '#e0584f'; c.beginPath(); c.ellipse(0, 0, 9, 6, 0, 0, 7); c.fill(); for (const s of [-1, 1]) { c.fillRect(s * 8 - 1, -8 + Math.sin(t / 120) * 1.5, 3, 5); c.beginPath(); c.arc(s * 10, -9, 3, 0, 7); c.fill(); for (let k = 0; k < 3; k++) c.fillRect(s * (5 + k * 2), 3, s * 3, 1.5); } c.fillStyle = '#fff'; c.fillRect(-3, -6, 2, 2); c.fillRect(1, -6, 2, 2); c.restore(); }
  function drawGull(x, y, t) { const f = Math.sin(t / 150) * 5; c.strokeStyle = '#4a4f58'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 10, y + f * .3); c.quadraticCurveTo(x - 5, y - 5 - f, x, y); c.quadraticCurveTo(x + 5, y - 5 - f, x + 10, y + f * .3); c.stroke(); }

  function frame(t) {
    raf = requestAnimationFrame(frame); if (closed) return;
    const raw = t - (last || t), dt = Math.max(0, Math.min(50, raw)); last = Math.max(last, t); const g = G();
    // Qualidade automática: se o celular não acompanha (quadros lentos seguidos), desenha com menos pixels.
    if (st === 'walk' && raw > 0 && raw < 200) { slow = slow * .95 + raw * .05; if (++slowN > 90 && slow > 21 && R > 1) { R = R > 1.5 ? 1.5 : 1; fit(); slowN = 0; slow = 16.7; } }
    const moving = st === 'walk' && t > pause && !greet;
    if (moving) wx += dt * SPEED;
    (place === 'praia' ? drawBeach : drawPark)(t);
    if (st === 'walk') {
      const el = t - t0;
      if (t > nextItem) { nextItem = t + 3200 + Math.random() * 2600; const pool = Object.entries(WALK_ITEMS[place]), rare = pool.filter(([, v]) => v[2]), common = pool.filter(([, v]) => !v[2]); const [id, v] = Math.random() < .08 ? rare[0] : common[Math.floor(Math.random() * common.length)]; items.push({ id, rare: !!v[2], x: wx + W + 20, y: g - 12 + Math.random() * Math.min(110, H() - g - 60) }); }
      if (t > nextNpc) { nextNpc = t + 14000 + Math.random() * 9000; const pool = NPC.filter(n => n[0] !== kind), [sp, fur] = pool[Math.floor(Math.random() * pool.length)]; npcs.push({ sp, fur, x: wx + W + 40, y: g - 8, met: false }); }
      if (place === 'praia' && Math.random() < .004 && crabs.length < 2) crabs.push({ x: wx + W + 10, y: g + 20 + Math.random() * 30, v: -.03 - Math.random() * .03 });
      if (place === 'praia' && Math.random() < .003 && gulls.length < 2) gulls.push({ x: -20, y: 60 + Math.random() * 80, v: .05 + Math.random() * .04 });
      for (const n of npcs) { if (greet?.n !== n) { n.x -= dt * .03; n.walked = (n.walked || 0) + dt * .03; }   // parado enquanto cumprimenta   // passos contam o quanto ele andou (antes a perna girava ao contrário)
        if (!n.met && n.x - wx < 160 + 72) { n.met = true; greet = { n, at: t }; sound?.tweet?.(); pops.push({ x: 160 + 24, y: g - 80, t0: t, txt: '💗' }); } }
      if (greet && t - greet.at > 1600) greet = null;
      for (const k of crabs) k.x += k.v * dt; for (const k of gulls) k.x += k.v * dt;
      crabs = crabs.filter(k => k.x - wx > -30); gulls = gulls.filter(k => k.x < W + 30); npcs = npcs.filter(n => n.x - wx > -60); items = items.filter(i => (!i.taken || t - i.taken < 300) && i.x - wx > -30);
      if (el > SECONDS * 1000) finish();
      // relógio
      c.fillStyle = 'rgba(255,248,234,.92)'; c.beginPath(); c.roundRect(10, 10, 150, 32, 16); c.fill(); c.beginPath(); c.roundRect(W - 86, 10, 76, 32, 16); c.fill();
      c.fillStyle = '#4a3426'; c.font = '700 14px system-ui,sans-serif'; c.textAlign = 'left'; c.fillText((place === 'praia' ? '🏖️ ' : '🌳 ') + 'Passeio · 🧺 ' + got.length, 20, 31); c.textAlign = 'right'; c.fillText('⏱ ' + Math.max(0, Math.ceil(SECONDS - el / 1000)) + 's', W - 20, 31);
    }
    for (const k of gulls) drawGull(k.x, k.y, t);
    for (const it of items) if (!it.taken) drawItem(it, it.x - wx);
    for (const k of crabs) drawCrab(k.x - wx, k.y, t);
    for (const n of npcs) drawPet(c, { species: n.sp, fur: n.fur, age: 2, x: n.x - wx, y: n.y - 44, dir: -1, facing: 'side', pose: greet?.n === n ? 'sit' : 'walk', elapsed: t, distance: (n.walked || 0) * 1.4, mood: 'happy' });
    if (st !== 'intro') drawPet(c, { ...pet.look, species: kind, fur: pet.fur, acc: pet.acc, age: pet.age, x: 160, y: g - 52, dir: 1, facing: 'side', pose: moving ? 'walk' : t < pause ? 'crouch' : 'sit', elapsed: t, distance: wx * 1.4, mood: 'happy' });
    pops = pops.filter(q => t - q.t0 < 900);
    for (const q of pops) { const u = (t - q.t0) / 900; c.globalAlpha = 1 - u; c.font = '20px system-ui,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.fillText(q.txt, q.x, q.y - u * 34); c.globalAlpha = 1; }
  }
  raf = requestAnimationFrame(frame);
  show('🚶 Passeio', `Para onde ${pet.name} vai passear? Durante o passeio, toque nas coisinhas pelo caminho para levar para casa. Às vezes aparece algo raro! ✨`, [btn('Agora não', close), btn('🌳 Parque', () => go('parque'), true), btn('🏖️ Praia', () => go('praia'), true)]);
  return { close, get state() { return st; }, get items() { return items; }, get wx() { return wx; }, set t0(v) { t0 = v; } };
}
