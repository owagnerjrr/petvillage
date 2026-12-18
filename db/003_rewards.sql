-- Recompensa diária e conquistas (criadas automaticamente por /api/rewards na primeira chamada).
-- Mantido aqui como documentação. Não apaga nem altera dados existentes.
CREATE TABLE IF NOT EXISTS daily_rewards (owner_id uuid PRIMARY KEY REFERENCES players(id), last_day date NOT NULL, streak integer NOT NULL DEFAULT 1, best integer NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS achievements (owner_id uuid NOT NULL REFERENCES players(id), id text NOT NULL, unlocked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,id));
