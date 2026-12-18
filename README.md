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

## Arquivos
- `index.html` — interface, cuidados, necessidades, laço de desenho.
- `sprites.js` — desenho das espécies e poses (inclui vistas de frente/costas).
- `brain.js` — comportamentos e rotina do animal.
- `nav.js` — obstáculos, pathfinding, física da bolinha.
- `scene.js` — cenários, céu, clima e iluminação (com cache de camadas).
- `social.js`, `api/*`, `db/schema.sql` — login, persistência e multiplayer.

Não publicar credenciais neste repositório.
