-- Missões, álbum de descobertas e presentes entre amigos. Só cria tabelas novas (não altera nem apaga nada).
-- O servidor também cria estas tabelas sozinho na primeira chamada; este arquivo é a referência.
CREATE TABLE IF NOT EXISTS mission_claims (owner_id uuid NOT NULL REFERENCES players(id), id text NOT NULL, period date NOT NULL, claimed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,id,period));
CREATE TABLE IF NOT EXISTS album (owner_id uuid NOT NULL REFERENCES players(id), entry text NOT NULL, first_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,entry));
CREATE TABLE IF NOT EXISTS gifts (id bigserial PRIMARY KEY, sender uuid NOT NULL REFERENCES players(id), recipient uuid NOT NULL REFERENCES players(id), item text NOT NULL, seen boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
-- Truques e lembretes (criadas automaticamente pelo servidor).
CREATE TABLE IF NOT EXISTS tricks (owner_id uuid NOT NULL REFERENCES players(id), id text NOT NULL, level integer NOT NULL DEFAULT 0 CHECK(level BETWEEN 0 AND 5), last_at timestamptz, PRIMARY KEY(owner_id,id));
CREATE TABLE IF NOT EXISTS push_keys (id integer PRIMARY KEY CHECK (id = 1), public_key text NOT NULL, private_key text NOT NULL);
CREATE TABLE IF NOT EXISTS push_subs (endpoint text PRIMARY KEY, owner_id uuid NOT NULL REFERENCES players(id), p256dh text NOT NULL, auth text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), last_sent timestamptz);
