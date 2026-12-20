import { neon } from '@neondatabase/serverless';
import { loadCatalog } from './_catalog.js';
// Configuração pública do jogo: ID do login Google, itens criados no painel e eventos/avisos ativos.
// Nada aqui é secreto.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
  const out = { googleClientId: process.env.GOOGLE_CLIENT_ID || null, items: {}, overrides: [], events: [] };
  if (process.env.DATABASE_URL) {
    try {
      const sql = neon(process.env.DATABASE_URL), C = await loadCatalog(sql);
      out.items = C.custom; out.overrides = C.overrides;
      await sql`CREATE TABLE IF NOT EXISTS game_events (id bigserial PRIMARY KEY, kind text NOT NULL, title text, message text, data jsonb NOT NULL DEFAULT '{}', starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz, created_at timestamptz NOT NULL DEFAULT now())`;
      out.events = await sql`SELECT id, kind, title, message, data, starts_at, ends_at FROM game_events WHERE kind IN ('banner','bonus') AND starts_at <= now() AND (ends_at IS NULL OR ends_at > now()) ORDER BY id DESC LIMIT 5`;
    } catch {}
  }
  res.json(out);
}
