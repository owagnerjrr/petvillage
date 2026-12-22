// Pet Village — navegação, colisões e física da bolinha.
// Todas as coordenadas estão no espaço do canvas (320×568) e se referem ao
// ponto dos pés do animal (o centro da sombra), não ao topo do sprite.

export const W = 320, H = 568;
const CELL = 6, GW = Math.ceil(W / CELL), GH = Math.ceil(H / CELL);

// Escala de profundidade: objetos mais ao fundo (y menor) ficam menores.
export function depthAt(scene, fy) {
  if (scene === 'house') return 0.9 + (fy - 300) / 150 * 0.12;
  return 0.68 + (fy - 289) / 145 * 0.38;
}

// Área caminhável e obstáculos de cada cenário (elipses no chão).
// `bed` é especial: bloqueia a passagem, mas o animal pode subir nela para dormir.
export const SCENES = {
  garden: {
    bounds: { x0: 46, x1: 246, y0: 292, y1: 446 },
    obstacles: [
      { id: 'tree', x: 52, y: 301, rx: 11, ry: 5 },
      { id: 'bush', x: 222, y: 330, rx: 20, ry: 7 },
      { id: 'rocks', x: 102, y: 426, rx: 14, ry: 6 },
    ],
    shelter: { x: 74, y: 318 },     // sob a copa da árvore, para a chuva
    napSpots: [{ x: 84, y: 318 }, { x: 160, y: 360 }, { x: 190, y: 404 }],
  },
  house: {
    bounds: { x0: 26, x1: 294, y0: 300, y1: 450 },
    obstacles: [
      { id: 'bed', x: 58, y: 334, rx: 42, ry: 15 },
      { id: 'bowls', x: 197, y: 334, rx: 30, ry: 5 },
      { id: 'plant', x: 34, y: 438, rx: 12, ry: 5 },
      { id: 'drawer', x: 275, y: 290, rx: 30, ry: 6 },
    ],
    bed: { x: 58, y: 334, approach: { x: 112, y: 352 } },
    wheel: { x: 40, y: 438, r: 33, stand: { x: 86, y: 440 } },     // rodinha do hamster (no lugar do vaso)
    food: { x: 180, y: 334, stand: { x: 180, y: 355 } },
    water: { x: 215, y: 334, stand: { x: 215, y: 355 } },
    napSpots: [],
  },
};

// Época de Natal (1/12 a 6/1): árvore de Natal dentro de casa, com colisão.
export const isXmas = (d = new Date()) => (d.getMonth() === 11) || (d.getMonth() === 0 && d.getDate() <= 6);
if (isXmas()) SCENES.house.obstacles.push({ id: 'xtree', x: 232, y: 312, rx: 15, ry: 5 });

// Obstáculos que vêm de itens comprados (ex.: a caixa de papelão): entram e saem do mapa na hora.
export function setObstacle(sceneName, id, o) {
  const list = SCENES[sceneName].obstacles, i = list.findIndex(k => k.id === id);
  if (o ? (i >= 0 && list[i].x === o.x && list[i].y === o.y) : i < 0) return;
  if (i >= 0) list.splice(i, 1);
  if (o) list.push({ id, ...o });
  delete grids[sceneName];
}
// ---------- Casa decorada pelo jogador: caminha, potes, caixa e tapete podem mudar de lugar ----------
export const HOUSE_DEFAULT = { bed: { x: 58, y: 334 }, bowls: { x: 197, y: 334 }, box: { x: 220, y: 428 }, rug: { x: 150, y: 400 },
  carpet: { x: 150, y: 400 }, plant: { x: 34, y: 438 }, drawer: { x: 275, y: 294 }, tree: { x: 232, y: 312 } };
// Limites de cada móvel (o centro da base): o chão inteiro da casa, da parede até a frente.
export const HOUSE_LIMITS = { bed: [46, 274, 298, 448], bowls: [36, 284, 294, 448], box: [24, 296, 312, 456], rug: [66, 254, 300, 452],
  carpet: [100, 220, 320, 446], plant: [18, 302, 296, 456], drawer: [32, 288, 290, 456], tree: [20, 300, 296, 456] };
// Tamanho aproximado de cada coisa no chão (meia largura, meia altura) para não deixar um em cima do outro.
const HALF = { bed: [44, 16], bowls: [32, 8], box: [18, 10], plant: [14, 7], drawer: [30, 7], tree: [16, 7] };
export function cleanLayout(L) {
  const out = {};
  for (const k of Object.keys(HOUSE_DEFAULT)) {
    const v = L?.[k], [x0, x1, y0, y1] = HOUSE_LIMITS[k];
    out[k] = v && Number.isFinite(+v.x) && Number.isFinite(+v.y) ? { x: Math.round(Math.max(x0, Math.min(x1, +v.x))), y: Math.round(Math.max(y0, Math.min(y1, +v.y))) } : { ...HOUSE_DEFAULT[k] };
  }
  return out;
}
// Lista de móveis que se sobrepõem (vazia = arrumação válida). Tapetes ficam no chão e podem ficar por baixo de tudo.
export function layoutClashes(L, opt = {}) {
  const keys = Object.keys(HALF).filter(k => (k !== 'tree' || isXmas()) && (k !== 'box' || opt.box !== false));
  const boxes = keys.map(k => [k, L[k].x, L[k].y, ...HALF[k]]), bad = new Set();
  const hit = (a, b) => Math.abs(a[1] - b[1]) < a[3] + b[3] && Math.abs(a[2] - b[2]) < a[4] + b[4];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (hit(boxes[i], boxes[j])) { bad.add(boxes[i][0]); bad.add(boxes[j][0]); }
  return [...bad];
}
export function setHouseLayout(L0) {
  const L = cleanLayout(L0), H = SCENES.house, B = L.bed, W = L.bowls, P = L.plant, D = L.drawer, T = L.tree, bx = H.bounds;
  const ob = (id, o) => { const i = H.obstacles.findIndex(k => k.id === id); if (i >= 0) Object.assign(H.obstacles[i], o); else if (id !== 'xtree') H.obstacles.push({ id, ...o }); };
  ob('bed', { x: B.x, y: B.y }); ob('bowls', { x: W.x, y: W.y }); ob('plant', { x: P.x, y: P.y }); ob('drawer', { x: D.x, y: D.y - 4, rx: 30, ry: 6 }); ob('xtree', { x: T.x, y: T.y });
  const cx = x => Math.max(bx.x0 + 2, Math.min(bx.x1 - 2, x)), side = B.x < 160 ? 1 : -1;
  H.bed.x = B.x; H.bed.y = B.y; H.bed.approach = { x: cx(B.x + side * 54), y: Math.min(bx.y1 - 2, B.y + 18) };
  H.wheel.x = P.x + 6; H.wheel.y = P.y; H.wheel.stand = { x: cx(P.x + (P.x < 160 ? 52 : -40)), y: Math.min(bx.y1 - 2, P.y + 2) };
  H.food.x = W.x - 17; H.food.y = W.y; H.food.stand = { x: W.x - 17, y: Math.min(H.bounds.y1 - 2, W.y + 21) };
  H.water.x = W.x + 18; H.water.y = W.y; H.water.stand = { x: W.x + 18, y: Math.min(H.bounds.y1 - 2, W.y + 21) };
  delete grids.house;
  return L;
}

// ---------- Jardim decorado: arbusto, pedras e os enfeites da loja podem mudar de lugar ----------
export const GARDEN_DEFAULT = { bush: { x: 222, y: 330 }, rocks: { x: 102, y: 426 }, feeder: { x: 24, y: 374 }, pond: { x: 292, y: 392 }, lantern: { x: 302, y: 439 }, flowers: { x: 250, y: 452 } };
export const GARDEN_LIMITS = { bush: [28, 292, 300, 450], rocks: [20, 300, 304, 456], feeder: [12, 308, 312, 456], pond: [30, 294, 306, 450], lantern: [12, 308, 320, 458], flowers: [32, 288, 304, 458] };
const GHALF = { bush: [24, 8], rocks: [18, 7], feeder: [8, 4], pond: [28, 10], lantern: [8, 4], flowers: [30, 7] };
const GOB = { bush: [20, 7], rocks: [14, 6], feeder: [5, 3], pond: [27, 10], lantern: [5, 3], flowers: [28, 6] };   // tamanho do obstáculo para andar
const TREE_BASE = [52, 301, 14, 6];
export function cleanGarden(L) {
  const out = {};
  for (const k of Object.keys(GARDEN_DEFAULT)) { const v = L?.[k], [x0, x1, y0, y1] = GARDEN_LIMITS[k];
    out[k] = v && Number.isFinite(+v.x) && Number.isFinite(+v.y) ? { x: Math.round(Math.max(x0, Math.min(x1, +v.x))), y: Math.round(Math.max(y0, Math.min(y1, +v.y))) } : { ...GARDEN_DEFAULT[k] }; }
  return out;
}
export function gardenClashes(L, owned = new Set()) {
  const keys = Object.keys(GHALF).filter(k => k === 'bush' || k === 'rocks' || owned.has(k)), bad = new Set();
  const boxes = keys.map(k => [k, L[k].x, L[k].y, ...GHALF[k]]), hit = (a, b) => Math.abs(a[1] - b[1]) < a[3] + b[3] && Math.abs(a[2] - b[2]) < a[4] + b[4];
  for (let i = 0; i < boxes.length; i++) { for (let j = i + 1; j < boxes.length; j++) if (hit(boxes[i], boxes[j])) { bad.add(boxes[i][0]); bad.add(boxes[j][0]); } if (hit(boxes[i], [null, ...TREE_BASE])) bad.add(boxes[i][0]); }
  return [...bad];
}
export function setGardenLayout(L0, owned = new Set()) {
  const L = cleanGarden(L0), G = SCENES.garden;
  G.obstacles = G.obstacles.filter(o => !(o.id in GOB));
  for (const k of Object.keys(GOB)) if (k === 'bush' || k === 'rocks' || owned.has(k)) G.obstacles.push({ id: k, x: L[k].x, y: L[k].y, rx: GOB[k][0], ry: GOB[k][1] });
  delete grids.garden;
  return L;
}

// Raio do corpo do animal no chão (elíptico porque o eixo y é "profundidade").
const BODY_RX = 22, BODY_RY = 7;
const grids = {};

function inside(o, x, y, rx, ry) {
  const dx = (x - o.x) / (o.rx + rx), dy = (y - o.y) / (o.ry + ry);
  return dx * dx + dy * dy < 1;
}

export function blockedAt(sceneName, x, y, opt = {}) {
  const s = SCENES[sceneName], b = s.bounds, rx = opt.rx ?? BODY_RX, ry = opt.ry ?? BODY_RY;
  if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) return true;
  for (const o of s.obstacles) if (o.id !== opt.ignore && inside(o, x, y, rx, ry)) return true;
  return false;
}

function grid(sceneName) {
  if (grids[sceneName]) return grids[sceneName];
  const g = new Uint8Array(GW * GH);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++)
    g[j * GW + i] = blockedAt(sceneName, i * CELL + CELL / 2, j * CELL + CELL / 2, { rx: BODY_RX + 4, ry: BODY_RY + 2 }) ? 1 : 0;
  return (grids[sceneName] = g);
}

const cellOf = (x, y) => [Math.max(0, Math.min(GW - 1, Math.floor(x / CELL))), Math.max(0, Math.min(GH - 1, Math.floor(y / CELL)))];
function freeCell(g, p) {
  const [ci, cj] = cellOf(p.x, p.y);
  if (free(g, ci, cj)) return [ci, cj];
  for (let r = 1; r < 20; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++)
    if (free(g, i, j)) return [i, j];
  return [ci, cj];
}
const free = (g, i, j) => i >= 0 && j >= 0 && i < GW && j < GH && !g[j * GW + i];

// Ponto livre mais próximo (busca em espiral na grade).
// Um ponto só conta como livre se a célula da grade também estiver livre: a grade tem margem
// e fecha vãos estreitos entre objetos, onde o animal caberia mas não teria como chegar.
const reachable = (sceneName, x, y) => !blockedAt(sceneName, x, y) && free(grid(sceneName), ...cellOf(x, y));
export function nearestFree(sceneName, x, y) {
  if (reachable(sceneName, x, y)) return { x, y };
  const g = grid(sceneName), [ci, cj] = cellOf(x, y);
  for (let r = 1; r < 40; r++) {
    let best = null, bd = Infinity;
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || !free(g, i, j)) continue;
      const px = i * CELL + CELL / 2, py = j * CELL + CELL / 2, d = (px - x) ** 2 + (py - y) ** 2;
      if (d < bd) { bd = d; best = { x: px, y: py }; }
    }
    if (best) return best;
  }
  const b = SCENES[sceneName].bounds;
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
}

export function randomFree(sceneName, near, radius = 120) {
  const b = SCENES[sceneName].bounds;
  for (let k = 0; k < 30; k++) {
    let x = b.x0 + Math.random() * (b.x1 - b.x0), y = b.y0 + Math.random() * (b.y1 - b.y0);
    if (near) {
      const a = Math.random() * Math.PI * 2, r = radius * (0.35 + Math.random() * 0.65);
      x = near.x + Math.cos(a) * r; y = near.y + Math.sin(a) * r * 0.55;
    }
    if (reachable(sceneName, x, y)) return { x, y };
  }
  return nearestFree(sceneName, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
}

export function lineFree(sceneName, a, b, opt) {
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 3);
  for (let k = 1; k <= n; k++) {
    const u = k / n;
    if (blockedAt(sceneName, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, opt)) return false;
  }
  return true;
}

// A* em 8 direções sem cortar cantos, seguido de suavização por linha de visão.
export function findPath(sceneName, from, to) {
  const g = grid(sceneName);
  const goal = nearestFree(sceneName, to.x, to.y);
  if (lineFree(sceneName, from, goal)) return [goal];
  const start = blockedAt(sceneName, from.x, from.y) ? nearestFree(sceneName, from.x, from.y) : from;
  const [si, sj] = freeCell(g, start), [gi, gj] = freeCell(g, goal);
  const N = GW * GH, gs = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const open = [[0, si, sj]], h = (i, j) => { const dx = Math.abs(i - gi), dy = Math.abs(j - gj); return dx + dy - 0.586 * Math.min(dx, dy); };
  gs[sj * GW + si] = 0;
  let found = false, guard = 0;
  while (open.length && guard++ < 6000) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, i, j] = open.splice(bi, 1)[0], id = j * GW + i;
    if (closed[id]) continue; closed[id] = 1;
    if (i === gi && j === gj) { found = true; break; }
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (!free(g, ni, nj) || (di && dj && (!free(g, i + di, j) || !free(g, i, j + dj)))) continue;
      const nid = nj * GW + ni, cost = gs[id] + (di && dj ? 1.414 : 1);
      if (cost < gs[nid]) { gs[nid] = cost; came[nid] = id; open.push([cost + h(ni, nj), ni, nj]); }
    }
  }
  if (!found) return [];
  const cells = [];
  for (let id = gj * GW + gi; id !== -1 && id !== sj * GW + si; id = came[id])
    cells.push({ x: (id % GW) * CELL + CELL / 2, y: Math.floor(id / GW) * CELL + CELL / 2 });
  cells.reverse(); cells[cells.length - 1] = goal;
  const out = []; let cur = from;
  for (let k = 0; k < cells.length;) {
    let far = k;
    for (let q = cells.length - 1; q > k; q--) if (lineFree(sceneName, cur, cells[q])) { far = q; break; }
    out.push(cells[far]); cur = cells[far]; k = far + 1;
  }
  return out;
}

// Movimento com aceleração e desaceleração ao seguir um caminho.
// agent: {fx, fy, vx, vy, path, dir, facing}
export function follow(sceneName, a, dt, maxSpeed, accel = 0.0004) {
  if (!a.path?.length) { brake(a, dt, accel); return true; }
  const wp = a.path[0], dx = wp.x - a.fx, dy = wp.y - a.fy, d = Math.hypot(dx, dy), last = a.path.length === 1;
  if (d < (last ? 1.2 : 6)) { a.path.shift(); if (!a.path.length) { a.vx = a.vy = 0; return true; } return follow(sceneName, a, 0, maxSpeed, accel); }
  // Sem avançar em direção ao ponto por ~1 s (preso entre móveis, indo e voltando): refaz o caminho
  // uma vez a partir de onde está; se ainda assim não sair do lugar, desiste e deixa o bichinho escolher outra coisa.
  if (dt) {
    const goal = a.path[a.path.length - 1];
    if (a.progGoal !== goal) { a.progGoal = goal; a.progBest = d; a.progT = 0; a.replanned = false; }
    if (d < a.progBest - 2) { a.progBest = d; a.progT = 0; } else a.progT += dt;
    if (a.progT > 1000) {
      if (!a.replanned) {
        const np = findPath(sceneName, { x: a.fx, y: a.fy }, goal);
        a.replanned = true; a.progT = 0; a.progBest = Infinity;
        if (np.length) { a.path = np; a.progGoal = np[np.length - 1]; return follow(sceneName, a, 0, maxSpeed, accel); }
      }
      a.path = []; a.vx = a.vy = 0; a.progGoal = null; return true;
    }
  }
  let remain = d; for (let k = 1; k < a.path.length; k++) remain += Math.hypot(a.path[k].x - a.path[k - 1].x, a.path[k].y - a.path[k - 1].y);
  const want = Math.min(maxSpeed, Math.sqrt(2 * accel * 1.6 * remain) + 0.01);
  let sp = Math.hypot(a.vx, a.vy);
  sp = sp < want ? Math.min(want, sp + accel * dt) : Math.max(want, sp - accel * 2 * dt);
  // Gira suavemente em direção ao próximo ponto (sem trocar de direção instantaneamente).
  const cur = Math.atan2(a.vy, a.vx), tgt = Math.atan2(dy, dx);
  let diff = ((tgt - cur + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const turn = Math.min(1, dt / 90), ang = Math.hypot(a.vx, a.vy) < 0.01 || d < 18 ? tgt : cur + diff * turn;
  let step = Math.min(sp * dt, d);
  let nx = a.fx + Math.cos(ang) * step, ny = a.fy + Math.sin(ang) * step;
  if (blockedAt(sceneName, nx, ny)) { nx = a.fx + dx / d * step; ny = a.fy + dy / d * step; }
  if (blockedAt(sceneName, nx, ny) && !blockedAt(sceneName, a.fx, a.fy)) {
    // Desliza ao longo do obstáculo em vez de parar encostado nele.
    const sx = a.fx + Math.sign(dx) * Math.min(step, Math.abs(dx)), sy = a.fy + Math.sign(dy) * Math.min(step, Math.abs(dy));
    if (Math.abs(dx) > 0.5 && !blockedAt(sceneName, sx, a.fy)) { nx = sx; ny = a.fy; }
    else if (Math.abs(dy) > 0.5 && !blockedAt(sceneName, a.fx, sy)) { nx = a.fx; ny = sy; }
    else {
      // Contorna a borda tentando direções cada vez mais abertas em relação ao destino.
      let ok = false;
      for (const off of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.57, -1.57]) {
        const tx = a.fx + Math.cos(tgt + off) * step, ty = a.fy + Math.sin(tgt + off) * step;
        if (!blockedAt(sceneName, tx, ty)) { nx = tx; ny = ty; ok = true; break; }
      }
      if (!ok) { a.vx = a.vy = 0; a.stuck = (a.stuck || 0) + dt; return false; }
    }
  }
  const moved = Math.hypot(nx - a.fx, ny - a.fy);
  a.vx = dt ? (nx - a.fx) / dt : a.vx; a.vy = dt ? (ny - a.fy) / dt : a.vy;
  a.fx = nx; a.fy = ny; a.dist = (a.dist || 0) + moved; a.stuck = 0;
  orient(a);
  return false;
}

function brake(a, dt, accel) {
  const sp = Math.hypot(a.vx || 0, a.vy || 0);
  if (sp < 0.002) { a.vx = a.vy = 0; return; }
  const k = Math.max(0, sp - accel * 2 * dt) / sp;
  a.vx *= k; a.vy *= k;
}

// Escolhe a vista (lado, frente ou costas) a partir da velocidade, com histerese.
export function orient(a) {
  const vx = a.vx || 0, vy = (a.vy || 0) * 1.6, sp = Math.hypot(vx, vy);
  if (sp < 0.008) return;
  if (Math.abs(vx) > 0.004) a.dir = Math.sign(vx);
  // Diagonais usam a vista de frente/costas; só o movimento quase horizontal fica de lado.
  const vertical = Math.abs(vy) > Math.abs(vx) * (a.facing === 'side' ? 0.9 : 0.55);
  a.facing = vertical ? (vy > 0 ? 'front' : 'back') : 'side';
}

// ---------- Bolinha ----------
export const BALL_R = 7;
const BALL_OPT = { rx: BALL_R, ry: 3 };

export function ballBounds(sceneName) {
  const b = SCENES[sceneName].bounds;
  return { x0: b.x0 - 6, x1: b.x1 + 6, y0: b.y0 - 2, y1: b.y1 + 2 };
}

function ballBlocked(sceneName, x, y) {
  const b = ballBounds(sceneName);
  if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) return 'wall';
  for (const o of SCENES[sceneName].obstacles) if (inside(o, x, y, BALL_OPT.rx, BALL_OPT.ry)) return o;
  return null;
}

// Integra a bola: atrito de rolamento, quicadas e rebote em paredes e obstáculos.
export function stepBall(sceneName, ball, dt) {
  const sub = Math.max(1, Math.ceil(dt / 8)), h = dt / sub;
  for (let s = 0; s < sub; s++) {
    const nx = ball.x + ball.vx * h, ny = ball.y + ball.vy * h;
    const hit = ballBlocked(sceneName, nx, ny);
    if (!hit) { ball.x = nx; ball.y = ny; }
    else {
      const bx = ballBlocked(sceneName, nx, ball.y), by = ballBlocked(sceneName, ball.x, ny);
      if (bx) ball.vx *= -0.72;
      if (by) ball.vy *= -0.72;
      if (!bx && !by) { ball.vx *= -0.72; ball.vy *= -0.72; }
      if (hit !== 'wall' && bx && by) {               // canto de obstáculo: reflete pela normal da elipse
        const nxn = (ball.x - hit.x) / (hit.rx + 6) ** 2, nyn = (ball.y - hit.y) / (hit.ry + 3) ** 2, l = Math.hypot(nxn, nyn) || 1;
        const ux = nxn / l, uy = nyn / l, dot = ball.vx * ux + ball.vy * uy;
        if (dot < 0) { ball.vx -= 2 * dot * ux; ball.vy -= 2 * dot * uy; }
      }
      ball.bumps = (ball.bumps || 0) + 1;
    }
    // Altura (pequenos quiques) e rotação visual.
    // Cada brinquedo tem seu jeito: o frisbee plana, a pena cai devagar, o osso quase não quica.
    ball.vz -= 0.0009 * (ball.grav ?? 1) * h; ball.z += ball.vz * h;
    if (ball.z < 0) { ball.z = 0; const bo = ball.bounce ?? 0.45; if (Math.abs(ball.vz) > 0.03 && bo > 0.2) ball.rang = (ball.rang || 0) + 1; ball.vz = Math.abs(ball.vz) > 0.03 ? -ball.vz * bo : 0; }
    const fr = Math.exp(-h / (ball.z > 0 ? 2600 : (ball.fric ?? 820)));
    ball.vx *= fr; ball.vy *= fr;
    ball.spin = (ball.spin || 0) + Math.hypot(ball.vx, ball.vy) * h / BALL_R;
  }
  if (Math.hypot(ball.vx, ball.vy) < 0.006) ball.vx = ball.vy = 0;
}

// Escolhe uma direção de chute com espaço livre à frente, com variação aleatória.
export function kickDirection(sceneName, ball, dir) {
  let best = null, bw = -1;
  for (let k = 0; k < 9; k++) {
    const a = (dir > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 2.1;
    const vx = Math.cos(a), vy = Math.sin(a) * 0.62;
    let room = 0;
    for (let r = 8; r < 170; r += 8) { if (ballBlocked(sceneName, ball.x + vx * r, ball.y + vy * r)) break; room = r; }
    const w = room * (0.6 + Math.random() * 0.8);
    if (w > bw) { bw = w; best = { vx, vy, room }; }
  }
  return best;
}
