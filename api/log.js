// Recebe relatórios de erro do jogo e os grava no log da Vercel (Runtime Logs).
// Não usa banco nem guarda dados pessoais: só a mensagem, a pilha, a página e o navegador.
export default function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 const b=req.body||{},cut=(v,n)=>String(v??'').slice(0,n);
 console.error('[client-error]',JSON.stringify({msg:cut(b.msg,300),stack:cut(b.stack,1500),where:cut(b.where,60),url:cut(b.url,200),ua:cut(req.headers['user-agent'],200),v:cut(b.v,40)}));
 return res.status(204).end();
}
