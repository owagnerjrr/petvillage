# Pet Village

Jogo mobile-first de bichinho virtual (HTML + Canvas 2D + módulos JS), hospedado na Vercel com Neon PostgreSQL e login Google.

## Estado atual (implementado)
- Adoção com 7 espécies, cores e nome; crescimento por tempo real (filhote < 7 dias, jovem 7–29, adulto ≥ 30).
- Login Google, conta e animal no Neon, amizades por código, visitas ao jardim de amigos e cuidados em animais visitados.
- Cuidados: ração (3 moedas), remédio (10), água, carinho, limpeza, brincar e cobertor. Moedas descontadas no servidor.
- Rotina autônoma com navegação por A* (desvia de árvore, arbusto, pedras, cama, potes e vaso), vistas de lado/frente/costas.
- Bolinha com física 2D, pata que alcança a bola de verdade, até 15 interações, botes durante a perseguição.
- Sono de 3–5 min na cama (dentro de casa) ou em locais de descanso, com espreguiçar e bocejar ao acordar.
- Céu com amanhecer/dia/entardecer/noite, sol, lua, estrelas, vaga-lumes; clima real via Open-Meteo (chuva, garoa, tempestade, neve, neblina, nublado).

## Novidades
- Sons sintetizados no navegador (vozes dos 7 animais, ronronar, interface, chuva, grilos, passarinhos e música), com botões de Som e Música no menu.
- Doença salva no servidor (`/api/status`): todos os aparelhos veem o mesmo estado; remédio nunca causa morte.
- Loja (`/api/shop`): laço, chapéu, cachecol, coroa, novelo, cama luxo, canteiro de flores e petisco. A tabela `inventory` é criada automaticamente (veja `db/002_inventory.sql`).
- Tela de amigos com cartões e retrato de cada animal; tutorial na primeira vez; lembretes (com o jogo aberto em segundo plano).
- Estações do ano (hemisfério da localização, sul por padrão), passarinhos ao longe, flores ao vento, folhas e pétalas caindo.

- Recompensa diária com sequência de 7 dias e 15 conquistas (`/api/rewards`, tabelas criadas automaticamente; veja `db/003_rewards.sql`).
- Natal (1/12 a 6/1): árvore com luzes na casa, luzinhas no jardim, gorro na loja, guizos na música e presente a partir de 24/12.
- Erros no celular dos jogadores são enviados para `/api/log` e aparecem nos Runtime Logs da Vercel (`[client-error]`).

## Testes
`npm install` e `npm test` rodam: navegação, comportamento das 7 espécies, APIs (em Postgres na memória) e um teste no navegador.
O GitHub Actions roda os mesmos testes a cada push e pull request.

## Arquivos
- `index.html` — interface, cuidados, necessidades, laço de desenho.
- `sprites.js` — desenho das espécies e poses (inclui vistas de frente/costas).
- `brain.js` — comportamentos e rotina do animal.
- `nav.js` — obstáculos, pathfinding, física da bolinha.
- `scene.js` — cenários, céu, clima, estações e iluminação (com cache de camadas).
- `audio.js` — sons sintetizados (Web Audio).
- `social.js`, `api/*`, `db/schema.sql` — login, persistência e multiplayer.

Não publicar credenciais neste repositório.

## Backup do banco
O GitHub Actions (`.github/workflows/backup.yml`) faz uma cópia diária do banco, criptografada com AES-256,
guardada por 30 dias. Para ativar, crie os segredos `DATABASE_URL` e `BACKUP_PASSPHRASE` no repositório.
Para restaurar (num banco novo, nunca por cima do atual sem antes conferir):
`gpg -d petvillage-backup.sql.gz.gpg | gunzip | psql "$NOVO_DATABASE_URL"`
