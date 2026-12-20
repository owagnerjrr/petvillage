import webpush from 'web-push';
// Partes do Web Push usadas pela rota de lembretes e pelo painel de administração.
let ready = false, keys = null;
export async function migrate(sql) {
  if (ready) return;
  await sql`CREATE TABLE IF NOT EXISTS push_keys (id integer PRIMARY KEY CHECK (id = 1), public_key text NOT NULL, private_key text NOT NULL)`;
  await sql`CREATE TABLE IF NOT EXISTS push_subs (endpoint text PRIMARY KEY, owner_id uuid NOT NULL REFERENCES players(id), p256dh text NOT NULL, auth text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), last_sent timestamptz)`;
  await sql`ALTER TABLE push_subs ADD COLUMN IF NOT EXISTS sent_day date`;
  await sql`ALTER TABLE push_subs ADD COLUMN IF NOT EXISTS sent_n integer NOT NULL DEFAULT 0`;
  ready = true;
}
export async function vapid(sql) {
  if (keys) return keys;
  let [k] = await sql`SELECT public_key, private_key FROM push_keys WHERE id = 1`;
  if (!k) { const g = webpush.generateVAPIDKeys(); await sql`INSERT INTO push_keys(id, public_key, private_key) VALUES(1, ${g.publicKey}, ${g.privateKey}) ON CONFLICT DO NOTHING`; [k] = await sql`SELECT public_key, private_key FROM push_keys WHERE id = 1`; }
  return (keys = k);
}
export const okUrl = v => { try { const u = new URL(v); return u.protocol === 'https:' && v.length < 1000; } catch { return false; } };
export const b64 = v => typeof v === 'string' && /^[A-Za-z0-9_\-=]{8,200}$/.test(v);

export function message(r, evening) {
  const n = r.name;
  if (r.sick) return [n + ' está doente 🤒', 'Dê remédio para ele melhorar. Se faltar moeda, o remédio de emergência sai de graça.'];
  if (r.hungry) return [n + ' está com fome 🍗', 'A primeira ração do dia é grátis!'];
  if (r.thirsty) return [n + ' está com sede 💧', 'Venha dar água para ele.'];
  if (r.dirty) return ['Hora de limpar o jardim 🧹', n + ' fez sujeira e está esperando você.'];
  if (r.away && evening) return [n + ' sente sua falta 💛', 'Venha fazer um carinho e ver as missões de hoje.'];
  return null;
}

// Envia uma notificação para uma lista de inscrições; remove as que não existem mais.
export async function sendAll(sql, subs, payload) {
  const k = await vapid(sql); webpush.setVapidDetails('https://petvillage.vercel.app', k.public_key, k.private_key);
  let sent = 0, gone = 0;
  for (const r of subs) {
    try { await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, JSON.stringify(payload), { TTL: 6 * 3600 }); sent++; }
    catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) { gone++; await sql`DELETE FROM push_subs WHERE endpoint = ${r.endpoint}`; } }
  }
  return { sent, gone };
}
