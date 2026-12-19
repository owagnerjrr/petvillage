// Exclusão da própria conta (pedido do jogador, com confirmação no jogo).
// Apaga somente os dados de quem está logado: animais, moedas, itens, conquistas,
// amizades, visitas, histórico de cuidados e sessões. Não toca em dados de outros jogadores.
import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'DELETE') return res.status(405).json({ error: 'Método inválido' });
  if (!process.env.DATABASE_URL || !process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'Servidor não configurado' });
  const sql = neon(process.env.DATABASE_URL);
  const who = await identify(req, sql);
  if (!who) return res.status(401).json({ error: 'Sessão inválida' });
  if (req.body?.confirm !== 'EXCLUIR') return res.status(400).json({ error: 'Confirmação necessária' });
  try {
    const [me] = await sql`SELECT id FROM players WHERE google_subject=${who.sub}`;
    const exists = async t => !!(await sql`SELECT to_regclass(${t}) AS r`)[0].r;
    const id = me?.id;
    const steps = [];
    if (id) {
      steps.push(sql`DELETE FROM care_events WHERE actor_id=${id} OR pet_id IN (SELECT id FROM pets WHERE owner_id=${id})`);
      steps.push(sql`DELETE FROM waste WHERE pet_id IN (SELECT id FROM pets WHERE owner_id=${id})`);
      steps.push(sql`DELETE FROM visits WHERE visitor_id=${id} OR host_id=${id}`);
      steps.push(sql`DELETE FROM friendships WHERE requester=${id} OR recipient=${id}`);
      for (const t of ['inventory', 'daily_rewards', 'achievements', 'mission_claims', 'album', 'tricks']) if (await exists(t)) steps.push(sql.query(`DELETE FROM ${t} WHERE owner_id=$1`, [id]));
      if (await exists('push_subs')) steps.push(sql`DELETE FROM push_subs WHERE owner_id=${id}`);
      if (await exists('gifts')) steps.push(sql`DELETE FROM gifts WHERE sender=${id} OR recipient=${id}`);
      steps.push(sql`DELETE FROM pets WHERE owner_id=${id}`);
      steps.push(sql`DELETE FROM players WHERE id=${id}`);
    }
    if (await exists('sessions')) steps.push(sql`DELETE FROM sessions WHERE google_subject=${who.sub}`);
    // Tudo ou nada: se algo falhar, nada é apagado.
    if (sql.transaction) await sql.transaction(steps); else for (const s of steps) await s;
    return res.status(200).json({ ok: true });
  } catch (e) { console.error('[account-delete]', e?.message); return res.status(500).json({ error: 'Não foi possível excluir a conta agora' }); }
}
