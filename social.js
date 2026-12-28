import {drawPet} from './sprites.js';
export function setupSocial({onReactions=()=>{},onDecor=()=>{},giftOptions=()=>[],getPet,onPet,onVisitors,onCareTarget,onLogin,onLogout=()=>{},onAccountDeleted=()=>{},onEvent=()=>{},onKartInvite=()=>{},onHostOnline=()=>{}}){
const sheet=document.createElement('section');sheet.hidden=true;document.querySelector('main').append(sheet);
// Sessão que dura: depois de entrar com o Google uma vez, a chave fica salva neste aparelho
// e o jogo entra sozinho. Ela só é apagada quando a pessoa toca em "Sair da conta".
const KEY='pv-session';
let token='',me=null,host=null,timer=null;try{token=localStorage.getItem(KEY)||''}catch{}
const keep=t=>{token=t;try{t?localStorage.setItem(KEY,t):localStorage.removeItem(KEY)}catch{}};
// Links das páginas legais (abrem no navegador, fora do jogo).
const legal=(pre)=>{const p=document.createElement('p');p.className='legal';const a=(t,h)=>{const x=document.createElement('a');x.textContent=t;x.href=h;x.target='_blank';x.rel='noopener';return x};p.append(pre||'',a('Termos de uso','/termos'),' e a ',a('Política de privacidade','/privacidade'),'.');return p};
const el=(tag,txt)=>{let e=document.createElement(tag);e.textContent=txt;return e};
const button=(txt,fn)=>{let b=el('button',txt);b.onclick=async()=>{try{await fn()}catch(e){sheet.append(el('p',e.message))}};return b};
async function api(path,body){let r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});let j=await r.json().catch(()=>({}));if(r.status===401&&token){reset();open(true).catch(()=>{});throw Error('Entre novamente com Google')}if(!r.ok)throw Error(j.error||'Não foi possível concluir');return j}
function reset(){keep('');me=null;host=null;clearTimeout(timer);timer=null;onVisitors([]);onReactions([],null,false);onCareTarget(null);onLogout()}
async function deleteAccount(){
 const word=prompt('Isso apaga para sempre o seu bichinho, moedas, itens, conquistas e amigos. Não dá para desfazer.\n\nPara confirmar, digite EXCLUIR:');
 if((word||'').trim().toUpperCase()!=='EXCLUIR')return;
 let r=await fetch('/api/account',{method:'DELETE',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({confirm:'EXCLUIR'})});let j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Não foi possível excluir a conta');
 try{localStorage.removeItem('petvillage-v1')}catch{}reset();onAccountDeleted();await open(true)}
async function logout(){if(!confirm('Sair da conta neste aparelho? Para voltar, é só entrar com Google de novo.'))return;try{await fetch('/api/session',{method:'DELETE',headers:{Authorization:'Bearer '+token}})}catch{}reset();await open(true)}
// Apelido: escolhido no primeiro acesso (sugere o primeiro nome) e editável na tela de Amigos.
function askNickname(force){return new Promise(done=>{if(document.querySelector('.nickbox'))return done();
 const box=el('div','');box.className='nickbox';const card=el('div','');
 const input=el('input','');input.maxLength=16;input.value=me?.nickname||(me?.display_name||'').split(' ')[0].slice(0,16);
 const msg=el('small','');const save=button('Salvar',async()=>{try{const r=await api('pet',{nickname:input.value});me=r.player;box.remove();done()}catch(e){msg.textContent=e.message}});
 card.append(el('h2',force?'Trocar apelido':'Como os amigos vão te chamar?'),el('p','Esse é o nome que aparece para os seus amigos no jogo. Seu nome completo do Google não é mostrado.'),input,msg,save);
 if(force)card.append(button('Cancelar',()=>{box.remove();done()}));
 box.append(card);document.body.append(box);setTimeout(()=>input.focus(),50)})}
async function afterLogin(initial){let j=await api('pet');me=j.player;if(!j.pet&&getPet()&&!getPet().id){let p=getPet();j=await api('pet',{name:p.name,species:({Gato:'cat',Cachorro:'dog',Raposa:'fox',Coelho:'rabbit',Hamster:'hamster',Calopsita:'cockatiel',Morcego:'bat'})[p.species],color:p.color})}if(j.pet)onPet(j.pet);else onPet(null);onLogin?.();if(!me.nickname)askNickname(false);if(initial)api('friends').then(g=>{if(g.gifts?.length)onEvent('gifts',g.gifts)}).catch(()=>{});if(initial)sheet.hidden=true;else await list();await sync();loop()}
// Consulta o jardim a cada 15 s (assim o convite da corrida ao vivo e as visitas chegam rápido).
let lastInput=Date.now(),company=false,paused=false;
// Visitando (ou com visita em casa) a consulta continua mesmo sem toque por até 30 min: antes parava em 5 min e a visita expirava sozinha.
// Com a tela aberta, nunca para de vez: sem toque há 5 min passa a consultar a cada 45 s (antes parava e quem estava
// só olhando o jardim não via o amigo chegar). Com visita, a cada 15 s. Tela escondida ou 1 h sem toque: para.
function loop(){clearTimeout(timer);if(!token||!me)return;const together=(host&&host!==me.id)||company,quiet=Date.now()-lastInput;if(document.hidden||quiet>3600000){paused=true;timer=null;return}paused=false;timer=setTimeout(()=>{sync().catch(()=>{}).finally(loop)},together||quiet<300000?15000:45000)}
function wake(){lastInput=Date.now();if(paused&&token&&me){paused=false;sync().catch(()=>{}).finally(loop)}}
for(const ev of ['pointerdown','keydown','touchstart'])addEventListener(ev,wake,{passive:true});
// Saiu do jogo durante uma visita: avisa o servidor na hora, e o bichinho volta para o próprio jardim.
// Uma olhadinha rápida em outro app (menos de 1 min) mantém a visita; mais que isso, volta para casa.
let hiddenSince=0;
function leaveNow(){if(token&&me&&host&&host!==me.id)try{fetch('/api/visits',{method:'POST',keepalive:true,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{"action":"leave"}'})}catch{}}
addEventListener('pagehide',leaveNow);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(hiddenSince&&Date.now()-hiddenSince>60000&&me&&host&&host!==me.id){host=null;paused=true}hiddenSince=0;wake()}else{hiddenSince=Date.now();loop()}});
async function sync(){if(!token)return;if(host&&host!==me.id)await api('visits',{action:'join',hostId:host});let j=await api('visits');host=j.hostId;const others=j.pets.filter(p=>p.owner_id!==me.id);company=others.length>0;onVisitors(others,host===me.id);onReactions(j.reactions||[],me.id,host!==me.id||company);onDecor(j.hostId!==me.id?(j.decor||[]):null,j.hostId!==me.id?j.hostLayout||null:null);onCareTarget(host===me.id?null:j.pets.find(p=>p.owner_id===host)||null);onKartInvite(j.kartInvite||null);onHostOnline(host!==me.id?j.hostOnline:null,j.pets.find(p=>p.owner_id===host)||null)}
// Tela de amigos: seu código, convite, convites recebidos e cartões com o retrato de cada animal.
const KIND={cockatiel:'bird'},COLORS={Laranja:'#e6b37a',Cinza:'#a4a6af',Preto:'#51505b',Creme:'#e6d6b5',Caramelo:'#cf9650',Marrom:'#957768',Branco:'#e4ddd0',Ruiva:'#db7940','Ártica':'#dddcd8',Bege:'#d6c5bb',Dourado:'#c99b69',Lutino:'#eee3b8','Cara branca':'#f4f1e8',Grafite:'#777080'},SPECIES={cat:'Gato',dog:'Cachorro',fox:'Raposa',rabbit:'Coelho',hamster:'Hamster',cockatiel:'Calopsita',bat:'Morcego'};
function portrait(f){const cv=document.createElement('canvas');cv.width=64;cv.height=64;cv.className='pf';if(f.species){const k=KIND[f.species]||f.species,cx=cv.getContext('2d');cx.translate(32,36);cx.scale(.52,.52);cx.translate(-32,-36);drawPet(cx,{species:k,fur:COLORS[f.color]||'#e6b37a',light:k==='bird'?'#f6e6a0':'#f8d69d',stripe:k==='fox'?'#a44d32':k==='dog'?'#9d6637':'#b57c52',age:2,x:32,y:8,pose:'sit',facing:'front',mood:'happy',elapsed:500})}else{cv.getContext('2d').font='34px system-ui';cv.getContext('2d').fillText('🥚',14,46)}return cv}
async function list(){
 sheet.className='friends';sheet.replaceChildren(el('h2','Amigos'));
 let j=await api('friends');if(j.gifts?.length)onEvent('gifts',j.gifts);
 const shown=/^[0-9A-Z]{6}$/.test(j.friendCode)?j.friendCode.slice(0,3)+'-'+j.friendCode.slice(3):j.friendCode;const code=el('div','');code.className='fcode';const lbl=el('small','Seu código de amizade');const val=el('code',shown);code.append(lbl,val,button('Copiar',async()=>{await navigator.clipboard.writeText(shown);val.textContent='Copiado!';setTimeout(()=>val.textContent=shown,1500)}));
 // Convite por link: o amigo toca, entra com o Google e o pedido de amizade já vai sozinho.
 const link=location.origin+'/?amigo='+j.friendCode,shareBtn=button('📤 Convidar amigos',async()=>{const text='Vem cuidar de um bichinho comigo no Pet Village! 🐾 Toque no link para me adicionar:';try{if(navigator.share){await navigator.share({title:'Pet Village',text,url:link});return}}catch(e){if(e?.name==='AbortError')return}try{await navigator.clipboard.writeText(text+' '+link);shareBtn.textContent='Link copiado! Cole no WhatsApp';setTimeout(()=>shareBtn.textContent='📤 Convidar amigos',2500)}catch{onEvent('error','Não consegui copiar. Seu link: '+link)}});shareBtn.className='fshare';code.append(shareBtn);
 const inv=el('div','');inv.className='finv';let input=el('input','');input.placeholder='Código do amigo';input.autocapitalize='characters';inv.append(input,button('Convidar',async()=>{if(!input.value.trim())return;await api('friends',{action:'invite',code:input.value.trim()});await list()}));
 const nick=el('div','');nick.className='fnick';nick.append(el('small','Você aparece como'),el('strong',me?.nickname||(me?.display_name||'').split(' ')[0]),button('✏️ Trocar',async()=>{await askNickname(true);await list()}));
 sheet.append(nick,code,inv);
 // Quadro entre amigos (só aparece com pelo menos um amigo).
 const board=(j.board||[]).slice().sort((a,b)=>b.album-a.album||b.streak-a.streak||b.tricks-a.tricks);
 if(board.length>1){sheet.append(el('h3','🏆 Quadro dos amigos'));const fr=el('div','');fr.className='frank';board.forEach((r,i)=>{const d=el('div','');if(r.me)d.className='me';d.append(el('span',['🥇','🥈','🥉'][i]||(i+1)+'º'),el('span',(r.me?'Você':r.name)+(r.pet_name?' · '+r.pet_name:'')),el('small','📖 '+r.album+' · 🔥 '+r.streak+' · 🎓 '+r.tricks));fr.append(d)});const lg=el('p','📖 bichos no álbum · 🔥 dias seguidos · 🎓 truques aprendidos');lg.className='flegend';sheet.append(fr,lg)}
 const stat=Object.fromEntries((j.board||[]).map(r=>[r.id,r]));
 const groups=[['Convites para você',j.friends.filter(f=>f.status!=='accepted'&&!f.outgoing)],['Seus amigos',j.friends.filter(f=>f.status==='accepted')],['Convites enviados',j.friends.filter(f=>f.status!=='accepted'&&f.outgoing)]];
 for(const [title,fs] of groups){if(!fs.length)continue;sheet.append(el('h3',title));for(const f of fs){
  const card=el('div','');card.className='fcard';const info=el('div','');if(f.status==='pending'&&f.outgoing)info.append(el('strong','Convite enviado'),el('small','Aguardando a pessoa aceitar'));else{info.append(el('strong',f.pet_name||'Sem bichinho'),el('small',(f.species?SPECIES[f.species]+' · ':'')+'de '+f.display_name));const S=stat[f.id];if(S&&f.status==='accepted'){const x=el('small','📖 '+S.album+' · 🔥 '+S.streak+' dias · 🎓 '+S.tricks);x.className='fstats';info.append(x)}}
  const acts=el('div','');acts.className='facts';
  if(f.status==='accepted'){const g=button('🎁',()=>giftPicker(f));g.title='Mandar presente';g.className='fgift';acts.append(g)}
  if(f.status==='accepted'){const v=button(host===f.id?'Visitando':'Visitar',async()=>{await api('visits',{action:'join',hostId:f.id});host=f.id;await sync();loop();sheet.hidden=true;onEvent('visit')});if(host===f.id)v.className='on';acts.append(v)}
  else if(!f.outgoing)acts.append(button('Aceitar',async()=>{await api('friends',{action:'accept',playerId:f.id});onEvent('accept');await list()}),button('Recusar',async()=>{await api('friends',{action:'decline',playerId:f.id});await list()}));
  else acts.append(el('small','Aguardando'));
  const rm=button('✕',async()=>{if(!confirm(f.status==='pending'&&f.outgoing?'Cancelar este convite?':'Remover '+(f.pet_name||f.display_name)+' dos amigos?'))return;await api('friends',{action:'remove',playerId:f.id});await list()});rm.className='frm';rm.title='Remover';
  card.append(portrait(f),info,acts,rm);sheet.append(card)}}
 if(!j.friends.length)sheet.append(el('p','Você ainda não tem amigos no Pet Village. Compartilhe seu código para começar!'));
 const foot=el('p','');foot.className='ffoot';if(host&&host!==me.id)foot.append(button('🏡 Voltar ao meu jardim',async()=>{await api('visits',{action:'leave'});host=null;await sync();loop();sheet.hidden=true}));foot.append(button('Fechar',()=>sheet.hidden=true));const out=button('Sair da conta',logout);out.className='logout';foot.append(out);const del=button('Excluir minha conta',deleteAccount);del.className='danger';foot.append(del);sheet.append(legal('Veja os '));sheet.append(foot)}
// Presente para um amigo: escolhe o item (pago com as suas moedas) e ele chega na mochila do amigo.
function giftPicker(f){const box=el('div','');box.className='nickbox';const d=el('div','');const list=el('div','');list.className='giftlist';
 d.append(el('h2','Presente para '+(f.pet_name||f.display_name)),el('p','Você paga com as suas moedas e o presente vai direto para a mochila de '+f.display_name+'. Até 3 presentes por dia.'),list);
 const err=el('p','');err.className='gifterr';err.hidden=true;let busy=false;
 // O erro aparece dentro da própria janela (antes ficava escondido atrás dela e parecia que nada acontecia).
 for(const [id,icon,name,price] of giftOptions(f.species)){const b=el('button','');b.append(el('b',icon),el('span',name),el('small',price+' 🪙'));b.onclick=async()=>{if(busy)return;busy=true;b.disabled=true;err.hidden=true;const sm=b.querySelector('small');sm.textContent='enviando…';
  try{const r=await api('friends',{action:'gift',playerId:f.id,item:id});box.remove();onEvent('gift',{coins:r.coins,name,to:f.display_name})}
  catch(e){sm.textContent=price+' 🪙';err.textContent=e.message||'Não deu para enviar agora. Tente de novo.';err.hidden=false;if(/já tem/.test(e.message||''))b.querySelector('span').textContent=name+' (já tem)';else b.disabled=false;if(/3 presentes/.test(e.message||''))for(const x of list.querySelectorAll('button'))x.disabled=true}
  finally{busy=false}};list.append(b)}
 d.append(err);
 const x=button('Cancelar',()=>box.remove());d.append(x);box.append(d);box.onclick=e=>{if(e.target===box)box.remove()};document.body.append(box)}
async function open(initial=false){
 // Já tem sessão salva: entra direto, sem mostrar o botão do Google.
 if(token&&!me){if(!initial)sheet.hidden=false;try{await afterLogin(initial);return}catch(e){if(token)throw e}}
 sheet.hidden=false;sheet.dataset.locked=initial&&!token?'1':'';if(token){await list();return}sheet.replaceChildren(el('h2','Entre com Google'),...(initial?[]:[button('Fechar',()=>sheet.hidden=true)]));let cfg=await fetch('/api/config').then(r=>r.json());if(!cfg.googleClientId){sheet.append(el('p','Login online ainda precisa ser configurado. Tente novamente mais tarde.'));return}if(!window.google?.accounts?.id){await new Promise((resolve,reject)=>{let s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=resolve;s.onerror=reject;document.head.append(s)})}let slot=el('div','');sheet.append(slot);google.accounts.id.initialize({client_id:cfg.googleClientId,callback:async response=>{try{let r=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:response.credential})});let j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Não foi possível entrar');keep(j.token);await afterLogin(initial)}catch(e){sheet.append(el('p',e.message))}}});google.accounts.id.renderButton(slot,{theme:'outline',size:'large'});sheet.append(legal('Ao entrar, você concorda com os '))}
return {open,logout,deleteAccount,player:()=>me,react:async emoji=>{await api('visits',{action:'react',emoji});return me.id},online:()=>!!token&&!!me,friendCode:async()=>{try{return (await api('friends')).friendCode||''}catch{return ''}},call:(path,body)=>api(path,body),care:async(petId,action)=>{if(!token||!petId)return false;let j=await api('care',{petId,action});sync().catch(()=>{});return j},adopt:async(p)=>{if(!token)return;let j=await api('pet',p);onPet(j.pet)}};
}
