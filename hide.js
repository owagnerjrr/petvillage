// Minijogo "Esconde-esconde": o bichinho se esconde atrás de uma coisa do jardim e você acha pelas pistas
// (rabinho aparecendo, folhas mexendo, barulhinho, olhinhos brilhando). 5 rodadas; achar de primeira vale 3 pontos,
// na segunda 2, na terceira 1. As moedas são decididas pelo servidor.
import { drawPet } from './sprites.js';
import { drawBackdrop, timeState, season } from './scene.js';

const W = 320, ROUNDS = 5, SC = 1.35;   // esconderijos um pouco maiores que o normal
// Esconderijos (posição da base no chão, largura e altura do desenho)
const SPOTS = [
  { id: 'arbusto', x: 78, y: 352, w: 58, h: 40 }, { id: 'caixa', x: 168, y: 342, w: 40, h: 34 }, { id: 'vaso', x: 262, y: 360, w: 34, h: 44 },
  { id: 'pedras', x: 60, y: 446, w: 52, h: 26 }, { id: 'capim', x: 160, y: 452, w: 50, h: 36 }, { id: 'regador', x: 258, y: 448, w: 40, h: 34 },
];

export function openHideSeek({ pet, kind, onStart, onFinish, sound, loadRank }) {
  const box = document.createElement('div'); box.className = 'mgbox';
  const cv = document.createElement('canvas'); cv.className = 'hd'; const c = cv.getContext('2d'); let LH = 568;   // desenho em 2x: nítido nas telas de celular
  const panel = document.createElement('div'); panel.className = 'mgpanel';
  box.append(cv, panel); document.body.append(box);
  const fit = () => { const r = box.getBoundingClientRect(); LH = Math.min(900, Math.max(568, Math.round(W * r.height / Math.max(1, r.width)))); cv.width = W * 2; cv.height = LH * 2; c.setTransform(2, 0, 0, 2, 0, 0); c.imageSmoothingEnabled = false; };   // mesmo formato da tela (sem esticar)
  fit(); addEventListener('resize', fit);
  const env = { ts: timeState(), cls: 'clear', season: season(new Date()), t: 0 };
  let st = 'intro', raf = 0, closed = false, round = 0, tries = 0, score = 0, hide = -1, phaseAt = 0, clue = null, clueAt = 0, decoy = null, shake = { i: -1, at: 0 }, found = null, playId = null, last = 0, msg = '';
  const off = () => LH - 568;
  const close = () => { closed = true; cancelAnimationFrame(raf); removeEventListener('resize', fit); box.remove(); };
  const btn = (txt, fn, main) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = fn; if (main) b.style.cssText = 'background:#5aa55a;color:#fff;font-weight:700;flex:1'; return b; };
  function show(title, text, buttons) {
    panel.replaceChildren(); panel.hidden = false;
    const d = document.createElement('div'), h = document.createElement('h2'), p = document.createElement('p'), row = document.createElement('div'), rk = document.createElement('div');
    h.textContent = title; p.textContent = text; rk.className = 'mgrank'; row.style.cssText = 'display:flex;gap:8px'; row.append(...buttons); d.append(h, p, rk, row); panel.append(d);
    loadRank?.().then(list => { if (!list?.length || closed) return; const t = document.createElement('b'); t.textContent = '🏆 Recordes dos amigos'; rk.append(t);
      list.slice(0, 5).forEach((r, i) => { const l = document.createElement('div'); if (r.me) l.className = 'me'; const a = document.createElement('span'); a.textContent = ['🥇', '🥈', '🥉', '4º', '5º'][i] + ' ' + r.nick + (r.pet ? ' (' + r.pet + ')' : ''); const b = document.createElement('span'); b.textContent = r.best; l.append(a, b); rk.append(l); }); }).catch(() => {});
  }
  function nextRound(t) {
    round++; tries = 0; found = null; clue = null; decoy = null;
    let k; do k = Math.floor(Math.random() * SPOTS.length); while (k === hide); hide = k;
    st = 'hiding'; phaseAt = t; msg = `Rodada ${round} de ${ROUNDS}: ${pet.name} está se escondendo… 🙈`;
  }
  async function begin() {
    panel.hidden = true; st = 'loading'; score = 0; round = 0; hide = -1;
    try { playId = (await onStart())?.playId || null; } catch { playId = null; }
    if (!closed) nextRound(performance.now());
  }
  async function finish() {
    st = 'done'; let m = '';
    try { const r = await onFinish(playId, score); m = r?.reward ? `+${r.reward} 🪙 para ${pet.name}!` : r?.offline ? 'Entre com sua conta para ganhar moedas.' : 'Você já ganhou moedas 3 vezes hoje neste jogo. Amanhã tem mais!'; if (r?.best != null) m += `  ·  Recorde: ${r.best}`; }
    catch (e) { m = e.message || 'Não foi possível salvar a partida.'; }
    if (!closed) show(`${score} ${score === 1 ? 'ponto' : 'pontos'}! 🎉`, m, [btn('Sair', close), btn('Jogar de novo', begin, true)]);
  }
  const toXY = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * LH }; };
  cv.addEventListener('pointerdown', e => {
    if (st !== 'seek') return; const q = toXY(e), t = performance.now(), o = off();
    const i = SPOTS.findIndex(s => Math.abs(q.x - s.x) < s.w * SC / 2 + 6 && q.y > s.y + o - s.h * SC - 14 && q.y < s.y + o + 10);
    if (i < 0) return;
    tries++;
    if (i === hide) { const pts = [3, 2, 1][tries - 1] || 0; score += pts; found = { at: t, pts }; st = 'found'; sound?.coin?.(); msg = pts ? `Achou! +${pts} ${pts === 1 ? 'ponto' : 'pontos'} 🎉` : 'Achou!'; }
    else { shake = { i, at: t }; sound?.pop?.(); if (tries >= 3) { found = { at: t, pts: 0 }; st = 'found'; msg = `${pet.name} estava ali! 😄`; } else msg = 'Não está aí… olhe as pistas! 👀'; }
  });

  // ----- desenho dos esconderijos (por cima do bichinho escondido) -----
  function drawSpot(s, t, o, jig) {
    c.save(); c.translate(s.x + jig, s.y + o); c.scale(SC, SC); c.translate(-s.x, -s.y - o); const x = s.x, y = s.y + o;
    c.globalAlpha = .22; c.fillStyle = '#2e3a2a'; c.beginPath(); c.ellipse(x, y + 2, s.w / 2, 5, 0, 0, 7); c.fill(); c.globalAlpha = 1;
    const O = (a, b, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(a, b, rx, ry, 0, 0, 7); c.fill(); };
    if (s.id === 'arbusto') { O(x, y - 16, 30, 20, '#4f8a57'); O(x - 14, y - 22, 16, 14, '#6aa964'); O(x + 12, y - 26, 17, 15, '#79b96b'); O(x, y - 32, 13, 10, '#8fca78'); for (const [a, b] of [[-16, -18], [6, -30], [16, -14]]) { c.fillStyle = '#f0a0b8'; c.fillRect(x + a, y + b, 4, 4); } }
    if (s.id === 'caixa') { c.fillStyle = '#c99a63'; c.fillRect(x - 20, y - 30, 40, 30); c.fillStyle = '#b5864f'; c.fillRect(x - 20, y - 30, 40, 5); c.fillStyle = '#e0b780'; c.beginPath(); c.moveTo(x - 20, y - 30); c.lineTo(x - 28, y - 40); c.lineTo(x - 6, y - 40); c.lineTo(x, y - 30); c.fill(); c.beginPath(); c.moveTo(x + 20, y - 30); c.lineTo(x + 28, y - 40); c.lineTo(x + 6, y - 40); c.lineTo(x, y - 30); c.fill(); c.strokeStyle = '#7a5a3a'; c.lineWidth = 2; c.strokeRect(x - 20, y - 30, 40, 30); c.fillStyle = '#7a5a3a'; c.fillRect(x - 6, y - 18, 12, 3); }
    if (s.id === 'vaso') { c.fillStyle = '#c8764f'; c.beginPath(); c.moveTo(x - 15, y - 24); c.lineTo(x + 15, y - 24); c.lineTo(x + 11, y); c.lineTo(x - 11, y); c.fill(); c.fillStyle = '#a95c3b'; c.fillRect(x - 17, y - 28, 34, 6); for (const [a, h, col] of [[-10, 26, '#5f9a5a'], [-2, 36, '#6fae62'], [7, 30, '#5f9a5a'], [13, 22, '#7fbf6e']]) { c.fillStyle = col; c.beginPath(); c.ellipse(x + a, y - 28 - h / 2, 5, h / 2, a / 40, 0, 7); c.fill(); } }
    if (s.id === 'pedras') { O(x - 10, y - 10, 18, 12, '#9a9a92'); O(x + 12, y - 7, 14, 9, '#b4b3a9'); O(x + 2, y - 18, 11, 8, '#a9a89e'); c.fillStyle = '#cfcdc3'; c.fillRect(x - 16, y - 18, 7, 2); c.fillRect(x + 8, y - 12, 6, 2); }
    if (s.id === 'capim') { for (let k = 0; k < 13; k++) { const a = x - 24 + k * 4, h = 22 + (k * 7 % 13), sw = Math.sin(t / 500 + k) * 2; c.fillStyle = k % 2 ? '#6ba264' : '#82bb6f'; c.beginPath(); c.moveTo(a - 2, y); c.lineTo(a + 2, y); c.lineTo(a + sw, y - h); c.fill(); } }
    if (s.id === 'regador') { c.fillStyle = '#5b8fc9'; c.fillRect(x - 14, y - 26, 26, 26); c.fillStyle = '#4a77ab'; c.fillRect(x - 14, y - 26, 26, 4); c.strokeStyle = '#4a77ab'; c.lineWidth = 3; c.beginPath(); c.arc(x - 1, y - 28, 9, Math.PI, 0); c.stroke(); c.beginPath(); c.moveTo(x + 12, y - 12); c.lineTo(x + 24, y - 26); c.stroke(); c.fillStyle = '#4a77ab'; c.fillRect(x + 22, y - 30, 6, 4); c.fillStyle = '#8fb6e0'; c.fillRect(x - 10, y - 20, 4, 10); }
    c.restore();
  }
  // Pistas no esconderijo certo (e, de vez em quando, um "vento" num errado para despistar)
  function drawClue(s, k, t, o, fur) {
    c.save(); c.translate(s.x, s.y + o); c.scale(SC, SC); c.translate(-s.x, -s.y - o);
    const x = s.x, y = s.y + o, u = Math.min(1, (t - clueAt) / 300);
    if (k === 'tail') { const side = s.x < 160 ? 1 : -1, wag = Math.sin(t / 120) * 5; c.save(); c.strokeStyle = fur; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + side * s.w * .42, y - 8); c.quadraticCurveTo(x + side * (s.w * .5 + 10 * u), y - 14, x + side * (s.w * .5 + 14 * u), y - 24 + wag); c.stroke(); c.restore(); }
    if (k === 'eyes') { const blink = Math.sin(t / 160) > .85; if (!blink) { c.fillStyle = '#fffbe0'; for (const d of [-5, 5]) { c.beginPath(); c.arc(x + d, y - s.h * .45, 2.4, 0, 7); c.fill(); } c.fillStyle = '#222'; for (const d of [-5, 5]) c.fillRect(x + d - .7, y - s.h * .45 - .7, 1.5, 1.5); } }
    if (k === 'note') { c.save(); c.globalAlpha = Math.max(0, 1 - (t - clueAt) / 1800); c.fillStyle = '#4a3426'; c.font = '700 16px system-ui,sans-serif'; c.textAlign = 'center'; c.fillText('♪', x + 12, y - s.h - 6 - (t - clueAt) / 60); c.restore(); }
    c.restore();
  }

  function frame(t) {
    raf = requestAnimationFrame(frame); if (closed) return;
    last = t; env.t = t; drawBackdrop(c, 'garden', t, env); const o = off();
    if (st === 'hiding' && t - phaseAt > 2200) { st = 'seek'; phaseAt = t; clueAt = t; clue = 'note'; msg = 'Onde será que ' + pet.name + ' se escondeu? Toque no esconderijo! 🔎'; sound?.tweet?.(); }
    if (st === 'seek') {
      const since = t - phaseAt;
      if (t - clueAt > 2600 - Math.min(1400, since / 6)) { clueAt = t; clue = ['tail', 'eyes', 'note', 'rustle'][Math.floor(Math.random() * 4)]; if (clue === 'note') sound?.tweet?.(); if (Math.random() < .35) { let k; do k = Math.floor(Math.random() * SPOTS.length); while (k === hide); decoy = { i: k, at: t }; } }
    }
    if (st === 'found' && t - found.at > 1700) { if (round >= ROUNDS) finish(); else nextRound(t); }
    // pet: correndo para se esconder, escondido ou saindo
    const S = SPOTS[hide];
    const order = SPOTS.map((s, i) => ({ s, i })).sort((a, b) => a.s.y - b.s.y);
    for (const { s, i } of order) {
      if (i === hide && S) {
        if (st === 'hiding') { const u = Math.min(1, (t - phaseAt) / 1600), px = 160 + (S.x - 160) * u, py = 400 + o + (S.y + o - 4 - 400 - o) * u; if (u < 1) drawPet(c, { ...pet.look, species: kind, fur: pet.fur, acc: pet.acc, age: pet.age, x: px, y: py - 44, dir: S.x >= 160 ? 1 : -1, facing: 'side', pose: 'run', elapsed: t, distance: t * .3, mood: 'happy' }); }
        if (st === 'found') { const u = Math.min(1, (t - found.at) / 400); drawPet(c, { ...pet.look, species: kind, fur: pet.fur, acc: pet.acc, age: pet.age, x: S.x + (S.x < 160 ? 1 : -1) * S.w * SC * .6 * u, y: S.y + o - 48 - Math.sin(u * Math.PI) * 14, dir: S.x < 160 ? 1 : -1, facing: 'front', pose: 'sit', elapsed: t, mood: 'happy' }); }
        if (st === 'seek' && clue === 'tail') drawClue(s, 'tail', t, o, pet.fur);
      }
      const rust = (st === 'seek' && i === hide && clue === 'rustle' && t - clueAt < 900) || (decoy && decoy.i === i && t - decoy.at < 700 && st === 'seek');
      const jig = (shake.i === i && t - shake.at < 400 ? Math.sin((t - shake.at) / 25) * 3 : 0) + (rust ? Math.sin(t / 40) * 1.6 : 0);
      drawSpot(s, t, o, jig);
      if (st === 'seek' && i === hide && (clue === 'eyes' || clue === 'note')) drawClue(s, clue, t, o);
    }
    // faixa de mensagem e placar
    if (st !== 'intro' && st !== 'done') {
      c.fillStyle = 'rgba(255,248,234,.94)'; c.beginPath(); c.roundRect(10, 10, W - 20, 52, 16); c.fill();
      c.fillStyle = '#4a3426'; c.font = '700 13px system-ui,sans-serif'; c.textAlign = 'left';
      const words = msg.split(' '), lines = ['']; for (const w of words) { const tryL = (lines.at(-1) + ' ' + w).trim(); if (c.measureText(tryL).width > W - 92 && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = tryL; }
      lines.slice(0, 2).forEach((l, i) => c.fillText(l, 20, 31 + i * 18));
      c.textAlign = 'right'; c.font = '800 13px system-ui,sans-serif'; c.fillText('⭐ ' + score, W - 20, 31); c.font = '600 11px system-ui,sans-serif'; c.fillText(`${Math.max(1, round)}/${ROUNDS}`, W - 20, 49);
    }
  }
  raf = requestAnimationFrame(frame);
  show('🙈 Esconde-esconde', `${pet.name} vai se esconder no jardim! Procure as pistas: o rabinho aparecendo, as folhas mexendo, um barulhinho ou os olhinhos brilhando. Achar de primeira vale 3 pontos. São ${ROUNDS} rodadas, e dá moedas até 3 vezes por dia.`, [btn('Agora não', close), btn('Começar!', begin, true)]);
  return { close, get state() { return st; }, get hide() { return hide; }, spots: SPOTS };
}
