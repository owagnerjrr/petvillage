-- Inventário da loja (criado automaticamente por /api/shop na primeira chamada).
-- Mantido aqui apenas como documentação. Não apaga nem altera dados existentes.
CREATE TABLE IF NOT EXISTS inventory (
 owner_id uuid NOT NULL REFERENCES players(id),
 item text NOT NULL,
 qty integer NOT NULL DEFAULT 0 CHECK(qty>=0),
 equipped boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,item)
);
