import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
// Salva no servidor desde quando o animal está doente, para todos os aparelhos verem o mesmo estado.
// Só o dono pode informar. O cliente nunca adianta a data (só pode mantê-la ou adiá-la, o que é mais
// brando); a cura acontece apenas com remédio, em /api/care.
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor não configurado'});
 let sub;
 sub=(await identify(req,neon(process.env.DATABASE_URL)))?.sub;if(!sub)return res.status(401).json({error:'Sessão inválida'});
 const {petId,sickSince}=req.body||{};
 const uuid=typeof petId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(petId);
 const when=sickSince==null?null:new Date(sickSince);
 if(!uuid||(when&&(isNaN(when)||when>new Date(Date.now()+60000))))return res.status(400).json({error:'Estado inválido'});
 try{
 const sql=neon(process.env.DATABASE_URL);
 const rows=await sql`UPDATE pets p SET sick_since=CASE WHEN ${when?.toISOString()??null}::timestamptz IS NULL THEN p.sick_since WHEN p.sick_since IS NULL THEN ${when?.toISOString()??null}::timestamptz ELSE GREATEST(p.sick_since,${when?.toISOString()??null}::timestamptz) END
 FROM players a WHERE a.google_subject=${sub} AND p.owner_id=a.id AND p.id=${petId} AND p.died_at IS NULL RETURNING p.sick_since`;
 if(!rows.length)return res.status(403).json({error:'Animal indisponível'});
 return res.json({ok:true,sickSince:rows[0].sick_since});
 }catch{return res.status(500).json({error:'Não foi possível salvar o estado'})}
}
