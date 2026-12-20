// Autenticação compartilhada pelas rotas da API.
// Aceita a chave de sessão do jogo ("pv_...", criada em /api/session depois do login com Google)
// ou, por compatibilidade, o token do Google diretamente.
// Arquivos que começam com "_" não viram rotas na Vercel.
import { OAuth2Client } from 'google-auth-library';
import { createHash, randomBytes } from 'node:crypto';

export const SESSION_DAYS = 365;
const hash = t => createHash('sha256').update(t).digest('hex');

let sessionsReady = false;   // a tabela só é conferida uma vez por instância (menos consultas ao banco)
export async function ensureSessions(sql) {
  if (sessionsReady) return;
  await sql`CREATE TABLE IF NOT EXISTS sessions (
    token_hash text PRIMARY KEY,
    google_subject text NOT NULL,
    display_name text,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL
  )`;
  sessionsReady = true;
}

export async function verifyGoogle(idToken) {
  const t = await new OAuth2Client(process.env.GOOGLE_CLIENT_ID).verifyIdToken({ idToken, audience: process.env.GOOGLE_CLIENT_ID });
  const p = t.getPayload();
  if (!p?.sub) throw Error('Invalid identity');
  return { sub: p.sub, name: p.name || null, email: p.email || null, emailVerified: !!p.email_verified };   // e-mail só é usado para conferir o administrador; não é guardado
}

export const bearer = req => req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1] || null;

// Devolve {sub, name} ou null.
export async function identify(req, sql) {
  const token = bearer(req);
  if (!token) return null;
  if (token.startsWith('pv_')) {
    try {
      await ensureSessions(sql);
      // A validade é renovada a cada uso: quem joga não precisa entrar de novo.
      // Só escreve no banco quando a última renovação tem mais de 10 minutos (economiza escrita a cada consulta).
      const h = hash(token);
      const [s] = await sql`SELECT google_subject, display_name, last_seen<now()-interval '10 minutes' AS stale
        FROM sessions WHERE token_hash=${h} AND expires_at>now()`;
      if (!s) return null;
      if (s.stale) await sql`UPDATE sessions SET last_seen=now(), expires_at=now()+make_interval(days=>${SESSION_DAYS}) WHERE token_hash=${h}`;
      return { sub: s.google_subject, name: s.display_name };
    } catch { return null; }
  }
  try { return await verifyGoogle(token); } catch { return null; }
}

export async function createSession(sql, who) {
  await ensureSessions(sql);
  const token = 'pv_' + randomBytes(32).toString('base64url');
  await sql`INSERT INTO sessions(token_hash, google_subject, display_name, expires_at)
    VALUES(${hash(token)}, ${who.sub}, ${who.name}, now()+make_interval(days=>${SESSION_DAYS}))`;
  return token;
}

export async function endSession(sql, req) {
  const token = bearer(req);
  if (!token?.startsWith('pv_')) return;
  await ensureSessions(sql);
  await sql`DELETE FROM sessions WHERE token_hash=${hash(token)}`;
}
