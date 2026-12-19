-- Código de amizade curto (criado automaticamente por api/friends.js no primeiro uso).
-- Não altera nem apaga o código antigo (friend_code), que continua aceito nos convites.
ALTER TABLE players ADD COLUMN IF NOT EXISTS short_code text;
CREATE UNIQUE INDEX IF NOT EXISTS players_short_code ON players(short_code);
