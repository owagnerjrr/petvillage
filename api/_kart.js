// Corrida de kart: grava as corridas (com o "fantasma" do percurso), o Grande Prêmio da semana entre amigos
// e os desafios. Chamado pela rota /api/rewards (ações kart_*). Tabelas novas, criadas na primeira chamada.
import { notifyFriend } from './_push.js';
import { createHmac, randomBytes } from 'node:crypto';
import { TRACKS, LAPS, checkGhost, weekTrack, prevWeek } from '../kart-tracks.js';

const KART_DAILY = 3, KART_COINS = 4;                       // moedas por corrida terminada (até 3 por dia)
const PRIZE = { 1: 'capacete_ouro', 2: 'oculos', 3: 'oculos' }, DUEL_PRIZE = 'capacete';

// ---------- corrida ao vivo (Ably) ----------
// A chave fica só no servidor (ABLY_API_KEY). O jogo recebe um "pedido de token" assinado, válido só para a sala dele.
export function ablyTokenRequest(clientId, channel) {
  const key = process.env.ABLY_API_KEY || ''; const i = key.indexOf(':'); if (i < 1) return null;
  const keyName = key.slice(0, i), secret = key.slice(i + 1), ttl = 60 * 60 * 1000, capability = JSON.stringify({ [channel]: ['publish', 'subscribe', 'presence'] });
  const timestamp = Date.now(), nonce = randomBytes(16).toString('hex');
  const mac = createHmac('sha256', secret).update([keyName, ttl, capability, clientId, timestamp, nonce, ''].join('\n')).digest('base64');
  return { keyName, ttl, capability, clientId, timestamp, nonce, mac };
}
// O próprio servidor troca o pedido assinado por um token pronto na Ably: o aparelho só abre a conexão,
// sem precisar falar com a parte de login da Ably (num celular essa etapa falhava). Erros ficam no log.
export async function ablyToken(clientId, channel) {
  const tr = ablyTokenRequest(clientId, channel); if (!tr) return null;
  for (const host of ['https://rest.ably.io', 'https://main.realtime.ably.net']) {
    try {
      const r = await fetch(host + '/keys/' + encodeURIComponent(tr.keyName) + '/requestToken', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tr), signal: AbortSignal.timeout(6000) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.token) return j;
      console.error('[ably-token]', r.status, j.error?.code, j.error?.message);
      if (r.status < 500) break;
    } catch (e) { console.error('[ably-token]', host, e?.message); }
  }
  return tr;   // se a troca falhar, o aparelho ainda tenta pelo caminho antigo
}
const LIVE_MAX = 6;
async function liveRoom(sql, me, roomId) {
  const [room] = await sql`SELECT r.id::text AS id,r.host_id::text AS host,r.track,r.status,extract(epoch FROM now()-r.created_at)::float AS age FROM kart_rooms r JOIN kart_room_members m ON m.room_id=r.id AND m.player_id=${me.id} WHERE r.id=${roomId}`;
  if (!room) return null;
  room.members = await sql`SELECT m.player_id::text AS id,m.joined,m.time_ms AS time,coalesce(to_jsonb(a)->>'nickname',split_part(a.display_name,' ',1),'Amigo') AS nick,p.name AS pet,p.species,p.color
    FROM kart_room_members m JOIN players a ON a.id=m.player_id JOIN pets p ON p.owner_id=m.player_id AND p.died_at IS NULL WHERE m.room_id=${roomId} ORDER BY m.invited_at,m.player_id`;
  const eq = await sql`SELECT owner_id::text AS o,item FROM inventory WHERE equipped AND qty>0 AND owner_id = ANY(${room.members.map(x => x.id)}::uuid[])`;
  for (const x of room.members) x.acc = eq.filter(e => e.o === x.id).map(e => e.item);
  return room;
}
async function ensure(sql) {
  await sql`CREATE TABLE IF NOT EXISTS kart_runs (id bigserial PRIMARY KEY,owner_id uuid NOT NULL REFERENCES players(id),track text NOT NULL,week date NOT NULL,started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,time_ms integer,ghost jsonb,reward integer NOT NULL DEFAULT 0)`;
  await sql`CREATE INDEX IF NOT EXISTS kart_runs_week ON kart_runs(week,track,owner_id)`;
  await sql`CREATE TABLE IF NOT EXISTS kart_challenges (id bigserial PRIMARY KEY,from_id uuid NOT NULL REFERENCES players(id),to_id uuid NOT NULL REFERENCES players(id),track text NOT NULL,run_id bigint NOT NULL,from_time integer NOT NULL,status text NOT NULL DEFAULT 'pending',to_time integer,winner uuid,created_at timestamptz NOT NULL DEFAULT now(),done_at timestamptz)`;
  await sql`CREATE TABLE IF NOT EXISTS kart_rooms (id bigserial PRIMARY KEY,host_id uuid NOT NULL REFERENCES players(id),track text NOT NULL,status text NOT NULL DEFAULT 'open',created_at timestamptz NOT NULL DEFAULT now(),prize_done boolean NOT NULL DEFAULT false)`;
  await sql`CREATE TABLE IF NOT EXISTS kart_room_members (room_id bigint NOT NULL REFERENCES kart_rooms(id) ON DELETE CASCADE,player_id uuid NOT NULL REFERENCES players(id),invited_at timestamptz NOT NULL DEFAULT now(),joined boolean NOT NULL DEFAULT false,time_ms integer,PRIMARY KEY(room_id,player_id))`;
  await sql`ALTER TABLE kart_room_members ADD COLUMN IF NOT EXISTS declined boolean NOT NULL DEFAULT false`;   // "Agora não": o convite não volta
  await sql`CREATE TABLE IF NOT EXISTS inventory (owner_id uuid NOT NULL REFERENCES players(id),item text NOT NULL,qty integer NOT NULL DEFAULT 0 CHECK(qty>=0),equipped boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,item))`;
  await sql`CREATE TABLE IF NOT EXISTS achievements (owner_id uuid NOT NULL REFERENCES players(id),id text NOT NULL,unlocked_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,id))`;
}
// Entrega um prêmio exclusivo. Quem já tem o acessório ganha 15 moedas no lugar.
async function grant(sql, ownerId, item) {
  const got = await sql`INSERT INTO inventory(owner_id,item,qty) VALUES(${ownerId},${item},1) ON CONFLICT(owner_id,item) DO NOTHING RETURNING item`;
  if (got.length) return { item };
  const r = await sql`INSERT INTO inventory(owner_id,item,qty) VALUES(${ownerId},${item},1) ON CONFLICT(owner_id,item) DO UPDATE SET qty=GREATEST(inventory.qty,1) WHERE inventory.qty=0 RETURNING item`;
  if (r.length) return { item };
  await sql`UPDATE pets SET coins=coins+15 WHERE owner_id=${ownerId} AND died_at IS NULL`; return { coins: 15 };
}
const circle = (sql, me) => sql`SELECT CASE WHEN requester=${me} THEN recipient ELSE requester END AS id FROM friendships WHERE status='accepted' AND ${me} IN (requester,recipient)`;
// Melhor tempo de cada um (você + amigos) numa semana e pista, com o visual do bichinho.
async function board(sql, me, week, track) {
  const rows = await sql`WITH f AS (SELECT CASE WHEN requester=${me} THEN recipient ELSE requester END AS id FROM friendships WHERE status='accepted' AND ${me} IN (requester,recipient) UNION SELECT ${me}::uuid),
    b AS (SELECT DISTINCT ON (r.owner_id) r.owner_id,r.id,r.time_ms FROM kart_runs r JOIN f ON f.id=r.owner_id WHERE r.week=${week}::date AND r.track=${track} AND r.time_ms IS NOT NULL ORDER BY r.owner_id,r.time_ms,r.id)
    SELECT b.owner_id::text AS owner,b.owner_id=${me} AS me,b.id::text AS run,b.time_ms AS time,coalesce(to_jsonb(a)->>'nickname',split_part(a.display_name,' ',1),'Amigo') AS nick,p.name AS pet,p.species,p.color
    FROM b JOIN players a ON a.id=b.owner_id JOIN pets p ON p.owner_id=b.owner_id AND p.died_at IS NULL ORDER BY b.time_ms,b.id LIMIT 12`;
  if (rows.length) {
    const eq = await sql`SELECT owner_id::text AS o,item FROM inventory WHERE equipped AND qty>0 AND owner_id = ANY(${rows.map(r => r.owner)}::uuid[])`;
    for (const r of rows) r.acc = eq.filter(e => e.o === r.owner).map(e => e.item);
  }
  return rows;
}

export async function kart(sql, me, per, b, res) {
  await ensure(sql);
  const week = per.week, gpTrack = weekTrack(week), action = b.action;
  if (action === 'kart_home') {
    // Prêmio do GP da semana passada: entregue uma vez, para quem ficou no pódio entre os amigos.
    let prize = null;
    const pw = prevWeek(week), last = await board(sql, me.id, pw, weekTrack(pw));
    const pos = last.findIndex(r => r.me) + 1;
    if (pos && pos <= 3 && last.length >= 2) {
      const key = 'kartgp_' + pw;
      if ((await sql`INSERT INTO achievements(owner_id,id) VALUES(${me.id},${key}) ON CONFLICT DO NOTHING RETURNING id`).length)
        prize = { place: pos, week: pw, track: weekTrack(pw), ...(await grant(sql, me.id, PRIZE[pos])) };
    }
    const gp = await board(sql, me.id, week, gpTrack);
    const challenges = await sql`SELECT c.id::text AS id,c.track,c.from_time AS time,c.run_id::text AS run,c.from_id::text AS owner,coalesce(to_jsonb(a)->>'nickname',split_part(a.display_name,' ',1),'Amigo') AS nick,p.name AS pet,p.species,p.color
      FROM kart_challenges c JOIN players a ON a.id=c.from_id JOIN pets p ON p.owner_id=c.from_id AND p.died_at IS NULL
      WHERE c.to_id=${me.id} AND c.status='pending' AND c.created_at>now()-interval '7 days' ORDER BY c.created_at DESC LIMIT 10`;
    if (challenges.length) {
      const eq = await sql`SELECT owner_id::text AS o,item FROM inventory WHERE equipped AND qty>0 AND owner_id = ANY(${challenges.map(r => r.owner)}::uuid[])`;
      for (const r of challenges) r.acc = eq.filter(e => e.o === r.owner).map(e => e.item);
    }
    const results = await sql`SELECT c.id::text AS id,c.track,c.from_time,c.to_time,c.winner=${me.id} AS won,coalesce(to_jsonb(a)->>'nickname',split_part(a.display_name,' ',1),'Amigo') AS nick
      FROM kart_challenges c JOIN players a ON a.id=c.to_id WHERE c.from_id=${me.id} AND c.status='done' AND c.done_at>now()-interval '3 days' ORDER BY c.done_at DESC LIMIT 5`;
    const friends = await sql`WITH f AS (SELECT CASE WHEN requester=${me.id} THEN recipient ELSE requester END AS id FROM friendships WHERE status='accepted' AND ${me.id} IN (requester,recipient))
      SELECT a.id::text AS id,coalesce(to_jsonb(a)->>'nickname',split_part(a.display_name,' ',1),'Amigo') AS nick,p.name AS pet FROM f JOIN players a ON a.id=f.id JOIN pets p ON p.owner_id=a.id AND p.died_at IS NULL ORDER BY nick LIMIT 50`;
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM kart_runs WHERE owner_id=${me.id} AND reward>0 AND finished_at>(${per.day}::date AT TIME ZONE 'America/Sao_Paulo')`;
    const live = await sql`SELECT r.id::text AS id,r.track,coalesce(to_jsonb(a)->>'nickname',split_part(a.display_name,' ',1),'Amigo') AS nick FROM kart_room_members m JOIN kart_rooms r ON r.id=m.room_id JOIN players a ON a.id=r.host_id
      WHERE m.player_id=${me.id} AND NOT m.joined AND NOT m.declined AND r.status='open' AND r.created_at>now()-interval '10 minutes' ORDER BY r.created_at DESC LIMIT 5`;
    return res.json({ week, track: gpTrack, gp, challenges, results, friends, prize, live, liveOn: !!process.env.ABLY_API_KEY, me: String(me.id), coinsLeft: Math.max(0, KART_DAILY - n) });
  }
  if (action === 'kart_start') {
    const track = Object.hasOwn(TRACKS, b.track) ? b.track : gpTrack;
    await sql`DELETE FROM kart_runs WHERE owner_id=${me.id} AND finished_at IS NULL AND started_at<now()-interval '15 minutes'`;
    const [row] = await sql`INSERT INTO kart_runs(owner_id,track,week) VALUES(${me.id},${track},${week}::date) RETURNING id`;
    return res.json({ raceId: String(row.id), track, week });
  }
  if (action === 'kart_ghosts') {
    // Percursos gravados (seus ou de amigos) para correr contra eles.
    const ids = (Array.isArray(b.runs) ? b.runs : []).map(Number).filter(Number.isSafeInteger).slice(0, 6);
    if (!ids.length) return res.json({ ghosts: [] });
    const ghosts = await sql`WITH f AS (SELECT CASE WHEN requester=${me.id} THEN recipient ELSE requester END AS id FROM friendships WHERE status='accepted' AND ${me.id} IN (requester,recipient) UNION SELECT ${me.id}::uuid)
      SELECT r.id::text AS run,r.track,r.time_ms AS time,r.ghost FROM kart_runs r JOIN f ON f.id=r.owner_id WHERE r.id = ANY(${ids}::bigint[]) AND r.ghost IS NOT NULL`;
    return res.json({ ghosts });
  }
  if (action === 'kart_finish') {
    const id = Number(b.raceId), time = Math.round(Number(b.time)), ghost = b.ghost;
    if (!Number.isSafeInteger(id) || !Number.isFinite(time)) return res.status(400).json({ error: 'Corrida inválida' });
    const [run] = await sql`SELECT id,track,week::text AS week,extract(epoch FROM now()-started_at)::float AS secs FROM kart_runs WHERE id=${id} AND owner_id=${me.id} AND finished_at IS NULL`;
    if (!run) return res.status(409).json({ error: 'Corrida já encerrada' });
    const bad = checkGhost(run.track, ghost, time) || (run.secs + 1.5 < time / 1000 ? 'Tempo não confere' : null);
    if (bad) { await sql`UPDATE kart_runs SET finished_at=now() WHERE id=${id}`; return res.status(400).json({ error: 'Corrida inválida: ' + bad.toLowerCase() }); }
    const g = ghost.map(s => [Math.round(s[0] * 10) / 10, Math.round(s[1] * 10) / 10, Math.round(s[2] * 100) / 100]);
    const [{ prevBest }] = await sql`SELECT min(time_ms)::int AS "prevBest" FROM kart_runs WHERE owner_id=${me.id} AND track=${run.track} AND week=${run.week}::date AND time_ms IS NOT NULL`;
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM kart_runs WHERE owner_id=${me.id} AND reward>0 AND finished_at>(${per.day}::date AT TIME ZONE 'America/Sao_Paulo')`;
    const reward = n < KART_DAILY ? KART_COINS : 0;
    await sql`UPDATE kart_runs SET finished_at=now(),time_ms=${time},ghost=${JSON.stringify(g)}::jsonb,reward=${reward} WHERE id=${id}`;
    // Guarda só os percursos úteis: o melhor de cada semana e os usados em desafios (os outros ficam só com o tempo).
    try {
      await sql`UPDATE kart_runs r SET ghost=NULL WHERE r.owner_id=${me.id} AND r.ghost IS NOT NULL AND r.finished_at<now()-interval '1 day'
        AND r.id<>(SELECT x.id FROM kart_runs x WHERE x.owner_id=r.owner_id AND x.track=r.track AND x.week=r.week AND x.time_ms IS NOT NULL ORDER BY x.time_ms,x.id LIMIT 1)
        AND NOT EXISTS(SELECT 1 FROM kart_challenges c WHERE c.run_id=r.id AND c.status='pending')`;
    } catch { }
    let coins; if (reward) [{ coins }] = await sql`UPDATE pets SET coins=coins+${reward} WHERE id=${me.pet_id} RETURNING coins`; else[{ coins }] = await sql`SELECT coins FROM pets WHERE id=${me.pet_id}`;
    const out = { reward, coins, time, best: Math.min(time, prevBest ?? Infinity), record: prevBest == null || time < prevBest, runId: String(id), track: run.track };
    if (run.track === gpTrack && run.week === week) {
      const gp = await board(sql, me.id, week, gpTrack); out.gpPos = gp.findIndex(r => r.me) + 1; out.gpCount = gp.length;
    }
    // Corrida ao vivo: guarda o tempo na sala; quando todos que correram terminarem (ou 3 min depois), o 1º leva o capacete.
    const rid = Number(b.roomId);
    if (Number.isSafeInteger(rid)) {
      const upd = await sql`UPDATE kart_room_members m SET time_ms=${time} FROM kart_rooms r WHERE r.id=m.room_id AND m.room_id=${rid} AND m.player_id=${me.id} AND m.joined AND m.time_ms IS NULL AND r.track=${run.track} RETURNING m.room_id`;
      if (upd.length) {
        const mem = await sql`SELECT player_id,time_ms FROM kart_room_members WHERE room_id=${rid} AND joined`;
        const done = mem.filter(m => m.time_ms != null);
        if (mem.length >= 2 && done.length === mem.length) {
          const win = done.sort((a, b) => a.time_ms - b.time_ms)[0];
          const claim = await sql`UPDATE kart_rooms SET prize_done=true,status='done' WHERE id=${rid} AND NOT prize_done RETURNING id`;
          if (claim.length) { const pz = await grant(sql, win.player_id, DUEL_PRIZE); if (win.player_id === me.id) out.livePrize = pz; }
        }
      }
    }
    // Desafio aceito: compara com o tempo de quem desafiou; o vencedor leva o capacete de corrida.
    const cid = Number(b.challengeId);
    if (Number.isSafeInteger(cid)) {
      const [c] = await sql`UPDATE kart_challenges SET status='done',to_time=${time},done_at=now(),winner=CASE WHEN ${time}<from_time THEN to_id ELSE from_id END
        WHERE id=${cid} AND to_id=${me.id} AND status='pending' AND track=${run.track} RETURNING from_id,from_time,winner`;
      if (c) {
        const won = c.winner === me.id, prize = await grant(sql, c.winner, DUEL_PRIZE);
        out.duel = { won, theirTime: c.from_time, prize: won ? prize : null };
        if (won && prize.coins) { const [r] = await sql`SELECT coins FROM pets WHERE id=${me.pet_id}`; out.coins = r.coins; }
        try {
          const [nm] = await sql`SELECT coalesce(to_jsonb(a)->>'nickname','Seu amigo') AS nick FROM players a WHERE a.id=${me.id}`;
          await notifyFriend(sql, c.from_id, won ? `🏁 ${nm.nick} venceu seu desafio` : `🏆 Você venceu o desafio contra ${nm.nick}!`,
            won ? `Fez ${(time / 1000).toFixed(2)} s contra os seus ${(c.from_time / 1000).toFixed(2)} s. Que tal uma revanche?` : `Seu tempo de ${(c.from_time / 1000).toFixed(2)} s ganhou. O capacete de corrida é seu!`, 'kart');
        } catch { }
      }
    }
    return res.json(out);
  }
  if (action === 'kart_challenge') {
    const runId = Number(b.runId), to = typeof b.friendId === 'string' ? b.friendId : '';
    if (!Number.isSafeInteger(runId) || !/^[0-9a-f-]{36}$/i.test(to)) return res.status(400).json({ error: 'Desafio inválido' });
    const [run] = await sql`SELECT id,track,time_ms FROM kart_runs WHERE id=${runId} AND owner_id=${me.id} AND time_ms IS NOT NULL AND ghost IS NOT NULL`;
    if (!run) return res.status(400).json({ error: 'Corra primeiro para poder desafiar' });
    const ok = await sql`SELECT 1 FROM friendships WHERE status='accepted' AND ((requester=${me.id} AND recipient=${to}::uuid) OR (recipient=${me.id} AND requester=${to}::uuid))`;
    if (!ok.length) return res.status(403).json({ error: 'Só dá para desafiar amigos' });
    const [{ today }] = await sql`SELECT count(*)::int AS today FROM kart_challenges WHERE from_id=${me.id} AND created_at>now()-interval '1 day'`;
    if (today >= 10) return res.status(429).json({ error: 'Já foram 10 desafios hoje. Amanhã tem mais!' });
    // Um desafio aberto por dupla: o novo substitui o anterior.
    await sql`UPDATE kart_challenges SET status='replaced',done_at=now() WHERE from_id=${me.id} AND to_id=${to}::uuid AND status='pending'`;
    await sql`INSERT INTO kart_challenges(from_id,to_id,track,run_id,from_time) VALUES(${me.id},${to}::uuid,${run.track},${run.id},${run.time_ms})`;
    try {
      const [nm] = await sql`SELECT coalesce(to_jsonb(a)->>'nickname','Um amigo') AS nick FROM players a WHERE a.id=${me.id}`;
      await notifyFriend(sql, to, `🏎️ ${nm.nick} te desafiou para uma corrida!`, `${TRACKS[run.track].name} em ${(run.time_ms / 1000).toFixed(2)} s. Consegue ganhar? Quem vencer leva o capacete de corrida.`, 'kart');
    } catch { }
    return res.json({ ok: true });
  }
  if (action === 'kart_live_create') {
    if (!process.env.ABLY_API_KEY) return res.status(503).json({ error: 'A corrida ao vivo ainda não foi ativada' });
    const ids = [...new Set((Array.isArray(b.friendIds) ? b.friendIds : []).filter(x => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)))].slice(0, LIVE_MAX - 1);
    if (!ids.length) return res.status(400).json({ error: 'Escolha pelo menos um amigo' });
    const ok = await sql`SELECT CASE WHEN requester=${me.id} THEN recipient ELSE requester END::text AS id FROM friendships WHERE status='accepted' AND ${me.id} IN (requester,recipient)`;
    const friends = new Set(ok.map(r => r.id)); if (!ids.every(x => friends.has(x))) return res.status(403).json({ error: 'Só dá para chamar amigos' });
    const [{ recent }] = await sql`SELECT count(*)::int AS recent FROM kart_rooms WHERE host_id=${me.id} AND created_at>now()-interval '1 hour'`;
    if (recent >= 20) return res.status(429).json({ error: 'Muitas salas criadas. Tente daqui a pouco.' });
    const track = Object.hasOwn(TRACKS, b.track) ? b.track : gpTrack;
    const [room] = await sql`INSERT INTO kart_rooms(host_id,track) VALUES(${me.id},${track}) RETURNING id`;
    await sql`INSERT INTO kart_room_members(room_id,player_id,joined) VALUES(${room.id},${me.id},true)`;
    for (const f of ids) await sql`INSERT INTO kart_room_members(room_id,player_id,invited_at) VALUES(${room.id},${f}::uuid,now()+interval '1 millisecond')`;
    try { const [nm] = await sql`SELECT coalesce(to_jsonb(a)->>'nickname','Um amigo') AS nick FROM players a WHERE a.id=${me.id}`;
      for (const f of ids) await notifyFriend(sql, f, `🔴 ${nm.nick} te chamou para correr ao vivo!`, `${TRACKS[track].name}. Toque aqui para entrar na sala.`, 'corrida', { urgent: true, url: '/?corrida=' + room.id }); } catch { }
    const r = await liveRoom(sql, me, room.id);
    return res.json({ room: r, me: String(me.id), token: await ablyToken(String(me.id), 'kart:live:' + room.id) });
  }
  if (action === 'kart_live_join' || action === 'kart_live_token') {
    const id = Number(b.roomId); if (!Number.isSafeInteger(id)) return res.status(400).json({ error: 'Sala inválida' });
    const r = await liveRoom(sql, me, id); if (!r) return res.status(404).json({ error: 'Sala não encontrada' });
    if (action === 'kart_live_join') { if (r.status !== 'open' || r.age > 600) return res.status(409).json({ error: 'Essa corrida já começou ou expirou' }); await sql`UPDATE kart_room_members SET joined=true WHERE room_id=${id} AND player_id=${me.id}`; }
    return res.json({ room: r, me: String(me.id), token: await ablyToken(String(me.id), 'kart:live:' + id) });
  }
  if (action === 'kart_live_decline') {   // convidado tocou em "Agora não": some de vez para ele
    const id = Number(b.roomId); if (!Number.isSafeInteger(id)) return res.status(400).json({ error: 'Sala inválida' });
    await sql`UPDATE kart_room_members SET declined=true WHERE room_id=${id} AND player_id=${me.id} AND NOT joined`; return res.json({ ok: true });
  }
  if (action === 'kart_live_leave') {   // quem abriu a sala saiu antes de começar (ou não conectou): a sala fecha e os convites somem
    const id = Number(b.roomId); if (!Number.isSafeInteger(id)) return res.status(400).json({ error: 'Sala inválida' });
    await sql`UPDATE kart_rooms SET status='closed' WHERE id=${id} AND host_id=${me.id} AND status='open'`; return res.json({ ok: true });
  }
  if (action === 'kart_live_start') {   // o dono da sala começa: ninguém mais entra
    const id = Number(b.roomId); await sql`UPDATE kart_rooms SET status='racing' WHERE id=${id} AND host_id=${me.id} AND status='open'`; return res.json({ ok: true });
  }
  if (action === 'kart_live_result') {
    const id = Number(b.roomId); if (!Number.isSafeInteger(id)) return res.status(400).json({ error: 'Sala inválida' });
    const r = await liveRoom(sql, me, id); if (!r) return res.status(404).json({ error: 'Sala não encontrada' });
    return res.json({ room: r });
  }
  return res.status(400).json({ error: 'Ação inválida' });
}
export const KART_LAPS = LAPS;
