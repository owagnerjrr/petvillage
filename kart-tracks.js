// Pistas da corrida de kart (traçados originais da Pet Village) e regras compartilhadas
// entre o jogo e o servidor. O servidor usa este mesmo arquivo para conferir os tempos.

export const WORLD = 4096;            // tamanho do mundo (unidades); os traçados abaixo são desenhados em 0..1024 e ampliados
const SCALE = WORLD / 1024;
export const HW = 100;                 // meia largura da pista (pista larga, boa para ultrapassar)
export const VMAX = 340;              // velocidade máxima na pista (unidades/s)
export const VBOOST = 470;            // velocidade com turbo
export const VOFF = 170;              // velocidade máxima fora da pista
export const LAPS = 2;   // pistas longas: 2 voltas (cerca de 1 min e meio por corrida)
export const SAMPLE_MS = 100;         // o fantasma guarda a posição a cada 100 ms
export const START_BACK = 60;         // o grid de largada fica um pouco antes da linha

// Traçados feitos de retas e curvas (raio em unidades do mundo). Curvas longas de raio 260–300 e grampos de 180°:
// dá tempo de derrapar até a faísca roxa. Todos começam subindo (para o norte) e fecham a volta exatamente.
export const TRACKS = {
  jardim: { name: 'Circuito do Jardim', icon: '🌳', theme: 'grass', start: [500, 3300], cmds: [['S', 1500], ['R', 300, 90], ['S', 200], ['L', 260, 90], ['S', 400], ['R', 260, 180], ['S', 400], ['L', 260, 90], ['S', 300], ['L', 280, 90], ['S', 500], ['R', 300, 180], ['S', 500], ['R', 300, 45], ['L', 300, 90], ['R', 300, 45], ['S', 291], ['R', 300, 90], ['L', 260, 180], ['R', 260, 180], ['S', 2119], ['R', 300, 90], ['S', 100]] },
  praia: { name: 'Volta da Praia', icon: '🏖️', theme: 'sand', start: [500, 3300], cmds: [['S', 1300], ['R', 300, 90], ['S', 400], ['L', 300, 90], ['S', 300], ['R', 280, 90], ['S', 900], ['R', 300, 180], ['S', 300], ['L', 300, 180], ['S', 400], ['R', 300, 90], ['S', 1079], ['R', 300, 90], ['S', 600], ['R', 260, 45], ['L', 260, 90], ['R', 260, 45], ['S', 645], ['R', 300, 90], ['S', 100]] },
  horta: { name: 'Horta Maluca', icon: '🥕', theme: 'farm', start: [500, 3300], cmds: [['S', 2400], ['R', 300, 90], ['S', 420], ['R', 260, 180], ['S', 100], ['L', 260, 180], ['S', 1180], ['L', 300, 90], ['S', 300], ['R', 300, 90], ['R', 300, 90], ['S', 1300], ['R', 300, 90], ['L', 260, 180], ['R', 260, 180], ['S', 2100], ['R', 300, 90], ['S', 80]] },
  neve: { name: 'Pista Nevada', icon: '⛄', theme: 'snow', start: [500, 3300], cmds: [['S', 700], ['R', 260, 60], ['L', 260, 120], ['R', 260, 60], ['S', 500], ['R', 300, 90], ['S', 750], ['R', 280, 180], ['S', 300], ['L', 280, 180], ['S', 650], ['L', 280, 90], ['S', 200], ['R', 300, 180], ['S', 600], ['R', 260, 120], ['L', 260, 120], ['S', 810], ['R', 300, 90], ['S', 900], ['R', 300, 90], ['S', 100]] },
};
export const TRACK_IDS = Object.keys(TRACKS);

function turtle({ start, cmds }) {
  let [x, y] = start, a = -Math.PI / 2; const out = [{ x, y }];
  for (const c of cmds) {
    if (c[0] === 'S') { const n = Math.ceil(c[1] / 4); for (let i = 0; i < n; i++) { x += Math.cos(a) * c[1] / n; y += Math.sin(a) * c[1] / n; out.push({ x, y }); } }
    else { const R = c[1], ang = c[2] * Math.PI / 180 * (c[0] === 'R' ? 1 : -1), n = Math.ceil(Math.abs(ang) * R / 4), step = Math.abs(ang) * R / n; for (let i = 0; i < n; i++) { a += ang / n; x += Math.cos(a) * step; y += Math.sin(a) * step; out.push({ x, y }); } }
  }
  out.pop(); return out;   // o último ponto coincide com o primeiro
}
function resample(pts, step) {
  const out = [], n = pts.length; let carry = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y);
    let t = carry; while (t < L) { out.push({ x: a.x + (b.x - a.x) * t / L, y: a.y + (b.y - a.y) * t / L }); t += step; }
    carry = t - L;
  }
  return out;
}
function smooth(pts, k, passes) {
  const n = pts.length;
  for (let p = 0; p < passes; p++) {
    const out = [];
    for (let i = 0; i < n; i++) { let x = 0, y = 0; for (let j = -k; j <= k; j++) { const q = pts[(i + j + n) % n]; x += q.x; y += q.y; } out.push({ x: x / (2 * k + 1), y: y / (2 * k + 1) }); }
    pts = out;
  }
  return pts;
}
// Linha central suavizada (Catmull-Rom fechada), amostrada a cada ~4 unidades.
const cache = {};
export function buildTrack(id) {
  if (cache[id]) return cache[id];
  let raw = turtle(TRACKS[id]);
  // Reamostra a cada 4 unidades e suaviza (média móvel) para as curvas ficarem redondas, sem "quinas".
  raw = smooth(resample(raw, 4), 8, 2);   // só arredonda as emendas entre reta e curva
  let d = 0;
  for (let i = 0; i < raw.length; i++) { if (i) d += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y); raw[i].d = d; }
  const len = d + Math.hypot(raw[0].x - raw[raw.length - 1].x, raw[0].y - raw[raw.length - 1].y);
  for (let i = 0; i < raw.length; i++) { const a = raw[(i - 1 + raw.length) % raw.length], b = raw[(i + 1) % raw.length]; raw[i].a = Math.atan2(b.y - a.y, b.x - a.x); }
  return (cache[id] = { id, pts: raw, len, m: raw.length });
}

// Ponto da linha central mais próximo. Com "hint", procura só perto da última posição conhecida.
export function nearest(tr, x, y, hint = -1, win = 60) {
  const { pts, m } = tr; let best = 0, bd = Infinity;
  if (hint < 0) { for (let i = 0; i < m; i++) { const d = (pts[i].x - x) ** 2 + (pts[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } } }
  else for (let k = -win; k <= win; k++) { const i = (hint + k + m) % m, d = (pts[i].x - x) ** 2 + (pts[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } }
  return { i: best, dist: Math.sqrt(bd) };
}

// Progresso contínuo (desenrolado): soma o avanço ao longo da linha central, quadro a quadro.
// Começa negativo (o grid fica antes da linha de chegada); a corrida termina em LAPS * len.
export function progressTracker(tr, x, y) {
  let { i } = nearest(tr, x, y), along = tr.pts[i].d; if (along > tr.len / 2) along -= tr.len;
  return {
    i, prog: along,
    x, y,
    step(nx, ny) {
      // Janela pequena, do tamanho do movimento: o acompanhamento nunca "pula" para o outro lado de uma curva fechada.
      const mv = this.x == null ? 0 : Math.hypot(nx - this.x, ny - this.y), win = Math.min(60, Math.ceil(mv * tr.m / tr.len) + 4);
      this.x = nx; this.y = ny;
      const r = nearest(tr, nx, ny, this.i, win); let delta = tr.pts[r.i].d - tr.pts[this.i].d;
      if (delta > tr.len / 2) delta -= tr.len; else if (delta < -tr.len / 2) delta += tr.len;
      this.i = r.i; this.prog += delta; this.dist = r.dist; return delta;
    },
  };
}

// Posição do grid de largada: "slot" 0 é o do jogador; os outros ficam ao lado e atrás.
export function gridSpot(tr, slot) {
  const row = Math.floor(slot / 2), side = slot % 2 ? 1 : -1, back = START_BACK + row * 36;
  let k = tr.m - 1; while (k > 0 && tr.len - tr.pts[k].d < back) k--;
  const p = tr.pts[k], ox = -Math.sin(p.a) * side * 30, oy = Math.cos(p.a) * side * 30;
  return { x: p.x + ox, y: p.y + oy, a: p.a };
}

// Semana do Grande Prêmio (horário de Brasília, começa na segunda-feira) e pista da semana.
export function weekId(now = Date.now()) {
  const d = new Date(now - 3 * 3600e3), day = (d.getUTCDay() + 6) % 7, mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
  return new Date(mon).toISOString().slice(0, 10);   // data da segunda-feira
}
export function prevWeek(week) { return new Date(Date.parse(week + 'T00:00:00Z') - 7 * 86400e3).toISOString().slice(0, 10); }
export function weekTrack(week) { const n = Math.round(Date.parse(week + 'T00:00:00Z') / (7 * 86400e3)); return TRACK_IDS[((n % TRACK_IDS.length) + TRACK_IDS.length) % TRACK_IDS.length]; }

// Conferência do percurso gravado: tempo coerente com o número de amostras, nenhum "teletransporte",
// sem cortar caminho e as voltas completas.
export function checkGhost(trackId, ghost, timeMs) {
  const tr = TRACKS[trackId] && buildTrack(trackId);
  if (!tr) return 'Pista desconhecida';
  if (!Array.isArray(ghost) || ghost.length < 20 || ghost.length > 4000) return 'Percurso inválido';
  if (!Number.isFinite(timeMs) || timeMs < 10000 || timeMs > 600000) return 'Tempo inválido';
  if (Math.abs(ghost.length - 1 - timeMs / SAMPLE_MS) > 12) return 'Tempo não confere com o percurso';
  for (const s of ghost) if (!Array.isArray(s) || s.length !== 3 || !s.every(Number.isFinite)) return 'Percurso inválido';
  const maxStep = VBOOST * SAMPLE_MS / 1000 * 1.25;
  const pt = progressTracker(tr, ghost[0][0], ghost[0][1]), fastStep = VMAX * SAMPLE_MS / 1000 * 1.05; let fast = 0;
  if (pt.prog > 0 || pt.prog < -(START_BACK + 140)) return 'Largada fora do grid';
  for (let k = 1; k < ghost.length; k++) {
    const [x, y] = ghost[k], [px, py] = ghost[k - 1];
    const mv = Math.hypot(x - px, y - py);
    if (mv > maxStep) return 'Velocidade impossível';
    if (mv > fastStep && ++fast > ghost.length * .45) return 'Turbo demais';     // turbos das setas e das derrapagens (no máximo ~9,5 s por volta)
    const delta = pt.step(x, y);
    if (delta > maxStep * 1.3) return 'Cortou caminho';
    if (pt.dist > HW * 3) return 'Saiu demais da pista';
  }
  if (pt.prog < LAPS * tr.len - 30) return 'Voltas incompletas';
  if (timeMs < (LAPS * tr.len) / (VMAX * 1.28) * 1000) return 'Tempo impossível';
  return null;
}
