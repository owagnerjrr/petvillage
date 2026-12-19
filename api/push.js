import { neon } from '@neondatabase/serverless';
import webpush from 'web-push';
import { identify } from './_auth.js';
// Notificações de verdade (chegam com o app fechado), sem serviço pago:
// - as chaves do Web Push são geradas pelo próprio servidor na primeira vez e guardadas no banco
//   (nenhum segredo vai para o navegador; só a chave pública);
// - uma vez por dia (agendamento da Vercel, 19h de Brasília) cada aparelho recebe no máximo um lembrete,
//   só se o bichinho precisar de algo ou se o dono sumiu há mais de um dia.
let ready = false, keys = null;
async function migrate(sql) {
  if (ready) return;
  await sql`CREATE TABLE IF NOT EXISTS push_keys (id integer PRIMARY KEY CHECK (id = 1), public_key text NOT NULL, private_key text NOT NULL)`;
  await sql`CREATE TABLE IF NOT EXISTS push_subs (endpoint text PRIMARY KEY, owner_id uuid NOT NULL REFERENCES players(id), p256dh text NOT NULL, auth text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), last_sent timestamptz)`;
  ready = true;
}
async function vapid(sql) {
  if (keys) return keys;
  let [k] = await sql`SELECT public_key, private_key FROM push_keys WHERE id = 1`;
  if (!k) { const g = webpush.generateVAPIDKeys(); await sql`INSERT INTO push_keys(id, public_key, private_key) VALUES(1, ${g.publicKey}, ${g.privateKey}) ON CONFLICT DO NOTHING`; [k] = await sql`SELECT public_key, private_key FROM push_keys WHERE id = 1`; }
  return (keys = k);
}
const okUrl = v => { try { const u = new URL(v); return u.protocol === 'https:' && v.length < 1000; } catch { return false; } };
const b64 = v => typeof v === 'string' && /^[A-Za-z0-9_\-=]{8,200}$/.test(v);

function message(r) {
  const n = r.name;
  if (r.sick) return [n + ' está doente 🤒', 'Dê remédio para ele melhorar. Se faltar moeda, o remédio de emergência sai de graça.'];
  if (r.hungry) return [n + ' está com fome 🍗', 'A primeira ração do dia é grátis!'];
  if (r.thirsty) return [n + ' está com sede 💧', 'Venha dar água para ele.'];
  if (r.dirty) return ['Hora de limpar o jardim 🧹', n + ' fez sujeira e está esperando você.'];
  if (r.away) return [n + ' sente sua falta 💛', 'Venha fazer um carinho e ver as missões de hoje.'];
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.DATABASE_URL) return res.status(503).json({ error: 'Servidor não configurado' });
  const sql = neon(process.env.DATABASE_URL);
  try {
    await migrate(sql);
    const run = req.method === 'GET' && (req.query?.run === '1' || String(req.url || '').includes('run=1'));
    if (run) {
      // Agendamento diário. Mesmo que alguém chame este endereço, cada aparelho recebe no máximo 1 aviso a cada 20 h.
      const secret = process.env.CRON_SECRET, auth = req.headers?.authorization || '', ua = String(req.headers?.['user-agent'] || '');
      if (secret ? auth !== 'Bearer ' + secret : !ua.startsWith('vercel-cron')) return res.status(401).json({ error: 'Não autorizado' });
      const k = await vapid(sql); webpush.setVapidDetails('https://petvillage.vercel.app', k.public_key, k.private_key);
      const rows = await sql`SELECT s.endpoint, s.p256dh, s.auth, p.name,
        (p.sick_since IS NOT NULL OR p.cold_since IS NOT NULL) AS sick, p.fed_at < now() - interval '7 hours' AS hungry, p.watered_at < now() - interval '5 hours' AS thirsty,
        EXISTS(SELECT 1 FROM waste w WHERE w.pet_id = p.id AND w.cleaned_at IS NULL) AS dirty,
        NOT EXISTS(SELECT 1 FROM care_events ce WHERE ce.actor_id = s.owner_id AND ce.created_at > now() - interval '24 hours') AS away
        FROM push_subs s JOIN pets p ON p.owner_id = s.owner_id AND p.died_at IS NULL
        WHERE s.last_sent IS NULL OR s.last_sent < now() - interval '20 hours' LIMIT 500`;
      let sent = 0, gone = 0;
      for (const r of rows) {
        const m = message(r); if (!m) continue;
        try { await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, JSON.stringify({ title: m[0], body: m[1] }), { TTL: 6 * 3600 }); sent++; await sql`UPDATE push_subs SET last_sent = now() WHERE endpoint = ${r.endpoint}`; }
        catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) { gone++; await sql`DELETE FROM push_subs WHERE endpoint = ${r.endpoint}`; } }
      }
      return res.json({ ok: true, sent, gone });
    }
    if (req.method === 'GET') return res.json({ publicKey: (await vapid(sql)).public_key });
    if (req.method !== 'POST') return res.status(405).end();
    const who = await identify(req, sql); if (!who?.sub) return res.status(401).json({ error: 'Sessão inválida' });
    const [me] = await sql`SELECT id FROM players WHERE google_subject = ${who.sub}`;
    if (!me) return res.status(409).json({ error: 'Inicialize sua conta' });
    const { action, subscription: s, endpoint } = req.body || {};
    if (action === 'subscribe') {
      if (!s || !okUrl(s.endpoint) || !b64(s.keys?.p256dh) || !b64(s.keys?.auth)) return res.status(400).json({ error: 'Inscrição inválida' });
      if ((await sql`SELECT count(*)::int AS n FROM push_subs WHERE owner_id = ${me.id}`)[0].n >= 5) await sql`DELETE FROM push_subs WHERE endpoint IN (SELECT endpoint FROM push_subs WHERE owner_id = ${me.id} ORDER BY created_at LIMIT 1)`;
      await sql`INSERT INTO push_subs(endpoint, owner_id, p256dh, auth) VALUES(${s.endpoint}, ${me.id}, ${s.keys.p256dh}, ${s.keys.auth}) ON CONFLICT(endpoint) DO UPDATE SET owner_id = ${me.id}, p256dh = ${s.keys.p256dh}, auth = ${s.keys.auth}`;
      return res.json({ ok: true });
    }
    if (action === 'unsubscribe') { if (typeof endpoint === 'string') await sql`DELETE FROM push_subs WHERE endpoint = ${endpoint} AND owner_id = ${me.id}`; return res.json({ ok: true }); }
    return res.status(400).json({ error: 'Ação inválida' });
  } catch (e) { console.error('push', e); return res.status(500).json({ error: 'Não foi possível acessar os lembretes' }); }
}
