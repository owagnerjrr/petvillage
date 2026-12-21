// Horta: 4 canteiros no fundo do jardim. Plante, regue (cada rega vale 24 horas) e colha quando estiver pronto.
// Tudo é conferido no servidor; aqui só desenhamos e mandamos as ações.
import { drawPet } from './sprites.js';

const W = 320, R = 2;
export const CROP_INFO = { cenoura: ['🥕', 'Cenoura'], morango: ['🍓', 'Morango'], girassol: ['🌻', 'Girassol'] };
const fmt = ms => { const h = Math.floor(ms / 3600e3), m = Math.ceil((ms % 3600e3) / 60e3); return h ? `${h}h${String(m % 60).padStart(2, '0')}` : `${m} min`; };

export function openHorta({ pet, kind, call, sound, onCoins }) {
  const box = document.createElement('div'); box.className = 'mgbox';
  const cv = document.createElement('canvas'); cv.className = 'hd'; const c = cv.getContext('2d');
  const panel = document.createElement('div'); panel.className = 'mgpanel'; panel.hidden = true;
  const back = document.createElement('button'); back.className = 'mgback'; back.textContent = '← Voltar';
  box.append(cv, panel, back); document.body.append(box);
  let LH = 568, raf = 0, closed = false, plots = [], crops = {}, busy = false, fx = [], msg = 'Carregando a horta…', err = '';
  const fit = () => { const r = box.getBoundingClientRect(); LH = Math.min(900, Math.max(568, Math.round(W * r.height / Math.max(1, r.width)))); cv.width = W * R; cv.height = LH * R; c.setTransform(R, 0, 0, R, 0, 0); c.imageSmoothingEnabled = false; };
  fit(); addEventListener('resize', fit);
  const close = () => { closed = true; cancelAnimationFrame(raf); removeEventListener('resize', fit); box.remove(); };
  back.onclick = close;
  const btn = (txt, fn, main) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = fn; if (main) b.style.cssText = 'background:#5aa55a;color:#fff;font-weight:700;flex:1'; return b; };
  function show(title, text, buttons) { panel.replaceChildren(); panel.hidden = false; const d = document.createElement('div'), h = document.createElement('h2'), p = document.createElement('p'), row = document.createElement('div'); h.textContent = title; p.textContent = text; row.style.cssText = 'display:grid;gap:8px'; row.append(...buttons); d.append(h, p, row); panel.append(d); }
  async function act(action, extra = {}) {
    if (busy) return; busy = true; err = '';
    try { const r = await call(action, extra); plots = r.plots; crops = r.crops; onCoins?.(r.coins); msg = ''; return r; }
    catch (e) { err = e.message || 'Não foi possível agora'; sound?.pop?.(); }
    finally { busy = false; }
  }
  act('horta_get').then(() => { if (!err) msg = ''; });
  // posição de cada canteiro (2 × 2)
  const spot = i => { const g = LH * .33; return { x: 88 + (i % 2) * 144, y: g + Math.floor(i / 2) * 132, w: 120, h: 70 }; };
  const toXY = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * LH }; };
  cv.addEventListener('pointerdown', e => {
    if (!panel.hidden || busy) return; const q = toXY(e);
    for (let i = 0; i < 4; i++) { const s = spot(i); if (Math.abs(q.x - s.x) < s.w / 2 + 4 && q.y > s.y - s.h / 2 - 50 && q.y < s.y + s.h / 2 + 20) { tapPlot(i); return; } }
  });
  function tapPlot(i) {
    const P = plots.find(p => p.slot === i), s = spot(i), t = performance.now();
    if (!P) {
      show('🌱 Plantar no canteiro ' + (i + 1), 'Escolha uma semente. Ela já vem regada, e cresce enquanto estiver molhadinha: regue pelo menos uma vez por dia.',
        [...Object.entries(CROP_INFO).map(([k, [ic, name]]) => { const C = crops[k] || {}; return btn(`${ic} ${name} · ${C.seed ?? '?'} 🪙 · pronta em ${C.need ? fmt(C.need) : '?'} · colheita ${C.coins ?? '?'} 🪙`, async () => { panel.hidden = true; const r = await act('horta_plant', { slot: i, crop: k }); if (r) { sound?.tap?.(); fx.push({ k: 'seed', x: s.x, y: s.y, t0: performance.now() }); } }, true); }), btn('Cancelar', () => { panel.hidden = true; })]);
      return;
    }
    if (P.ready) { act('horta_harvest', { slot: i }).then(r => { if (!r) return; sound?.coin?.(); const [ic] = CROP_INFO[P.crop]; for (let k = 0; k < 6; k++) fx.push({ k: 'pop', txt: ic, x: s.x + (k - 2.5) * 12, y: s.y - 20, t0: performance.now() + k * 70 }); fx.push({ k: 'pop', txt: '+' + (crops[P.crop]?.coins ?? '') + ' 🪙', x: s.x, y: s.y - 50, t0: performance.now() }); }); return; }
    act('horta_water', { slot: i }).then(r => { if (!r) return; sound?.tap?.(); fx.push({ k: 'water', x: s.x, y: s.y, t0: performance.now() }); });
  }

  function plant(P, s, t) {
    const pr = P.progress, ready = P.ready, sway = Math.sin(t / 700 + s.x) * 1.5, [ic] = CROP_INFO[P.crop];
    for (let k = 0; k < 3; k++) {
      const x = s.x - 36 + k * 36 + sway, y = s.y + 6;
      if (pr < .2) { c.fillStyle = '#6fb35f'; c.fillRect(x - 1, y - 8, 2, 8); c.beginPath(); c.ellipse(x - 4, y - 9, 4, 2, -.5, 0, 7); c.ellipse(x + 4, y - 9, 4, 2, .5, 0, 7); c.fill(); continue; }
      const hgt = 10 + pr * 26;
      if (P.crop === 'girassol') {
        c.fillStyle = '#5c9e4c'; c.fillRect(x - 1.5, y - hgt * 1.4, 3, hgt * 1.4); c.beginPath(); c.ellipse(x - 6, y - hgt * .6, 6, 3, -.4, 0, 7); c.ellipse(x + 6, y - hgt * .9, 6, 3, .4, 0, 7); c.fill();
        if (pr > .55) { const r = 4 + pr * 7; c.fillStyle = '#f6c945'; for (let a = 0; a < 10; a++) { c.beginPath(); c.ellipse(x + Math.cos(a * .628) * r, y - hgt * 1.4 + Math.sin(a * .628) * r, 3.4, 2, a * .628, 0, 7); c.fill(); } c.fillStyle = '#7a4a24'; c.beginPath(); c.arc(x, y - hgt * 1.4, r * .55, 0, 7); c.fill(); }
      } else {
        for (const [dx, a] of [[-5, -.6], [0, 0], [5, .6]]) { c.fillStyle = P.crop === 'cenoura' ? '#5fae5a' : '#4f9a4f'; c.beginPath(); c.ellipse(x + dx, y - hgt * .5, 3.2, hgt * .5, a * .5, 0, 7); c.fill(); }
        if (P.crop === 'cenoura' && pr > .5) { c.fillStyle = '#f08a2e'; c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x + 5, y); c.lineTo(x, y + (ready ? 9 : 4)); c.closePath(); c.fill(); }
        if (P.crop === 'morango' && pr > .5) for (const [dx, dy] of [[-7, -6], [6, -9], [0, -3]]) { c.fillStyle = ready ? '#e0484d' : '#a9d47a'; c.beginPath(); c.ellipse(x + dx, y + dy, 3.4, 4, 0, 0, 7); c.fill(); if (ready) { c.fillStyle = '#ffe2a0'; c.fillRect(x + dx - 1, y + dy - 1, 1, 1); c.fillRect(x + dx + 1, y + dy + 1, 1, 1); } }
      }
    }
    if (ready) { const b = Math.sin(t / 250) * 2; c.save(); c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.roundRect(s.x - 34, s.y - 72 + b, 68, 20, 10); c.fill(); c.fillStyle = '#4a3426'; c.font = '700 11px system-ui,sans-serif'; c.textAlign = 'center'; c.fillText(ic + ' Colher!', s.x, s.y - 58 + b); c.restore(); }
  }
  function frame(t) {
    raf = requestAnimationFrame(frame); if (closed) return;
    // céu, cerca e chão
    const k = c.createLinearGradient(0, 0, 0, LH * .2); k.addColorStop(0, '#9fd3f2'); k.addColorStop(1, '#dff2f8'); c.fillStyle = k; c.fillRect(0, 0, W, LH * .2);
    c.fillStyle = '#9ccf7f'; c.fillRect(0, LH * .2, W, LH); c.fillStyle = '#8fc472'; for (let i = 0; i < 60; i++) c.fillRect((i * 53) % W, LH * .22 + (i * 37) % (LH * .78), 2, 4);
    for (let x = 6; x < W; x += 22) { c.fillStyle = '#e8d3a8'; c.fillRect(x, LH * .14, 8, 40); c.beginPath(); c.moveTo(x, LH * .14); c.lineTo(x + 4, LH * .14 - 6); c.lineTo(x + 8, LH * .14); c.fill(); }
    c.fillStyle = '#d7bd8c'; c.fillRect(0, LH * .14 + 10, W, 5); c.fillRect(0, LH * .14 + 26, W, 5);
    c.fillStyle = 'rgba(255,248,234,.95)'; c.beginPath(); c.roundRect(60, LH * .06 - 18, 200, 34, 12); c.fill(); c.fillStyle = '#7a5536'; c.fillRect(156, LH * .06 + 16, 8, 26);
    c.fillStyle = '#4a3426'; c.font = '800 14px system-ui,sans-serif'; c.textAlign = 'center'; c.fillText('🥕 Horta de ' + pet.name, 160, LH * .06 + 4);
    for (let i = 0; i < 4; i++) {
      const s = spot(i), P = plots.find(p => p.slot === i);
      c.fillStyle = 'rgba(60,40,20,.25)'; c.beginPath(); c.ellipse(s.x, s.y + s.h / 2 + 2, s.w / 2 + 4, 6, 0, 0, 7); c.fill();
      c.fillStyle = '#8b5e3c'; c.beginPath(); c.roundRect(s.x - s.w / 2 - 4, s.y - s.h / 2 - 4, s.w + 8, s.h + 8, 10); c.fill();   // bordinha de madeira
      c.fillStyle = P?.watered ? '#5e3d26' : '#8a6142'; c.beginPath(); c.roundRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h, 8); c.fill();
      c.fillStyle = P?.watered ? '#4f321f' : '#77512f'; for (let r = 0; r < 4; r++) c.fillRect(s.x - s.w / 2 + 8, s.y - s.h / 2 + 10 + r * 16, s.w - 16, 3);
      if (P?.watered) { c.fillStyle = 'rgba(160,210,240,.35)'; for (let q = 0; q < 5; q++) c.fillRect(s.x - 40 + q * 19, s.y - 20 + (q % 2) * 22, 7, 2); }
      if (!P) { c.fillStyle = 'rgba(255,248,234,.9)'; c.beginPath(); c.roundRect(s.x - 40, s.y - 12, 80, 24, 12); c.fill(); c.fillStyle = '#4a3426'; c.font = '700 12px system-ui,sans-serif'; c.textAlign = 'center'; c.fillText('🌱 Plantar', s.x, s.y + 4); continue; }
      plant(P, s, t);
      // barrinha e tempo
      c.fillStyle = 'rgba(255,248,234,.92)'; c.beginPath(); c.roundRect(s.x - 52, s.y + s.h / 2 + 10, 104, 30, 10); c.fill();
      c.fillStyle = '#e6dccb'; c.fillRect(s.x - 44, s.y + s.h / 2 + 15, 88, 5); c.fillStyle = P.ready ? '#f6c945' : '#5aa55a'; c.fillRect(s.x - 44, s.y + s.h / 2 + 15, 88 * P.progress, 5);
      c.fillStyle = '#4a3426'; c.font = '600 10px system-ui,sans-serif'; c.textAlign = 'center';
      c.fillText(P.ready ? 'Pronta para colher!' : !P.watered ? '💧 Precisa de água!' : 'Pronta em ' + fmt(P.leftMs), s.x, s.y + s.h / 2 + 34);
      if (!P.watered && !P.ready) { const b = Math.sin(t / 200) * 2; c.font = '18px system-ui,"Noto Color Emoji",sans-serif'; c.fillText('💧', s.x + 46, s.y - s.h / 2 + 2 + b); }
    }
    // bichinho olhando a horta
    const g = Math.max(LH * .33 + 132 + 165, LH - 115);
    drawPet(c, { ...pet.look, species: kind, fur: pet.fur, acc: pet.acc, age: pet.age, x: 160, y: g - 44, dir: 1, facing: 'back', pose: 'sit', elapsed: t, mood: 'happy' });
    // efeitos
    fx = fx.filter(f => t - f.t0 < 1200);
    for (const f of fx) { const u = Math.max(0, (t - f.t0) / 1200);
      if (f.k === 'water') for (let q = 0; q < 14; q++) { c.fillStyle = '#7cc4ec'; c.fillRect(f.x - 40 + (q * 13) % 80, f.y - 60 + ((u * 3 + q * .07) % 1) * 60, 2, 5); }
      if (f.k === 'seed') { c.fillStyle = '#c99a63'; for (let q = 0; q < 6; q++) c.fillRect(f.x - 30 + q * 12, f.y - 30 + u * 30, 3, 3); }
      if (f.k === 'pop') { c.globalAlpha = 1 - u; c.font = '700 16px system-ui,"Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.fillStyle = '#4a3426'; c.fillText(f.txt, f.x, f.y - u * 40); c.globalAlpha = 1; } }
    if (msg || err) { c.fillStyle = 'rgba(255,248,234,.95)'; c.beginPath(); c.roundRect(20, LH - 120, 280, 34, 12); c.fill(); c.fillStyle = err ? '#b04a3a' : '#4a3426'; c.font = '700 12px system-ui,sans-serif'; c.textAlign = 'center'; c.fillText((err || msg).slice(0, 46), 160, LH - 98); }
  }
  raf = requestAnimationFrame(frame);
  return { close, tap: tapPlot, get plots() { return plots; } };
}
