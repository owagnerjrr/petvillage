// Login que dura: troca o token do Google (válido por 1 hora) por uma chave de sessão do jogo,
// que fica salva no aparelho e se renova a cada uso. DELETE encerra a sessão (botão "Sair").
import { neon } from '@neondatabase/serverless';
import { verifyGoogle, createSession, endSession } from './_auth.js';
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.DATABASE_URL || !process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'Servidor ainda não configurado' });
  const sql = neon(process.env.DATABASE_URL);
  try {
    if (req.method === 'POST') {
      let who;
      try { who = await verifyGoogle(String(req.body?.credential || '')); } catch { return res.status(401).json({ error: 'Login do Google inválido' }); }
      try { await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS banned boolean NOT NULL DEFAULT false`; if ((await sql`SELECT banned FROM players WHERE google_subject=${who.sub}`)[0]?.banned) return res.status(403).json({ error: 'Esta conta foi suspensa. Fale com owagnerjr@gmail.com' }); } catch {}
      const token = await createSession(sql, who);
      return res.status(201).json({ token });
    }
    if (req.method === 'DELETE') { await endSession(sql, req); return res.status(204).end(); }
    return res.status(405).json({ error: 'Método inválido' });
  } catch { return res.status(500).json({ error: 'Não foi possível entrar agora' }); }
}
