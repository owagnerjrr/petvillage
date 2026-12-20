-- Painel de administração (criado automaticamente pelo servidor; só adiciona, não apaga nada).
CREATE TABLE IF NOT EXISTS admin_sessions (token_hash text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS admin_log (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), action text NOT NULL, target text, detail jsonb);
CREATE TABLE IF NOT EXISTS game_events (id bigserial PRIMARY KEY, kind text NOT NULL, title text, message text, data jsonb NOT NULL DEFAULT '{}', starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS shop_items (id text PRIMARY KEY, builtin boolean NOT NULL DEFAULT false, name text, icon text, description text, price integer, kind text, template text, tint text, species text[], enabled boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE players ADD COLUMN IF NOT EXISTS banned boolean NOT NULL DEFAULT false;
ALTER TABLE players ADD COLUMN IF NOT EXISTS last_seen timestamptz;
ALTER TABLE gifts ALTER COLUMN sender DROP NOT NULL;   -- presentes da "Equipe Pet Village"
ALTER TABLE gifts ADD COLUMN IF NOT EXISTS note text;
