// Exclusão da própria conta (pedido do jogador, com confirmação no jogo).
// Apaga somente os dados de quem está logado: animais, moedas, itens, conquistas,
// amizades, visitas, histórico de cuidados e sessões. Não toca em dados de outros jogadores.
import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
import { deleteAccount } from './_delete.js';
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
    await deleteAccount(sql, me?.id, who.sub);
    return res.status(200).json({ ok: true });
  } catch (e) { console.error('[account-delete]', e?.message); return res.status(500).json({ error: 'Não foi possível excluir a conta agora' }); }
}
