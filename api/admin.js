// Painel de administração do Pet Village (/admin).
// Acesso: login com Google; só entram os e-mails listados na variável de ambiente ADMIN_EMAILS
// (configurada na Vercel, nunca no código). O e-mail é usado apenas para conferir o acesso e não é guardado.
// Toda ação feita no painel fica registrada em admin_log.
import { neon } from '@neondatabase/serverless';
import { createHash, randomBytes } from 'node:crypto';
import { verifyGoogle, bearer, ensureSessions } from './_auth.js';
import { CATALOG, TEMPLATES, loadCatalog, ensureShopItems, invalidateCatalog } from './_catalog.js';
import { deleteAccount } from './_delete.js';
import { migrate as pushMigrate, sendAll } from './_push.js';

const hash = t => createHash('sha256').update(t).digest('hex');
const SPECIES = ['cat', 'dog', 'fox', 'rabbit', 'hamster', 'cockatiel', 'bat'];
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const clean = (v, max) => typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}\u2028\u2029<>]/gu, '').trim().slice(0, max) : '';
const int = (v, a, b) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= a && n <= b ? n : null; };
const admins = () => String(process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

let ready = false;
async function migrate(sql) {
  if (ready) return;
  await sql`CREATE TABLE IF NOT EXISTS feedback (id bigserial PRIMARY KEY, player_id uuid, category text NOT NULL, message text NOT NULL, app_version text, device text, created_at timestamptz NOT NULL DEFAULT now(), read boolean NOT NULL DEFAULT false)`;
  await sql`CREATE TABLE IF NOT EXISTS admin_sessions (token_hash text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL)`;
  await sql`CREATE TABLE IF NOT EXISTS admin_log (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), action text NOT NULL, target text, detail jsonb)`;
  await sql`CREATE TABLE IF NOT EXISTS game_events (id bigserial PRIMARY KEY, kind text NOT NULL, title text, message text, data jsonb NOT NULL DEFAULT '{}', starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz, created_at timestamptz NOT NULL DEFAULT now())`;
  await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS banned boolean NOT NULL DEFAULT false`;
  await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS last_seen timestamptz`;
  await ensureSessions(sql);
  for (const q of [
    sql`CREATE TABLE IF NOT EXISTS inventory (owner_id uuid NOT NULL REFERENCES players(id),item text NOT NULL,qty integer NOT NULL DEFAULT 0 CHECK(qty>=0),equipped boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,item))`,
    sql`CREATE TABLE IF NOT EXISTS gifts (id bigserial PRIMARY KEY,sender uuid REFERENCES players(id),recipient uuid NOT NULL REFERENCES players(id),item text NOT NULL,seen boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now())`,
    sql`CREATE TABLE IF NOT EXISTS album (owner_id uuid NOT NULL REFERENCES players(id),entry text NOT NULL,first_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,entry))`,
    sql`CREATE TABLE IF NOT EXISTS tricks (owner_id uuid NOT NULL REFERENCES players(id),id text NOT NULL,level integer NOT NULL DEFAULT 0,last_at timestamptz,PRIMARY KEY(owner_id,id))`,
    sql`CREATE TABLE IF NOT EXISTS achievements (owner_id uuid NOT NULL REFERENCES players(id),id text NOT NULL,unlocked_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,id))`,
    sql`CREATE TABLE IF NOT EXISTS daily_rewards (owner_id uuid PRIMARY KEY REFERENCES players(id),last_day date NOT NULL,streak integer NOT NULL DEFAULT 1,best integer NOT NULL DEFAULT 1)`,
  ]) await q;
  await sql`ALTER TABLE gifts ALTER COLUMN sender DROP NOT NULL`;
  await sql`ALTER TABLE gifts ADD COLUMN IF NOT EXISTS note text`;
  await ensureShopItems(sql); await pushMigrate(sql);
  ready = true;
}
const log = (sql, action, target, detail) => sql`INSERT INTO admin_log(action, target, detail) VALUES(${action}, ${target || null}, ${JSON.stringify(detail || {})}::jsonb)`;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.DATABASE_URL || !process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'Servidor não configurado' });
  if (!admins().length) return res.status(503).json({ error: 'Painel ainda não liberado: falta configurar ADMIN_EMAILS na Vercel' });
  const sql = neon(process.env.DATABASE_URL);
  try {
    await migrate(sql);
    const body = req.body || {};
    // ---- Entrar ----
    if (req.method === 'POST' && body.action === 'login') {
      let who; try { who = await verifyGoogle(String(body.credential || '')); } catch { return res.status(401).json({ error: 'Login do Google inválido' }); }
      if (!who.emailVerified || !admins().includes(String(who.email || '').toLowerCase())) return res.status(403).json({ error: 'Esta conta não tem acesso ao painel' });
      const token = 'adm_' + randomBytes(32).toString('base64url');
      await sql`DELETE FROM admin_sessions WHERE expires_at < now()`;
      await sql`INSERT INTO admin_sessions(token_hash, expires_at) VALUES(${hash(token)}, now() + interval '12 hours')`;
      await log(sql, 'login', null, {});
      return res.status(201).json({ token });
    }
    const t = bearer(req);
    if (!t?.startsWith('adm_') || !(await sql`SELECT 1 FROM admin_sessions WHERE token_hash=${hash(t)} AND expires_at > now()`).length) return res.status(401).json({ error: 'Entre de novo no painel' });

    if (req.method === 'GET') {
      const view = String(req.query?.view || 'overview');
      if (view === 'overview') {
        const [n] = await sql`SELECT
          (SELECT count(*) FROM players)::int AS players,
          (SELECT count(*) FROM pets WHERE died_at IS NULL)::int AS pets,
          (SELECT count(*) FROM feedback WHERE NOT read)::int AS unread,
          (SELECT count(*) FROM players WHERE last_seen > now() - interval '2 minutes')::int AS online,
          (SELECT count(DISTINCT actor_id) FROM care_events WHERE (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date)::int AS active_today,
          (SELECT count(DISTINCT actor_id) FROM care_events WHERE created_at > now() - interval '7 days')::int AS active_7d,
          (SELECT count(*) FROM players WHERE (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date)::int AS new_today,
          (SELECT count(*) FROM players WHERE created_at > now() - interval '7 days')::int AS new_7d,
          (SELECT COALESCE(sum(coins),0) FROM pets WHERE died_at IS NULL)::int AS coins,
          (SELECT count(*) FROM friendships WHERE status='accepted')::int AS friendships,
          (SELECT count(*) FROM push_subs)::int AS reminders,
          (SELECT count(*) FROM players WHERE banned)::int AS banned`;
        const species = await sql`SELECT species, count(*)::int AS n FROM pets WHERE died_at IS NULL GROUP BY 1 ORDER BY 2 DESC`;
        const days = await sql`WITH d AS (SELECT generate_series((now() AT TIME ZONE 'America/Sao_Paulo')::date - 13, (now() AT TIME ZONE 'America/Sao_Paulo')::date, '1 day')::date AS day)
          SELECT to_char(d.day,'DD/MM') AS day,
            (SELECT count(*) FROM players p WHERE (p.created_at AT TIME ZONE 'America/Sao_Paulo')::date = d.day)::int AS signups,
            (SELECT count(DISTINCT actor_id) FROM care_events c WHERE (c.created_at AT TIME ZONE 'America/Sao_Paulo')::date = d.day)::int AS active
          FROM d ORDER BY d.day`;
        const online = await sql`SELECT a.id, COALESCE(NULLIF(a.nickname,''), split_part(a.display_name,' ',1)) AS name, t.name AS pet_name, t.species FROM players a LEFT JOIN pets t ON t.owner_id=a.id AND t.died_at IS NULL WHERE a.last_seen > now() - interval '2 minutes' ORDER BY a.last_seen DESC LIMIT 30`;
        return res.json({ ...n, species, days, onlineList: online });
      }
      if (view === 'players') {
        const q = clean(String(req.query?.q || ''), 40), filter = String(req.query?.filter || ''), page = int(req.query?.page || 0, 0, 1000) || 0, like = '%' + q.replace(/[%_\\]/g, m => '\\' + m) + '%';
        const rows = await sql`SELECT a.id, a.nickname, a.display_name, a.created_at, GREATEST(a.last_seen, (SELECT max(s.last_seen) FROM sessions s WHERE s.google_subject=a.google_subject)) AS last_seen, a.banned, a.last_seen > now() - interval '2 minutes' AS online,
            t.id AS pet_id, t.name AS pet_name, t.species, t.color, t.born_at, t.coins, (t.sick_since IS NOT NULL OR t.cold_since IS NOT NULL) AS sick, t.died_at,
            (SELECT count(*) FROM friendships f WHERE f.status='accepted' AND (f.requester=a.id OR f.recipient=a.id))::int AS friends,
            (SELECT count(*) FROM album x WHERE x.owner_id=a.id AND x.entry NOT LIKE 'col\_%')::int AS album
          FROM players a LEFT JOIN LATERAL (SELECT * FROM pets WHERE owner_id=a.id ORDER BY died_at NULLS FIRST, born_at DESC LIMIT 1) t ON true
          WHERE (${q} = '' OR a.nickname ILIKE ${like} OR a.display_name ILIKE ${like} OR t.name ILIKE ${like})
            AND (${filter} = '' OR (${filter} = 'online' AND a.last_seen > now() - interval '2 minutes') OR (${filter} = 'sick' AND (t.sick_since IS NOT NULL OR t.cold_since IS NOT NULL)) OR (${filter} = 'banned' AND a.banned) OR (${filter} = 'new' AND a.created_at > now() - interval '7 days'))
          ORDER BY 5 DESC NULLS LAST, a.created_at DESC LIMIT 50 OFFSET ${page * 50}`;
        return res.json({ players: rows });
      }
      if (view === 'player') {
        const id = req.query?.id; if (!uuid(id)) return res.status(400).json({ error: 'Jogador inválido' });
        const [p] = await sql`SELECT a.id, a.nickname, a.display_name, a.created_at, GREATEST(a.last_seen, (SELECT max(s.last_seen) FROM sessions s WHERE s.google_subject=a.google_subject)) AS last_seen, a.banned, a.short_code FROM players a WHERE a.id=${id}`;
        if (!p) return res.status(404).json({ error: 'Jogador não encontrado' });
        const [pet] = await sql`SELECT * FROM pets WHERE owner_id=${id} ORDER BY died_at NULLS FIRST, born_at DESC LIMIT 1`;
        const [inventory, achievements, tricks, album, friends, care, gifts, streak] = await Promise.all([
          sql`SELECT item, qty, equipped FROM inventory WHERE owner_id=${id} AND qty>0 ORDER BY item`,
          sql`SELECT id, unlocked_at FROM achievements WHERE owner_id=${id} ORDER BY unlocked_at`,
          sql`SELECT id, level FROM tricks WHERE owner_id=${id}`,
          sql`SELECT entry FROM album WHERE owner_id=${id} ORDER BY first_at`,
          sql`SELECT f.status, b.id, COALESCE(NULLIF(b.nickname,''), split_part(b.display_name,' ',1)) AS name FROM friendships f JOIN players b ON b.id = CASE WHEN f.requester=${id} THEN f.recipient ELSE f.requester END WHERE f.requester=${id} OR f.recipient=${id}`,
          sql`SELECT ce.action, ce.created_at, ce.actor_id<>${id} AS by_friend FROM care_events ce JOIN pets t ON t.id=ce.pet_id WHERE t.owner_id=${id} ORDER BY ce.created_at DESC LIMIT 25`,
          sql`SELECT g.item, g.note, g.created_at, g.recipient=${id} AS received FROM gifts g WHERE g.sender=${id} OR g.recipient=${id} ORDER BY g.created_at DESC LIMIT 15`,
          sql`SELECT streak, best, last_day FROM daily_rewards WHERE owner_id=${id}`,
        ]);
        return res.json({ player: p, pet: pet || null, inventory, achievements, tricks, album, friends, care, gifts, streak: streak[0] || null });
      }
      if (view === 'items') {
        const C = await loadCatalog(sql);
        return res.json({ builtin: Object.entries(CATALOG).map(([id, v]) => ({ id, kind: v.kind, basePrice: v.price, price: C.catalog[id].price, enabled: !C.catalog[id].disabled })), custom: Object.entries(C.custom).map(([id, v]) => ({ id, ...v })), templates: TEMPLATES, species: SPECIES });
      }
      if (view === 'events') return res.json({ events: await sql`SELECT * FROM game_events ORDER BY id DESC LIMIT 60` });
      if (view === 'feedback') {
        const rows = await sql`SELECT f.id, f.category, f.message, f.app_version, f.device, f.created_at, f.read, f.player_id,
          a.nickname, a.display_name, p.name AS pet_name, p.species
          FROM feedback f LEFT JOIN players a ON a.id=f.player_id LEFT JOIN pets p ON p.owner_id=f.player_id AND p.died_at IS NULL
          ORDER BY f.created_at DESC LIMIT 200`;
        return res.json({ feedback: rows });
      }
      if (view === 'log') return res.json({ log: await sql`SELECT * FROM admin_log ORDER BY id DESC LIMIT 150` });
      return res.status(400).json({ error: 'Visão inválida' });
    }

    if (req.method !== 'POST') return res.status(405).end();
    const a = body.action, pid = body.playerId;
    if (a === 'logout') { await sql`DELETE FROM admin_sessions WHERE token_hash=${hash(t)}`; return res.json({ ok: true }); }

    // ---- Ações em um jogador ----
    if (['coins', 'item', 'heal', 'feed', 'ban', 'delete'].includes(a)) {
      if (!uuid(pid)) return res.status(400).json({ error: 'Jogador inválido' });
      const [p] = await sql`SELECT id, google_subject, COALESCE(NULLIF(nickname,''), display_name) AS name FROM players WHERE id=${pid}`;
      if (!p) return res.status(404).json({ error: 'Jogador não encontrado' });
      const note = clean(body.note, 120) || null;
      if (a === 'coins') {
        const n = int(body.amount, -100000, 100000); if (!n) return res.status(400).json({ error: 'Quantidade inválida' });
        const r = await sql`UPDATE pets SET coins=GREATEST(0, coins + ${n}) WHERE owner_id=${pid} AND died_at IS NULL RETURNING coins`;
        if (!r.length) return res.status(409).json({ error: 'Esse jogador não tem bichinho' });
        if (n > 0) await sql`INSERT INTO gifts(sender, recipient, item, note) VALUES(NULL, ${pid}, ${'coins:' + n}, ${note})`;
        await log(sql, 'moedas', p.name, { amount: n, note });
        return res.json({ ok: true, coins: r[0].coins });
      }
      if (a === 'item') {
        const C = await loadCatalog(sql), item = String(body.item || '');
        if (!Object.hasOwn(C.catalog, item)) return res.status(400).json({ error: 'Item inválido' });
        const kind = C.catalog[item].kind;
        if (kind !== 'consumable' && (await sql`SELECT qty FROM inventory WHERE owner_id=${pid} AND item=${item}`)[0]?.qty > 0) return res.status(409).json({ error: 'O jogador já tem esse item' });
        await sql`INSERT INTO inventory(owner_id, item, qty) VALUES(${pid}, ${item}, 1) ON CONFLICT(owner_id, item) DO UPDATE SET qty=inventory.qty+1, updated_at=now()`;
        await sql`INSERT INTO gifts(sender, recipient, item, note) VALUES(NULL, ${pid}, ${item}, ${note})`;
        await log(sql, 'presente', p.name, { item, note });
        return res.json({ ok: true });
      }
      if (a === 'heal') { await sql`UPDATE pets SET sick_since=NULL, cold_since=NULL WHERE owner_id=${pid} AND died_at IS NULL`; await log(sql, 'curar', p.name, {}); return res.json({ ok: true }); }
      if (a === 'feed') { await sql`UPDATE pets SET fed_at=now(), watered_at=now(), loved_at=now() WHERE owner_id=${pid} AND died_at IS NULL`; await log(sql, 'alimentar', p.name, {}); return res.json({ ok: true }); }
      if (a === 'ban') {
        const on = !!body.banned;
        await sql`UPDATE players SET banned=${on} WHERE id=${pid}`;
        if (on) await sql`DELETE FROM sessions WHERE google_subject=${p.google_subject}`;   // sai de todos os aparelhos na hora
        await log(sql, on ? 'suspender' : 'reativar', p.name, {});
        return res.json({ ok: true });
      }
      if (a === 'delete') {
        if (body.confirm !== 'EXCLUIR') return res.status(400).json({ error: 'Confirmação necessária' });
        await deleteAccount(sql, pid, p.google_subject);
        await log(sql, 'excluir conta', p.name, {});
        return res.json({ ok: true });
      }
    }

    // ---- Loja ----
    if (a === 'item_save') {
      const kind = String(body.kind || ''), template = String(body.template || ''), name = clean(body.name, 24), icon = clean(body.icon, 8) || '🎁', description = clean(body.description, 80), price = int(body.price, 0, 9999);
      const tint = /^#[0-9a-f]{6}$/i.test(body.tint || '') ? body.tint.toLowerCase() : null;
      const species = Array.isArray(body.species) ? body.species.filter(s => SPECIES.includes(s)) : [];
      if (!TEMPLATES[kind]?.includes(template)) return res.status(400).json({ error: 'Modelo inválido' });
      if (name.length < 2 || price === null) return res.status(400).json({ error: 'Preencha nome e preço' });
      let id = typeof body.id === 'string' && /^c_[a-z0-9]{6}$/.test(body.id) ? body.id : null;
      if (id) await sql`UPDATE shop_items SET name=${name}, icon=${icon}, description=${description}, price=${price}, kind=${kind}, template=${template}, tint=${tint}, species=${species}, enabled=${body.enabled !== false}, updated_at=now() WHERE id=${id} AND NOT builtin`;
      else { id = 'c_' + randomBytes(6).toString('hex').slice(0, 6).replace(/[^a-z0-9]/g, '0'); await sql`INSERT INTO shop_items(id, builtin, name, icon, description, price, kind, template, tint, species, enabled) VALUES(${id}, false, ${name}, ${icon}, ${description}, ${price}, ${kind}, ${template}, ${tint}, ${species}, ${body.enabled !== false})`; }
      invalidateCatalog(); await log(sql, 'item salvo', name, { id, price, kind, template, tint });
      return res.json({ ok: true, id });
    }
    if (a === 'builtin_save') {
      const id = String(body.id || ''); if (!Object.hasOwn(CATALOG, id)) return res.status(400).json({ error: 'Item inválido' });
      const price = int(body.price, 0, 9999); if (price === null) return res.status(400).json({ error: 'Preço inválido' });
      await sql`INSERT INTO shop_items(id, builtin, price, enabled) VALUES(${id}, true, ${price}, ${body.enabled !== false}) ON CONFLICT(id) DO UPDATE SET price=${price}, enabled=${body.enabled !== false}, updated_at=now()`;
      invalidateCatalog(); await log(sql, 'item ajustado', id, { price, enabled: body.enabled !== false });
      return res.json({ ok: true });
    }

    // ---- Eventos, avisos e presentes para todos ----
    if (a === 'event_create') {
      const kind = String(body.kind || ''), title = clean(body.title, 60), message = clean(body.message, 240);
      const days = int(body.days ?? 3, 1, 60), mult = int(body.mult ?? 2, 2, 5);
      if (!['banner', 'bonus'].includes(kind) || title.length < 2) return res.status(400).json({ error: 'Preencha o título' });
      const [e] = await sql`INSERT INTO game_events(kind, title, message, data, ends_at) VALUES(${kind}, ${title}, ${message}, ${JSON.stringify(kind === 'bonus' ? { mult } : {})}::jsonb, now() + make_interval(days => ${days})) RETURNING id`;
      await log(sql, kind === 'bonus' ? 'bônus criado' : 'aviso criado', title, { days, mult: kind === 'bonus' ? mult : undefined });
      return res.json({ ok: true, id: e.id });
    }
    if (a === 'feedback_read') { const id = int(body.id, 1, 1e15); await sql`UPDATE feedback SET read=${body.read !== false} WHERE id=${id}`; return res.json({ ok: true }); }
    if (a === 'feedback_delete') { const id = int(body.id, 1, 1e15); await sql`DELETE FROM feedback WHERE id=${id}`; await log(sql, 'mensagem apagada', String(id), {}); return res.json({ ok: true }); }
    if (a === 'event_end') { const id = int(body.id, 1, 1e12); await sql`UPDATE game_events SET ends_at=now() WHERE id=${id} AND (ends_at IS NULL OR ends_at > now())`; await log(sql, 'evento encerrado', String(id), {}); return res.json({ ok: true }); }
    if (a === 'gift_all') {
      const note = clean(body.note, 120) || null, coins = int(body.coins ?? 0, 0, 1000) || 0, item = body.item ? String(body.item) : '';
      const C = await loadCatalog(sql);
      if (!coins && !item) return res.status(400).json({ error: 'Escolha moedas ou um item' });
      if (item && !Object.hasOwn(C.catalog, item)) return res.status(400).json({ error: 'Item inválido' });
      let n = 0;
      if (coins) {
        n = (await sql`WITH up AS (UPDATE pets SET coins=coins+${coins} WHERE died_at IS NULL RETURNING owner_id) INSERT INTO gifts(sender, recipient, item, note) SELECT NULL, owner_id, ${'coins:' + coins}, ${note} FROM up RETURNING id`).length;
      }
      if (item) {
        const consumable = C.catalog[item].kind === 'consumable';
        const got = await sql`WITH who AS (SELECT DISTINCT owner_id FROM pets WHERE died_at IS NULL AND (${consumable} OR owner_id NOT IN (SELECT owner_id FROM inventory WHERE item=${item} AND qty>0))),
          inv AS (INSERT INTO inventory(owner_id, item, qty) SELECT owner_id, ${item}, 1 FROM who ON CONFLICT(owner_id, item) DO UPDATE SET qty=inventory.qty+1, updated_at=now() RETURNING owner_id)
          INSERT INTO gifts(sender, recipient, item, note) SELECT NULL, owner_id, ${item}, ${note} FROM inv RETURNING id`;
        n = Math.max(n, got.length);
      }
      await sql`INSERT INTO game_events(kind, title, message, data, ends_at) VALUES('gift', ${'Presente para todos'}, ${note}, ${JSON.stringify({ coins, item, players: n })}::jsonb, now())`;
      await log(sql, 'presente para todos', null, { coins, item, players: n, note });
      return res.json({ ok: true, players: n });
    }
    if (a === 'notify_all') {
      const title = clean(body.title, 60), text = clean(body.body, 160);
      if (title.length < 2 || text.length < 2) return res.status(400).json({ error: 'Preencha título e mensagem' });
      if ((await sql`SELECT 1 FROM game_events WHERE kind='notify' AND created_at > now() - interval '30 minutes'`).length) return res.status(429).json({ error: 'Espere 30 minutos entre notificações para não incomodar os jogadores' });
      const subs = await sql`SELECT endpoint, p256dh, auth FROM push_subs LIMIT 5000`;
      const r = await sendAll(sql, subs, { title, body: text });
      await sql`INSERT INTO game_events(kind, title, message, data, ends_at) VALUES('notify', ${title}, ${text}, ${JSON.stringify(r)}::jsonb, now())`;
      await log(sql, 'notificação para todos', title, r);
      return res.json({ ok: true, ...r });
    }
    return res.status(400).json({ error: 'Ação inválida' });
  } catch (e) { console.error('admin', e?.message); return res.status(500).json({ error: 'Erro no painel: ' + (e?.message || 'desconhecido').slice(0, 120) }); }
}
