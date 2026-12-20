import { notifyFriend } from './_push.js';
import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
import { randomInt } from 'node:crypto';
import { loadCatalog } from './_catalog.js';
// Código de amizade curto: 6 caracteres sem os que se confundem (0/O, 1/I/L). O código antigo (UUID) continua valendo.
const ABC='23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newCode=()=>Array.from({length:6},()=>ABC[randomInt(ABC.length)]).join('');
const clean=v=>typeof v==='string'?v.toUpperCase().replace(/[^0-9A-Z]/g,''):'';
let ready=false;
async function ensureShortCodes(sql){if(ready)return;await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS short_code text`;await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS nickname text`;await sql`CREATE UNIQUE INDEX IF NOT EXISTS players_short_code ON players(short_code)`;
 await sql`CREATE TABLE IF NOT EXISTS inventory (owner_id uuid NOT NULL REFERENCES players(id),item text NOT NULL,qty integer NOT NULL DEFAULT 0 CHECK(qty>=0),equipped boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,item))`;
 await sql`CREATE TABLE IF NOT EXISTS daily_rewards (owner_id uuid PRIMARY KEY REFERENCES players(id),last_day date NOT NULL,streak integer NOT NULL DEFAULT 1,best integer NOT NULL DEFAULT 1)`;
 await sql`CREATE TABLE IF NOT EXISTS album (owner_id uuid NOT NULL REFERENCES players(id),entry text NOT NULL,first_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,entry))`;
 await sql`CREATE TABLE IF NOT EXISTS tricks (owner_id uuid NOT NULL REFERENCES players(id),id text NOT NULL,level integer NOT NULL DEFAULT 0 CHECK(level BETWEEN 0 AND 5),last_at timestamptz,PRIMARY KEY(owner_id,id))`;
 await sql`CREATE TABLE IF NOT EXISTS gifts (id bigserial PRIMARY KEY,sender uuid NOT NULL REFERENCES players(id),recipient uuid NOT NULL REFERENCES players(id),item text NOT NULL,seen boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now())`;
 await sql`ALTER TABLE gifts ALTER COLUMN sender DROP NOT NULL`;await sql`ALTER TABLE gifts ADD COLUMN IF NOT EXISTS note text`;ready=true}
async function shortCodeFor(sql,me){if(me.short_code)return me.short_code;for(let k=0;k<8;k++){try{const [r]=await sql`UPDATE players SET short_code=${newCode()} WHERE id=${me.id} AND short_code IS NULL RETURNING short_code`;if(r)return r.short_code;const [x]=await sql`SELECT short_code FROM players WHERE id=${me.id}`;if(x?.short_code)return x.short_code}catch{/* código repetido: tenta outro */}}throw Error('code')}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).end();
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor não configurado'});
 let sub;
 sub=(await identify(req,neon(process.env.DATABASE_URL)))?.sub;if(!sub)return res.status(401).json({error:'Sessão inválida'});
 const sql=neon(process.env.DATABASE_URL);
 try{
 await ensureShortCodes(sql);
 const [me]=await sql`SELECT id,friend_code,short_code FROM players WHERE google_subject=${sub}`;
 if(!me)return res.status(409).json({error:'Inicialize sua conta primeiro'});
 if(req.method==='GET'){
 // Privacidade: num convite enviado e ainda não aceito, quem convidou não vê o nome nem o bichinho
 // da outra pessoa (evita descobrir nomes reais chutando códigos).
 const friends=await sql`SELECT f.status,f.requester= ${me.id} AS outgoing,p.id,
   CASE WHEN f.status='pending' AND f.requester=${me.id} THEN 'Convite enviado' ELSE COALESCE(NULLIF(p.nickname,''),split_part(p.display_name,' ',1)) END AS display_name,
   CASE WHEN f.status='pending' AND f.requester=${me.id} THEN NULL ELSE t.name END AS pet_name,
   CASE WHEN f.status='pending' AND f.requester=${me.id} THEN NULL ELSE t.species END AS species,
   CASE WHEN f.status='pending' AND f.requester=${me.id} THEN NULL ELSE t.color END AS color FROM friendships f JOIN players p ON p.id=CASE WHEN f.requester=${me.id} THEN f.recipient ELSE f.requester END LEFT JOIN pets t ON t.owner_id=p.id AND t.died_at IS NULL WHERE (f.requester=${me.id} OR f.recipient=${me.id}) AND f.status<>'declined'`;
 // Presentes recebidos que a pessoa ainda não viu (aparecem uma vez e são marcados como vistos).
 const gifts=await sql`UPDATE gifts g SET seen=true WHERE g.recipient=${me.id} AND NOT g.seen RETURNING g.item,g.note,COALESCE((SELECT COALESCE(NULLIF(s.nickname,''),split_part(s.display_name,' ',1)) FROM players s WHERE s.id=g.sender),'Equipe Pet Village 🐾') AS from_name`;
 // Quadro entre amigos: sequência de dias, bichos no álbum e truques aprendidos (só de amigos aceitos e de você).
 const ids=[me.id,...friends.filter(f=>f.status==='accepted').map(f=>f.id)];
 const stats=await sql`SELECT a.id,COALESCE(NULLIF(a.nickname,''),split_part(a.display_name,' ',1)) AS name,t.name AS pet_name,t.born_at,
   COALESCE((SELECT CASE WHEN d.last_day>=(now() AT TIME ZONE 'America/Sao_Paulo')::date-1 THEN d.streak ELSE 0 END FROM daily_rewards d WHERE d.owner_id=a.id),0)::int AS streak,
   (SELECT count(*) FROM album x WHERE x.owner_id=a.id AND x.entry NOT LIKE 'col\_%')::int AS album,(SELECT count(*) FROM tricks k WHERE k.owner_id=a.id AND k.level>=5)::int AS tricks
   FROM players a LEFT JOIN pets t ON t.owner_id=a.id AND t.died_at IS NULL WHERE a.id=ANY(${ids})`;
 return res.json({friendCode:await shortCodeFor(sql,me),friends,gifts,board:stats.map(r=>({...r,me:r.id===me.id}))});
 }
 const {action,code,playerId}=req.body||{};
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(action==='invite'){
 // Anti-spam: no máximo 20 convites pendentes por jogador.
 if((await sql`SELECT count(*)::int AS n FROM friendships WHERE requester=${me.id} AND status='pending'`)[0].n>=20)return res.status(429).json({error:'Muitos convites pendentes. Espere alguns serem aceitos.'});
 const c=clean(code);
 if(!uuid(code)&&!/^[2-9A-HJ-NP-Z]{6}$/.test(c))return res.status(400).json({error:'Código inválido: são 6 letras e números'});
 const [them]=uuid(code)?await sql`SELECT id FROM players WHERE friend_code=${code}`:await sql`SELECT id FROM players WHERE short_code=${c}`;
 if(!them)return res.status(404).json({error:'Nenhum jogador com esse código'});
 if(them.id===me.id)return res.status(400).json({error:'Esse é o seu próprio código'});
 const rows=await sql`INSERT INTO friendships(requester,recipient) VALUES(${me.id},${them.id}) ON CONFLICT DO NOTHING RETURNING recipient`;
 return res.status(rows.length?201:409).json(rows.length?{ok:true}:{error:'Vocês já são amigos ou o convite já foi enviado'});
 }
 if(!uuid(playerId))return res.status(400).json({error:'Identificador inválido'});
 if(action==='accept'||action==='decline'){
 const status=action==='accept'?'accepted':'declined';
 const rows=await sql`UPDATE friendships SET status=${status} WHERE requester=${playerId} AND recipient=${me.id} AND status='pending' RETURNING requester`;
 return res.status(rows.length?200:404).json({ok:!!rows.length});
 }
 if(action==='gift'){
 // Presente: quem manda paga com as próprias moedas; o amigo recebe na mochila. Até 3 por dia.
 const {item}=req.body||{};
 const C=await loadCatalog(sql);
 if(typeof item!=='string'||!C.giftable.includes(item))return res.status(400).json({error:'Presente inválido'});
 const friend=(await sql`SELECT EXISTS(SELECT 1 FROM friendships WHERE status='accepted' AND ((requester=${me.id} AND recipient=${playerId}) OR (recipient=${me.id} AND requester=${playerId}))) AND EXISTS(SELECT 1 FROM pets WHERE owner_id=${playerId} AND died_at IS NULL) AS ok`)[0].ok;
 if(!friend)return res.status(403).json({error:'Só dá para presentear amigos'});
 if((await sql`SELECT count(*)::int AS n FROM gifts WHERE sender=${me.id} AND created_at>now()-interval '1 day'`)[0].n>=3)return res.status(429).json({error:'Você já mandou 3 presentes hoje. Amanhã tem mais!'});
 if(C.catalog[item].kind!=='consumable'&&(await sql`SELECT qty FROM inventory WHERE owner_id=${playerId} AND item=${item}`)[0]?.qty>0)return res.status(409).json({error:'Seu amigo já tem esse item'});
 const price=C.catalog[item].price;
 const paid=await sql`UPDATE pets SET coins=coins-${price} WHERE owner_id=${me.id} AND died_at IS NULL AND coins>=${price} RETURNING coins`;
 if(!paid.length)return res.status(402).json({error:'Moedas insuficientes'});
 await sql`INSERT INTO inventory(owner_id,item,qty) VALUES(${playerId},${item},1) ON CONFLICT(owner_id,item) DO UPDATE SET qty=inventory.qty+1,updated_at=now()`;
 await sql`INSERT INTO gifts(sender,recipient,item) VALUES(${me.id},${playerId},${item})`;
 try{const [n]=await sql`SELECT coalesce(to_jsonb(a)->>'nickname','Um amigo') AS nick,(SELECT name FROM pets WHERE owner_id=${playerId} AND died_at IS NULL LIMIT 1) AS pet FROM players a WHERE a.id=${me.id}`;
  await notifyFriend(sql,playerId,`🎁 ${n.nick} mandou um presente!`,`Tem um presente para ${n.pet||'seu bichinho'} esperando na mochila.`,'presente')}catch{}
 return res.json({ok:true,coins:paid[0].coins});
 }
 if(action==='remove'){
 const rows=await sql`DELETE FROM friendships WHERE (requester=${me.id} AND recipient=${playerId}) OR (recipient=${me.id} AND requester=${playerId}) RETURNING requester`;
 return res.json({ok:!!rows.length});
 }
 return res.status(400).json({error:'Ação inválida'});
 }catch{return res.status(500).json({error:'Falha ao acessar amizades'})}
}
