-- Sessões de login que duram (criada automaticamente por api/_auth.js no primeiro uso).
-- Só o hash SHA-256 da chave é guardado; a chave em si fica apenas no aparelho do jogador.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  google_subject text NOT NULL,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
