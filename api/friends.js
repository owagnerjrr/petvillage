import { neon } from '@neondatabase/serverless';
import { OAuth2Client } from 'google-auth-library';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).end();
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor não configurado'});
 let sub;
 try{const token=req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];if(!token)throw Error();sub=(await new OAuth2Client(process.env.GOOGLE_CLIENT_ID).verifyIdToken({idToken:token,audience:process.env.GOOGLE_CLIENT_ID})).getPayload()?.sub;if(!sub)throw Error()}catch{return res.status(401).json({error:'Sessão inválida'})}
 const sql=neon(process.env.DATABASE_URL);
 try{
 const [me]=await sql`SELECT id,friend_code FROM players WHERE google_subject=${sub}`;
 if(!me)return res.status(409).json({error:'Inicialize sua conta primeiro'});
 if(req.method==='GET'){
 const friends=await sql`SELECT f.status,f.requester= ${me.id} AS outgoing,p.id,p.display_name,t.name AS pet_name,t.species,t.color FROM friendships f JOIN players p ON p.id=CASE WHEN f.requester=${me.id} THEN f.recipient ELSE f.requester END LEFT JOIN pets t ON t.owner_id=p.id AND t.died_at IS NULL WHERE (f.requester=${me.id} OR f.recipient=${me.id}) AND f.status<>'declined'`;
 return res.json({friendCode:me.friend_code,friends});
 }
 const {action,code,playerId}=req.body||{};
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(action==='invite'&&uuid(code)){
 const rows=await sql`INSERT INTO friendships(requester,recipient) SELECT ${me.id},id FROM players WHERE friend_code=${code} AND id<>${me.id} ON CONFLICT DO NOTHING RETURNING recipient`;
 return res.status(rows.length?201:409).json({ok:!!rows.length});
 }
 if(!uuid(playerId))return res.status(400).json({error:'Identificador inválido'});
 if(action==='accept'||action==='decline'){
 const status=action==='accept'?'accepted':'declined';
 const rows=await sql`UPDATE friendships SET status=${status} WHERE requester=${playerId} AND recipient=${me.id} AND status='pending' RETURNING requester`;
 return res.status(rows.length?200:404).json({ok:!!rows.length});
 }
 if(action==='remove'){
 const rows=await sql`DELETE FROM friendships WHERE (requester=${me.id} AND recipient=${playerId}) OR (recipient=${me.id} AND requester=${playerId}) RETURNING requester`;
 return res.json({ok:!!rows.length});
 }
 return res.status(400).json({error:'Ação inválida'});
 }catch{return res.status(500).json({error:'Falha ao acessar amizades'})}
}
