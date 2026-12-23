// Pistas da corrida de kart (traçados originais da Pet Village) e regras compartilhadas
// entre o jogo e o servidor. O servidor usa este mesmo arquivo para conferir os tempos.

export const WORLD = 1536;            // tamanho do mundo (unidades); os traçados abaixo são desenhados em 0..1024 e ampliados
const SCALE = WORLD / 1024;
export const HW = 58;                 // meia largura da pista (pista larga, boa para ultrapassar)
export const VMAX = 300;              // velocidade máxima na pista (unidades/s)
export const VBOOST = 420;            // velocidade com turbo
export const VOFF = 150;              // velocidade máxima fora da pista
export const LAPS = 3;
export const SAMPLE_MS = 100;         // o fantasma guarda a posição a cada 100 ms
export const START_BACK = 60;         // o grid de largada fica um pouco antes da linha

export const TRACKS = {
  jardim: { name: 'Circuito do Jardim', icon: '🌳', theme: 'grass', pts: [[150, 780], [140, 500], [180, 250], [300, 140], [430, 150], [480, 290], [490, 450], [540, 575], [660, 575], [710, 450], [720, 290], [780, 160], [890, 180], [930, 360], [900, 600], [850, 810], [680, 900], [450, 890], [260, 880]] },
  praia: { name: 'Volta da Praia', icon: '🏖️', theme: 'sand', pts: [[160, 700], [150, 400], [260, 200], [500, 140], [760, 160], [900, 290], [870, 430], [700, 450], [560, 490], [530, 580], [600, 660], [760, 670], [870, 720], [880, 850], [600, 910], [360, 900], [220, 840]] },
  horta: { name: 'Horta Maluca', icon: '🥕', theme: 'farm', pts: [[150, 850], [140, 600], [260, 480], [160, 340], [200, 170], [400, 130], [510, 230], [620, 250], [700, 160], [860, 170], [910, 380], [770, 520], [880, 690], [820, 880], [620, 910], [510, 800], [390, 800], [280, 900]] },
  neve: { name: 'Pista Nevada', icon: '⛄', theme: 'snow', pts: [[200, 860], [140, 620], [160, 380], [260, 180], [470, 140], [570, 300], [500, 460], [600, 600], [760, 520], [750, 360], [790, 220], [880, 170], [960, 280], [950, 540], [880, 760], [700, 900], [520, 920], [350, 900]] },
};
export const TRACK_IDS = Object.keys(TRACKS);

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
  const P = TRACKS[id].pts.map(([x, y]) => [x * SCALE, y * SCALE]), n = P.length; let raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), steps = Math.max(4, Math.ceil(seg / 4));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      raw.push({ x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  // Reamostra a cada 4 unidades e suaviza (média móvel) para as curvas ficarem redondas, sem "quinas".
  raw = smooth(resample(raw, 4), 24, 3);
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
  const p = tr.pts[k], ox = -Math.sin(p.a) * side * 22, oy = Math.cos(p.a) * side * 22;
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
  if (!Array.isArray(ghost) || ghost.length < 20 || ghost.length > 3000) return 'Percurso inválido';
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
    if (mv > fastStep && ++fast > LAPS * 95) return 'Turbo demais';     // turbos das setas e das derrapagens (no máximo ~9,5 s por volta)
    const delta = pt.step(x, y);
    if (delta > maxStep * 1.3) return 'Cortou caminho';
    if (pt.dist > HW * 3) return 'Saiu demais da pista';
  }
  if (pt.prog < LAPS * tr.len - 30) return 'Voltas incompletas';
  if (timeMs < (LAPS * tr.len) / (VMAX * 1.2) * 1000) return 'Tempo impossível';
  return null;
}
