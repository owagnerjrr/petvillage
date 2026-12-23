// Minijogo "Chuva de petiscos": arraste o bichinho para pegar os petiscos que caem do céu.
// 30 segundos; petisco = 1 ponto, estrela = 3 pontos, pedrinha deixa o bichinho tonto por um instante.
// Quem decide as moedas é o servidor (início e fim da partida conferidos lá).
import { drawPet } from './sprites.js';
import { drawBackdrop, timeState, season } from './scene.js';

export const SECONDS = 30;
const W = 320, GROUND = 500;

export function openMinigame({ pet, kind, onStart, onFinish, sound, loadRank }) {
  const box = document.createElement('div'); box.className = 'mgbox';
  const cv = document.createElement('canvas'); cv.className = 'hd'; const c = cv.getContext('2d'); let LH = 568;   // desenho em 2x: nítido nas telas de celular
  const panel = document.createElement('div'); panel.className = 'mgpanel';
  box.append(cv, panel); document.body.append(box);
  const fit = () => { const r = box.getBoundingClientRect(); LH = Math.min(900, Math.max(568, Math.round(W * r.height / Math.max(1, r.width)))); cv.width = W * 2; cv.height = LH * 2; c.setTransform(2, 0, 0, 2, 0, 0); c.imageSmoothingEnabled = false; };
  fit(); addEventListener('resize', fit);
  let shakeT = -1e9, st = 'intro', raf = 0, t0 = 0, last = 0, score = 0, items = [], spawnAt = 0, px = W / 2, tx = W / 2, dir = 1, stunUntil = 0, pops = [], playId = null, closed = false, moved = 0;
  const groundY = () => LH - 568 + GROUND;
  const env = { ts: timeState(), cls: 'clear', season: season(new Date()), t: 0 };
  const close = () => { closed = true; cancelAnimationFrame(raf); removeEventListener('resize', fit); removeEventListener('keydown', kd); box.remove(); };
  const btn = (txt, fn, main) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = fn; if (main) b.style.cssText = 'background:#5aa55a;color:#fff;font-weight:700;flex:1'; return b; };
  function show(title, text, buttons) {
    panel.replaceChildren(); panel.hidden = false;
    const d = document.createElement('div'), h = document.createElement('h2'), p = document.createElement('p'), row = document.createElement('div');
    h.textContent = title; p.textContent = text; row.style.cssText = 'display:flex;gap:8px'; row.append(...buttons);
    const rk = document.createElement('div'); rk.className = 'mgrank'; d.append(h, p, rk, row); panel.append(d);
    // Recordes dos amigos (se houver conexão)
    loadRank?.().then(list => { if (!list?.length || closed) return; const t = document.createElement('b'); t.textContent = '🏆 Recordes dos amigos'; rk.append(t);
      list.slice(0, 5).forEach((r, i) => { const l = document.createElement('div'); if (r.me) l.className = 'me'; const a = document.createElement('span'); a.textContent = ['🥇', '🥈', '🥉', '4º', '5º'][i] + ' ' + r.nick + (r.pet ? ' (' + r.pet + ')' : ''); const b = document.createElement('span'); b.textContent = r.best; l.append(a, b); rk.append(l); }); }).catch(() => {});
  }
  async function begin() {
    panel.hidden = true; st = 'loading'; playId = null;
    try { const r = await onStart(); playId = r?.playId || null; } catch { playId = null; }
    if (closed) return;
    score = 0; items = []; pops = []; stunUntil = 0; spawnAt = 0; t0 = performance.now(); last = t0; st = 'play';
  }
  async function finish() {
    st = 'done'; let msg = '';
    try { const r = await onFinish(playId, score); msg = r?.reward ? `+${r.reward} 🪙 para ${pet.name}!` : r?.offline ? 'Entre com sua conta para ganhar moedas.' : 'Você já ganhou moedas 3 vezes hoje. Amanhã tem mais!'; if (r?.best != null) msg += `  ·  Recorde: ${r.best}`; }
    catch (e) { msg = e.message || 'Não foi possível salvar a partida.'; }
    if (closed) return;
    show(`${score} ${score === 1 ? 'ponto' : 'pontos'}! 🎉`, msg, [btn('Sair', close), btn('Jogar de novo', begin, true)]);
  }
  // Controle: arrastar ou tocar em qualquer lugar.
  const toX = e => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * W; };
  cv.addEventListener('pointerdown', e => { tx = toX(e); cv.setPointerCapture?.(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') tx = toX(e); });
  const kd = e => { if (e.key === 'ArrowLeft') tx = Math.max(20, px - 50); if (e.key === 'ArrowRight') tx = Math.min(W - 20, px + 50); };
  addEventListener('keydown', kd);

  // Petiscos com volume: biscoito com gotas e brilho, estrela dourada brilhando, pedrinha com sombra.
  function drawItem(it, t) {
    const { x, y } = it; c.save(); c.translate(x, y); c.rotate(it.spin);
    if (it.k === 'star') {
      const glow = c.createRadialGradient(0, 0, 2, 0, 0, 20); glow.addColorStop(0, 'rgba(255,236,140,.75)'); glow.addColorStop(1, 'rgba(255,236,140,0)'); c.fillStyle = glow; c.beginPath(); c.arc(0, 0, 20, 0, 7); c.fill();
      c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 5.5 : 12; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath();
      c.fillStyle = '#f7c93e'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#a8731b'; c.stroke();
      c.fillStyle = '#fff3b8'; c.beginPath(); c.moveTo(-2, -8); c.lineTo(1, -2); c.lineTo(-4, -1); c.closePath(); c.fill();
      c.rotate(-it.spin); const tw = Math.sin(t / 90 + x) * .5 + .5; c.fillStyle = `rgba(255,255,255,${.5 + tw * .5})`; c.fillRect(9, -12, 2, 6); c.fillRect(7, -10, 6, 2);
    } else if (it.k === 'rock') {
      c.fillStyle = '#7d7a76'; c.strokeStyle = '#4f4b47'; c.lineWidth = 2; c.beginPath(); c.moveTo(-10, 4); c.lineTo(-7, -7); c.lineTo(4, -9); c.lineTo(10, -1); c.lineTo(7, 7); c.lineTo(-5, 8); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#a19d98'; c.beginPath(); c.moveTo(-6, -5); c.lineTo(3, -7); c.lineTo(1, -2); c.lineTo(-5, 0); c.closePath(); c.fill();
      c.fillStyle = '#5f5b57'; c.fillRect(2, 2, 3, 2); c.fillRect(-4, 4, 2, 2);
    } else { // biscoito
      c.fillStyle = '#b8743a'; c.beginPath(); c.arc(.8, 1.2, 10, 0, 7); c.fill();
      c.fillStyle = '#e0a35c'; c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fill(); c.lineWidth = 1.6; c.strokeStyle = '#8a5a2e'; c.stroke();
      c.fillStyle = 'rgba(255,236,190,.55)'; c.beginPath(); c.ellipse(-3, -4, 4.5, 2.6, -.5, 0, 7); c.fill();
      c.fillStyle = '#5b3219'; for (const [a, b] of [[-4, -2], [3, -3], [-1, 4], [4, 3], [-5, 4]]) { c.beginPath(); c.arc(a, b, 1.6, 0, 7); c.fill(); }
    }
    c.restore();
  }
  // Farelos e brilhos quando pega um petisco
  let bits = [];
  const burst = (x, y, k) => { const cols = k === 'star' ? ['#ffe27a', '#fff6c8', '#f7c93e'] : k === 'rock' ? ['#9a9692', '#6f6b67'] : ['#e0a35c', '#b8743a', '#5b3219'];
    for (let i = 0; i < (k === 'star' ? 14 : 9); i++) { const a = Math.random() * 7, v = .05 + Math.random() * .12; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .08, life: 500 + Math.random() * 300, t: 0, col: cols[i % cols.length], r: 1.2 + Math.random() * 1.8 }); } };
  function frame(t) {
    raf = requestAnimationFrame(frame); if (closed) return;
    const dt = Math.max(0, Math.min(50, t - (last || t))); last = Math.max(last, t); env.t = t;
    const sh = t - shakeT < 220 ? (1 - (t - shakeT) / 220) * 3 : 0; c.save(); if (sh) c.translate((Math.random() - .5) * sh, (Math.random() - .5) * sh);   // tremidinha curta ao levar pedrada
    drawBackdrop(c, 'garden', t, env);
    const gy = groundY();
    if (st === 'play') {
      const el = t - t0, left = Math.max(0, SECONDS * 1000 - el), speed = .13 + el / 1000 * .0035, every = Math.max(330, 620 - el / 1000 * 9);
      if (t >= spawnAt) { spawnAt = t + every * (.7 + Math.random() * .6); const r = Math.random(); items.push({ x: 18 + Math.random() * (W - 36), y: -14, k: r < .1 ? 'star' : r < .32 ? 'rock' : 'treat', v: speed * (.85 + Math.random() * .3), spin: 0, vs: (Math.random() - .5) * .006 }); }
      if (t > stunUntil) { const d = tx - px, step = Math.sign(d) * Math.min(Math.abs(d), dt * .42); px += step; moved = Math.abs(step) > .3 ? t : moved; if (Math.abs(d) > 2) dir = Math.sign(d); }
      for (const it of items) { it.y += it.v * dt; it.spin += it.vs * dt; }
      for (const it of items) if (!it.hit && it.y > gy - 62 && it.y < gy - 18 && Math.abs(it.x - px) < 28) {
        it.hit = true;
        burst(it.x, it.y, it.k);
        if (it.k === 'rock') { stunUntil = t + 900; shakeT = t; sound?.pop(); pops.push({ x: px, y: gy - 80, t0: t, txt: '💫' }); }
        else { const n = it.k === 'star' ? 3 : 1; score += n; (it.k === 'star' ? sound?.coin : sound?.eat)?.(); pops.push({ x: it.x, y: it.y - 10, t0: t, txt: '+' + n }); }
      }
      items = items.filter(it => !it.hit && it.y < gy + 20);
      if (left <= 0) { finish(); }
      // placar
      c.fillStyle = 'rgba(255,248,234,.92)'; c.beginPath(); c.roundRect(10, 10, 140, 34, 17); c.fill(); c.beginPath(); c.roundRect(W - 92, 10, 82, 34, 17); c.fill();
      c.fillStyle = '#4a3426'; c.font = '700 16px system-ui,sans-serif'; c.textAlign = 'left'; c.fillText('🍪 ' + score + ' pontos', 22, 33); c.textAlign = 'right'; if (left < 5000) c.fillStyle = Math.floor(t / 250) % 2 ? '#d9452f' : '#4a3426'; c.fillText('⏱ ' + Math.ceil(left / 1000) + 's', W - 22, 33);
    }
    // sombrinha no chão: cresce e escurece quando o petisco chega perto
    for (const it of items) { const k = Math.max(0, Math.min(1, it.y / (gy - 30))); c.fillStyle = `rgba(40,30,20,${.06 + k * .16})`; c.beginPath(); c.ellipse(it.x, gy - 2, 3 + k * 8, 1.5 + k * 2.5, 0, 0, 7); c.fill(); }
    for (const it of items) drawItem(it, t);
    bits = bits.filter(b => (b.t += dt) < b.life); for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += .0004 * dt; c.globalAlpha = 1 - b.t / b.life; c.fillStyle = b.col; c.fillRect(b.x - b.r / 2, b.y - b.r / 2, b.r, b.r); } c.globalAlpha = 1;
    const stunned = t < stunUntil, walking = st === 'play' && t - moved < 120 && !stunned;
    drawPet(c, { ...pet.look, species: kind, fur: pet.fur, acc: pet.acc, age: pet.age, x: px + (stunned ? Math.sin(t / 40) * 2 : 0), y: gy - 44, dir, facing: 'side', pose: stunned ? 'sit' : walking ? 'run' : 'sit', elapsed: t, distance: px * 1.4, mood: 'happy' });
    pops = pops.filter(q => t - q.t0 < 800);
    for (const q of pops) { const u = (t - q.t0) / 800; c.globalAlpha = 1 - u; c.fillStyle = '#fff'; c.strokeStyle = '#4a3426'; c.lineWidth = 3; c.font = '800 18px system-ui,sans-serif'; c.textAlign = 'center'; c.strokeText(q.txt, q.x, q.y - u * 30); c.fillText(q.txt, q.x, q.y - u * 30); c.globalAlpha = 1; }
    c.restore();
  }
  raf = requestAnimationFrame(frame);
  show('🍪 Chuva de petiscos', `Arraste para mover ${pet.name} e pegue os petiscos que caem! ⭐ vale 3 pontos. Cuidado com as pedrinhas: elas deixam ${pet.name} tontinho. A partida dura ${SECONDS} segundos e rende moedas até 3 vezes por dia.`, [btn('Agora não', close), btn('Começar!', begin, true)]);
  return { close, get score() { return score; }, set score(v) { score = v; }, get state() { return st; } };
}
