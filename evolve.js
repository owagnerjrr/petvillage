// Transformação: quando o bichinho passa de filhote para jovem, ou de jovem para adulto, aparece uma cena especial.
// 1) ele fica pulando e brilhinhos vêm em volta; 2) vira uma silhueta de luz que pisca entre o antes e o depois,
// cada vez mais rápido, com raios girando atrás; 3) um clarão; 4) o bichinho novo aparece pulando, com confete e estrelas.
// Tudo desenhado num canvas próprio, por cima do jogo. Um toque em "Pular" ou no botão do fim fecha.

const STAGE_NAME = ['filhote', 'jovem', 'adulto'];
const SC = st => 2.05 + st * .22;   // cada fase aparece um pouco maior: dá para ver que cresceu
const STAGE_LINE = [
  '',
  'Agora está maior, mais rápido e cheio de energia para brincar!',
  'Cresceu de vez: agora é um adulto lindo e companheiro!',
];

export function playEvolution({ name, from, to, drawPet, sound, onDone }) {
  const box = document.createElement('div');
  box.className = 'evolve';
  box.style.cssText = 'position:fixed;inset:0;z-index:80;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 45%,#3b3566 0%,#1c1a33 70%,#120f22 100%);touch-action:none;user-select:none';
  const title = document.createElement('div');
  title.style.cssText = 'margin-top:28px;color:#fff;font:700 20px system-ui,sans-serif;text-align:center;min-height:56px;padding:0 24px;text-shadow:0 2px 8px #0008;transition:opacity .4s';
  title.textContent = 'Hã? ' + name + ' está mudando!';
  const cv = document.createElement('canvas');
  const W = 320, H = 360, R = Math.min(2, window.devicePixelRatio || 1) * 1.5;
  cv.width = W * R; cv.height = H * R;
  cv.style.cssText = 'width:min(92vw,420px,calc((100vh - 220px) * ' + (W / H) + '));height:auto;display:block';
  const sub = document.createElement('div');
  sub.style.cssText = 'color:#e9e4ff;font:500 15px system-ui,sans-serif;text-align:center;min-height:44px;padding:0 28px;opacity:0;transition:opacity .6s';
  const ok = document.createElement('button');
  ok.textContent = 'Que lindo! 💖';
  ok.style.cssText = 'margin-top:10px;padding:12px 26px;border-radius:22px;border:0;background:#f2c14e;color:#4a3300;font:700 16px system-ui,sans-serif;box-shadow:0 3px 0 #c99a2e;opacity:0;pointer-events:none;transition:opacity .5s';
  const skip = document.createElement('button');
  skip.textContent = 'Pular';
  skip.style.cssText = 'position:absolute;top:calc(14px + env(safe-area-inset-top));right:14px;padding:6px 14px;border-radius:16px;border:1px solid #ffffff55;background:#ffffff18;color:#fff;font:600 13px system-ui,sans-serif';
  const flash = document.createElement('div');
  flash.style.cssText = 'position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none';
  box.append(skip, title, cv, sub, ok, flash);
  document.body.append(box);

  const c = cv.getContext('2d');
  const off = document.createElement('canvas'); off.width = W * R; off.height = H * R;
  const oc = off.getContext('2d');
  const T1 = 1400, T2 = 4600, T3 = 5000;            // começa a piscar · clarão · revela
  const t0 = performance.now();
  let raf = 0, done = false, lastFlip = -1, revealed = false;
  const sparks = Array.from({ length: 26 }, (_, i) => ({ a: i / 26 * Math.PI * 2, r: 130 + (i * 37) % 60, s: .6 + (i % 5) * .15 }));
  const confetti = [];

  // Desenha o bichinho (numa fase) em volta do ponto (cx, cy); se glow > 0 vira silhueta branca/dourada.
  function pet(stage, cx, cy, scale, glow, t) {
    oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, off.width, off.height);
    oc.setTransform(R * scale, 0, 0, R * scale, cx * R, cy * R);
    drawPet(oc, stage, t);
    if (glow > 0) {
      oc.setTransform(1, 0, 0, 1, 0, 0);
      oc.globalCompositeOperation = 'source-atop';
      oc.fillStyle = 'rgba(255,248,220,' + glow + ')';
      oc.fillRect(0, 0, off.width, off.height);
      oc.globalCompositeOperation = 'source-over';
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    if (glow > 0) { c.shadowColor = '#fff3b0'; c.shadowBlur = 26 * R * glow; }
    c.drawImage(off, 0, 0); c.restore();
  }

  function star(x, y, s, col) {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * .45 : s; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    c.closePath(); c.fillStyle = col; c.fill();
  }

  function frame(now) {
    if (done) return;
    const e = now - t0;
    c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H);
    const cx = W / 2, cy = 250;

    // raios de luz girando atrás (crescem durante a transformação)
    const rayK = e < T1 ? e / T1 * .35 : e < T2 ? .35 + (e - T1) / (T2 - T1) * .65 : Math.max(.35, 1 - (e - T3) / 2500);
    c.save(); c.translate(cx, cy - 40); c.rotate(e / 2400);
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      const g = c.createLinearGradient(0, 0, 0, -220);
      g.addColorStop(0, 'rgba(255,240,180,' + (.32 * rayK) + ')'); g.addColorStop(1, 'rgba(255,240,180,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(-9, 0); c.lineTo(9, 0); c.lineTo(30, -220); c.lineTo(-30, -220); c.closePath(); c.fill();
    }
    c.restore();
    // brilho redondo atrás
    const halo = c.createRadialGradient(cx, cy - 40, 5, cx, cy - 40, 120 + 40 * rayK);
    halo.addColorStop(0, 'rgba(255,245,200,' + (.55 * rayK) + ')'); halo.addColorStop(1, 'rgba(255,245,200,0)');
    c.fillStyle = halo; c.fillRect(0, 0, W, H);

    // brilhinhos que vêm rodando até o bichinho
    if (e < T2) for (const s of sparks) {
      const k = ((e / 1000 * s.s) + s.a) % 1, rr = s.r * (1 - k), a = s.a + e / 900;
      const x = cx + Math.cos(a) * rr, y = cy - 40 + Math.sin(a) * rr * .8;
      c.fillStyle = 'rgba(255,240,170,' + (1 - k) + ')'; c.fillRect(x - 1.5, y - 1.5, 3, 3);
    }

    if (e < T1) {
      const bob = Math.abs(Math.sin(e / 180)) * 6;
      pet(from, cx, cy - bob, SC(from), e / T1 * .25, e);
    } else if (e < T2) {
      // pisca entre o antes e o depois, cada vez mais rápido
      const k = (e - T1) / (T2 - T1), period = 520 - 460 * k * k;
      const flip = Math.floor((e - T1) / period) % 2;
      if (flip !== lastFlip) { lastFlip = flip; if (sound?.tap) sound.tap(); }
      const grow = 1 + .12 * Math.sin(e / 90) * k;
      pet(flip ? to : from, cx, cy, SC(flip ? to : from) * grow, .55 + .45 * k, e);
    } else {
      if (!revealed) {
        revealed = true;
        sound?.bell?.(); setTimeout(() => sound?.coin?.(), 180); setTimeout(() => sound?.voice?.(), 420);
        for (let i = 0; i < 70; i++) confetti.push({ x: cx, y: cy - 60, vx: (Math.random() - .5) * 7, vy: -Math.random() * 7 - 2, r: Math.random() * 6, col: ['#f2c14e', '#ffffff', '#f28fb0', '#7aa2e0', '#8fd18a'][i % 5], st: i % 4 === 0 });
        title.textContent = (to === 2 ? '🎓 ' : '✨ ') + name + ' virou ' + STAGE_NAME[to] + '!';
        sub.textContent = STAGE_LINE[to]; sub.style.opacity = '1';
        ok.style.opacity = '1'; ok.style.pointerEvents = 'auto'; skip.style.display = 'none';
      }
      const r = e - T2;
      const bounce = r < 900 ? Math.abs(Math.sin(r / 900 * Math.PI * 2.5)) * 22 * (1 - r / 900) : Math.abs(Math.sin(r / 260)) * 3;
      pet(to, cx, cy - bounce, SC(to), Math.max(0, 1 - r / 500), e);
      for (const p of confetti) {
        p.x += p.vx; p.y += p.vy; p.vy += .16; p.vx *= .99;
        if (p.st) star(p.x, p.y, 5, p.col);
        else { c.save(); c.translate(p.x, p.y); c.rotate(p.r + e / 200); c.fillStyle = p.col; c.fillRect(-2.5, -1.5, 5, 3); c.restore(); }
      }
      // estrelinhas piscando em volta
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + e / 1500, on = Math.sin(e / 200 + i * 2) > 0; if (on) star(cx + Math.cos(a) * 95, cy - 50 + Math.sin(a) * 70, 6, '#fff3b0'); }
    }
    // clarão branco na hora da transformação
    if (e > T2 - 250 && e < T3 + 300) {
      const k = e < T2 ? (e - (T2 - 250)) / 250 : 1 - (e - T2) / (T3 + 300 - T2);
      flash.style.opacity = String(Math.max(0, Math.min(1, k)));   // clarão na tela toda
    } else if (flash.style.opacity !== '0') flash.style.opacity = '0';
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function close() { if (done) return; done = true; cancelAnimationFrame(raf); box.remove(); onDone?.(); }
  ok.onclick = close;
  skip.onclick = close;
  return close;
}
