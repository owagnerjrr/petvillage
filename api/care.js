import { notifyFriend } from './_push.js';
import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor não configurado'});
 let sub;
 sub=(await identify(req,neon(process.env.DATABASE_URL)))?.sub;if(!sub)return res.status(401).json({error:'Sessão inválida'});
 const {petId,action}=req.body||{};
 if(typeof petId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(petId)||!['food','water','love','clean','medicine','blanket','play'].includes(action))return res.status(400).json({error:'Cuidado inválido'});
 // Brincar com o próprio animal rende 5 moedas a cada 4 horas.
 // Ração e remédio custam moedas. O dono paga com o saldo do próprio animal; um amigo
 // visitante paga com o saldo do animal dele (nunca gasta moedas alheias).
 let cost=action==='food'?3:action==='medicine'?10:0,help=null,bonus=1;
 try{
 const sql=neon(process.env.DATABASE_URL);
 // Evento de bônus criado no painel (ex.: moedas em dobro ao brincar).
 if(action==='play'){try{const [ev]=await sql`SELECT max(LEAST(5,GREATEST(1,(data->>'mult')::int))) AS m FROM game_events WHERE kind='bonus' AND starts_at<=now() AND (ends_at IS NULL OR ends_at>now())`;bonus=ev?.m||1}catch{bonus=1}}
 // Rede de proteção para o dono: a 1ª ração do dia é grátis, e o remédio sai de graça uma vez por semana
 // quando o bichinho está doente e o dono tem menos de 10 moedas (ninguém fica sem poder cuidar).
 if(cost>0){
  const [o]=await sql`SELECT p.owner_id=a.id AS own,p.coins,p.sick_since IS NOT NULL OR p.cold_since IS NOT NULL AS sick,a.id AS aid,to_char(now() AT TIME ZONE 'America/Sao_Paulo','IYYY-IW') AS wk,
   NOT EXISTS(SELECT 1 FROM care_events ce WHERE ce.pet_id=p.id AND ce.actor_id=a.id AND ce.action='food' AND (ce.created_at AT TIME ZONE 'America/Sao_Paulo')::date=(now() AT TIME ZONE 'America/Sao_Paulo')::date) AS first_food
   FROM pets p,players a WHERE p.id=${petId} AND a.google_subject=${sub}`;
  if(o?.own&&action==='food'&&o.first_food){cost=0;help='food'}
  if(o?.own&&action==='medicine'&&o.sick&&o.coins<10){
   await sql`CREATE TABLE IF NOT EXISTS achievements (owner_id uuid NOT NULL REFERENCES players(id),id text NOT NULL,unlocked_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,id))`;
   if((await sql`INSERT INTO achievements(owner_id,id) VALUES(${o.aid},${'socorro_'+o.wk}) ON CONFLICT DO NOTHING RETURNING id`).length){cost=0;help='medicine'}}
 }
 const rows=await sql`WITH actor AS (SELECT id FROM players WHERE google_subject=${sub}),
 eligible AS (
 SELECT p.id,a.id AS actor_id,p.owner_id=a.id AS own FROM pets p CROSS JOIN actor a WHERE p.id=${petId} AND p.died_at IS NULL AND (p.owner_id=a.id OR (EXISTS(SELECT 1 FROM friendships f WHERE f.status='accepted' AND ((f.requester=a.id AND f.recipient=p.owner_id) OR (f.recipient=a.id AND f.requester=p.owner_id))) AND EXISTS(SELECT 1 FROM visits v WHERE v.visitor_id=a.id AND v.host_id=p.owner_id AND v.expires_at>now()))) FOR UPDATE OF p
 ), payer AS (
 UPDATE pets q SET coins=q.coins-${cost} FROM eligible e
 WHERE ${cost}>0 AND NOT e.own AND q.owner_id=e.actor_id AND q.died_at IS NULL AND q.coins>=${cost}
 RETURNING q.coins
 ), changed AS (
 UPDATE pets p SET
 coins=CASE WHEN e.own THEN p.coins-${cost}+CASE WHEN ${action}='play' AND NOT EXISTS(SELECT 1 FROM care_events ce WHERE ce.pet_id=p.id AND ce.actor_id=e.actor_id AND ce.action='play' AND ce.created_at>now()-interval '4 hours') THEN ${5*bonus} ELSE 0 END ELSE p.coins END,
 fed_at=CASE WHEN ${action}='food' THEN now() ELSE p.fed_at END,
 watered_at=CASE WHEN ${action}='water' THEN now() ELSE p.watered_at END,
 loved_at=CASE WHEN ${action} IN ('love','play') THEN now() ELSE p.loved_at END,
 cleaned_at=CASE WHEN ${action}='clean' THEN now() ELSE p.cleaned_at END,
 sick_since=CASE WHEN ${action}='medicine' THEN NULL ELSE p.sick_since END,
 cold_since=CASE WHEN ${action}='blanket' AND NOT p.blanket THEN NULL ELSE p.cold_since END,
 blanket=CASE WHEN ${action}='blanket' THEN NOT p.blanket ELSE p.blanket END
 FROM eligible e WHERE p.id=e.id AND (${cost}=0 OR (e.own AND p.coins>=${cost}) OR (NOT e.own AND EXISTS(SELECT 1 FROM payer)))
 RETURNING p.*,e.actor_id
 ), logged AS (
 INSERT INTO care_events(pet_id,actor_id,action) SELECT id,actor_id,${action} FROM changed WHERE died_at IS NULL RETURNING id
 ), cleaned AS (
 UPDATE waste w SET cleaned_at=now() FROM changed c WHERE w.pet_id=c.id AND w.cleaned_at IS NULL AND c.died_at IS NULL AND ${action}='clean' RETURNING w.id
 ) SELECT id,name,owner_id,died_at,fed_at,watered_at,loved_at,cleaned_at,sick_since,cold_since,blanket,coins,(SELECT coins FROM payer LIMIT 1) AS payer_coins FROM changed`;
 if(!rows.length){
 if(cost>0){const [bal]=await sql`SELECT p.coins FROM pets p JOIN players a ON a.id=p.owner_id WHERE a.google_subject=${sub} AND p.died_at IS NULL`;if(bal&&bal.coins<cost)return res.status(402).json({error:'Moedas insuficientes'})}
 return res.status(403).json({error:'Animal indisponível ou acesso não autorizado'});
 }
 const {payer_coins,...pet}=rows[0];
 if(pet.died_at)return res.status(410).json({error:'O bichinho já partiu',pet});
 try{const [a]=await sql`SELECT id,coalesce(to_jsonb(players)->>'nickname','Um amigo') AS nick FROM players WHERE google_subject=${sub}`;
  if(a&&a.id!==pet.owner_id){const what={food:'deu comida para',water:'deu água para',love:'fez carinho em',clean:'limpou o jardim de',medicine:'deu remédio para',blanket:'cuidou do cobertor de',play:'brincou com'}[action];
   await notifyFriend(sql,pet.owner_id,`💛 ${a.nick} ${what} ${pet.name}`,'Seus amigos estão cuidando do seu bichinho. Venha agradecer!','cuidado')}}catch{}
 return res.json({ok:true,pet,payerCoins:payer_coins,help});
 }catch{return res.status(500).json({error:'Não foi possível realizar o cuidado'})}
}
