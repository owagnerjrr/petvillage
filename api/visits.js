import { notifyFriend } from './_push.js';
import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).end();
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor não configurado'});
 let sub;
 sub=(await identify(req,neon(process.env.DATABASE_URL)))?.sub;if(!sub)return res.status(401).json({error:'Sessão inválida'});
 const sql=neon(process.env.DATABASE_URL);
 try{
 if(!globalThis.__pvSeen){await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS last_seen timestamptz`;globalThis.__pvSeen=true}
 const [me]=await sql`SELECT id,last_seen<now()-interval '1 minute' OR last_seen IS NULL AS stale FROM players WHERE google_subject=${sub}`;
 if(!me)return res.status(409).json({error:'Inicialize sua conta'});
 if(me.stale)await sql`UPDATE players SET last_seen=now() WHERE id=${me.id}`;   // quem está jogando agora (painel de administração)
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(req.method==='POST'){
 const {action,hostId}=req.body||{};
 if(action==='leave'){await sql`DELETE FROM visits WHERE visitor_id=${me.id}`;return res.json({ok:true})}
 // Reações rápidas (só emojis prontos, sem texto): valem para quem está no mesmo jardim (anfitrião e visitantes).
 if(action==='react'){const EMO=['👋','❤️','😂','🎉','😮','🐾'],emoji=req.body?.emoji;if(!EMO.includes(emoji))return res.status(400).json({error:'Reação inválida'});
  const [v]=await sql`SELECT host_id FROM visits WHERE visitor_id=${me.id} AND expires_at>now()`;const host=v?.host_id||me.id;
  if(host===me.id&&!(await sql`SELECT 1 FROM visits WHERE host_id=${me.id} AND expires_at>now() LIMIT 1`).length)return res.status(409).json({error:'Ninguém está visitando agora'});
  await sql`CREATE TABLE IF NOT EXISTS reactions (player_id uuid PRIMARY KEY REFERENCES players(id),host_id uuid NOT NULL,emoji text NOT NULL,at timestamptz NOT NULL DEFAULT now())`;
  const r=await sql`INSERT INTO reactions(player_id,host_id,emoji,at) VALUES(${me.id},${host},${emoji},now()) ON CONFLICT(player_id) DO UPDATE SET host_id=EXCLUDED.host_id,emoji=EXCLUDED.emoji,at=now() WHERE reactions.at<now()-interval '2 seconds' RETURNING at`;
  if(!r.length)return res.status(429).json({error:'Calma! Espere um pouquinho'});
  return res.json({ok:true})}
 if(action!=='join'||!uuid(hostId)||hostId===me.id)return res.status(400).json({error:'Visita inválida'});
 const [was]=await sql`SELECT 1 AS x FROM visits WHERE visitor_id=${me.id} AND host_id=${hostId}::uuid AND expires_at>now()`;
 const rows=await sql`INSERT INTO visits(visitor_id,host_id,expires_at) SELECT ${me.id},${hostId}::uuid,now()+interval '60 seconds' WHERE EXISTS(SELECT 1 FROM friendships WHERE status='accepted' AND ((requester=${me.id} AND recipient=${hostId}) OR (recipient=${me.id} AND requester=${hostId}))) AND EXISTS(SELECT 1 FROM pets WHERE owner_id=${me.id} AND died_at IS NULL) AND EXISTS(SELECT 1 FROM pets WHERE owner_id=${hostId} AND died_at IS NULL) ON CONFLICT(visitor_id) DO UPDATE SET host_id=EXCLUDED.host_id,expires_at=EXCLUDED.expires_at RETURNING host_id`;
 if(rows.length&&!was)try{const [n]=await sql`SELECT coalesce(to_jsonb(a)->>'nickname','Um amigo') AS nick,(SELECT name FROM pets WHERE owner_id=${hostId}::uuid AND died_at IS NULL LIMIT 1) AS pet,(SELECT name FROM pets WHERE owner_id=a.id AND died_at IS NULL LIMIT 1) AS mine FROM players a WHERE a.id=${me.id}`;
  if(n?.pet)await notifyFriend(sql,hostId,`👋 ${n.nick} veio visitar ${n.pet}!`,`${n.mine||'O bichinho'} está brincando no seu jardim agora. Venha ver!`,'visita')}catch{}
 return res.status(rows.length?200:403).json({ok:!!rows.length});
 }
 const [visit]=await sql`SELECT host_id FROM visits WHERE visitor_id=${me.id} AND expires_at>now() AND EXISTS(SELECT 1 FROM friendships f WHERE f.status='accepted' AND ((f.requester=${me.id} AND f.recipient=visits.host_id) OR (f.recipient=${me.id} AND f.requester=visits.host_id)))`;
 const host=visit?.host_id||me.id;
 // Quem está com o jogo aberto agora (atualizado a cada consulta, no máximo 1 vez a cada 20 s): o visitante fica sabendo se o dono está online.
 let hostOnline=null;try{if(!globalThis.__pvPresence){await sql`CREATE TABLE IF NOT EXISTS presence (player_id uuid PRIMARY KEY REFERENCES players(id),seen_at timestamptz NOT NULL DEFAULT now())`;globalThis.__pvPresence=true}
  await sql`INSERT INTO presence(player_id,seen_at) VALUES(${me.id},now()) ON CONFLICT(player_id) DO UPDATE SET seen_at=now() WHERE presence.seen_at<now()-interval '20 seconds'`;
  if(host!==me.id){const [h]=await sql`SELECT seen_at>now()-interval '45 seconds' AS online FROM presence WHERE player_id=${host}`;hostOnline=!!h?.online;
   // O dono está visitando outro jardim? Então ele não está em casa para ver quem chegou.
   const [aw]=await sql`SELECT 1 AS x FROM visits WHERE visitor_id=${host} AND expires_at>now()`;if(aw&&hostOnline)hostOnline='away'}}catch{hostOnline=null}
 const pets=await sql`SELECT p.id,p.owner_id,p.name,p.species,p.color,p.born_at,p.fed_at,p.watered_at,p.sick_since,p.cold_since,p.blanket FROM pets p WHERE p.died_at IS NULL AND (p.owner_id=${host} OR EXISTS(SELECT 1 FROM visits v JOIN friendships f ON f.status='accepted' AND ((f.requester=v.visitor_id AND f.recipient=v.host_id) OR (f.recipient=v.visitor_id AND f.requester=v.host_id)) WHERE v.visitor_id=p.owner_id AND v.host_id=${host} AND v.expires_at>now()))`;
 // Visitante que saiu do jogo (fechou, apagou a tela ou ficou sem internet) não aparece mais no jardim do amigo:
 // o bichinho dele "volta para casa" assim que ele para de dar sinal de vida (o visitante avisa a cada 15 s).
 try{const vis=[...new Set(pets.filter(x=>x.owner_id!==host&&x.owner_id!==me.id).map(x=>x.owner_id))];if(vis.length){const live=await sql`SELECT player_id FROM presence WHERE player_id = ANY(${vis}::uuid[]) AND seen_at>now()-interval '50 seconds'`;const ok=new Set(live.map(r=>r.player_id));for(let i=pets.length;i--;)if(pets[i].owner_id!==host&&pets[i].owner_id!==me.id&&!ok.has(pets[i].owner_id))pets.splice(i,1)}}catch{}
 // Acessórios que cada bichinho está usando (gorro, laço, colar...) para os amigos verem igual ao dono.
 try{const own=[...new Set(pets.map(x=>x.owner_id))];if(own.length){const eq=await sql`SELECT owner_id,item FROM inventory WHERE equipped AND qty>0 AND owner_id = ANY(${own}::uuid[])`;for(const x of pets)x.acc=eq.filter(e=>e.owner_id===x.owner_id).map(e=>e.item)}}catch{}
 // Visitando um amigo: mostra as decorações do jardim e da casa dele.
 let decor=[],hostLayout=null;if(host!==me.id){try{const [h]=await sql`SELECT house_layout FROM players WHERE id=${host}`;hostLayout=h?.house_layout||null}catch{}try{decor=(await sql`SELECT item FROM inventory WHERE owner_id=${host} AND qty>0 AND item IN ('camaluxo','flores','tapete','comedouro','laguinho','lanterna','caixa') AND NOT coalesce((to_jsonb(inventory)->>'stored')::boolean,false)`).map(r=>r.item)}catch{decor=[]}}
 let reactions=[];try{reactions=await sql`SELECT player_id AS owner_id,emoji,(extract(epoch FROM at)*1000)::bigint AS at FROM reactions WHERE host_id=${host} AND at>now()-interval '25 seconds'`}catch{reactions=[]}
 // Convite para corrida ao vivo que ainda está esperando (o jogo mostra um aviso na hora, sem precisar abrir o kart).
 let kartInvite=null;try{if(!globalThis.__pvKartCols){await sql`ALTER TABLE IF EXISTS kart_room_members ADD COLUMN IF NOT EXISTS declined boolean NOT NULL DEFAULT false`;globalThis.__pvKartCols=true}[kartInvite]=await sql`SELECT r.id::text AS id,r.track,coalesce(to_jsonb(a)->>'nickname',split_part(a.display_name,' ',1),'Um amigo') AS nick FROM kart_room_members m JOIN kart_rooms r ON r.id=m.room_id JOIN players a ON a.id=r.host_id WHERE m.player_id=${me.id} AND NOT m.joined AND NOT m.declined AND r.host_id<>${me.id} AND r.status='open' AND r.created_at>now()-interval '5 minutes' ORDER BY r.created_at DESC LIMIT 1`}catch{kartInvite=null}
 return res.json({hostId:host,pets,decor,hostLayout,reactions,kartInvite:kartInvite||null,hostOnline});
 }catch{return res.status(500).json({error:'Falha ao acessar jardim'})}
}
