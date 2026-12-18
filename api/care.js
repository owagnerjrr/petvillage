import { neon } from '@neondatabase/serverless';
import { OAuth2Client } from 'google-auth-library';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor não configurado'});
 let sub;
 try{const token=req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];if(!token)throw Error();sub=(await new OAuth2Client(process.env.GOOGLE_CLIENT_ID).verifyIdToken({idToken:token,audience:process.env.GOOGLE_CLIENT_ID})).getPayload()?.sub;if(!sub)throw Error()}catch{return res.status(401).json({error:'Sessão inválida'})}
 const {petId,action}=req.body||{};
 if(typeof petId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(petId)||!['food','water','love','clean','medicine','blanket','play'].includes(action))return res.status(400).json({error:'Cuidado inválido'});
 // Brincar com o próprio animal rende 5 moedas a cada 4 horas.
 // Ração e remédio custam moedas. O dono paga com o saldo do próprio animal; um amigo
 // visitante paga com o saldo do animal dele (nunca gasta moedas alheias).
 const cost=action==='food'?3:action==='medicine'?10:0;
 try{
 const sql=neon(process.env.DATABASE_URL);
 const rows=await sql`WITH actor AS (SELECT id FROM players WHERE google_subject=${sub}),
 eligible AS (
 SELECT p.id,a.id AS actor_id,p.owner_id=a.id AS own FROM pets p CROSS JOIN actor a WHERE p.id=${petId} AND p.died_at IS NULL AND (p.owner_id=a.id OR (EXISTS(SELECT 1 FROM friendships f WHERE f.status='accepted' AND ((f.requester=a.id AND f.recipient=p.owner_id) OR (f.recipient=a.id AND f.requester=p.owner_id))) AND EXISTS(SELECT 1 FROM visits v WHERE v.visitor_id=a.id AND v.host_id=p.owner_id AND v.expires_at>now()))) FOR UPDATE OF p
 ), payer AS (
 UPDATE pets q SET coins=q.coins-${cost} FROM eligible e
 WHERE ${cost}>0 AND NOT e.own AND q.owner_id=e.actor_id AND q.died_at IS NULL AND q.coins>=${cost}
 RETURNING q.coins
 ), changed AS (
 UPDATE pets p SET
 coins=CASE WHEN e.own THEN p.coins-${cost}+CASE WHEN ${action}='play' AND NOT EXISTS(SELECT 1 FROM care_events ce WHERE ce.pet_id=p.id AND ce.actor_id=e.actor_id AND ce.action='play' AND ce.created_at>now()-interval '4 hours') THEN 5 ELSE 0 END ELSE p.coins END,
 died_at=CASE WHEN ${action}<>'medicine' AND (p.sick_since<=now()-interval '10 days' OR (NOT p.blanket AND p.cold_since<=now()-interval '10 days')) THEN now() ELSE NULL END,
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
 return res.json({ok:true,pet,payerCoins:payer_coins});
 }catch{return res.status(500).json({error:'Não foi possível realizar o cuidado'})}
}
