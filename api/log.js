// Duas funções numa rota só (para não criar mais uma rota na Vercel):
//  1. Relatórios automáticos de erro do jogo: vão só para o log da Vercel (Runtime Logs), sem banco
//     e sem dados pessoais — só a mensagem, a pilha, a página e o navegador.
//  2. "Enviar sugestão ou erro" (kind:'feedback'): o jogador escreve uma mensagem e ela fica guardada
//     no banco para aparecer no painel de administração. Exige login e tem limite por hora.
import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';

let ready = false;
export async function ensureFeedback(sql) {
  if (ready) return;
  await sql`CREATE TABLE IF NOT EXISTS feedback (
    id bigserial PRIMARY KEY,
    player_id uuid,
    category text NOT NULL,
    message text NOT NULL,
    app_version text,
    device text,
    created_at timestamptz NOT NULL DEFAULT now(),
    read boolean NOT NULL DEFAULT false
  )`;
  await sql`CREATE INDEX IF NOT EXISTS feedback_created ON feedback(created_at DESC)`;
  ready = true;
}

const CATS = ['erro', 'ideia', 'outro'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const b = req.body || {}, cut = (v, n) => String(v ?? '').slice(0, n);
  if (b.kind !== 'feedback') {
    console.error('[client-error]', JSON.stringify({ msg: cut(b.msg, 300), stack: cut(b.stack, 1500), where: cut(b.where, 60), url: cut(b.url, 200), ua: cut(req.headers['user-agent'], 200), v: cut(b.v, 40) }));
    return res.status(204).end();
  }
  if (!process.env.DATABASE_URL) return res.status(503).json({ error: 'Servidor não configurado' });
  const sql = neon(process.env.DATABASE_URL);
  try {
    const who = await identify(req, sql);
    if (!who?.sub) return res.status(401).json({ error: 'Entre com sua conta Google para enviar' });
    const message = String(b.message ?? '').replace(/\s+/g, ' ').trim();
    if (message.length < 3) return res.status(400).json({ error: 'Escreva um pouquinho mais' });
    if (message.length > 1000) return res.status(400).json({ error: 'Mensagem muito longa (máximo 1000 letras)' });
    const category = CATS.includes(b.category) ? b.category : 'outro';
    await ensureFeedback(sql);
    const [me] = await sql`SELECT id FROM players WHERE google_subject=${who.sub}`;
    if (!me) return res.status(409).json({ error: 'Inicialize sua conta' });
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM feedback WHERE player_id=${me.id} AND created_at > now() - interval '1 hour'`;
    if (n >= 5) return res.status(429).json({ error: 'Você já mandou várias mensagens agora. Tente de novo mais tarde 💛' });
    // Aparelho: só um resumo (sistema e navegador), nunca identificadores.
    const ua = String(req.headers['user-agent'] || '');
    const device = [/Android [\d.]+/.exec(ua)?.[0], /iPhone|iPad/.exec(ua)?.[0], /Windows NT [\d.]+/.exec(ua)?.[0], /Mac OS X/.exec(ua)?.[0], /wv\)/.test(ua) ? 'app' : /Chrome\/\d+/.exec(ua)?.[0] || /Firefox\/\d+/.exec(ua)?.[0] || /Safari/.exec(ua)?.[0]].filter(Boolean).join(' · ').slice(0, 80);
    await sql`INSERT INTO feedback(player_id, category, message, app_version, device) VALUES(${me.id}, ${category}, ${message}, ${cut(b.v, 40) || null}, ${device || null})`;
    return res.status(201).json({ ok: true });
  } catch (e) {
    console.error('[feedback]', e?.message);
    return res.status(500).json({ error: 'Não foi possível enviar agora' });
  }
}
