// Minijogo "Chuva de petiscos": arraste o bichinho para pegar os petiscos que caem do céu.
// 30 segundos; petisco = 1 ponto, estrela = 3 pontos, pedrinha deixa o bichinho tonto por um instante.
// Quem decide as moedas é o servidor (início e fim da partida conferidos lá).
import { drawPet } from './sprites.js';
import { drawBackdrop, timeState, season } from './scene.js';

export const SECONDS = 30;
const W = 320, GROUND = 500;

export function openMinigame({ pet, kind, onStart, onFinish, sound, loadRank }) {
  const box = document.createElement('div'); box.className = 'mgbox';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = 568; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
  const panel = document.createElement('div'); panel.className = 'mgpanel';
  box.append(cv, panel); document.body.append(box);
  const fit = () => { const r = box.getBoundingClientRect(); cv.height = Math.min(900, Math.max(568, Math.round(W * r.height / r.width))); c.imageSmoothingEnabled = false; };
  fit(); addEventListener('resize', fit);
  let st = 'intro', raf = 0, t0 = 0, last = 0, score = 0, items = [], spawnAt = 0, px = W / 2, tx = W / 2, dir = 1, stunUntil = 0, pops = [], playId = null, closed = false, moved = 0;
  const groundY = () => cv.height - 568 + GROUND;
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

  function drawItem(it) {
    const { x, y } = it; c.save(); c.translate(x, y); c.rotate(it.spin);
    if (it.k === 'star') { c.fillStyle = '#f6c945'; c.strokeStyle = '#a3741d'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 5 : 11; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke(); }
    else if (it.k === 'rock') { c.fillStyle = '#8d8a86'; c.strokeStyle = '#5b5753'; c.lineWidth = 2; c.beginPath(); c.moveTo(-10, 4); c.lineTo(-7, -7); c.lineTo(4, -9); c.lineTo(10, -1); c.lineTo(7, 7); c.lineTo(-5, 8); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#b5b1ac'; c.fillRect(-4, -5, 4, 3); }
    else { // petisco: biscoitinho com gotas
      c.fillStyle = '#d9954f'; c.strokeStyle = '#8a5a2e'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#6b3f22'; for (const [a, b] of [[-3, -3], [3, -1], [-1, 4]]) c.fillRect(a - 1.5, b - 1.5, 3, 3);
    }
    c.restore();
  }
  function frame(t) {
    raf = requestAnimationFrame(frame); if (closed) return;
    const dt = Math.max(0, Math.min(50, t - (last || t))); last = Math.max(last, t); env.t = t;
    drawBackdrop(c, 'garden', t, env);
    const gy = groundY();
    if (st === 'play') {
      const el = t - t0, left = Math.max(0, SECONDS * 1000 - el), speed = .13 + el / 1000 * .0035, every = Math.max(330, 620 - el / 1000 * 9);
      if (t >= spawnAt) { spawnAt = t + every * (.7 + Math.random() * .6); const r = Math.random(); items.push({ x: 18 + Math.random() * (W - 36), y: -14, k: r < .1 ? 'star' : r < .32 ? 'rock' : 'treat', v: speed * (.85 + Math.random() * .3), spin: 0, vs: (Math.random() - .5) * .006 }); }
      if (t > stunUntil) { const d = tx - px, step = Math.sign(d) * Math.min(Math.abs(d), dt * .42); px += step; moved = Math.abs(step) > .3 ? t : moved; if (Math.abs(d) > 2) dir = Math.sign(d); }
      for (const it of items) { it.y += it.v * dt; it.spin += it.vs * dt; }
      for (const it of items) if (!it.hit && it.y > gy - 62 && it.y < gy - 18 && Math.abs(it.x - px) < 28) {
        it.hit = true;
        if (it.k === 'rock') { stunUntil = t + 900; sound?.pop(); pops.push({ x: px, y: gy - 80, t0: t, txt: '💫' }); }
        else { const n = it.k === 'star' ? 3 : 1; score += n; (it.k === 'star' ? sound?.coin : sound?.eat)?.(); pops.push({ x: it.x, y: it.y - 10, t0: t, txt: '+' + n }); }
      }
      items = items.filter(it => !it.hit && it.y < gy + 20);
      if (left <= 0) { finish(); }
      // placar
      c.fillStyle = 'rgba(255,248,234,.92)'; c.beginPath(); c.roundRect(10, 10, 140, 34, 17); c.fill(); c.beginPath(); c.roundRect(W - 92, 10, 82, 34, 17); c.fill();
      c.fillStyle = '#4a3426'; c.font = '700 16px system-ui,sans-serif'; c.textAlign = 'left'; c.fillText('🍪 ' + score + ' pontos', 22, 33); c.textAlign = 'right'; c.fillText('⏱ ' + Math.ceil(left / 1000) + 's', W - 22, 33);
    }
    for (const it of items) drawItem(it);
    const stunned = t < stunUntil, walking = st === 'play' && t - moved < 120 && !stunned;
    drawPet(c, { ...pet.look, species: kind, fur: pet.fur, acc: pet.acc, age: pet.age, x: px + (stunned ? Math.sin(t / 40) * 2 : 0), y: gy - 44, dir, facing: 'side', pose: stunned ? 'sit' : walking ? 'run' : 'sit', elapsed: t, distance: px * 1.4, mood: 'happy' });
    pops = pops.filter(q => t - q.t0 < 800);
    for (const q of pops) { const u = (t - q.t0) / 800; c.globalAlpha = 1 - u; c.fillStyle = '#fff'; c.strokeStyle = '#4a3426'; c.lineWidth = 3; c.font = '800 18px system-ui,sans-serif'; c.textAlign = 'center'; c.strokeText(q.txt, q.x, q.y - u * 30); c.fillText(q.txt, q.x, q.y - u * 30); c.globalAlpha = 1; }
  }
  raf = requestAnimationFrame(frame);
  show('🍪 Chuva de petiscos', `Arraste para mover ${pet.name} e pegue os petiscos que caem! ⭐ vale 3 pontos. Cuidado com as pedrinhas: elas deixam ${pet.name} tontinho. A partida dura ${SECONDS} segundos e rende moedas até 3 vezes por dia.`, [btn('Agora não', close), btn('Começar!', begin, true)]);
  return { close, get score() { return score; }, set score(v) { score = v; }, get state() { return st; } };
}
