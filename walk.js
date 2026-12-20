// Passeio: o bichinho sai do jardim e caminha por um parque ou pela praia durante um minuto.
// Pelo caminho aparecem coisinhas para coletar (toque nelas) e outros bichos que vêm cumprimentar.
// O que foi coletado vai para a "Coleção dos passeios"; as moedas são decididas pelo servidor.
import { drawPet } from './sprites.js';

const W = 320, SECONDS = 60, SPEED = .045;   // px/ms do mundo
export const WALK_ITEMS = {
  parque: { folha: ['🍂', 'Folha de outono'], flor: ['🌼', 'Flor do campo'], pinha: ['🌰', 'Pinha'], pena: ['🪶', 'Pena colorida'], trevo: ['🍀', 'Trevo de quatro folhas', true] },
  praia: { concha: ['🐚', 'Concha'], estrela: ['⭐', 'Estrela-do-mar'], pedra: ['🪨', 'Pedrinha lisa'], caracol: ['🌀', 'Conchinha caracol'], perola: ['⚪', 'Pérola', true] },
};
const NPC = [['dog', '#c98d55'], ['cat', '#9a9a9a'], ['rabbit', '#f2ece2'], ['fox', '#e0884a'], ['dog', '#5b4a3e'], ['cat', '#f0b46a']];

export function openWalk({ pet, kind, onStart, onFinish, sound }) {
  const box = document.createElement('div'); box.className = 'mgbox';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = 568; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
  const panel = document.createElement('div'); panel.className = 'mgpanel'; box.append(cv, panel); document.body.append(box);
  let st = 'intro', place = 'parque', raf = 0, closed = false, t0 = 0, last = 0, wx = 0, items = [], npcs = [], got = [], pops = [], nextItem = 0, nextNpc = 0, pause = 0, greet = null, walkId = null, crabs = [], gulls = [];
  const H = () => cv.height, G = () => H() - 140;   // linha do chão (pés)
  const close = () => { closed = true; cancelAnimationFrame(raf); box.remove(); };
  const btn = (txt, fn, main) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = fn; if (main) b.style.cssText = 'background:#5aa55a;color:#fff;font-weight:700;flex:1'; return b; };
  function show(title, text, buttons, extra) {
    panel.replaceChildren(); panel.hidden = false; const d = document.createElement('div'), h = document.createElement('h2'), p = document.createElement('p'), row = document.createElement('div');
    h.textContent = title; p.textContent = text; row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap'; row.append(...buttons); d.append(h, p); if (extra) d.append(extra); d.append(row); panel.append(d);
  }
  async function go(where) {
    place = where; panel.hidden = true; st = 'loading'; walkId = null;
    try { walkId = (await onStart(where))?.walkId || null; } catch { walkId = null; }
    if (closed) return;
    wx = 0; items = []; npcs = []; got = []; pops = []; crabs = []; gulls = []; greet = null; pause = 0; t0 = last = performance.now(); nextItem = t0 + 1500; nextNpc = t0 + 9000; st = 'walk';
  }
  async function finish() {
    st = 'done'; let msg = '', r = null;
    try { r = await onFinish(walkId, place, got.map(g => g.id)); } catch (e) { msg = e.message || 'Não foi possível salvar o passeio.'; }
    if (closed) return;
    const list = document.createElement('div'); list.className = 'mgrank';
    const counts = {}; for (const g of got) counts[g.id] = (counts[g.id] || 0) + 1;
    const b = document.createElement('b'); b.textContent = got.length ? '🧺 O que ' + pet.name + ' trouxe' : 'Desta vez não pegou nada 😅'; list.append(b);
    for (const [id, n] of Object.entries(counts)) { const [ic, name] = WALK_ITEMS[place][id]; const l = document.createElement('div'); const a = document.createElement('span'); a.textContent = ic + ' ' + name + (r?.fresh?.includes(id) ? ' · novo na coleção!' : ''); const s = document.createElement('span'); s.textContent = '×' + n; l.append(a, s); if (r?.fresh?.includes(id)) l.className = 'me'; list.append(l); }
    if (!msg) msg = r?.reward ? `+${r.reward} 🪙 para ${pet.name}!` : r?.offline ? 'Entre com sua conta para guardar a coleção e ganhar moedas.' : 'Passeio guardado! As moedas do passeio voltam daqui a algumas horas.';
    show('Que passeio gostoso! 🐾', msg, [btn('Voltar para casa', close, true)], list);
  }
  const toXY = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H() }; };
  cv.addEventListener('pointerdown', e => {
    if (st !== 'walk') return; const q = toXY(e), t = performance.now();
    const it = items.find(i => !i.taken && Math.hypot(i.x - wx - q.x, i.y - q.y) < 26);
    if (!it) return; it.taken = t; got.push({ id: it.id }); sound?.coin?.(); pops.push({ x: it.x - wx, y: it.y - 20, t0: t, txt: WALK_ITEMS[place][it.id][0] }); pause = t + 700;
  });

  // ----- cenários -----
  function drawPark(t) {
    const h = H(), g = G(), sky = c.createLinearGradient(0, 0, 0, g); sky.addColorStop(0, '#9fd3f2'); sky.addColorStop(1, '#d9f0f7'); c.fillStyle = sky; c.fillRect(0, 0, W, g);
    for (let i = 0; i < 4; i++) { const x = ((i * 140 - wx * .1) % 560 + 560) % 560 - 80; c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(x, 70 + i * 22, 30, 10, 0, 0, 7); c.ellipse(x + 20, 64 + i * 22, 20, 10, 0, 0, 7); c.fill(); }
    for (let i = 0; i < 9; i++) { const x = ((i * 90 - wx * .3) % 810 + 810) % 810 - 60; c.fillStyle = '#7fb97a'; c.beginPath(); c.ellipse(x, g - 120, 34, 46, 0, 0, 7); c.fill(); c.fillStyle = '#6a4a32'; c.fillRect(x - 4, g - 84, 8, 30); }
    c.fillStyle = '#9ccf7f'; c.fillRect(0, g - 60, W, h); c.fillStyle = '#e8d3a8'; c.fillRect(0, g - 26, W, 44); c.fillStyle = '#d7bd8c'; for (let i = 0; i < 12; i++) { const x = ((i * 40 - wx) % 480 + 480) % 480 - 40; c.fillRect(x, g - 6, 14, 3); }
    for (let i = 0; i < 3; i++) { const x = ((i * 260 + 120 - wx * .8) % 780 + 780) % 780 - 60; c.fillStyle = '#8b5e3c'; c.fillRect(x - 22, g - 46, 44, 5); c.fillRect(x - 22, g - 58, 44, 4); c.fillRect(x - 18, g - 41, 4, 14); c.fillRect(x + 14, g - 41, 4, 14);   // banco
      c.fillStyle = '#4b4f58'; c.fillRect(x + 70, g - 96, 4, 70); c.fillStyle = '#ffe9a8'; c.fillRect(x + 64, g - 106, 16, 12); }   // poste
    for (let i = 0; i < 30; i++) { const x = ((i * 53 - wx) % 1590 + 1590) % 1590 - 30; c.fillStyle = ['#f3a8bf', '#ffe18a', '#ffffff'][i % 3]; c.fillRect(x, g + 30 + (i * 17 % 40), 4, 4); }
  }
  function drawBeach(t) {
    const h = H(), g = G(), sky = c.createLinearGradient(0, 0, 0, g); sky.addColorStop(0, '#7cc6f0'); sky.addColorStop(1, '#e6f6fb'); c.fillStyle = sky; c.fillRect(0, 0, W, g);
    c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(250, 80, 22, 0, 7); c.fill();
    const sea = g - 80; c.fillStyle = '#3d9ad1'; c.fillRect(0, sea - 30, W, 40); c.fillStyle = '#5bb7e3'; c.fillRect(0, sea - 10, W, 24);
    for (let i = 0; i < 14; i++) { const x = ((i * 30 - wx * .4 + t / 40) % 420 + 420) % 420 - 40; c.fillStyle = '#ffffff'; c.globalAlpha = .7; c.fillRect(x, sea + 8 + Math.sin(t / 400 + i) * 2, 12, 2); c.globalAlpha = 1; }
    c.fillStyle = '#f2dca4'; c.fillRect(0, sea + 14, W, h); c.fillStyle = '#e8cd8c'; for (let i = 0; i < 40; i++) { const x = ((i * 37 - wx) % 1480 + 1480) % 1480 - 20; c.fillRect(x, sea + 30 + (i * 23 % 90), 3, 2); }
    // espuma que vai e volta
    const fo = Math.sin(t / 900) * 6; c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); for (let x = 0; x <= W; x += 8) c.lineTo(x, sea + 16 + fo + Math.sin(x / 20 + t / 500) * 2); c.lineTo(W, sea + 12); c.lineTo(0, sea + 12); c.fill();
    for (let i = 0; i < 2; i++) { const x = ((i * 380 + 200 - wx * .9) % 760 + 760) % 760 - 60; c.fillStyle = '#7a5a3a'; c.fillRect(x, g - 70, 3, 64); c.fillStyle = ['#ff6b8b', '#7fd6ff'][i]; c.beginPath(); c.moveTo(x - 36, g - 66); c.quadraticCurveTo(x, g - 96, x + 38, g - 66); c.fill(); c.fillStyle = '#fff'; c.fillRect(x - 10, g - 80, 6, 12); c.fillRect(x + 8, g - 78, 6, 10); }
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
    const dt = Math.min(50, t - (last || t)); last = t; const g = G();
    const moving = st === 'walk' && t > pause && !greet;
    if (moving) wx += dt * SPEED;
    (place === 'praia' ? drawBeach : drawPark)(t);
    if (st === 'walk') {
      const el = t - t0;
      if (t > nextItem) { nextItem = t + 3200 + Math.random() * 2600; const pool = Object.entries(WALK_ITEMS[place]), rare = pool.filter(([, v]) => v[2]), common = pool.filter(([, v]) => !v[2]); const [id, v] = Math.random() < .08 ? rare[0] : common[Math.floor(Math.random() * common.length)]; items.push({ id, rare: !!v[2], x: wx + W + 20, y: g - 14 + Math.random() * 34 }); }
      if (t > nextNpc) { nextNpc = t + 14000 + Math.random() * 9000; const [sp, fur] = NPC[Math.floor(Math.random() * NPC.length)]; npcs.push({ sp, fur, x: wx + W + 40, y: g - 8, met: false }); }
      if (place === 'praia' && Math.random() < .004 && crabs.length < 2) crabs.push({ x: wx + W + 10, y: g + 20 + Math.random() * 30, v: -.03 - Math.random() * .03 });
      if (place === 'praia' && Math.random() < .003 && gulls.length < 2) gulls.push({ x: -20, y: 60 + Math.random() * 80, v: .05 + Math.random() * .04 });
      for (const n of npcs) { n.x -= dt * .03; if (!n.met && n.x - wx < 160 + 72) { n.met = true; greet = { n, at: t }; sound?.tweet?.(); pops.push({ x: 160 + 24, y: g - 80, t0: t, txt: '💗' }); } }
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
    for (const n of npcs) drawPet(c, { species: n.sp, fur: n.fur, age: 2, x: n.x - wx, y: n.y - 44, dir: -1, facing: 'side', pose: greet?.n === n ? 'sit' : 'walk', elapsed: t, distance: n.x * 1.4, mood: 'happy' });
    if (st !== 'intro') drawPet(c, { ...pet.look, species: kind, fur: pet.fur, acc: pet.acc, age: pet.age, x: 160, y: g - 52, dir: 1, facing: 'side', pose: moving ? 'walk' : t < pause ? 'crouch' : 'sit', elapsed: t, distance: wx * 1.4, mood: 'happy' });
    pops = pops.filter(q => t - q.t0 < 900);
    for (const q of pops) { const u = (t - q.t0) / 900; c.globalAlpha = 1 - u; c.font = '20px system-ui,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.fillText(q.txt, q.x, q.y - u * 34); c.globalAlpha = 1; }
  }
  raf = requestAnimationFrame(frame);
  show('🚶 Passeio', `Para onde ${pet.name} vai passear? Durante o passeio, toque nas coisinhas pelo caminho para levar para casa. Às vezes aparece algo raro! ✨`, [btn('Agora não', close), btn('🌳 Parque', () => go('parque'), true), btn('🏖️ Praia', () => go('praia'), true)]);
  return { close, get state() { return st; }, get items() { return items; }, get wx() { return wx; }, set t0(v) { t0 = v; } };
}
