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
 try{
 const sql=neon(process.env.DATABASE_URL);
 const rows=await sql`WITH actor AS (SELECT id FROM players WHERE google_subject=${sub}),
 eligible AS (
 SELECT p.id,a.id AS actor_id FROM pets p CROSS JOIN actor a WHERE p.id=${petId} AND p.died_at IS NULL AND (p.owner_id=a.id OR (EXISTS(SELECT 1 FROM friendships f WHERE f.status='accepted' AND ((f.requester=a.id AND f.recipient=p.owner_id) OR (f.recipient=a.id AND f.requester=p.owner_id))) AND EXISTS(SELECT 1 FROM visits v WHERE v.visitor_id=a.id AND v.host_id=p.owner_id AND v.expires_at>now()))) FOR UPDATE OF p
 ), changed AS (
 UPDATE pets p SET
 died_at=CASE WHEN p.sick_since<=now()-interval '10 days' OR (NOT p.blanket AND p.cold_since<=now()-interval '10 days') THEN now() ELSE NULL END,
 fed_at=CASE WHEN ${action}='food' THEN now() ELSE p.fed_at END,
 watered_at=CASE WHEN ${action}='water' THEN now() ELSE p.watered_at END,
 loved_at=CASE WHEN ${action} IN ('love','play') THEN now() ELSE p.loved_at END,
 cleaned_at=CASE WHEN ${action}='clean' THEN now() ELSE p.cleaned_at END,
 sick_since=CASE WHEN ${action}='medicine' THEN NULL ELSE p.sick_since END,
 cold_since=CASE WHEN ${action}='blanket' THEN NULL ELSE p.cold_since END,
 blanket=CASE WHEN ${action}='blanket' THEN true ELSE p.blanket END
 FROM eligible e WHERE p.id=e.id RETURNING p.*,e.actor_id
 ), logged AS (
 INSERT INTO care_events(pet_id,actor_id,action) SELECT id,actor_id,${action} FROM changed WHERE died_at IS NULL RETURNING id
 ), cleaned AS (
 UPDATE waste w SET cleaned_at=now() FROM changed c WHERE w.pet_id=c.id AND w.cleaned_at IS NULL AND c.died_at IS NULL AND ${action}='clean' RETURNING w.id
 ) SELECT id,name,owner_id,died_at,fed_at,watered_at,loved_at,cleaned_at,sick_since,cold_since,blanket FROM changed`;
 if(!rows.length)return res.status(403).json({error:'Animal indisponível ou acesso não autorizado'});
 if(rows[0].died_at)return res.status(410).json({error:'O bichinho já partiu',pet:rows[0]});
 return res.json({ok:true,pet:rows[0]});
 }catch{return res.status(500).json({error:'Não foi possível realizar o cuidado'})}
}
