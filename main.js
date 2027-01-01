// Código principal do Pet Village (antes ficava dentro do index.html; separado para permitir a
// política de segurança que só aceita scripts vindos de arquivos do próprio site).
// ---------- Aviso automático de erros (vai para os logs da Vercel) ----------
const VERSION='2027-01-31';let reported=0;
window.reportError=(e,where='')=>{try{if(reported++>=5)return;const msg=String(e?.message||e),stack=String(e?.stack||'');console.error(e);fetch('/api/log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({msg,stack,where,url:location.pathname,v:VERSION}),keepalive:true}).catch(()=>{})}catch{}};
addEventListener('error',ev=>reportError(ev.error||ev.message,'window'));addEventListener('unhandledrejection',ev=>reportError(ev.reason,'promise'));
import {ACC_SLOT,drawPet} from './sprites.js';
import {setupSocial} from './social.js';
import * as N from './nav.js';
import * as Brain from './brain.js';
import {drawBackdrop,prewarmBackdrop,drawAtmosphere,props,timeState,weatherClass,isWet,weatherIcon,season,isNewYearSeason,fireworkRate,fireworkSlot,fireworkAt,isCarnival,isCarnivalSeason,LAMP_SPOT,WALLS,FLOORS,CURTAINS,setScale as setSceneScale} from './scene.js';
import * as Sound from './audio.js';
import {isXmas} from './nav.js';
import * as Wild from './critters.js';
import {openWalk,WALK_ITEMS} from './walk.js';
import {playEvolution} from './evolve.js';
// Minijogos e horta só baixam quando o jogador abre (deixa a primeira abertura mais leve).
const lazy=(file,name)=>async(...a)=>(await import(file))[name](...a);
const openMinigame=lazy('./minigame.js','openMinigame'),openKartGame=lazy('./kart.js','openKart'),openHideSeek=lazy('./hide.js','openHideSeek'),hortaUI=lazy('./horta.js','openHorta');

// ---------- Dados de adoção ----------
const species={Gato:['Laranja','Cinza','Preto','Creme'],Cachorro:['Caramelo','Marrom','Preto','Branco'],Raposa:['Ruiva','Ártica'],Coelho:['Bege','Branco','Marrom'],Hamster:['Dourado','Cinza'],Calopsita:['Cinza','Lutino','Cara branca'],Morcego:['Grafite','Marrom','Preto']},colors={Laranja:'#e6b37a',Cinza:'#a4a6af',Preto:'#51505b',Creme:'#e6d6b5',Caramelo:'#cf9650',Marrom:'#957768',Branco:'#e4ddd0',Ruiva:'#db7940',Ártica:'#dddcd8',Bege:'#d6c5bb',Dourado:'#c99b69',Lutino:'#eee3b8','Cara branca':'#a8aab3',Grafite:'#777080'};
const KIND={Gato:'cat',Cachorro:'dog',Raposa:'fox',Coelho:'rabbit',Hamster:'hamster',Calopsita:'bird',Morcego:'bat'};
const API_SPECIES={Gato:'cat',Cachorro:'dog',Raposa:'fox',Coelho:'rabbit',Hamster:'hamster',Calopsita:'cockatiel',Morcego:'bat'};
const look=k=>({light:k==='Calopsita'?'#f6e6a0':'#f8d69d',stripe:k==='Raposa'?'#a44d32':k==='Cachorro'?'#9d6637':'#b57c52'});
const H=3600000,DAY=24*H,COST={food:3,medicine:10};

if(!CanvasRenderingContext2D.prototype.roundRect)CanvasRenderingContext2D.prototype.roundRect=function(x,y,w,h){this.rect(x,y,w,h)};
// Proteção contra tela antiga guardada no celular junto com código novo: se faltar algum elemento da página,
// limpa a cópia guardada e recarrega uma vez; e nada quebra se um elemento não existir (vira um elemento "fantasma").
if(/^\?v=\d+$/.test(location.search))history.replaceState(null,'','/');   // limpa o endereço depois da recarga de correção
const missingIds=new Set(),ghost=id=>{missingIds.add(id);const g=document.createElement('div');g.id='ghost-'+id;g.hidden=true;return g},ghosts={};
const $=id=>document.getElementById(id)||(ghosts[id]??=ghost(id)),canvas=document.querySelector('canvas'),c=canvas.getContext('2d');
setTimeout(()=>{if(!missingIds.size)return;let tried=false;try{tried=sessionStorage.getItem('pv-heal')===VERSION;sessionStorage.setItem('pv-heal',VERSION)}catch{}
 if(tried){reportError(new Error('Elementos faltando mesmo depois de recarregar: '+[...missingIds].join(',')),'heal');return}
 (async()=>{try{for(const k of await caches.keys())await caches.delete(k)}catch{}location.replace('/?v='+Date.now())})()},0);
// Tela cheia em qualquer celular: o cenário tem 320×568; em telas mais compridas o chão continua para baixo
// (atrás do painel), sem faixas vazias e sem precisar rolar a página.
// Tela nítida: o desenho continua em 320 de largura lógica, mas em telas de alta densidade
// a tela interna tem o dobro de pixels (contornos, textos e curvas sem serrilhado).
let K=1,LH=568,lowRes=false;try{lowRes=localStorage.getItem('pv-sd')==='1'}catch{}
function fitCanvas(){const r=canvas.parentElement.getBoundingClientRect();if(!r.width)return;const H=Math.min(900,Math.max(568,Math.round(320*r.height/r.width))),k=!lowRes&&(devicePixelRatio||1)>=1.4?2:1;
 if(LH!==H||K!==k||canvas.height!==H*k){LH=H;K=k;canvas.width=320*K;canvas.height=LH*K;c.setTransform(K,0,0,K,0,0);c.imageSmoothingEnabled=false;setSceneScale(K)}}
fitCanvas();addEventListener('resize',fitCanvas);
let authenticated=false,social=null;let p=null;try{p=JSON.parse(localStorage.getItem('petvillage-v1'))}catch{}
function save(){localStorage.setItem('petvillage-v1',JSON.stringify(p))}
let toastTimer=0;function toast(msg,ms=2500){$('toast').textContent=msg;clearTimeout(toastTimer);if(ms)toastTimer=setTimeout(()=>$('toast').textContent='',ms)}
function options(el,a){el.replaceChildren(...a.map(v=>new Option(v,v)))}options($('species'),Object.keys(species));function palette(){options($('color'),species[$('species').value])}$('species').onchange=palette;palette();
function show(){$('adopt').hidden=!authenticated||!!p;$('nav').hidden=!authenticated||!p;$('hud').hidden=$('side').hidden=!authenticated||!p||!!p.died}show();
// Personalidade estável por animal (derivada do id ou do nome + nascimento).
function personality(){if(!p)return null;let h=2166136261;for(const ch of String(p.id||p.name+p.born)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0}const r=k=>((h>>>(k*8))&255)/255;const P={energy:r(0),curiosity:r(1),affection:r(2)};const opts=[[P.energy,'Brincalhão'],[1-P.energy,'Dorminhoco'],[P.curiosity,'Curioso'],[P.affection,'Carinhoso']].sort((a,b)=>b[0]-a[0]);P.label=opts[0][1];P.second=opts[1][1];return P}
// Idade em dias do calendário (adotou ontem = 1 dia), não em blocos de 24 h.
const ageDays=()=>{if(!p?.born)return 0;const b=new Date(p.born),n=new Date();return Math.max(0,Math.round((new Date(n.getFullYear(),n.getMonth(),n.getDate())-new Date(b.getFullYear(),b.getMonth(),b.getDate()))/DAY))},ageStage=d=>d<7?0:d<30?1:2,stageName=d=>['Filhote','Jovem','Adulto'][ageStage(d)];

$('start').onclick=async()=>{if(!authenticated)return;let name=$('petname').value.trim();if(!name){$('petname').focus();return}let now=Date.now();p={name,species:$('species').value,color:$('color').value,born:now,food:now,water:now,clean:now,love:now,coins:100};try{await social.adopt({name,species:API_SPECIES[p.species],color:p.color});save();show();maybeTour()}catch(e){p=null;toast(e.message);show()}};

// ---------- Som ----------
addEventListener('pointerdown',()=>Sound.unlock(),{capture:true});
const sndLabel=()=>{$('snd').textContent=(Sound.settings.sound?'🔊':'🔇')+' Som'};
$('snd').onclick=()=>{Sound.toggle('sound');sndLabel()};sndLabel();
const ambLabel=()=>{$('amb').textContent=Sound.settings.ambient?'🌿 Sons de ambiente: ligados':'🌿 Sons de ambiente: desligados'};$('amb').onclick=()=>{Sound.toggle('ambient');ambLabel()};ambLabel();

// ---------- Cenário e animal ----------
let indoors=!!p?.indoors,rainDismissed=false;const sceneName=()=>indoors?'house':'garden';
const motion=Brain.createPet(sceneName());
let weather={temp:null,code:0,isDay:null,at:0},coords=null;
const raining=()=>isWet(weatherClass(weather.code));
function ctxFor(t){const d=ageDays(),ts=timeState();return{feeder:sceneName()==='garden'&&hasDecor('comedouro'),scene:sceneName(),kind:KIND[p?.species||$('species').value],age:ageStage(d),raining:raining(),night:ts.night,sick:!!p?.sickSince,cold:!!p?.coldSince,personality:personality(),mood:petMood()}}

// ---------- Cuidados ----------
let lastLoveSync=0;
async function care(a){if(!authenticated||!p||p.died)return;
 if(careTarget&&careTarget.owner_id&&careTarget.id!==p.id){const gb=guestBrains.get(careTarget.id);
  if(gb&&a!=='clean'&&a!=='blanket'){const gk=careTarget.species==='cockatiel'?'bird':careTarget.species;Brain.trigger(gb,a,performance.now(),{scene:sceneName(),kind:gk,age:2,raining:raining(),night:timeState().night});({food:Sound.sfx.eat,water:Sound.sfx.drink,medicine:Sound.sfx.medicine})[a]?.();if(a==='love'||a==='play')Sound.voice(gk,2,'happy')}
  if(a==='clean')Sound.sfx.clean();if(a==='blanket')Sound.sfx.pop();
  social.care(careTarget.id,a).then(r=>{if(r?.payerCoins!=null){p.coins=r.payerCoins;save()}toast('Cuidado realizado',2000)}).catch(e=>toast(e.message));$('items').hidden=true;return}
 if(a==='medicine'&&!p.sickSince&&!p.coldSince&&!p.fluSince){toast(p.name+' está saudável. Guarde suas moedas!');return}
 const help=a==='food'&&freeFood()?'food':a==='medicine'&&emergencyMed()?'medicine':null,cost=help?0:COST[a]||0;if(p.coins<cost){toast('Moedas insuficientes');return}
 if(help==='food'){p.freeFoodDay=new Date().toDateString();toast('🍽️ Primeira ração do dia: grátis!',2500)}
 if(help==='medicine'){p.helpWeek=weekKey();toast('💊 Ajuda de emergência: o remédio saiu de graça desta vez',4000)}
 if(p.id&&(a!=='love'||Date.now()-lastLoveSync>30000)){if(a==='love')lastLoveSync=Date.now();social.care(p.id,a).then(r=>{clearTimeout(missionT);missionT=setTimeout(loadMissions,2500);if(r?.pet){if(r.pet.coins!=null)p.coins=r.pet.coins;p.covered=r.pet.blanket;save()}}).catch(e=>{if(cost){p.coins+=cost;save()}toast(e.message)})}
 p.coins-=cost;p[a]=Date.now();if(a==='play')p.funAt=Date.now();
 if(a==='play'&&Date.now()-(p.playReward||0)>=4*H){p.coins+=5;p.playReward=Date.now();toast('Brincadeira! +5 🪙',2500);Sound.sfx.coin()}
 if(a==='medicine'){if(p.sickSince)unlock('curou');p.sickSince=null;p.coldMs=0;p.coldSince=null;p.fluSince=null;p.hp=Math.max(p.hp??100,70)}
 if(a==='love'&&p.fluSince)p.hp=Math.min(100,(p.hp??100)+3);
 if(a==='play')unlock('primeira_bolinha');if(a==='love')stat('love');if(a==='clean')stat('clean');checkAch();
 if(a==='blanket'){p.covered=!p.covered;if(p.covered)p.coldSince=null}
 if(a==='clean'){p.waste=(p.waste||[]).filter(w=>(w.scene||'garden')!==sceneName());p.peeAt=p.poopAt=Date.now()}
 ({food:Sound.sfx.eat,water:Sound.sfx.drink,medicine:Sound.sfx.medicine,clean:Sound.sfx.clean,blanket:Sound.sfx.pop})[a]?.();
 if(a==='love'||a==='play')Sound.voice(KIND[p.species],ageStage(ageDays()),petMood());
 Brain.trigger(motion,a,performance.now(),ctxFor());bondAdd({love:3,play:3,food:1,water:1,clean:1,medicine:2,blanket:1}[a]||1);save();$('items').hidden=true}
const CARE_EXTRA={bath:()=>startBath(),horta:()=>openHorta(),walk:()=>{$('items').hidden=true;openWalkUI()},decor:()=>decorPick(),colors:()=>openColors(),light:()=>{$('items').hidden=true;toggleLight()}};
document.querySelectorAll('[data-care]').forEach(b=>b.onclick=()=>CARE_EXTRA[b.dataset.care]?CARE_EXTRA[b.dataset.care]():b.dataset.care==='play'&&!(careTarget&&careTarget.id!==p?.id)?playPicker():care(b.dataset.care));
$('info').onclick=()=>{if(p&&!p.died){shopTab='care';openItems()}};

// Toque: resíduos são limpos; carinho só quando o toque acerta o próprio animal.
let petTouch=null,giftSpot=null;
const giftDay=()=>{const d=new Date();return (d.getMonth()===11&&d.getDate()>=24)||(d.getMonth()===0&&d.getDate()<=6)};
function giftKey(){const d=new Date(Date.now()-10*DAY);return 'presente_'+d.getFullYear()}
async function openGift(){if(!p)return;p.ach??={};if(p.ach[giftKey()])return;try{if(social?.online()&&p.id){const r=await social.call('rewards',{action:'gift'});p.coins=r.coins;p.inv??={};p.inv.gorro=1}else{p.coins+=50;p.inv??={};p.inv.gorro=1}p.ach[giftKey()]=Date.now();save();Sound.sfx.coin();Sound.voice(KIND[p.species],ageStage(ageDays()),'happy');toast('🎁 Feliz Natal! +50 🪙 e um gorro de Natal na mochila',5000)}catch(e){toast(e.message)}}
canvas.onclick=e=>{if(!p||p.died||bath)return;if(onLamp(e)){swallowTap=false;toggleLight();return}if(swallowTap){swallowTap=false;return}let r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*320/r.width,y=(e.clientY-r.top)*LH/r.height;   /* altura lógica (com a tela em alta resolução, canvas.height é 2x e o toque no bichinho caía fora dele) */
 let i=(p.waste||[]).findIndex(w=>(w.scene||'garden')===sceneName()&&Math.hypot(w.x-x,(w.y-y)*1.3)<28);
 if(i>=0){p.waste.splice(i,1);stat('clean');checkAch();save();Sound.sfx.pop();return}
 if(giftSpot&&Math.hypot(x-giftSpot.x,y-giftSpot.y)<16){openGift();return}
 if(cakeSpot&&Math.hypot(x-cakeSpot.x,(y-(cakeSpot.y-20))*1.2)<32&&!bdayInfo()?.done){blowCandles();return}
 if(sceneName()==='garden'){const now=performance.now(),cr=wild.list.find(k=>{if(k.state==='out')return false;const q=k.type==='ants'?Wild.antHead(k):k,d=N.depthAt('garden',q.y);return Math.hypot(q.x-x,q.y-(k.z||0)*d-6-y)<20});
  if(cr){cr.spooked=now+1500;if(cr.type==='bird')Sound.sfx.tweet();else if(cr.type==='frog')Sound.sfx.croak();else Sound.sfx.tap();discover(Wild.entryOf(cr),cr.type==='ants'?{...Wild.antHead(cr),z:0}:cr);return}}
 if((onPet(x,y)||guestAt(x,y))&&!strokeDone)petHint(onPet(x,y)?null:guestAt(x,y))};
// Carinho deslizando o dedo (como no banho): passe o dedo para cima e para baixo em cima do bichinho.
// Ele fecha os olhinhos, solta coraçõezinhos de onde o dedo passa, e o carinho conta como cuidado.
const inBox=(b,x,y)=>b&&Math.abs(x-b.x)<=b.rx*1.15&&y>=b.top-10&&y<=b.bottom+6;
const onPet=(x,y)=>inBox(petTouch,x,y);
// Bichinhos de amigos (visitando ou sendo visitados) também recebem carinho.
function guestBox(v){const b=guestBrains.get(v.id);if(!b||b.hidden||b.scene!==sceneName())return null;const d=N.depthAt(sceneName(),b.fy),gr=b.fy-(b.jump||0)*d,rest=['nap','lie','roll'].includes(b.beh);return {x:b.fx+(b.dir||1)*4*d,rx:43*d,top:gr-(rest?43:84)*d,bottom:gr+3*d}}
const guestAt=(x,y)=>visitors.find(v=>inBox(guestBox(v),x,y));
const strokeOn=(x,y)=>stroke?.guest?inBox(guestBox(stroke.guest),x,y)||inBox(guestBox(stroke.guest),x,y-20):onPet(x,y)||onPet(x,y-20);
const guestLoved=new Map();
function loveGuest(v){const gb=guestBrains.get(v.id),t=performance.now();if(gb){const gk=v.species==='cockatiel'?'bird':v.species;Brain.trigger(gb,'love',t,{scene:sceneName(),kind:gk,age:2,raining:raining(),night:timeState().night,inside:indoors});Sound.voice(gk,ageStage(Math.max(0,Math.floor((Date.now()-Date.parse(v.born_at||0))/DAY))||0),'happy')}
 if(Date.now()-(guestLoved.get(v.id)||0)<60000)return;guestLoved.set(v.id,Date.now());social?.care(v.id,'love').then(()=>toast('💛 Você fez carinho em '+(v.name||'um amigo'),2200)).catch(()=>{})}
let stroke=null,strokeDone=false,hintAt=0;
function petHint(v){const n=Date.now();if(n-hintAt<6000||!p)return;hintAt=n;toast('🤚 Deslize o dedo para cima e para baixo em '+(v?.name||p.name)+' para fazer carinho',3000)}
function strokeMove(x,y){const s=stroke;if(!s)return;const dx=x-s.x,dy=y-s.y;s.x=x;s.y=y;s.at=performance.now();const d=Math.abs(dy)+Math.abs(dx)*.4;if(!strokeOn(x,y))return;s.travel+=d;s.since+=d;
 const dir=Math.sign(dy);if(dir&&s.dir&&dir!==s.dir)s.flips++;if(dir)s.dir=dir;
 if(s.since>=34&&sparks.length<40){s.since=0;sparks.push({x:x+(Math.random()-.5)*10,y:y-12,t0:performance.now(),k:'heart'})}
 if(s.travel>70&&s.flips>=1&&performance.now()-s.lastLove>2500){s.lastLove=performance.now();strokeDone=true;if(s.guest)loveGuest(s.guest);else care('love')}}
canvas.addEventListener('pointerdown',e=>{strokeDone=false;if(bath||!p||p.died||!authenticated)return;const[x,y]=bathPt(e);const guest=onPet(x,y)?null:guestAt(x,y);if(!guest&&!onPet(x,y))return;stroke={guest,x,y,travel:0,since:0,flips:0,dir:0,lastLove:-1e9,at:performance.now()};try{canvas.setPointerCapture(e.pointerId)}catch{}});
canvas.addEventListener('pointermove',e=>{if(stroke&&(e.buttons||e.pointerType==='touch'))strokeMove(...bathPt(e))});
const strokeEnd=()=>{if(stroke&&stroke.travel>12)strokeDone=true;stroke=null};
canvas.addEventListener('pointerup',strokeEnd);canvas.addEventListener('pointercancel',strokeEnd);
canvas.addEventListener('touchmove',e=>{if(stroke)e.preventDefault()},{passive:false});

// ---------- Clima ----------
try{coords=JSON.parse(localStorage.getItem('pv-weather'))}catch{}
// O código de tempo da previsão costuma marcar chuva/trovoada só porque há chance nas próximas horas.
// Aqui só vale chuva se estiver caindo água de verdade agora (precipitação medida no intervalo atual).
function realCode(cur){const code=cur.weather_code,p=cur.precipitation,wet=isWet(weatherClass(code));if(p==null)return code;
 if(wet&&p<0.1)return code>=71&&code<=86?code:(cur.cloud_cover??100)>=70?3:2;
 if(!wet&&p>=0.3&&!(code>=71&&code<=86))return p>=2?63:61;return code}
async function refreshWeather(){if(!coords)return;try{let r=await fetch('https://api.open-meteo.com/v1/forecast?latitude='+coords.lat+'&longitude='+coords.lon+'&current=temperature_2m,weather_code,is_day,precipitation,cloud_cover');if(!r.ok)throw Error();let j=await r.json(),cur=j.current;weather={temp:cur.temperature_2m,code:realCode(cur),raw:cur.weather_code,precip:cur.precipitation,isDay:cur.is_day,at:Date.now()};weatherLabel();updateHud(true)}catch{toast('Clima indisponível',3000)}}
$('weather').textContent=coords?'🌦️ Atualizar clima':'🌦️ Ativar clima local';
const WNAME={clear:'céu limpo',partly:'poucas nuvens',overcast:'nublado',fog:'neblina',drizzle:'garoa',rain:'chovendo',storm:'tempestade',snow:'neve'};
function weatherLabel(){const el=$('weather');if(!el)return;if(!coords||weather.temp===null){el.textContent='🌦️ Ativar clima local';return}const d=new Date(weather.at);el.textContent='🌦️ Clima: '+Math.round(weather.temp)+'°C, '+(WNAME[weatherClass(weather.code)]||'')+' · '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+' (toque para atualizar)'}
$('weather').onclick=()=>{if(!navigator.geolocation){toast('Localização indisponível neste aparelho');return}navigator.geolocation.getCurrentPosition(pos=>{coords={lat:Math.round(pos.coords.latitude*100)/100,lon:Math.round(pos.coords.longitude*100)/100};localStorage.setItem('pv-weather',JSON.stringify(coords));$('weather').textContent='🌦️ Atualizar clima';refreshWeather()},()=>toast('Localização não autorizada',3000))};
refreshWeather();setInterval(refreshWeather,600000);

// ---------- Necessidades, doença e morte ----------
// Regras: fome > 48 h ou sede > 36 h deixam o animal doente; frio só conta enquanto
// o jogo está aberto, com clima real abaixo de 12 °C, fora de casa e sem cobertor.
// A morte exige 10 dias de doença sem remédio E que o jogador já tenha sido avisado:
// se o aviso nunca foi visto, o jogador ganha 24 h para tratar o animal.
let lastNeeds=Date.now();
// ---------- Sono da noite ----------
// Depois das 22h (até as 6h), 5 minutos sem ninguém mexer no jogo: o bichinho vai dormir.
// Quando o jogador volta, ele aparece dormindo e acorda na frente dele (espreguiça e boceja).
const IDLE_SLEEP=5*60000,lateNight=()=>{const h=new Date().getHours();return h>=22||h<6};
let welcomeDone=false,bootSeen=null;
let lastActive=Date.now(),hiddenAt=0,arrivalSleep=!!(p&&!p.died&&p.lastSeen&&lateNight()&&Date.now()-p.lastSeen>=IDLE_SLEEP),wakeAt=0,swallowTap=false;
function wakeFromIdle(){if(motion?.idleSleep){Brain.wakeUp(motion,performance.now());swallowTap=true;setTimeout(()=>swallowTap=false,400);if(p?.lightsOff)lightsOn()}}
// ---------- Apagar a luz: o bichinho vai para a caminha e dorme até amanhecer (6h) ou até alguém mexer no jogo ----------
let lightFade=0,lightBoot=false;
const nextMorning=at=>{const d=new Date(at),m=new Date(d.getFullYear(),d.getMonth(),d.getDate(),6);if(d>=m)m.setDate(m.getDate()+1);return +m};
// Toque na lâmpada do teto (só dentro de casa e na sua própria casa).
function onLamp(e){if(!indoors||hostDecor||!p||p.died||e.target!==canvas)return false;const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*320/r.width,y=(e.clientY-r.top)*LH/r.height;return Math.hypot(x-LAMP_SPOT.x,(y-LAMP_SPOT.y)*.8)<28}
function toggleLight(){if(p?.lightsOff){lightsOn();if(motion?.idleSleep)Brain.wakeUp(motion,performance.now())}else lightsOff()}
function lightsOff(){if(!p||p.died||hostDecor)return;if(!indoors)toggleHome();p.lightsOff=Date.now();save();Sound.sfx.tap();
 const t=performance.now(),m=motion;m.chain=[];Brain.start(m,'nap',t,ctxFor());m.sleepMs=1e9;m.idleSleep=true;toast('💤 Boa noite, '+p.name+'! '+(KIND[p.species]==='bat'?'Ele vai se pendurar para dormir.':'Ele foi para a caminha.'),3200)}
function lightsOn(quiet){if(!p?.lightsOff)return;delete p.lightsOff;save();if(!quiet)Sound.sfx.tap()}
function lightTick(m,t){lightFade+=((p?.lightsOff&&indoors?1:0)-lightFade)*.06;if(lightFade<.01)lightFade=0;
 if(!p?.lightsOff)return;if(Date.now()>=nextMorning(p.lightsOff)){lightsOn(true);if(m.idleSleep)Brain.wakeUp(m,t);toast('☀️ Bom dia! '+p.name+' acordou com o dia clareando.',3500);return}
 if(lightBoot){lightBoot=false;Brain.sleepNow(m,t,ctxFor());return}   // abriu o jogo com a luz apagada: já está dormindo
 if(!m.idleSleep&&indoors&&m.beh!=='nap'&&m.beh!=='roost'){Brain.start(m,'nap',t,ctxFor());m.sleepMs=1e9;m.idleSleep=true}}
if(p?.lightsOff){if(Date.now()>=nextMorning(p.lightsOff)){delete p.lightsOff;save()}else{indoors=true;lightBoot=true}}
addEventListener('pointerdown',e=>{lastActive=Date.now();if(onLamp(e))return;wakeFromIdle()},{capture:true});
addEventListener('keydown',()=>{lastActive=Date.now();wakeFromIdle()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){hiddenAt=Date.now();if(p){p.lastSeen=hiddenAt;save()}}else{const away=hiddenAt?Date.now()-hiddenAt:0;lastActive=Date.now();if(p&&!p.died&&lateNight()&&away>=IDLE_SLEEP)arrivalSleep=true;if(Date.now()-weather.at>5*60000)refreshWeather();checkUpdate();welcomeBack(away)}});
// Atualização automática: quando sai uma versão nova do jogo, ele se recarrega sozinho ao voltar para o app
// (não precisa mais fechar o app por completo).
let codeTag=null;async function checkUpdate(){try{const tags=await Promise.all(['/','/main.js','/brain.js','/sprites.js','/scene.js','/critters.js','/social.js','/nav.js','/audio.js'].map(u=>fetch(u,{method:'HEAD',cache:'no-store'}).then(r=>r.ok?(r.headers.get('etag')||r.headers.get('last-modified')||''):''))),tag=tags.join('|');if(tags.some(x=>!x))return;/* alguma falha de rede: não decide nada agora */if(codeTag&&tag!==codeTag&&!document.querySelector('.nickbox')&&$('items').hidden){toast('✨ Nova versão do jogo, atualizando…',3000);setTimeout(()=>location.reload(),900);return}codeTag=tag}catch{}}
checkUpdate();setInterval(()=>{if(!document.hidden)checkUpdate()},20*60000);
addEventListener('pagehide',()=>{if(p){p.lastSeen=Date.now();save()}});
function nightTick(m,t,ctx){
 lightTick(m,t);if(p?.lightsOff)return;
 if(arrivalSleep){arrivalSleep=false;Brain.sleepNow(m,t,ctx);wakeAt=t+1800;return}            // voltou depois de um tempo: já está dormindo...
 if(wakeAt&&t>wakeAt){wakeAt=0;Brain.wakeUp(m,t);return}                                     // ...e acorda na frente do jogador
 if(!m.idleSleep&&!wakeAt&&lateNight()&&Date.now()-lastActive>=IDLE_SLEEP&&!Brain.isAsleep(m)&&m.beh!=='nap'&&m.beh!=='roost'&&!['food','water','medicine','potty','purr','airball','ball'].includes(m.beh)){Brain.start(m,'nap',t,ctx);m.sleepMs=1e9;m.idleSleep=true}}

// ---------- Xixi e cocô ----------
let pottyQueue=[],pottyQueuedAt=0;const POTTY_OK=new Set(['walk','explore','sit','sniff','sniffwalk','wag','stand','alert','hop','peck','scratch','seek','groom']);
const FLIER=s=>s==='Calopsita'||s==='Morcego';
function addWaste(kind,at){if(!p)return;const sp=p.species,m=motion;
 if(FLIER(sp)){if(kind==='pee')return;kind='drop'}else if(kind==='poop'&&(sp==='Coelho'||sp==='Hamster'))kind='pellets';
 const sc=sceneName(),q=at||N.nearestFree(sc,m.fx-m.dir*(FLIER(sp)?0:17),m.fy+(FLIER(sp)?6:3));
 p.waste.push({kind,x:q.x,y:q.y,scene:sc,at:Date.now()});save()}
function pottyTick(m,t,ctx){
 if(m.pottyKind&&m.beh!=='potty'&&!m.pottyDone){pottyQueue.unshift(m.pottyKind);m.pottyKind=null}       // foi interrompido: tenta de novo depois
 if(m.pottyDone){m.pottyDone=false;addWaste(m.pottyKind||'poop');m.pottyKind=null;if(!pottyQueue.length)pottyQueuedAt=0}
 if(!pottyQueue.length||m.beh==='potty')return;
 if(FLIER(p.species)||Date.now()-pottyQueuedAt>5*60000){while(pottyQueue.length)addWaste(pottyQueue.shift());pottyQueuedAt=0;return}   // aves fazem onde estão; dormindo muito tempo: acontece
 if(POTTY_OK.has(m.beh)&&!Brain.isAsleep(m)&&!m.onBed&&!m.jump){m.pottyKind=pottyQueue.shift();Brain.start(m,'potty',t,ctx)}}
const freeFood=()=>p&&p.freeFoodDay!==new Date().toDateString();
const weekKey=()=>{const d=new Date(),j=new Date(d.getFullYear(),0,1);return d.getFullYear()+'-'+Math.ceil(((d-j)/DAY+j.getDay()+1)/7)};
const emergencyMed=()=>p&&(p.sickSince||p.coldSince||p.fluSince)&&p.coins<10&&p.helpWeek!==weekKey();
const isWeak=()=>!!p?.sickSince&&Date.now()-p.sickSince>=120*H;
// ---------- Saúde que oscila, resfriadinho e "fortinho" ----------
// A barra de saúde cai devagar quando falta cuidado (fome, sede, sujeira, bagunça, carinho, diversão)
// e sobe sozinha quando está tudo em dia. Nunca abaixo de 35 por isso: doença de verdade continua
// vindo só de fome/sede/frio prolongados. Saúde baixa ou chuva podem trazer um resfriadinho leve,
// curado com remédio ou com carinho e descanso. Passeios, minijogos, petiscos e a horta deixam ele fortinho.
function hpCauses(n){const h=k=>(n-(p[k]||p.born||n))/H,c=[],add=(name,rate,over)=>{if(over>0)c.push([name,rate,over])};
 // over = há quantas horas o problema existe (só esse tempo conta, mesmo com o jogo fechado)
 add('fome',1.2,h('food')-7);add('sede',1.5,h('water')-5);
 if((p.dirt||0)>.6)add('sujeira',.6,24);const w=(p.waste||[]).length;if(w>=3)add('bagunça',.2*w,24);
 add('falta de carinho',.4,h('love')-24);add('falta de diversão',.3,Math.min(h('play'),h('funAt'))-36);return c}
const fitOn=()=>(p?.fit||0)>=.5;
function fitBump(v,why){if(!p)return;const was=fitOn();p.fit=Math.min(1,(p.fit||0)+v);p.hp=Math.min(100,(p.hp??100)+v*20);p.funAt=Date.now();if(!was&&fitOn())toast('💪 '+p.name+' está fortinho! '+why,3500);save()}
function healthTick(n,dt){p.hp??=100;p.hpAt??=n;const hrs=Math.min(72,Math.max(0,(n-p.hpAt)/H));p.hpAt=n;if(!hrs)return;
 const c=hpCauses(n),down=c.reduce((a,x)=>a+x[1]*Math.min(hrs,x[2]),0),bad=c.reduce((a,x)=>Math.max(a,Math.min(hrs,x[2])),0);
 p.hp=Math.min(100,p.hp+(2+2*(p.fit||0))*(hrs-bad));if(down)p.hp=Math.max(Math.min(p.hp,35),p.hp-down);
 p.fit=Math.max(0,(p.fit||0)-.1*hrs/24);
 if(down&&p.hp<60&&!p.sickSince&&n-(p.hpWarnAt||0)>12*H){p.hpWarnAt=n;toast(p.name+' não está se sentindo muito bem ('+c.map(x=>x[0]).slice(0,2).join(' e ')+')',5000)}
 // Resfriadinho: raro, mais provável com saúde baixa ou depois de pegar chuva; no máximo um a cada 5 dias.
 if(!p.fluSince&&!p.sickSince&&n-(p.fluLast||0)>5*DAY){let per=p.hp<50?.03:p.hp<70?.01:.002;if(raining()&&!indoors)per+=.02;per*=1-.6*(p.fit||0);
  if(Math.random()<1-Math.pow(1-per,hrs)){p.fluSince=n;p.fluLast=n;p.restMs=0;toast('🤧 '+p.name+' pegou um resfriadinho. Remédio, carinho e um soninho ajudam!',6000)}}
 if(p.fluSince){if(Brain.isAsleep(motion)||p.lightsOff)p.restMs=(p.restMs||0)+Math.min(dt,hrs*H);
  if((p.restMs>=2*H&&p.hp>=60)||(n-p.fluSince>36*H&&p.hp>=75)){p.fluSince=null;p.restMs=0;toast('😊 '+p.name+' sarou do resfriadinho!',4000);Brain.trigger(motion,'love',performance.now(),ctxFor())}}}
function healthValue(n){if(p.sickSince)return Math.max(0,100-(n-p.sickSince)/(240*H)*100);if(p.coldSince)return Math.max(60,Math.min(p.hp??100,100-(p.coldMs||0)/(6*H)*40));return p.fluSince?Math.min(p.hp??100,70):(p.hp??100)}
function needs(){if(!p||p.died)return;let n=Date.now(),dt=Math.min(60000,n-lastNeeds);lastNeeds=n;if(bootSeen===null)bootSeen=p.lastSeen||n;if(!document.hidden)p.lastSeen=n;
 p.waste??=[];p.peeAt??=p.born;p.poopAt??=p.born;
 if(p.coldSince&&p.coldMs==null)p.coldSince=null;   // dados antigos: não pune frio não observado
 for(const w of p.waste)if(!w.scene||w.y>446){const q=N.randomFree('garden');w.scene='garden';w.x=q.x;w.y=q.y}
 for(const [key,kind,interval] of [['peeAt','pee',6],['poopAt','poop',12]]){if(n-p[key]>=interval*H){
   // Aconteceu enquanto o jogo estava fechado: já está lá. Com o jogo aberto, o animal vai até um cantinho e faz na frente do jogador.
   const away=n-p[key]>=interval*H+10*60000||document.hidden;
   if(p.waste.length<6){if(away)addWaste(kind,N.randomFree(sceneName()));else if(!pottyQueue.includes(kind)){pottyQueue.push(kind);pottyQueuedAt=pottyQueuedAt||n}}
   p[key]=n}}
 const fresh=weather.temp!==null&&n-weather.at<2*H;
 if(fresh&&weather.temp<12&&!p.covered&&!indoors){p.coldSince??=n;p.coldMs=(p.coldMs||0)+dt}else if(fresh||indoors||p.covered)p.coldSince=null;
 const wasSick=!!p.sickSince;
 if(n-p.food>48*H||n-p.water>36*H||(p.coldMs||0)>6*H)p.sickSince??=n;
 if(p.sickSince&&!wasSick)toast(p.name+' está doente! Dê remédio 💊',5000);
 // Não existe mais morte: depois de 5 dias doente ele fica muito fraquinho (deitado, triste, sem brincar) até ser cuidado.
 if(isWeak()&&(!p.warnedAt||p.warnedAt<p.sickSince)){p.warnedAt=n;toast(p.name+' está muito fraquinho 😢 Dê remédio para ele se recuperar 💊',8000)}
 // Doença salva no servidor (para todos os aparelhos verem o mesmo estado).
 if(p.id&&social?.online()&&p.sickSince&&p.sickSynced!==p.sickSince){const v=p.sickSince;social.call('status',{petId:p.id,sickSince:new Date(v).toISOString()}).then(()=>{p.sickSynced=v;save()}).catch(()=>{})}
 healthTick(n,dt);
 remind();
 save()}
// Lembretes: com o jogo aberto em segundo plano, avisa quando o animal precisa de cuidados.
let lastRemind={};
function remind(){if(!p||p.died||!('Notification' in window)||Notification.permission!=='granted'||!localStorage.getItem('pv-notif'))return;const icon=needIcon();if(!icon||!document.hidden)return;const msg={'🤒':p.name+' está doente e precisa de remédio.','🥶':p.name+' está com frio.','🍗':p.name+' está com fome.','💧':p.name+' está com sede.','🧹':'Hora de limpar a sujeira de '+p.name+'.'}[icon];if(!msg||Date.now()-(lastRemind[icon]||0)<3*H)return;lastRemind[icon]=Date.now();try{new Notification('Pet Village',{body:msg,tag:'pv-'+icon})}catch{}}
// Lembretes: com o jogo aberto avisa na hora; com o app fechado, o servidor manda no máximo 1 aviso por dia.
const b64u=v=>{const p='='.repeat((4-v.length%4)%4),r=atob((v+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,ch=>ch.charCodeAt(0))};
async function pushSubscribe(report){try{const why=!social?.online()?'offline':!('serviceWorker' in navigator)?'no-sw':!('PushManager' in window)?'no-push':'';if(why){if(report)reportError(Error('notif: '+why),'notif');return false}const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
 if(!sub){const {publicKey}=await (await fetch('/api/push')).json();sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(publicKey)})}
 await social.call('push',{action:'subscribe',subscription:sub.toJSON()});if(localStorage.getItem('pv-social-off'))social.call('push',{action:'social',endpoint:sub.endpoint,on:false}).catch(()=>{});return true}catch(e){if(report)reportError(Error('notif: push '+(e?.message||e)),'notif');return false}}
async function pushUnsubscribe(){try{const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();if(sub){if(social?.online())await social.call('push',{action:'unsubscribe',endpoint:sub.endpoint}).catch(()=>{});await sub.unsubscribe()}}catch{}}
const within=(pr,ms)=>Promise.race([pr,new Promise((_,rej)=>setTimeout(()=>rej(Error('tempo esgotado')),ms))]);
// ---------- Novidades (uma vez por versão) e Como jogar ----------
const NEWS_ID='2026-12-25';
const NEWS=[['🎯','Missões do dia','Toque no selo 🎯 lá em cima, ao lado das moedas: três missões por dia (carinho, minijogo, passeio, corrida…) valem moedas. Quando aparecer o ! vermelho, tem prêmio para resgatar.'],['🔥','Dias seguidos','O 🔥 no selo do alto mostra há quantos dias você cuida sem falhar. No 7º dia seguido você ganha a 🏅 Medalha de dedicação!'],['💞','Vínculo','Seu bichinho lembra de como é cuidado: com muito carinho ele corre para te receber e vem pedir carinho sozinho; sumindo por dias, fica tímido. Veja em 🎒 Mochila › Mais › Jeitinho do bichinho.'],['📸','Momentos','Fotinhas automáticas dos momentos especiais (aniversário, 7 dias seguidos, visitas…) ficam em Prêmios › Álbum.'],['📦','Guardar itens','No modo Decorar, toque em 📦 Guardar itens para tirar da casa ou do jardim o que não quer ver agora, sem perder a compra.'],['🏎️','Corrida de kart','Em Brincar, coloque seu bichinho num kart! Pegue itens nas caixas-surpresa (banana, bolinha teleguiada, abelha, trovoada…), derrape nas curvas para ganhar miniturbo, corra o Grande Prêmio da semana contra os fantasmas dos amigos, desafie quem quiser ou chame até 5 amigos para uma 🔴 corrida ao vivo, todos ao mesmo tempo. Os prêmios são acessórios exclusivos: capacete, capacete dourado e óculos de piloto.'],['❤️','Saúde de verdade','A saúde agora cai devagar com sujeira, bagunça ou falta de carinho e volta quando está tudo em dia. Cuidado com o resfriadinho 🤧, e passeie para ele ficar fortinho 💪!'],['🛁','Banho','Seu bichinho se suja na chuva e nos passeios. Na mochila, toque em Banho e esfregue com o dedo!'],['🥕','Horta','Plante cenoura, morango ou girassol, regue todo dia e colha para ganhar moedas.'],['💡','Lâmpada no teto','Dentro de casa, toque na lâmpada para apagar a luz e pôr seu bichinho para dormir.'],['🚶','Passeio','Leve seu bichinho ao parque ou à praia e traga coisinhas para a coleção.'],['🛋️','Decorar','Arraste os móveis da casa e as coisas do jardim para onde quiser.']];
function sheet(title,build){const box=document.createElement('div');box.className='nickbox helpbox';const d=document.createElement('div');const h=document.createElement('h2');h.textContent=title;const body=document.createElement('div');build(body);
 const close=document.createElement('button');close.textContent='Entendi';close.style.cssText='background:#5aa55a;color:#fff;font-weight:700';close.onclick=()=>box.remove();d.append(h,body,close);box.append(d);box.onclick=e=>{if(e.target===box)box.remove()};document.body.append(box);return box}
function li(parent,items){const ul=document.createElement('ul');for(const t of items){const l=document.createElement('li');l.textContent=t;ul.append(l)}parent.append(ul);return ul}
function showNews(force){if(!p||p.died||!authenticated)return;try{if(!force&&(localStorage.getItem('pv-news')===NEWS_ID||!localStorage.getItem('pv-tour')))return;localStorage.setItem('pv-news',NEWS_ID)}catch{}
 sheet('✨ O que há de novo',b=>{b.className='news';li(b,NEWS.map(([i,t,x])=>i+' '+t+': '+x));const m=document.createElement('p');m.style.cssText='font-size:12px;color:#a08870;margin:6px 0 0';m.textContent='Tudo isso está explicado em 🎒 › Mais › Como jogar.';b.append(m)})}
const HELP=[['🍗 Cuidados',['Alimentar, dar água, carinho e limpar ficam na 🎒 mochila, em Cuidar.','🎯 Missões do dia: toque no selo 🎯 lá em cima, ao lado das moedas. Três missões por dia valem moedas; o ! vermelho avisa que tem prêmio. 🔥 mostra os dias seguidos, e o 7º dia dá a 🏅 Medalha de dedicação.','💞 Vínculo: quanto mais carinho e cuidado, mais ele se apega (veja em Mochila › Mais › Jeitinho do bichinho). Momentos especiais viram fotinhas no Álbum.','📦 No modo Decorar dá para guardar itens comprados e trazer de volta quando quiser.','🤚 Carinho com o dedo: deslize para cima e para baixo em cima do seu bichinho, como no banho. Nas visitas dá para fazer carinho nos bichinhos dos amigos também (o dono recebe um aviso).','As barrinhas de baixo mostram como ele está. A saúde cai devagar com fome, sede, sujeira, bagunça ou falta de carinho e brincadeira, e volta sozinha quando está tudo em dia.','🤧 Às vezes ele pega um resfriadinho: remédio resolve na hora, e carinho com um bom soninho também curam.','💪 Passeios, minijogos, petiscos e verdurinhas da horta deixam ele fortinho: a saúde volta mais rápido e ele adoece menos.','Se ficar doente de verdade (muito tempo sem comida ou água, ou passando frio), use o Remédio.','🛁 Banho: quando ele estiver sujinho, toque em Banho e esfregue com o dedo até fazer espuma.','🛏️ O cobertor deixa ele quentinho nos dias frios.']],
 ['🏠 Casa e jardim',['A casinha na lateral leva para dentro e para fora. Na chuva, leve ele para dentro.','💡 Toque na lâmpada do teto para apagar a luz: ele vai dormir até amanhecer ou até você mexer no jogo.','🛋️ O botão de sofá deixa arrastar os móveis da casa e as coisas do jardim.','Paredes e pisos novos ficam na loja, em Decoração.']],
 ['🎾 Brincar',['Em Brincar, escolha um brinquedo ou um jogo.','🍪 Chuva de petiscos e 🙈 Esconde-esconde dão moedas até 3 vezes por dia, cada um.','🚶 Passeio: parque ou praia; toque nas coisinhas pelo caminho para a coleção.','🎓 Truques: treine e depois peça para ele fazer.']],
 ['🏎️ Corrida de kart',['Em 🎾 Brincar, escolha Corrida de kart. O kart acelera sozinho: segure ◀ ou ▶ (ou toque nos lados da tela) para virar. São 2 voltas.','Passe pelas setas amarelas para ganhar um turbo. Fora da pista o kart fica lento.','💨 Derrapagem: numa curva, segure ◀ ou ▶ e o kart derrapa. Segure a curva toda (tocar no lado de fora abre a curva) e solte na saída para ganhar o turbo. Quanto mais tempo derrapando, melhor: faíscas azuis (miniturbo), laranjas (turbo) e roxas (SUPER TURBO). Em alta velocidade, sem derrapar, o kart abre nas curvas fechadas.','🏆 Grande Prêmio: toda semana tem uma pista. Você corre contra os fantasmas dos melhores tempos dos amigos. Na segunda-feira, o 1º lugar ganha o Capacete dourado e o 2º e o 3º ganham os Óculos de piloto (com pelo menos 2 amigos correndo).','🎁 Itens: passe pelas caixas-surpresa para sortear um item e toque no botão do meio para usar. 🍌 Casca de banana fica na pista e faz rodopiar; 🎾 Bolinha teleguiada persegue o kart da frente; 🐝 Abelha voa até o 1º colocado; ⛈️ Trovoada assusta todo mundo, que encolhe e fica lento; 🥕 Cenoura turbo dá um turbo; 🫧 Bolha de sabão protege de um ataque. Quem está mais atrás ganha itens melhores. Os fantasmas dos amigos não são atingidos.','🔴 Corrida ao vivo: chame até 5 amigos, esperem todos aparecerem na sala e corram juntos ao mesmo tempo. Os itens acertam os amigos de verdade, e quem chegar primeiro ganha o Capacete de corrida.','⚔️ Desafios: depois de uma corrida, toque em Desafiar amigo. Ele corre contra o seu fantasma, e quem tiver o melhor tempo leva o Capacete de corrida.','Cada corrida terminada vale 4 moedas, até 3 por dia. Os prêmios da corrida não são vendidos na loja.']],['🥕 Horta',['4 canteiros: plante uma semente, ela já vem regada.','A planta só cresce enquanto está molhada: regue pelo menos uma vez por dia.','Quando estiver pronta, toque para colher e ganhar moedas.']],
 ['👥 Amigos',['Troque códigos de amizade ou mande seu link de convite.','Visite o jardim dos amigos, cuide dos bichinhos deles e mande presentes.','Na visita, use as reações 👋 ❤️ 😂 da esquerda.','Os recordes dos minijogos aparecem entre amigos.']],
 ['📖 Coleções e lembranças',['🔎 Álbum: bichos do jardim e a coleção dos passeios.','📖 Diário: os momentos marcantes de vocês.','🐾 Jeitinho: a personalidade do seu bichinho.','🎂 Todo mês, no dia em que ele chegou, tem bolo e presente.','📷 Foto: a câmera na lateral faz um cartão para compartilhar.']],
 ['🪙 Moedas e prêmios',['Prêmio diário, missões, minijogos, passeios e horta dão moedas.','Gaste na loja da mochila: comida, brinquedos, acessórios e decoração.']]];
function openHelp(){$('items').hidden=true;sheet('❓ Como jogar',b=>{b.className='help';for(const [t,items] of HELP){const d=document.createElement('details');const s=document.createElement('summary');s.textContent=t;d.append(s);li(d,items);b.append(d)}b.firstChild.open=true})}
$('help').onclick=openHelp;
// ---------- Fechar painéis de qualquer lugar ----------
// Um "✕" fixo no topo de cada painel (mochila, amigos...), que acompanha a rolagem,
// e o botão Voltar do Android também fecha o painel ou a janela aberta em vez de sair do jogo.
const openSheets=()=>[...document.querySelectorAll('section:not([hidden]):not(#adopt):not(#farewell):not([data-locked="1"])')];
function topLayer(){const boxes=[...document.querySelectorAll('.nickbox,.mgbox')];return boxes[boxes.length-1]||openSheets().pop()||null}
function closeLayer(el){if(!el)return false;if(el.matches('section'))el.hidden=true;else{const c=[...el.querySelectorAll('button')].find(b=>/^(Cancelar|Fechar|Entendi|Voltar|Agora não)$/.test(b.textContent.trim())||b.classList.contains('mgback'));if(c)c.click();else el.remove()}return true}
function ensureX(sec){if(sec.dataset.locked==='1'){sec.querySelector(':scope>.sheetbar')?.remove();return}if(sec.id==='adopt'||sec.id==='farewell'||sec.firstElementChild?.classList.contains('sheetbar'))return;const bar=document.createElement('div');bar.className='sheetbar';const x=document.createElement('button');x.className='sheetx';x.type='button';x.textContent='✕';x.setAttribute('aria-label','Fechar');x.onclick=e=>{e.stopPropagation();sec.hidden=true};bar.append(x);sec.prepend(bar)}
let backArmed=false;
function armBack(){if(backArmed)return;backArmed=true;try{history.pushState({pvLayer:1},'')}catch{}}
addEventListener('popstate',()=>{backArmed=false;const el=topLayer();if(el){closeLayer(el);if(topLayer())armBack()}else history.back()});
let layerQueued=false,layerWas=0;new MutationObserver(()=>{if(layerQueued)return;layerQueued=true;queueMicrotask(()=>{layerQueued=false;const nf=document.getElementsByClassName('mgbox').length;if(layerWas&&!nf){bondAdd(2);setTimeout(()=>{missionsAt=0;refreshMissions()},1500)}layerWas=nf;   /* saiu de um minijogo, passeio ou corrida: atualiza as missões */
for(const sec of document.querySelectorAll('section:not([hidden])'))ensureX(sec);if(topLayer())armBack()})}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});

// ---------- Horta ----------
function openHorta(){if(!p||p.died)return;$('items').hidden=true;if(!(social?.online()&&p.id)){toast('Entre com sua conta Google para usar a horta 🥕',3500);return}
 return hortaUI({pet:{name:p.name,fur:colors[p.color],look:look(p.species),acc:petAcc(),age:ageStage(ageDays())},kind:KIND[p.species],sound:Sound.sfx,
  call:async(action,extra)=>{const r=await social.call('rewards',{action,...extra});if(action==='horta_harvest')fitBump(.1,'Comida fresquinha da horta!');return r},onCoins:n=>{if(Number.isFinite(n)){p.coins=n;save()}}})}
// ---------- Sujeira e banho ----------
// O bichinho vai se sujando aos pouquinhos, bem mais rápido brincando na chuva ou passeando. Banho: esfregar com o dedo até
// fazer bastante espuma, enxaguar e ele se chacoalha.
const dirtOff=document.createElement('canvas');const dc=dirtOff.getContext('2d');
// Bichinho sujo: desenha numa tela à parte para pôr as manchas só em cima dele. A tela tem espaço para o pulo/voo
// (antes tinha só 150 de altura e o morcego voando alto ficava com a cabeça cortada).
const DIRT_H=150+220;
function drawDirty(P,dirt){if(dirtOff.width!==170*K||dirtOff.height!==DIRT_H*K){dirtOff.width=170*K;dirtOff.height=DIRT_H*K}dc.setTransform(K,0,0,K,0,0);dc.clearRect(0,0,170,DIRT_H);dc.imageSmoothingEnabled=false;
 const J=Math.max(0,Math.min(220,P.jump||0));drawPet(dc,{...P,x:85,y:60+J});dc.globalCompositeOperation='source-atop';const n=Math.round(3+dirt*9);
 for(let i=0;i<n;i++){const a=(i*2.4)%6.283,r=8+((i*37)%17),x=85+Math.cos(a)*r*1.3,y=60+30+Math.sin(a)*r*.9-(i%3)*6;dc.fillStyle=i%3?'#6b4a2b':'#7d5a36';dc.beginPath();dc.ellipse(x,y,3+(i%3),2.2+(i%2),i,0,7);dc.fill();dc.fillStyle='rgba(60,40,20,.35)';dc.fillRect(x-1,y+1,3,1.5)}
 if(dirt>.5)for(let i=0;i<3;i++){const x=70+i*15,y=62+(i%2)*14;dc.fillStyle=['#8aa64c','#b07a3a','#6f9a46'][i];dc.beginPath();dc.ellipse(x,y,4,2,i+.6,0,7);dc.fill()}
 dc.globalCompositeOperation='source-over';c.drawImage(dirtOff,P.x-85,P.y-60-J,170,DIRT_H)}
let bath=null;
function drawTub(x,y,t,front){if(front)bathTick(t);c.save();c.translate(x,y);const w=40,h=16;
 if(!front){c.fillStyle='rgba(40,30,20,.22)';c.beginPath();c.ellipse(0,4,w+4,6,0,0,7);c.fill();c.fillStyle='#e9eef2';c.beginPath();c.ellipse(0,-22,w,9,0,0,7);c.fill();c.fillStyle='#9fd3ec';c.beginPath();c.ellipse(0,-21,w-4,7,0,0,7);c.fill();c.restore();return}
 // frente da banheira, espuma e efeitos
 c.fillStyle='#f6f9fb';c.strokeStyle='#4a3426';c.lineWidth=2.5;c.beginPath();c.moveTo(-w,-22);c.lineTo(w,-22);c.quadraticCurveTo(w,0,w-8,2);c.lineTo(-w+8,2);c.quadraticCurveTo(-w,0,-w,-22);c.closePath();c.fill();c.stroke();
 c.fillStyle='#dfe7ec';c.fillRect(-w+6,-8,w*2-12,4);for(const s of [-1,1]){c.fillStyle='#c9a24b';c.fillRect(s*(w-10)-3,2,6,5)}
 const foam=Math.min(1,bath?.foam||0);for(let i=0;i<6+foam*16;i++){const a=i*1.7,bx=Math.cos(a)*(w-8)*((i%5)/5+.3),by=-24-Math.abs(Math.sin(a*1.3))*(6+foam*16)-(i%3)*3;c.fillStyle='rgba(255,255,255,.95)';c.beginPath();c.arc(bx,by,3.5+(i%3)*1.5,0,7);c.fill();c.strokeStyle='rgba(150,190,215,.6)';c.lineWidth=1;c.stroke()}
 c.restore();
 if(bath?.suds?.length&&bath.stage!=='shake'){const fade=bath.stage==='rinse'?Math.max(0,1-(t-bath.t0)/1200):1;c.save();c.globalAlpha=fade;for(const d of bath.suds){c.fillStyle='rgba(255,255,255,.96)';c.beginPath();c.arc(x+d.dx,y+d.dy+(1-fade)*20,d.r,0,7);c.fill();c.strokeStyle='rgba(150,190,215,.55)';c.lineWidth=1;c.stroke()}c.restore()}
 const f=bath?.finger;if(f&&bath.stage==='scrub'&&t-f.t<900){const k=bath.d||1;c.save();c.translate(x+(f.x-x)/k,y+(f.y-y)/k);c.rotate(Math.sin(t/90)*.25);c.fillStyle='#ffd65a';c.strokeStyle='#4a3426';c.lineWidth=2;c.beginPath();c.roundRect(-11,-7,22,14,5);c.fill();c.stroke();c.fillStyle='#e9b83a';for(const [hx,hy] of [[-5,-2],[2,1],[6,-3],[-2,3]]){c.beginPath();c.arc(hx,hy,1.6,0,7);c.fill()}c.restore()}
 for(const b of bath?.bubbles||[]){const u=(t-b.t0)/1200;if(u>1)continue;c.save();c.globalAlpha=1-u;c.strokeStyle='#a9d6ef';c.fillStyle='rgba(255,255,255,.5)';c.lineWidth=1.5;const k=bath.d||1;c.beginPath();c.arc(x+(b.x-x)/k+Math.sin(u*6+b.k)*4,y+(b.y-y)/k-u*40,b.r,0,7);c.fill();c.stroke();c.restore()}
 if(bath?.stage==='rinse'){for(let i=0;i<22;i++){const u=((t-bath.t0)/500+i*.09)%1;c.fillStyle='#7cc4ec';c.fillRect(x-26+(i*13)%52,y-110+u*80,2,6)}}
 if(bath?.stage==='shake'){for(let i=0;i<14;i++){const u=((t-bath.t0)/700+i*.07)%1,a=i/14*6.283;c.fillStyle='#7cc4ec';c.fillRect(x+Math.cos(a)*(20+u*40),y-40+Math.sin(a)*(14+u*26)+u*u*20,2.5,2.5)}}
 if(bath?.stage==='scrub'){const txt='Esfregue com o dedo! 🫧';c.save();c.font='700 11px system-ui,sans-serif';const tw=c.measureText(txt).width+16;c.fillStyle='rgba(255,248,234,.95)';c.beginPath();c.roundRect(x-tw/2,y-128,tw,22,11);c.fill();c.fillStyle='#4a3426';c.textAlign='center';c.fillText(txt,x,y-113);
  c.fillStyle='#e6dccb';c.fillRect(x-30,y-100,60,5);c.fillStyle='#5aa55a';c.fillRect(x-30,y-100,60*Math.min(1,bath.foam),5);c.restore()}}
function startBath(){if(!p||p.died||bath||(careTarget&&careTarget.id!==p.id))return;$('items').hidden=true;const t=performance.now(),m=motion;if(Brain.isAsleep(m))Brain.wakeUp(m,t);
 Brain.start(m,'watch',t,{...ctxFor(),hold:120000});m.path=[];m.vx=m.vy=0;bath={stage:'scrub',t0:t,foam:0,bubbles:[],suds:[],trail:0,last:null,finger:null};canvas.style.touchAction='none';Sound.sfx.splash?.()||Sound.sfx.pop();toast('🛁 Hora do banho! Esfregue '+p.name+' com o dedo',2800)}
function bathMove(x,y){if(bath?.stage!=='scrub')return;const m=motion,t=performance.now();bath.finger={x,y,t};
 const k=bath.d||1,inside=Math.abs(x-m.fx)<72*k&&y>m.fy-125*k&&y<m.fy+28*k;if(!inside){bath.last=null;return}
 if(bath.last){const d=Math.hypot(x-bath.last.x,y-bath.last.y);if(d<1.5)return;bath.foam=Math.min(1,bath.foam+Math.min(d,30)*.004);bath.trail+=d;
  // espuma gruda no pelo onde o dedo passa, bolhas sobem do dedo
  while(bath.trail>5){bath.trail-=5;bath.suds.push({dx:(x-m.fx)/k+(Math.random()-.5)*10,dy:(y-m.fy)/k+(Math.random()-.5)*8,r:3+Math.random()*4});if(bath.suds.length>140)bath.suds.shift()}
  if(Math.random()<.6)bath.bubbles.push({x:x+(Math.random()-.5)*8,y:y-4,r:2+Math.random()*4,k:Math.random()*6,t0:t});
  if(t-(bath.popAt||0)>260){bath.popAt=t;Sound.sfx.pop()}}
 bath.last={x,y};bath.bubbles=bath.bubbles.filter(b=>t-b.t0<1200);
 if(bath.foam>=1){bath.stage='rinse';bath.t0=t;bath.finger=null;Sound.sfx.tap()}}
function bathEnd(){bath.last=null}
// etapas do banho por quadro: enxágue (1,7 s) → chacoalhada (1,3 s) → limpinho
function bathTick(t){if(!bath)return;if(bath.stage==='rinse'&&t-bath.t0>1700){bath.stage='shake';bath.t0=t;Sound.voice(KIND[p.species],ageStage(ageDays()),'happy');return}
 if(bath.stage==='shake'&&t-bath.t0>1300){bath=null;canvas.style.touchAction='';p.dirt=0;p.bathAt=Date.now();save();const m2=motion,tt=performance.now();Brain.start(m2,'idle',tt,ctxFor());for(let i=0;i<6;i++)sparks.push({x:m2.fx+(i-3)*8,y:m2.fy-50-(i%2)*14,t0:tt+i*60,k:'heart'});Sound.sfx.coin();toast('✨ Cheirosinho! '+p.name+' adorou o banho',3200);
   if(social?.online()&&p.id)social.call('care',{petId:p.id,action:'love'}).catch(()=>{});}}
const bathPt=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*320/r.width,(e.clientY-r.top)*LH/r.height]};
canvas.addEventListener('pointermove',e=>{if(bath&&(e.buttons||e.pointerType==='touch'))bathMove(...bathPt(e))});
canvas.addEventListener('pointerdown',e=>{if(bath){try{canvas.setPointerCapture(e.pointerId)}catch{}bath.last=null;bathMove(...bathPt(e))}});
canvas.addEventListener('pointerup',()=>{if(bath)bathEnd()});canvas.addEventListener('pointercancel',()=>{if(bath)bathEnd()});
// celulares antigos: impede a página de rolar enquanto esfrega
canvas.addEventListener('touchmove',e=>{if(bath&&bath.stage==='scrub')e.preventDefault()},{passive:false});
function dirtTick(){if(!p||p.died)return;const wet=!indoors&&raining();p.dirt=Math.min(1,(p.dirt||0)+.00006+(wet?.012:0));
 if(p.dirt>.6&&!bath){const k='pv-dirt-'+new Date().toDateString();try{if(!localStorage.getItem(k)){localStorage.setItem(k,'1');toast('🛁 '+p.name+' está sujinho! Que tal um banho? (Mochila › Banho)',4500)}}catch{}}}
// ---------- Jeitinho (personalidade): os mesmos traços que mudam o comportamento no cérebro do bichinho ----------
function openPersona(){if(!p||p.died)return;$('items').hidden=true;const P=personality(),n=p.name,kind=KIND[p.species];
 const box=document.createElement('div');box.className='nickbox';const d=document.createElement('div');const h=document.createElement('h2');h.textContent='🐾 O jeitinho de '+n;
 const wrap=document.createElement('div');wrap.className='persona';const big=document.createElement('div');big.className='big';big.textContent=P.label+' e '+P.second.toLowerCase();wrap.append(big);
 for(const [lbl,v,a,b] of [['⚡ Energia',P.energy,'Calminho','Agitado'],['🔎 Curiosidade',P.curiosity,'Caseiro','Explorador'],['💗 Carinho',P.affection,'Independente','Grudento']]){
  const tr=document.createElement('div');tr.className='tr';const t=document.createElement('b');t.className='t';t.textContent=lbl;const bar=document.createElement('div');bar.className='bar';const i=document.createElement('i');i.style.left='calc('+Math.round(v*100)+'% - 8px)';bar.append(i);
  const ends=document.createElement('div');const e1=document.createElement('span');e1.textContent=a;const e2=document.createElement('span');e2.textContent=b;ends.append(e1,e2);tr.append(t,bar,ends);wrap.append(tr)}
 {const st=ageStage(ageDays());if(st>0){const rb=document.createElement('button');rb.className='ghost';rb.style.cssText='width:100%;margin:4px 0 8px';rb.textContent='✨ Rever a transformação';rb.onclick=()=>{box.remove();showEvolution(st-1,st)};wrap.append(rb)}}
 {const v=Math.round(bond()),row=document.createElement('div');row.className='tr';const t=document.createElement('b');t.className='t';t.textContent='💞 Vínculo com você';const hs=document.createElement('div');hs.style.cssText='font-size:20px;letter-spacing:2px';hs.textContent='♥'.repeat(Math.round(v/20))+'♡'.repeat(5-Math.round(v/20));hs.style.color='#e0607a';
  const sm=document.createElement('small');sm.textContent=bondName(v)+' · cresce com carinho, brincadeiras e cuidados; diminui se ficar dias sem aparecer';sm.style.cssText='display:block;opacity:.75';row.append(t,hs,sm);wrap.append(row)}
 const fly=kind==='bird'||kind==='bat',tips=[];
 if(P.energy>.6)tips.push(fly?n+' adora voar e não para quieto.':n+' adora correr e brincar de bolinha.');else if(P.energy<.4)tips.push(n+' gosta de cochilos longos e de ficar deitadinho.');else tips.push(n+' brinca e descansa na medida certa.');
 if(P.curiosity>.6)tips.push(fly?'Vive bicando e investigando cada cantinho.':'Vive farejando e explorando o jardim.');else if(P.curiosity<.4)tips.push('Prefere ficar perto do cantinho dele.');
 if(P.affection>.6)tips.push('Vem atrás de você pedir carinho.');else if(P.affection<.4)tips.push('É mais independente: aparece quando quer um carinho.');
 tips.push('Esse jeitinho é só de '+n+' e não muda com o tempo.');
 const ul=document.createElement('ul');for(const t of tips){const li=document.createElement('li');li.textContent=t;ul.append(li)}const t2=document.createElement('b');t2.className='t';t2.textContent='Manias de '+n;wrap.append(t2,ul);
 const close=document.createElement('button');close.textContent='Fechar';close.onclick=()=>box.remove();d.append(h,wrap,close);box.append(d);box.onclick=e=>{if(e.target===box)box.remove()};document.body.append(box)}
$('persona').onclick=openPersona;
// ---------- Diário do bichinho ----------
async function openDiary(){if(!p||p.died)return;$('items').hidden=true;
 const box=document.createElement('div');box.className='nickbox diarybox';const d=document.createElement('div');const h=document.createElement('h2');h.textContent='📖 Diário de '+p.name;
 const list=document.createElement('div');list.className='diary';list.textContent='Carregando…';const close=document.createElement('button');close.textContent='Fechar';close.onclick=()=>box.remove();
 d.append(h,list,close);box.append(d);box.onclick=e=>{if(e.target===box)box.remove()};document.body.append(box);
 let ev=[];try{if(social?.online()&&p.id)ev=(await social.call('rewards',{action:'diary'})).diary;else throw 0}catch{ev=[{k:'born',at:p.born,name:p.name},...Object.entries(p.ach||{}).map(([id,at])=>id.startsWith('bday_')?{k:'bday',n:+id.slice(5),at}:{k:'ach',id,at})].sort((a,b)=>new Date(b.at)-new Date(a.at))}
 const lab=n=>n%12===0?(n/12===1?'1 ano':n/12+' anos'):n===1?'1 mês':n+' meses';
 const text=e=>{switch(e.k){case 'born':return ['🏡',p.name+' chegou na sua vida'];case 'bday':return ['🎂','Fez '+lab(e.n)+' com você'];
  case 'ach':return ACH[e.id]?[ACH[e.id][0],'Conquista: '+ACH[e.id][1]]:null;case 'album':{if(e.id.startsWith('col_')){const it=Object.values(WALK_ITEMS).map(o=>o[e.id.slice(4)]).find(Boolean);return it?[it[0],'Trouxe do passeio: '+it[1]]:null}return Wild.ALBUM_INFO[e.id]?['🔎','Viu pela primeira vez: '+Wild.ALBUM_INFO[e.id][0]]:null}
  case 'trick':return TRICKS[e.id]?[TRICKS[e.id][0],'Aprendeu o truque "'+TRICKS[e.id][1]+'"']:null;case 'friend':return ['🤝','Ficou amigo de '+(e.nick||'um amigo')];
  case 'gift':{const m=/^coins:(\d+)$/.exec(e.item||'');return ['🎁','Ganhou '+(m?m[1]+' moedas':(CATALOG[e.item]?.[1]||'um presente'))+' de '+(e.nick||'um amigo')]}
  case 'mg':return ['🎮','Jogou a Chuva de petiscos pela primeira vez'+(e.best?' · recorde: '+e.best+' pontos':'')]}return null};
 const rows=[];let mo='';for(const e of ev){const tx=text(e);if(!tx)continue;const dt=new Date(e.at);if(isNaN(dt))continue;
  const m=dt.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});if(m!==mo){mo=m;const x=document.createElement('div');x.className='mo';x.textContent=m;rows.push(x)}
  const r=document.createElement('div');r.className='ev';const b=document.createElement('b');b.textContent=tx[0];const sp=document.createElement('span');sp.textContent=tx[1];const sm=document.createElement('small');sm.textContent=dt.toLocaleDateString('pt-BR',{day:'numeric',month:'short'});sp.append(sm);r.append(b,sp);rows.push(r)}
 list.replaceChildren(...rows)}
$('diary').onclick=()=>openDiary().catch(e=>reportError(e,'diary'));
// ---------- sugestões e erros: o jogador escreve e a mensagem chega no painel ----------
$('feedback').onclick=()=>{if(!social?.online()){toast('Entre com sua conta Google para enviar 💛');return}
 const box=document.createElement('div');box.className='nickbox';const d=document.createElement('div');
 const h=document.createElement('h2');h.textContent='💬 Fale com a gente';const m=document.createElement('p');m.textContent='Achou um erro ou teve uma ideia? Conte aqui. Se for um erro, diga o que você estava fazendo quando aconteceu.';
 let cat='erro';const cats=document.createElement('div');cats.className='fbcats';
 for(const [id,label] of [['erro','🐞 Erro'],['ideia','💡 Ideia'],['outro','💬 Outro']]){const b=document.createElement('button');b.textContent=label;b.className=id===cat?'on':'';b.onclick=()=>{cat=id;for(const x of cats.children)x.className='';b.className='on'};cats.append(b)}
 const ta=document.createElement('textarea');ta.maxLength=1000;ta.placeholder='Escreva aqui…';const err=document.createElement('small');
 const row=document.createElement('div');row.style.cssText='display:flex;gap:8px';
 const cancel=document.createElement('button');cancel.textContent='Cancelar';cancel.onclick=()=>box.remove();
 const send=document.createElement('button');send.className='primary';send.textContent='Enviar';send.style.cssText='flex:1;background:#5aa55a;color:#fff;font-weight:700';
 send.onclick=async()=>{const message=ta.value.trim();if(message.length<3){err.textContent='Escreva um pouquinho mais';return}send.disabled=true;err.textContent='';
  try{await social.call('log',{kind:'feedback',category:cat,message,v:VERSION});box.remove();Sound.sfx.coin?.();toast('Obrigado! Sua mensagem foi enviada 💛',4000)}catch(e){err.textContent=e.message||'Não foi possível enviar agora';send.disabled=false}};
 row.append(cancel,send);d.append(h,m,cats,ta,err,row);box.append(d);box.onclick=e=>{if(e.target===box)box.remove()};document.body.append(box);ta.focus()};
$('notif').onclick=async()=>{
 try{
  if(!('Notification' in window)){toast('Este aparelho não suporta lembretes');return}
  if(localStorage.getItem('pv-notif')){localStorage.removeItem('pv-notif');pushUnsubscribe();toast('Lembretes desativados');notifLabel();return}
  toast('🔔 Ativando lembretes…',8000);
  let perm=Notification.permission;
  if(perm==='denied'){toast('As notificações estão bloqueadas. Libere em Configurações do celular › Apps › Pet Village › Notificações e toque aqui de novo.',8000);reportError(Error('notif: denied'),'notif');return}
  if(perm!=='granted'){try{perm=await within(Notification.requestPermission(),10000)}catch(e){reportError(Error('notif: requestPermission '+e.message),'notif');toast('O celular não mostrou o pedido de permissão. Libere as notificações em Configurações › Apps › Pet Village e toque aqui de novo.',9000);return}}
  if(perm!=='granted'){toast('Permissão de lembretes negada');return}
  localStorage.setItem('pv-notif','1');notifLabel();
  let ok=false;try{ok=await within(pushSubscribe(true),12000)}catch(e){reportError(Error('notif: subscribe '+e.message),'notif')}
  toast(ok?'🔔 Lembretes ativados: até 2 avisos por dia, das 9h às 21h, quando '+(p?.name||'seu bichinho')+' precisar de você':'🔔 Lembretes ativados com o jogo aberto. Os avisos com o app fechado ainda não funcionaram neste aparelho.',6000)
 }catch(e){reportError(e,'notif');toast('Não foi possível ativar os lembretes: '+e.message,6000)}};
function notifLabel(){const on=!!localStorage.getItem('pv-notif');$('notif').textContent=on?'🔔 Lembretes: ligados':'🔕 Lembretes: desligados';$('notifsocial').hidden=!on;$('notifsocial').textContent=localStorage.getItem('pv-social-off')?'👥 Avisos dos amigos: desligados':'👥 Avisos dos amigos: ligados'}notifLabel();
// Avisos dos amigos (visita, presente, cuidado): ligados junto com os lembretes; dá para desligar só eles.
$('notifsocial').onclick=async()=>{const off=!localStorage.getItem('pv-social-off');try{const reg=await navigator.serviceWorker?.ready,sub=await reg?.pushManager?.getSubscription();if(sub&&social?.online())await social.call('push',{action:'social',endpoint:sub.endpoint,on:!off});if(off)localStorage.setItem('pv-social-off','1');else localStorage.removeItem('pv-social-off');notifLabel();toast(off?'Avisos dos amigos desligados':'👥 Você vai saber quando um amigo visitar, mandar presente ou cuidar de '+(p?.name||'seu bichinho'),4500)}catch(e){reportError(e,'notifsocial');toast('Não foi possível mudar agora')}};
$('restart').onclick=()=>{p=null;localStorage.removeItem('petvillage-v1');$('farewell').hidden=true;show()};$('wait').onclick=()=>{$('farewell').hidden=true;$('info').onclick=()=>$('farewell').hidden=false};
function showFarewell(){if(p?.died&&authenticated){$('faretext').textContent=p.name+' partiu. Cada carinho permanecerá na sua memória.';$('farewell').hidden=false;$('nav').hidden=true}}showFarewell();
// A cada 30 s, num momento livre, prepara o cenário dos próximos minutos (céu e jardim mudam de 10 em 10 min).
setInterval(()=>{if(document.hidden||!p||fullLayers.length)return;const soon=new Date(Date.now()+150000),ts=timeState(soon);if(Math.floor(ts.h*6)===Math.floor(timeState().h*6))return;
 const env={ts,cls:weatherClass(weather.code),season:season(soon,coords?.lat),room:hostDecor?hostRoom:{wall:p?.layout?.wall,floor:p?.layout?.floor,curtain:p?.layout?.curtain},ny:isNewYearSeason()?(new Date().getMonth()===11?new Date().getFullYear()+1:new Date().getFullYear()):0},idle=f=>(window.requestIdleCallback||setTimeout)(f,{timeout:2000});
 if(indoors)idle(()=>prewarmBackdrop('house',env));else{idle(()=>prewarmBackdrop('garden',env,'sky'));setTimeout(()=>idle(()=>prewarmBackdrop('garden',env,'land')),700)}},30000);
// Transformação: quando muda de fase (filhote → jovem → adulto) aparece a cena especial. A última fase vista fica
// guardada neste aparelho; na primeira vez só anota, para não mostrar a transformação de uma fase que já passou.
function showEvolution(from,to){if(!p)return;const kind=KIND[p.species],fur=colors[p.color],lk=look(p.species),acc=petAcc();
 playEvolution({name:p.name,from,to,drawPet:(c,stage,t)=>drawPet(c,{species:kind,fur,...lk,age:stage,x:0,y:-44,dir:1,facing:'front',pose:'sit',mood:'happy',acc,elapsed:t,distance:0,t}),
  sound:{tap:()=>Sound.sfx.tap(),bell:()=>Sound.sfx.bell(),coin:()=>Sound.sfx.coin(),voice:()=>Sound.voice(kind,to,'happy')},onDone:()=>{if(to===2)moment(p.name+' virou adulto 🎓');else if(to===1)moment(p.name+' virou jovem ✨')}})}
function checkStage(){if(!p||p.died||document.hidden||bath||editing||document.querySelector('.mgbox,.evolve'))return;const st=ageStage(ageDays()),k='pv-stage-'+(p.id||p.name);let v=null;try{v=localStorage.getItem(k)}catch{}
 if(v===null){try{localStorage.setItem(k,st)}catch{}return}if(st>+v){try{localStorage.setItem(k,st)}catch{}showEvolution(+v,st)}}
setTimeout(checkStage,4000);setInterval(checkStage,30000);
needs();setInterval(needs,30000);setInterval(dirtTick,30000);setTimeout(newYearCard,3500);setInterval(newYearCard,60000);setTimeout(bdayCard,5000);setTimeout(showNews,4200);setInterval(bdayCard,60000);setTimeout(carnivalCard,6500);setInterval(carnivalCard,60000);

// ---------- Desenho auxiliar ----------
function poly(a,f,s='#674939'){c.beginPath();a.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=f;c.fill();if(s){c.strokeStyle=s;c.lineWidth=2.5;c.stroke()}}function rect(x,y,w,h,f){c.fillStyle=f;c.fillRect(x,y,w,h)}function oval(x,y,a,b,f){c.fillStyle=f;c.beginPath();c.ellipse(x,y,a,b,0,0,7);c.fill()}
function grave(){poly([[111,424],[151,400],[207,420],[220,448],[176,472],[111,450]],'#9c7150');poly([[111,424],[151,400],[207,420],[176,445]],'#c59b71');rect(140,448,10,5,'#e8c887');rect(182,449,10,5,'#e8c887');for(let i=0;i<8;i++){let x=90+i*19,y=480+Math.sin(i)*8;rect(x,y,2,8,'#52755e');rect(x-3,y-3,8,5,'#e7a9ae')}}
function drawWaste(w,t){const age=Date.now()-(w.at||0),S=1.55*N.depthAt(sceneName(),w.y);   // maior e com contorno: dá para ver de longe
 c.save();c.translate(w.x,w.y);c.scale(S,S);const O=(x,y,rx,ry,col,ink)=>{c.beginPath();c.ellipse(x,y,rx,ry,0,0,7);c.fillStyle=col;c.fill();if(ink){c.lineWidth=1/S*1.2;c.strokeStyle=ink;c.stroke()}};
 if(age<3000){const u=age/3000;c.globalAlpha=(1-u)*.8;c.beginPath();c.ellipse(0,-2,10+u*14,4+u*5,0,0,7);c.lineWidth=1.5/S;c.strokeStyle='#ffffff';c.stroke();c.globalAlpha=1}   // anel que chama atenção quando acabou de acontecer
 if(age<700){c.globalAlpha=1-age/700;for(let i=0;i<4;i++){const a=i*1.6+age/300;O(Math.cos(a)*(5+age/60),-3-age/90,2,1.5,'#e9e2cf')}c.globalAlpha=1}
 if(w.kind==='pee'){O(0,0,13,4.8,'#d9b440','#8a6d1f');O(0,0,10.5,3.6,'#ecd06a');O(-4,-1,4,1.3,'#fbf0bf');O(5,1,2,.8,'#fbf0bf')}
 else if(w.kind==='pellets'){for(const [dx,dy] of [[-4,0],[0,1.5],[4,.3],[-1.5,-2],[2.5,-2.4]]){O(dx,dy,2.9,2.3,'#5a3f2c','#2e2017');c.fillStyle='#9a7a5c';c.fillRect(dx-1,dy-1.6,1,1)}}
 else if(w.kind==='drop'){O(0,0,8,3.4,'#f4f1e8','#7d776a');O(-7,1,1.6,.9,'#f4f1e8');O(7,-1,1.4,.8,'#f4f1e8');O(1,-.4,3,1.5,'#6f6a5c');c.fillStyle='#fff';c.fillRect(-4,-1.5,1.5,1)}
 else{O(0,1.5,11,3,'rgba(60,45,30,.25)');O(0,-1,9.5,4.4,'#6b4a30','#3a2717');O(0,-5,7.2,3.6,'#7b5637','#3a2717');O(.5,-8.6,4.6,2.8,'#8c6340','#3a2717');c.fillStyle='#8c6340';c.fillRect(.5,-12.2,2,2);c.fillStyle='#a57d57';c.fillRect(-5,-6,3,1);c.fillRect(-2,-9.5,2,1)}
 // Cheirinho subindo (cocô) para chamar atenção.
 if(w.kind!=='pee'){c.strokeStyle='rgba(120,160,70,.75)';c.lineWidth=1/S*1.3;for(let i=0;i<2;i++){const ph=(t/900+i*.5)%1,x0=(i?4:-4);c.globalAlpha=Math.sin(ph*Math.PI);c.beginPath();for(let k=0;k<=6;k++){const yy=-12-k*2.2-ph*6,xx=x0+Math.sin(k*1.2+t/300+i)*1.6;k?c.lineTo(xx,yy):c.moveTo(xx,yy)}c.stroke()}c.globalAlpha=1}
 c.restore();
 // Esquecido por muito tempo: moscas voando em volta.
 if(w.kind!=='pee'&&age>20*60000){for(let i=0;i<2;i++){const a=t/(260+i*80)+i*2.4,fx=w.x+Math.cos(a)*(7+i*3)*S,fy=w.y-(15+Math.sin(a*1.7)*4+i*4)*S;rect(fx,fy,2,2,'#2c2723');c.fillStyle='rgba(255,255,255,.75)';c.fillRect(fx-1,fy-1,1,1);c.fillRect(fx+2,fy-1,1,1)}}
}
// Brinquedos: cada espécie tem os seus (todos servem para buscar, jogar para o alto ou empurrar).
const TOY_FOR={novelo:['cat','fox','dog','rabbit','hamster'],bolapraia:['cat','dog','fox','rabbit','hamster','bird','bat'],ratinho:['cat','fox'],pena:['cat','bird','fox'],osso:['dog','fox'],frisbee:['dog'],cenoura:['rabbit','hamster'],semente:['hamster','bird'],sininho:['bird','bat','cat'],fruta:['bat','rabbit','bird']};
const TOY_PHYS={novelo:{bounce:.2,fric:600},bolapraia:{grav:.7,bounce:.6},ratinho:{bounce:.15,fric:1100},pena:{grav:.25,bounce:0,fric:300},osso:{grav:1.1,bounce:.2,fric:450},frisbee:{grav:.45,bounce:.12,fric:380},cenoura:{bounce:.25,fric:600},semente:{bounce:.3},sininho:{bounce:.4},fruta:{bounce:.28}};
const toyOk=(id,kind=KIND[p?.species])=>{const C=CATALOG[id];if(C?.[5]){const sp=C[7]||[];return !sp.length||sp.map(x=>x==='cockatiel'?'bird':x).includes(kind)}return !TOY_FOR[id]||TOY_FOR[id].includes(kind)};
function toyKind(){if(!p?.inv||p.toy==='bola')return null;if(p.toy&&CATALOG[p.toy]?.[5]&&p.inv[p.toy]&&toyOk(p.toy))return CATALOG[p.toy][5];if(p.toy&&p.inv[p.toy]&&toyOk(p.toy))return p.toy;return Object.keys(TOY_FOR).find(k=>p.inv[k]&&toyOk(k)&&k!=='bolapraia')||(p.inv.bolapraia?'bolapraia':null)}
function toyPhysics(b,kind){if(!b)return;const fl=KIND[p?.species]==='bird'||KIND[p?.species]==='bat',P=TOY_PHYS[kind]||{};b.grav=fl?1:P.grav;b.bounce=P.bounce;b.fric=P.fric;if(kind==='sininho'&&b.rang!==b.rangSeen){b.rangSeen=b.rang;if(b.rang)Sound.sfx.bell?.()}}
function drawToy(b,t,alpha,kind){const d=N.depthAt(sceneName(),b.y),s=d*1.5,K=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),w,h)};c.save();c.globalAlpha=.25*alpha;oval(b.x,b.y,8*d,3*d,'#3b2f24');c.globalAlpha=alpha;
 const lift=kind==='pena'&&b.z>0?Math.sin(t/180)*3:0;c.translate(b.x+lift,b.y-b.z*d-4*d);c.scale(s,s);const sp=b.spin||0;
 if(kind==='frisbee'){c.scale(1,.45);c.beginPath();c.ellipse(0,0,8,8,0,0,7);c.fillStyle='#ff7a3d';c.fill();c.lineWidth=1.5;c.strokeStyle='#674939';c.stroke();c.beginPath();c.ellipse(0,0,4.5,4.5,0,0,7);c.strokeStyle='#ffd0a8';c.stroke()}
 else if(kind==='osso'){c.rotate(sp);K(-6,-1.5,12,3,'#f4ead2');for(const x of [-7,5])for(const y of [-3,1])K(x,y,2.5,2.5,'#f4ead2');c.strokeStyle='#674939';c.lineWidth=.8;c.strokeRect(-6,-1.5,12,3)}
 else if(kind==='ratinho'){const f=b.vx<0?-1:1;c.scale(f,1);c.beginPath();c.ellipse(0,0,6,3.5,0,0,7);c.fillStyle='#a9a4ad';c.fill();c.strokeStyle='#674939';c.lineWidth=.8;c.stroke();K(4,-4,2.5,2.5,'#e7a9b8');K(5,-1,1,1,'#1d1712');K(-9,0,4,1,'#e7a9b8')}
 else if(kind==='pena'){c.rotate(Math.sin(t/300)*.5);c.beginPath();c.ellipse(0,0,2.6,7,0,0,7);c.fillStyle='#4fb3d9';c.fill();c.beginPath();c.ellipse(0,-2,1.8,4,0,0,7);c.fillStyle='#f6d34a';c.fill();K(-.4,-8,.8,16,'#674939')}
 else if(kind==='cenoura'){c.rotate(sp*.5+.6);c.beginPath();c.moveTo(-3,-6);c.lineTo(3,-6);c.lineTo(0,7);c.closePath();c.fillStyle='#f28a2e';c.fill();c.strokeStyle='#674939';c.lineWidth=.8;c.stroke();K(-2,-9,1.5,3,'#5fae55');K(.5,-10,1.5,4,'#4b8a3a')}
 else if(kind==='semente'){c.rotate(sp*.4);c.beginPath();c.ellipse(0,0,3.6,6,0,0,7);c.fillStyle='#3d3530';c.fill();c.fillStyle='#e8e2d4';for(const y of [-3,0,3])c.fillRect(-.6,y-1,1.2,2);c.strokeStyle='#674939';c.lineWidth=.8;c.stroke()}
 else if(kind==='sininho'){c.rotate(Math.sin(t/120)*.25);c.beginPath();c.moveTo(-5,3);c.quadraticCurveTo(-5,-6,0,-6);c.quadraticCurveTo(5,-6,5,3);c.closePath();c.fillStyle='#f2c14e';c.fill();c.strokeStyle='#8a6a1f';c.lineWidth=.8;c.stroke();K(-6,2,12,2,'#d9a63b');K(-1,4,2,2,'#8a6a1f');K(-1,-8,2,2,'#e0605a')}
 else if(kind==='fruta'){c.beginPath();c.moveTo(-5,-3);c.quadraticCurveTo(0,-6,5,-3);c.quadraticCurveTo(4,4,0,6);c.quadraticCurveTo(-4,4,-5,-3);c.fillStyle='#e8484f';c.fill();c.strokeStyle='#674939';c.lineWidth=.8;c.stroke();c.fillStyle='#fbe7a8';for(const [x,y] of [[-2,-1],[2,0],[0,2],[-1,3.5]])c.fillRect(x,y,1,1);K(-3,-6,6,2,'#5fae55')}
 c.restore()}
function toyAt(b,t,alpha,kind){if(kind&&kind!=='novelo'&&kind!=='bolapraia'&&TOY_PHYS[kind])return drawToy(b,t,alpha,kind);return drawBall(b,t,alpha,kind)}
function drawBeach(b,t,alpha){const d=N.depthAt(sceneName(),b.y),r=(N.BALL_R+1.5)*d;c.save();c.globalAlpha=.25*alpha;oval(b.x,b.y,r*1.2,r*.45,'#3b2f24');c.globalAlpha=alpha;const cy=b.y-r-b.z*d,s=(b.spin||0);c.save();c.beginPath();c.ellipse(b.x,cy,r,r,0,0,7);c.clip();const C=['#e8584f','#f6d34a','#4f8fd0','#ffffff','#5fb36a','#ffffff'];for(let k=0;k<6;k++){c.fillStyle=C[k];c.beginPath();c.moveTo(b.x,cy);c.arc(b.x,cy,r+1,s+k*Math.PI/3,s+(k+1)*Math.PI/3);c.fill()}c.restore();oval(b.x,cy,r*.25,r*.25,'#ffffff');rect(b.x-r*.5,cy-r*.6,2*d,2*d,'rgba(255,255,255,.7)');c.restore()}
function drawBall(b,t,alpha=1,yarn=false){if(yarn==='bolapraia')return drawBeach(b,t,alpha);if(yarn)return drawYarn(b,t,alpha);const d=N.depthAt(sceneName(),b.y),r=N.BALL_R*d;c.save();c.globalAlpha=.25*alpha;oval(b.x,b.y,r*1.2-b.z*.05,r*.45,'#3b2f24');c.globalAlpha=alpha;const cy=b.y-r-b.z*d;oval(b.x,cy,r,r,'#d1655a');c.save();c.beginPath();c.ellipse(b.x,cy,r,r,0,0,7);c.clip();const s=(b.spin||0)%(Math.PI*2);c.fillStyle='#f3e3c3';c.fillRect(b.x-r,cy+Math.sin(s)*r*.6-1.2*d,r*2,2.4*d);c.restore();rect(b.x-r*.45,cy-r*.6,2*d,2*d,'#f6c9b4');c.restore()}
function drawInsect(ins,t){const d=N.depthAt(sceneName(),ins.y),f=ins.flee||0,x=ins.x+Math.sin(t/280)*7*d+f*70,y=ins.y-(ins.h+Math.sin(t/190)*4+f*110)*d,flap=Math.sin(t/45)>0;c.save();c.globalAlpha=1-f*.8;c.globalAlpha*=.25;oval(ins.x,ins.y,4*d,1.5*d,'#3b2f24');c.globalAlpha=1-f*.8;rect(x-(flap?5:3),y-3,flap?4:2,5,'#f2c14e');rect(x+1,y-3,flap?4:2,5,'#f2c14e');rect(x-1,y-2,2,6,'#51483d');c.restore()}
function drawYarn(b,t,alpha){const d=N.depthAt(sceneName(),b.y),r=(N.BALL_R+1)*d;c.save();c.globalAlpha=.25*alpha;oval(b.x,b.y,r*1.2,r*.45,'#3b2f24');c.globalAlpha=alpha;const cy=b.y-r-b.z*d;oval(b.x,cy,r,r,'#e889b0');c.strokeStyle='#c4648c';c.lineWidth=1.2;const s=(b.spin||0);for(let k=0;k<3;k++){c.beginPath();c.ellipse(b.x,cy,r*.9,r*.35,s+k*1.05,0,Math.PI*2);c.stroke()}c.beginPath();c.moveTo(b.x+r*.7,cy+r*.5);c.quadraticCurveTo(b.x+r*1.6,cy+r,b.x+r*1.3,b.y);c.stroke();c.restore()}
function bowl(x,y,kind,d){oval(x,y,15*d,5*d,'#5c4436');oval(x,y-3*d,13*d,5*d,kind==='water'?'#5b8fb8':'#d06a5a');oval(x,y-5*d,10*d,3*d,kind==='water'?'#9bcddd':'#b4733e')}

// Humor visível no rosto: triste com necessidades baixas, feliz quando bem cuidado.
function petMood(){if(!p)return'neutral';const n=Date.now(),food=1-(n-p.food)/(7*H),water=1-(n-p.water)/(5*H);if(p.sickSince||p.coldSince||p.fluSince||food<.25||water<.25||(p.hp??100)<50)return'sad';if(food>.5&&water>.5&&(p.waste||[]).length<2&&bond()>=15)return'happy';return bond()<15?'sad':'neutral'}
// Casinha da calopsita num poste (dentro de casa). Dormindo, aparece a cabecinha na entrada.
function birdhouse(x,y,inside,t){c.save();c.globalAlpha=.25;oval(x+2,y+2,16,4,'#3b2a20');c.restore();rect(x-3,y-60,6,60,'#8a6a4c');rect(x-12,y-3,24,5,'#8a6a4c');poly([[x-18,y-102],[x+18,y-102],[x+18,y-62],[x-18,y-62]],'#e3b27a');rect(x-16,y-100,4,36,'#d39f68');rect(x+10,y-100,4,36,'#d39f68');poly([[x-24,y-100],[x,y-122],[x+24,y-100]],'#c45b4a');rect(x-20,y-103,40,3,'#a44a3c');oval(x,y-84,7,7,'#3b2a20');rect(x-1,y-72,2,6,'#8a6a4c');rect(x-6,y-68,12,2,'#8a6a4c');if(inside){const k=colors[p.color]||'#eee3b8';oval(x,y-82,5.5,5,'#f6e6a0');poly([[x-2,y-87],[x+1,y-96],[x+4,y-88]],'#f6e6a0');rect(x-3,y-82,2,1,'#3b2e2a');rect(x+1,y-82,2,1,'#3b2e2a');rect(x+2,y-80,2,2,'#e99c53')}}
// Rodinha do hamster (aparece no lugar do vaso de planta).
function wheel(x,y,spin,front){const R=33,cy=y-R-2;if(front){c.save();c.translate(x,cy);c.lineWidth=4;c.strokeStyle='rgba(91,143,184,.9)';c.beginPath();c.arc(0,0,R,Math.PI*.05,Math.PI*.95);c.stroke();c.lineWidth=1.5;c.strokeStyle='rgba(155,205,221,.55)';for(let k=0;k<8;k++){const a=spin+k*Math.PI/4;if(Math.sin(a)<.2)continue;c.beginPath();c.moveTo(Math.cos(a)*R*.55,Math.sin(a)*R*.55);c.lineTo(Math.cos(a)*R,Math.sin(a)*R);c.stroke()}c.restore();return}c.save();c.globalAlpha=.25;oval(x,y+2,30,5,'#3b2a20');c.restore();rect(x-14,y-3,28,4,'#8a6a4c');rect(x-12,cy,4,y-cy,'#8a6a4c');rect(x+8,cy,4,y-cy,'#8a6a4c');c.save();c.translate(x,cy);c.fillStyle='rgba(220,238,245,.35)';c.beginPath();c.arc(0,0,R,0,7);c.fill();c.lineWidth=5;c.strokeStyle='#5b8fb8';c.beginPath();c.arc(0,0,R,0,7);c.stroke();c.lineWidth=2;c.strokeStyle='#9bcddd';for(let k=0;k<12;k++){const a=spin+k*Math.PI/6;c.beginPath();c.moveTo(Math.cos(a)*(R-2),Math.sin(a)*(R-2));c.lineTo(Math.cos(a)*(R-6),Math.sin(a)*(R-6));c.stroke()}for(let k=0;k<4;k++){const a=spin+k*Math.PI/2;c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a)*(R-3),Math.sin(a)*(R-3));c.stroke()}c.fillStyle='#5b8fb8';c.fillRect(-4,-4,8,8);c.restore()}
// Balão de necessidade acima do animal.
function needIcon(){if(!p)return null;const n=Date.now(),h=k=>(n-p[k])/H;if(p.sickSince)return'🤒';if(p.fluSince)return'🤧';if(p.coldSince)return'🥶';if(h('food')>=7)return'🍗';if(h('water')>=5)return'💧';if((p.waste||[]).length>=3)return'🧹';return null}
// Balão com ícone + legenda curta. Doença: balão vermelho com cruz médica, sempre visível e pulsando.
const NEED_LABEL={'🤒':'Doente','🤧':'Resfriado','🥶':'Com frio','🍗':'Fome','💧':'Sede','🧹':'Limpar'};
function bubble(x,y,icon,t=0){const sick=icon==='🤒',label=NEED_LABEL[icon]||'';
 if(sick){   // doença: só a cruz médica, num balão compacto que pulsa (sem texto)
  const pulse=.5+.5*Math.sin(t/260),s=26,bx=Math.round(x-s/2),by=Math.round(y-s-6);c.save();c.fillStyle='#fff1f0';c.strokeStyle=`rgb(${200+40*pulse},${60-20*pulse},${55-20*pulse})`;c.lineWidth=2.2;
  c.beginPath();c.roundRect(bx,by,s,s,8);c.fill();c.stroke();c.beginPath();c.moveTo(x-4,by+s);c.lineTo(x,by+s+5);c.lineTo(x+4,by+s);c.closePath();c.fill();c.stroke();
  c.fillStyle='#d8433b';c.beginPath();c.arc(x,by+s/2,8.5,0,7);c.fill();c.fillStyle='#ffffff';c.fillRect(x-2,by+s/2-5.5,4,11);c.fillRect(x-5.5,by+s/2-2,11,4);c.restore();return}c.save();c.font='bold 11px system-ui';const w=Math.max(54,c.measureText(label).width+36),h=26,bx=Math.round(x-w/2),by=Math.round(y-h-5);
 const pulse=sick?.5+.5*Math.sin(t/260):0;c.fillStyle=sick?'#fff1f0':'#fff6e5';c.strokeStyle=sick?`rgb(${200+40*pulse},${60-20*pulse},${55-20*pulse})`:'#a77c52';c.lineWidth=sick?2.2:1.5;
 c.beginPath();c.roundRect(bx,by,w,h,9);c.fill();c.stroke();c.beginPath();c.moveTo(x-4,by+h);c.lineTo(x,by+h+6);c.lineTo(x+4,by+h);c.closePath();c.fill();c.beginPath();c.moveTo(x-4,by+h);c.lineTo(x,by+h+6);c.lineTo(x+4,by+h);c.stroke();
 const ix=bx+14,iy=by+h/2;
 if(sick){c.fillStyle='#d8433b';c.beginPath();c.arc(ix,iy,9,0,7);c.fill();c.fillStyle='#ffffff';c.fillRect(ix-2,iy-6,4,12);c.fillRect(ix-6,iy-2,12,4)}   // cruz médica
 else{c.font='14px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(icon,ix,iy+.5)}
 c.font='bold 11px system-ui';c.textAlign='left';c.textBaseline='middle';c.fillStyle=sick?'#b3261e':'#674939';c.fillText(label,ix+13,iy+.5);c.restore()}

function toggleHome(){indoors=!indoors;if(indoors&&!hostDecor&&!localStorage.getItem('pv-lamp-tip')){localStorage.setItem('pv-lamp-tip','1');setTimeout(()=>toast('💡 Dica: toque na lâmpada do teto para apagar a luz e pôr '+(p?.name||'seu bichinho')+' para dormir',4500),900)}if(!indoors&&p?.lightsOff){lightsOn(true);if(motion?.idleSleep)Brain.wakeUp(motion,performance.now())}rainDismissed=true;$('items').hidden=true;$('shelter').hidden=true;$('home').textContent=indoors?'🌳':'🏠';if(p){p.indoors=indoors;save()}Brain.enterScene(motion,sceneName(),performance.now())}
$('home').textContent=indoors?'🌳':'🏠';

// ---------- Visitantes (animais de amigos) ----------
let visitors=[],careTarget=null,hostWasOnline=null;const visitMoment=t=>{if(!t||!p||t.id===p.id)return;p.visitMoments??=[];if(p.visitMoments.includes(t.owner_id))return;p.visitMoments.push(t.owner_id);save();setTimeout(()=>moment('Visita a '+(t.name||'um amigo')+' 🏡'),4000)};const guestBrains=new Map();
// Reações rápidas na visita: balões de emoji sobre o bichinho de quem reagiu (4 segundos).
const bubbles=new Map(),seenReacts=new Set();let reactAt=0;
function drawBubble(m,emoji,t0,t){const u=(t-t0)/4000;if(u>1)return false;const pop=Math.min(1,(t-t0)/180),y=m.fy-108-Math.sin(Math.min(1,u*3)*Math.PI/2)*6;c.save();c.globalAlpha=u>.85?(1-u)/.15:1;c.translate(m.fx,y);c.scale(pop,pop);
 c.fillStyle='#fff';c.strokeStyle='#4a3426';c.lineWidth=2;c.beginPath();c.roundRect(-17,-17,34,30,12);c.fill();c.stroke();c.beginPath();c.moveTo(-5,13);c.lineTo(0,21);c.lineTo(5,13);c.closePath();c.fill();c.beginPath();c.moveTo(-5,13);c.lineTo(0,21);c.lineTo(5,13);c.stroke();c.fillStyle='#fff';c.fillRect(-6,11,12,3);
 c.font='20px system-ui,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(emoji,0,-2);c.restore();return true}
function drawBubbles(t){if(!bubbles.size)return;for(const [id,b] of bubbles){const m=id==='me'?motion:(()=>{const v=visitors.find(x=>x.owner_id===id);return v?guestBrains.get(v.id):(id===social?.player?.()?.id?motion:null)})();if(!m||!drawBubble(m,b.emoji,b.t0,t))bubbles.delete(id)}}
for(const b of document.querySelectorAll('#reactbar button'))b.onclick=async()=>{const t=performance.now();if(t<reactAt)return;reactAt=t+2200;const emoji=b.textContent;bubbles.set('me',{emoji,t0:t});Sound.sfx.tap();try{await social.react(emoji)}catch(e){if(!/Calma/.test(e.message||''))toast(e.message||'Não foi possível reagir')}};
function guestBrain(v,t){const sc=sceneName();let b=guestBrains.get(v.id);if(!b){b=Brain.createPet(sc);const q=N.randomFree(sc);b.fx=q.x;b.fy=q.y;guestBrains.set(v.id,b);Brain.start(b,'walk',t,{})}
 else if(b.scene!==sc){Brain.enterScene(b,sc,t);const q=N.randomFree(sc);b.fx=q.x;b.fy=q.y;Brain.start(b,'walk',t,{scene:sc})}   // visitas acompanham o dono para dentro e para fora de casa
 return b}
const API_NAME={cat:'Gato',dog:'Cachorro',fox:'Raposa',rabbit:'Coelho',hamster:'Hamster',cockatiel:'Calopsita',bat:'Morcego'};
// Brincadeiras entre os animais que estão juntos: cumprimento (se cheiram) e pega-pega.
let socialAt=0,duo=null;const SOCIAL_OK=new Set(['walk','explore','sit','sniff','sniffwalk','wag','stand','alert','hop','peck','scratch','seek','groom']),sparks=[];
function socialTick(t,scene){if(!p||!visitors.length){socialAt=Math.max(socialAt,t+4000);return}
 const all=[{b:motion,k:KIND[p.species]},...visitors.map(v=>({b:guestBrain(v,t),k:v.species==='cockatiel'?'bird':v.species}))];
 // corações enquanto se cumprimentam de pertinho
 for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const A=all[i].b,B=all[j].b;if(A.beh==='greet'&&B.beh==='greet'&&A.stage===1&&B.stage===1&&Math.hypot(A.fx-B.fx,(A.fy-B.fy)*2)<100&&t>(A.heartAt||0)){A.heartAt=t+650;sparks.push({x:(A.fx+B.fx)/2,y:Math.min(A.fy,B.fy)-62,t0:t,k:'heart'})}}
 for(const x of all)if(x.b.beh==='chase'&&t>(x.b.dustAt||0)&&x.b.stage===0){x.b.dustAt=t+220;sparks.push({x:x.b.fx-x.b.dir*14,y:x.b.fy+2,t0:t,k:'dust'})}
 // Brincando juntos de bola: o amigo corre atrás da mesma bolinha e chuta de volta.
 if(duo){const A=duo.a,B=duo.b,ball=A.ball;if(t>duo.until||A.beh!=='ball'||!ball||Brain.isAsleep(B)||B.jump){duo=null}else{
  if(B.beh!=='chase'&&t>duo.next){duo.next=t+2600;Brain.start(B,'chase',t,{target:{get fx(){return ball.x},get fy(){return ball.y}}})}
  if(Math.hypot(B.fx-ball.x,(B.fy-ball.y)*2)<78&&t>duo.kick&&(ball.z||0)<6){duo.kick=t+1400;const dir=Math.sign(A.fx-ball.x)||1;ball.vx=dir*(.05+Math.random()*.03);ball.vy=(A.fy-ball.y)*.0004;ball.vz=.02;Sound.sfx.ball();sparks.push({x:ball.x,y:ball.y-30,t0:t,k:'bang'})}}}
 if(t<socialAt)return;socialAt=t+9000+Math.random()*8000;
 const free=all.filter(x=>SOCIAL_OK.has(x.b.beh)&&!Brain.isAsleep(x.b)&&!x.b.onBed&&!x.b.jump&&!x.b.hidden);if(free.length<2)return;
 const A=free[0].b===motion&&Math.random()<.65?free[0]:free[Math.floor(Math.random()*free.length)],rest=free.filter(x=>x!==A),B=rest[Math.floor(Math.random()*rest.length)];
 const fly=x=>x.k==='bird'||x.k==='bat';
 const r=Math.random();
 if(scene==='garden'&&!fly(A)&&!fly(B)&&r<.3){Brain.start(A.b,'ball',t,{...(A.b===motion?ctxFor():{scene}),kind:A.k});if(A.b.beh==='ball'){duo={a:A.b,b:B.b,until:t+30000,next:t+400,kick:0};sparks.push({x:B.b.fx,y:B.b.fy-70,t0:t,k:'heart'})}return}
 if(r>.82){const side=A.b.fx<B.b.fx?-1:1,to={x:B.b.fx+side*52*N.depthAt(scene,B.b.fy),y:B.b.fy};Brain.start(A.b,'greet',t,{to,faceRef:B.b,chain:['lie','lie']});Brain.start(B.b,'greet',t,{faceRef:A.b,hold:Math.hypot(to.x-A.b.fx,to.y-A.b.fy)/.045+2600,chain:['lie','lie']});return}   // deitam juntinhos
 if(!fly(A)&&!fly(B)&&Math.random()<.45){Brain.start(B.b,'run',t,{scene});Brain.start(A.b,'chase',t,{target:B.b});sparks.push({x:A.b.fx,y:A.b.fy-70,t0:t,k:'bang'})}
 else{const side=A.b.fx<B.b.fx?-1:1,to={x:B.b.fx+side*70*N.depthAt(scene,B.b.fy),y:B.b.fy};Brain.start(A.b,'greet',t,{to,faceRef:B.b});Brain.start(B.b,'greet',t,{faceRef:A.b,hold:Math.hypot(to.x-A.b.fx,to.y-A.b.fy)/.045+3200})}}
// ---------- Vida selvagem: bichos do jardim e como o bichinho reage a eles ----------
const wild=Wild.createWorld();let wildAt=0,hostDecor=null,hostLayoutKey='',hostRoom=null,hostHouse=N.HOUSE_DEFAULT,hostGarden=N.GARDEN_DEFAULT;   // visitando: a casa do amigo do jeito que ele arrumou
// Decoração do cenário: a sua, ou a do amigo que você está visitando.
const hasDecor=id=>hostDecor?hostDecor.includes(id):!!p?.inv?.[id]&&!p.stored?.includes(id);   // guardado = continua seu, mas fora da casa/jardim
const BOX={x:220,y:428};
// ---------- Casa decorada: o jogador arrasta caminha, potes, caixa e tapete ----------
let houseLayout=N.cleanLayout(p?.layout),gardenLayout=N.cleanGarden(p?.layout),appliedLayout=null,appliedGarden=null,gardenOwnedKey='',editing=null;
const GARDEN_ITEM={feeder:'comedouro',pond:'laguinho',lantern:'lanterna',flowers:'flores'};
const gardenOwned=()=>new Set(Object.keys(GARDEN_ITEM).filter(k=>hasDecor(GARDEN_ITEM[k])));
let decorHidden=null,lightHidden=null;
function applyLayout(){if(decorHidden!==!!hostDecor){decorHidden=!!hostDecor;$('decor').hidden=decorHidden}const want=editing?.scene==='house'?editing.draft:(hostDecor?hostHouse:houseLayout);
 if(want!==appliedLayout){appliedLayout=want;const L=N.setHouseLayout(want);BOX.x=L.box.x;BOX.y=L.box.y}
 const gw=editing?.scene==='garden'?editing.draft:(hostDecor?hostGarden:gardenLayout),own=gardenOwned(),ok=[...own].join();
 if(gw!==appliedGarden||ok!==gardenOwnedKey){appliedGarden=gw;gardenOwnedKey=ok;const G=N.setGardenLayout(gw,own);   // comedouro, laguinho e lanterna mudam também para os bichos e a luz
  Object.assign(Wild.FEEDER,{x:G.feeder.x,y:G.feeder.y-2});Object.assign(Wild.POND,{x:G.pond.x,y:G.pond.y});Object.assign(Wild.LAMP,{x:G.lantern.x,y:G.lantern.y-1});
  Object.assign(Brain.FEEDER_ROOF,{x:G.feeder.x,y:G.feeder.y});Object.assign(Brain.FEEDER_HANG,{x:G.feeder.x,y:G.feeder.y})}}
// Caixa de papelão (o gato adora entrar): abas abertas com contorno, fita, sombra e lateral em volume, para ser lida como caixa (antes parecia uma mancha no tapete).
function drawBox(back){const d=N.depthAt('house',BOX.y),w=30*d,h=26*d,x=BOX.x,y=BOX.y,dk=timeState().dark*.3,col=a=>mixc(a,dk),ln=mixc('#6b4a2c',dk);
 const flap=(pts,fill)=>{c.fillStyle=col(fill);c.beginPath();pts.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b));c.closePath();c.fill();c.lineWidth=1.4;c.strokeStyle=ln;c.stroke()};
 if(back){c.save();c.globalAlpha=.28;oval(x+3*d,y+2,w+8,7*d,'#3b2a20');c.restore();
  const top=y-h-9*d;flap([[x-w,top],[x+w,top],[x+w-6*d,top-12*d],[x-w+6*d,top-12*d]],'#b88a50');   // aba de trás, em pé
  c.fillStyle=col('#4a321c');c.fillRect(x-w+2,top+1,w*2-4,9*d);   // o fundo escuro de dentro
  flap([[x-w,top+1],[x-w-11*d,top-14*d],[x-w+9*d,top-17*d],[x-w+12*d,top+1]],'#d3a465');flap([[x+w,top+1],[x+w+10*d,top-15*d],[x+w-9*d,top-17*d],[x+w-12*d,top+1]],'#c89858');return}
 const top=y-h;c.fillStyle=col('#d1a061');c.fillRect(x-w,top,w*2,h);
 c.fillStyle=col('#b9884e');c.fillRect(x+w-7*d,top,7*d,h);   // lateral na sombra (volume)
 c.fillStyle=col('#e9cf98');c.fillRect(x-2.5*d,top,5*d,h);   // fita
 c.fillStyle=col('#e6c58a');c.fillRect(x-w,top,w*2,2.5*d);   // borda clara de cima
 c.lineWidth=1.6;c.strokeStyle=ln;c.strokeRect(x-w,top,w*2,h);c.beginPath();c.moveTo(x+w-7*d,top);c.lineTo(x+w-7*d,y);c.stroke();
 c.fillStyle=col('#f3e4c4');c.fillRect(x-w+5*d,top+8*d,11*d,8*d);c.strokeStyle=col('#a77845');c.lineWidth=1;c.strokeRect(x-w+5*d,top+8*d,11*d,8*d);   // etiqueta
 c.fillStyle=col('#a77845');c.beginPath();c.arc(x-w+10.5*d,top+12.6*d,1.8*d,0,7);c.fill();for(const[a,b]of[[-2.2,-2.6],[0,-3.4],[2.2,-2.6]]){c.beginPath();c.arc(x-w+10.5*d+a*d,top+12.6*d+b*d,.9*d,0,7);c.fill()}}   // patinha carimbada
const mixc=(hex,k)=>{const n=parseInt(hex.slice(1),16),r=n>>16&255,g=n>>8&255,b=n&255,t=[58,53,80];return'rgb('+[r,g,b].map((v,i)=>Math.round(v+(t[i]-v)*k)).join(',')+')'};
const WILD_OK=new Set(['walk','explore','sit','sniff','sniffwalk','wag','stand','alert','hop','peck','seek','groom','lie','stretch','yawn']);
const wildSfx=k=>{if(k==='buzz'||Math.random()<.7)Sound.sfx[k]?.()};
// ---------- Carnaval: bichinho sambando de vez em quando + aviso ----------
let samba=0;function carnivalTick(on,t){if(!on||!p||p.died||t<samba)return;samba=t+35000+Math.random()*25000;const m=motion;if(Brain.isAsleep(m)||m.hidden||m.onBed||!WILD_OK.has(m.beh))return;Brain.start(m,'spin',t,ctxFor());sparks.push({x:m.fx,y:m.fy-70,t0:t,k:'heart'})}
function carnivalCard(){if(!p||p.died||!isCarnival(new Date(Date.now()+fwShift)))return;const k='pv-carnaval-'+new Date().getFullYear();try{if(localStorage.getItem(k))return;localStorage.setItem(k,'1')}catch{}
 eventCard({kind:'banner',title:'🎉 É Carnaval na vila!',message:'Tem confete, bandeirinhas e batucada no jardim, e '+p.name+' não para de sambar! A tiara de plumas e o colar havaiano estão na loja até a Quarta-feira de Cinzas.'})}
// ---------- Réveillon: fogos no céu, som e o bichinho olhando ----------
let fwShift=0,fwLast=-1,fwReactAt=0;
const fwNow=()=>{const n=Date.now()+fwShift;return fireworkRate(new Date(n))||fireworkRate(new Date(n-3000))?n:0};
function fireworkTick(now,scene){if(!now||(scene!=='garden'&&scene!=='house'))return;const s=fireworkSlot(now);if(s===fwLast)return;const first=fwLast<0;fwLast=s;const b=fireworkAt(s);if(!b||first)return;
 Sound.sfx.firework();const t=performance.now(),m=motion;if(!p||p.died||t<fwReactAt||Brain.isAsleep(m)||m.hidden||m.onBed||m.jump||m.chain?.length||!WILD_OK.has(m.beh))return;
 fwReactAt=t+14000+Math.random()*12000;const ctx=ctxFor();
 if(scene==='house')Brain.start(m,'watch',t,{...ctx,to:N.nearestFree('house',140+Math.random()*40,312),back:true,hold:5000+Math.random()*3000});
 else Brain.start(m,'watch',t,{...ctx,faceRef:{x:b.x,y:m.fy-120,z:0},hold:3200+Math.random()*2500});
 if(Math.random()<.4)setTimeout(()=>Sound.voice(KIND[p.species],ageStage(ageDays()),'happy'),900)}
function newYearCard(){const d=new Date(Date.now()+fwShift),k='pv-ny-'+d.getFullYear()+'-'+d.getMonth();if(!p||p.died)return;
 const eve=d.getMonth()===11&&d.getDate()===31,day=d.getMonth()===0&&d.getDate()===1;if(!eve&&!day)return;try{if(localStorage.getItem(k))return;localStorage.setItem(k,'1')}catch{}
 eventCard({kind:'banner',title:eve?'Hoje tem fogos! 🎆':'Feliz '+d.getFullYear()+'! 🥳',message:eve?'À noite o céu da vila se enche de fogos, e à meia-noite tem a grande virada. Venha ver com '+p.name+'! O chapéu de festa está na loja até 6/1.':p.name+' viu os fogos da virada com você. Que o novo ano seja cheio de carinho, petiscos e brincadeiras!'})}
// ---------- Foto do bichinho para compartilhar ----------
// Monta um cartão 1080×1350 (formato de post) com o jardim/casa ao redor do bichinho, nome, idade e o link de convite.
async function petPhoto(){if(!p||p.died)return;
 const fl=document.createElement('div');fl.id='flash';document.body.append(fl);setTimeout(()=>fl.remove(),500);Sound.sfx.snap();
 const W=1080,Hh=1350,k=document.createElement('canvas');k.width=W;k.height=Hh;const g=k.getContext('2d');
 const bg=g.createLinearGradient(0,0,0,Hh);bg.addColorStop(0,'#fff6df');bg.addColorStop(1,'#f3e2bf');g.fillStyle=bg;g.fillRect(0,0,W,Hh);
 // recorte da cena ao redor do bichinho (proporção 4:5), sem suavizar os pixels
 const cw=320,ch=LH,sw=Math.min(cw,250),sh=Math.min(ch,sw*.9);let sx=Math.round((motion?.fx||160)-sw/2),sy=Math.round((motion?.fy||420)-sh*.6);sx=Math.max(0,Math.min(cw-sw,sx));sy=Math.max(0,Math.min(ch-sh,sy));
 const fx=60,fy=60,fw=W-120,fh=Math.round(fw*sh/sw);
 g.save();g.shadowColor='rgba(80,55,30,.25)';g.shadowBlur=30;g.shadowOffsetY=10;g.fillStyle='#fff';const rr=(x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r)};rr(fx-14,fy-14,fw+28,fh+28,46);g.fill();g.restore();
 g.save();rr(fx,fy,fw,fh,34);g.clip();g.imageSmoothingEnabled=false;g.drawImage(canvas,sx*K,sy*K,sw*K,sh*K,fx,fy,fw,fh);g.restore();
 const age=ageDays(),ty=fy+fh+92;g.fillStyle='#4a3426';g.textAlign='center';g.font='800 84px system-ui,-apple-system,Segoe UI,Roboto,sans-serif';g.fillText(p.name,W/2,ty);
 g.font='600 40px system-ui,-apple-system,Segoe UI,Roboto,sans-serif';g.fillStyle='#8a6a52';g.fillText(p.species+' · '+(age===0?'chegou hoje':age+(age===1?' dia':' dias')+' comigo')+' 🐾',W/2,ty+62);
 const code=social?.online()?await social.friendCode():'';const link='petvillage.vercel.app'+(code?'/?amigo='+code:'');
 g.fillStyle='#5aa55a';rr(W/2-330,Hh-128,660,82,41);g.fill();g.fillStyle='#fff';g.font='700 34px system-ui,-apple-system,Segoe UI,Roboto,sans-serif';g.fillText('Cuide de um bichinho comigo!',W/2,Hh-77);
 g.fillStyle='#8a6a52';g.font='600 28px system-ui,-apple-system,Segoe UI,Roboto,sans-serif';g.fillText('Pet Village · '+link,W/2,Hh-14);
 const blob=await new Promise(r=>k.toBlob(r,'image/png'));if(!blob){toast('Não foi possível tirar a foto');return}
 const file=new File([blob],'pet-village-'+p.name.normalize('NFD').replace(/[^\w]/g,'').toLowerCase()+'.png',{type:'image/png'}),url=URL.createObjectURL(blob);
 const box=document.createElement('div');box.className='nickbox photobox';const d=document.createElement('div');const img=document.createElement('img');img.src=url;img.alt='Foto de '+p.name;
 const row=document.createElement('div');row.style.cssText='display:flex;gap:8px';const close=document.createElement('button');close.textContent='Fechar';
 const share=document.createElement('button');share.textContent='📤 Compartilhar';share.style.cssText='flex:1;background:#5aa55a;color:#fff;font-weight:700';
 const text=p.name+' no Pet Village 🐾 Vem cuidar de um bichinho comigo: https://'+link;
 share.onclick=async()=>{try{if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],text});else{const a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();toast('Foto salva! 📷')}checkAch?.()}catch(e){if(e?.name!=='AbortError')toast('Não foi possível compartilhar')}};
 close.onclick=()=>{box.remove();URL.revokeObjectURL(url)};row.append(close,share);d.append(img,row);box.append(d);box.onclick=e=>{if(e.target===box)close.onclick()};document.body.append(box)}
$('photo').onclick=()=>petPhoto().catch(e=>{reportError(e,'photo');toast('Não foi possível tirar a foto')});
// ---------- Aniversário do bichinho (todo mês, no dia em que nasceu) ----------
let cakeSpot=null,confetti=[];
function bdayInfo(){if(!p?.born||p.died)return null;const b=new Date(p.born),n=new Date(),last=new Date(n.getFullYear(),n.getMonth()+1,0).getDate();
 const months=(n.getFullYear()-b.getFullYear())*12+n.getMonth()-b.getMonth();if(months<1||n.getDate()!==Math.min(b.getDate(),last))return null;
 return {months,key:'bday_'+months,done:!!p.ach?.['bday_'+months],label:months%12===0?(months/12===1?'1 ano':months/12+' anos'):months===1?'1 mês':months+' meses'}}
function drawCake(t,B){const {x,y}=cakeSpot;c.save();c.translate(x,y);c.scale(1.3,1.3);
 c.globalAlpha=.25;oval(0,2,20,4,'#3b2a20');c.globalAlpha=1;
 rect(-18,-14,36,14,'#f3b6c8');rect(-18,-14,36,3,'#fbe3ea');rect(-18,-4,36,4,'#e391ab');rect(-15,-22,30,9,'#fff3e6');rect(-15,-22,30,2,'#ffffff');
 for(let i=-15;i<15;i+=5)rect(i,-14,3,2+(i&2),'#fff3e6');for(const [dx,col] of [[-10,'#e0484d'],[0,'#5aa55a'],[10,'#3f7fc9']])rect(dx-1,-10,3,2,col);
 if(B.done){c.fillStyle='#f3b6c8';c.beginPath();c.moveTo(4,-22);c.lineTo(15,-22);c.lineTo(15,0);c.lineTo(4,0);c.closePath();c.fillStyle='rgba(120,70,60,.35)';c.fill()}   // já cortado
 const n=B.months%12===0?1:Math.min(5,B.months);for(let i=0;i<n;i++){const cx=(i-(n-1)/2)*6;rect(cx-1,-31,3,9,['#7fd6ff','#ffd75e','#ff6b8b','#9cf07a','#c99bff'][i%5]);
  if(!B.done){const f=Math.sin(t/90+i*2)*1;c.fillStyle='#ffd75e';c.beginPath();c.ellipse(cx+.5+f*.4,-35,2,3.4,0,0,7);c.fill();c.fillStyle='#fff6c8';c.fillRect(cx,-35,1.5,2)}
  else{c.globalAlpha=.5;rect(cx,-36-((t/40+i*7)%10),1.5,2,'#d8d2c8');c.globalAlpha=1}}
 if(B.months%12===0){c.fillStyle='#fff';c.font='800 9px system-ui,sans-serif';c.textAlign='center';c.fillText('🎉',0,-40)}
 c.restore()}
function drawConfetti(t){confetti=confetti.filter(q=>t-q.t0<3200);for(const q of confetti){const u=(t-q.t0)/1000;c.save();c.globalAlpha=Math.max(0,1-u/3.2);c.translate(q.x+q.vx*u*60+Math.sin(u*4+q.w)*6,q.y+q.vy*u*60+u*u*38);c.rotate(u*q.r);c.fillStyle=q.col;c.fillRect(-2,-1,4,2.5);c.restore()}}
async function blowCandles(){const B=bdayInfo();if(!B||B.done)return;p.ach??={};p.ach[B.key]=Date.now();save();
 const t=performance.now();for(let i=0;i<70;i++)confetti.push({x:cakeSpot.x+(Math.random()-.5)*30,y:cakeSpot.y-40,vx:(Math.random()-.5)*2.4,vy:-1.6-Math.random()*1.8,r:(Math.random()-.5)*12,w:Math.random()*6,col:['#ff6b8b','#ffd75e','#7fd6ff','#9cf07a','#c99bff','#ff9a4a'][i%6],t0:t});
 Sound.sfx.snap();setTimeout(()=>Sound.sfx.coin(),180);setTimeout(()=>Sound.sfx.bell(),380);setTimeout(()=>Sound.voice(KIND[p.species],ageStage(ageDays()),'happy'),600);
 Brain.trigger(motion,'love',t,ctxFor());sparks.push({x:motion.fx,y:motion.fy-70,t0:t,k:'heart'});
 let reward=B.months%12===0?100:Math.min(40,10+2*B.months);
 if(social?.online()&&p.id){try{const r=await social.call('rewards',{action:'bday'});p.coins=r.coins;reward=r.reward;save()}catch(e){if(!/já foi aberto/.test(e.message)){delete p.ach[B.key];save();toast('Não foi possível abrir o presente agora');return}reward=0}}else{p.coins+=reward;save()}
 setTimeout(()=>moment('Aniversário de '+B.label+' 🎂'),1200);
 eventCard({kind:'banner',title:'🎂 Feliz aniversário, '+p.name+'!',message:p.name+' está fazendo '+B.label+' com você! '+(reward?'Ganhou '+reward+' 🪙 de presente. ':'')+'Obrigado por cuidar tão bem 💛'})}
function bdayCard(){const B=bdayInfo();if(!B||B.done)return;const k='pv-bday-'+B.key;try{if(localStorage.getItem(k))return;localStorage.setItem(k,'1')}catch{}
 eventCard({kind:'banner',title:'🎂 Hoje é aniversário de '+p.name+'!',message:p.name+' faz '+B.label+' hoje. Tem um bolo com velinhas esperando: toque nele para soprar e abrir o presente!'})}
// Boas-vindas: ao voltar depois de 3 h ou mais, o bichinho corre até você e pula de alegria.
// ---------- Vínculo: o bichinho lembra de como foi cuidado ----------
// Sobe com carinho, brincadeira e cuidados; cai devagar quando você some por mais de um dia.
// Muda a recepção quando você volta, o humor e os carinhos espontâneos.
const BOND_NAMES=[[90,'Melhores amigos'],[70,'Grudadinhos'],[45,'Amigos'],[20,'Se conhecendo'],[0,'Tímido com você']];
function bond(){if(!p)return 50;const n=Date.now();p.bond??=50;p.bondAt??=n;const away=(n-p.bondAt)/DAY;if(away>1){p.bond=Math.max(0,p.bond-(away-1)*12);p.bondAt=n-DAY}return p.bond}
const bondName=v=>BOND_NAMES.find(([m])=>v>=m)[1];
function bondAdd(k){if(!p||p.died)return;const b0=bond();p.bond=Math.min(100,b0+k);p.bondAt=Date.now();save();if(b0<90&&p.bond>=90&&!p.bestFriend){p.bestFriend=Date.now();save();setTimeout(()=>{toast('💞 Vocês agora são melhores amigos!',3500);moment('Melhores amigos 💞')},600)}}
// Álbum de momentos: uma fotinho automática nos momentos especiais (fica guardada neste aparelho).
function moments(){try{return JSON.parse(localStorage.getItem('pv-moments')||'[]')}catch{return[]}}
function moment(caption){try{if(!p)return;const w=216,h=Math.round(w*canvas.height/canvas.width),o=document.createElement('canvas');o.width=w;o.height=h;o.getContext('2d').drawImage(canvas,0,0,w,h);
 const list=[{img:o.toDataURL('image/jpeg',.72),caption,at:Date.now(),pet:p.name},...moments()].slice(0,12);localStorage.setItem('pv-moments',JSON.stringify(list));toast('📸 Momento guardado no álbum: '+caption,2600)}catch{}}
function welcomeBack(away){if(!p||p.died||away<3*H||Brain.isAsleep(motion)||p.sickSince||p.coldSince||motion.onBed)return;const t=performance.now(),b=bond(),long=away>=DAY;Brain.start(motion,'welcome',t,ctxFor());
 setTimeout(()=>{Sound.voice(KIND[p.species],ageStage(ageDays()),b<20?'sad':'happy');const n=b<20?1:b>=70?7:4;for(let i=0;i<n;i++)sparks.push({x:motion.fx+(i-(n-1)/2)*12,y:motion.fy-70-(i%3)*7,t0:performance.now()+i*160,k:'heart'});
  toast(b<20?p.name+' está tímido… faça um carinho para ele se soltar 🤚':long?p.name+' sentiu muito a sua falta! 🥺💛':b>=70?p.name+' correu para te receber! 💞':p.name+' sentiu sua falta! 💛',3500)},1200)}
// Carinho espontâneo: quem tem vínculo forte vem pedir carinho de vez em quando.
setInterval(()=>{if(!p||p.died||document.hidden||bath||editing||document.getElementsByClassName('mgbox').length||Brain.isAsleep(motion)||motion.onBed||bond()<70||Math.random()>.18)return;if(Date.now()-lastActive>120000)return;
 const t=performance.now();Brain.trigger(motion,'love',t,ctxFor());Sound.voice(KIND[p.species],ageStage(ageDays()),'happy');for(let i=0;i<2;i++)sparks.push({x:motion.fx+(i?8:-8),y:motion.fy-74,t0:t+i*200,k:'heart'})},20000);
function wildTick(m,t,dt,ctx,scene,ts){if(!welcomeDone&&p&&!p.died&&bootSeen!==null){welcomeDone=true;welcomeBack(Date.now()-bootSeen)}if(!m.tricks&&p?.species)syncTricks();
 const hr=new Date().getHours(),pets=[m,...visitors.map(v=>guestBrain(v,t))];
 Wild.stepWorld(wild,t,dt,{scene,waste:scene==='house'?(p.waste||[]).filter(w=>w.scene==='house'):null,night:ts.night,dusk:hr>=18&&hr<20,raining:raining(),wet:false,temp:weather.temp,season:season(new Date(),coords?.lat),feeder:hasDecor('comedouro'),pond:hasDecor('laguinho'),lantern:hasDecor('lanterna'),flowers:hasDecor('flores')},pets,wildSfx);
 if(m.ate&&t-m.ate<100){m.ate=0;Sound.sfx.snap();sparks.push({x:m.fx,y:m.fy-60,t0:t,k:'heart'})}
 if((scene!=='garden'&&scene!=='house')||t<wildAt||!p||p.died)return;
 wildAt=t+3500+Math.random()*5000;
 const dry=m.beh==='shelter'&&m.stage===1;   // na chuva, debaixo da árvore: só observa, sem sair do abrigo
 if(!(WILD_OK.has(m.beh)||dry)||Brain.isAsleep(m)||m.hidden||m.onBed||m.jump||ctx.sick||ctx.cold||m.chain?.length)return;
 if(scene==='house'){const fl=ctx.kind==='bird'||ctx.kind==='bat';
  if(hasDecor('caixa')&&!fl&&Math.random()<.22){Brain.start(m,'box',t,{...ctx,box:BOX});return}
  if(raining()&&Math.random()<.3){Brain.start(m,'watch',t,{...ctx,to:N.nearestFree('house',140+Math.random()*40,312),back:true,hold:6000+Math.random()*4000});return}
  if(m.tricks?.length&&Math.random()<.08){doTrick(m.tricks[Math.floor(Math.random()*m.tricks.length)],false);return}}
 else if(m.tricks?.length&&Math.random()<.05){doTrick(m.tricks[Math.floor(Math.random()*m.tricks.length)],false);return}
 const cr=Wild.interesting(wild,m);if(!cr||Math.random()<.15)return;
 const k=ctx.kind,face=cr.type==='ants'?Wild.antHead(cr):cr,bang=()=>sparks.push({x:m.fx,y:m.fy-78*N.depthAt(scene,m.fy),t0:t,k:'bang'});
 const watch=(hold,reach)=>Brain.start(m,'watch',t,{...ctx,faceRef:cr,hold,reach});
 const sniffAt=()=>{const side=face.x>m.fx?-1:1,to=N.nearestFree(scene,face.x+side*34,face.y);Brain.start(m,'greet',t,{...ctx,to,faceRef:{fx:face.x,fy:face.y},hold:3000})};
 const flier=k==='bird'||k==='bat';
 discover(Wild.entryOf(cr),cr);
 if(dry){if(cr.type==='frog'||cr.type==='bird')bang();watch(3800);return}
 switch(cr.type){
  case 'butterfly':case 'moth':
   if((k==='cat'||k==='fox')&&Math.random()<.7)Brain.start(m,'hunt',t,{...ctx,prey:cr,catchChance:0});
   else if(k==='dog'&&Math.random()<.5){bang();Brain.start(m,'chase',t,{...ctx,target:cr})}
   else watch(3500,k==='cat');break;
  case 'bird':
   if(k==='dog'&&Math.random()<.75){bang();Brain.start(m,'chase',t,{...ctx,target:cr})}
   else if((k==='cat'||k==='fox')&&Math.random()<.6)Brain.start(m,'hunt',t,{...ctx,prey:cr,catchChance:0});
   else if(k==='bird'){watch(3200);Sound.voice('bird',ctx.age,'happy',.4)}
   else{bang();watch(3000)}break;
  case 'mosquito':
   if(k==='bat')Brain.start(m,'hunt',t,{...ctx,prey:cr,catchChance:.75});
   else if((k==='cat'||k==='fox'||k==='dog')&&Math.random()<.55)Brain.start(m,'hunt',t,{...ctx,prey:cr,catchChance:.5});
   else Brain.start(m,flier?'watch':'scratch',t,{...ctx,faceRef:cr,hold:2400});break;
  case 'ants':if(!flier)sniffAt();else watch(2600);break;
  case 'frog':
   if(k==='rabbit'||k==='hamster'){bang();Brain.start(m,'run',t,{...ctx,scene})}
   else if(flier)watch(2800);
   else{bang();sniffAt()}break;
  case 'mosca':
   if(k==='bat'||((k==='cat'||k==='fox')&&Math.random()<.7))Brain.start(m,'hunt',t,{...ctx,prey:cr,catchChance:k==='bat'?.7:.4});
   else if(k==='dog'&&Math.random()<.5){bang();Brain.start(m,'chase',t,{...ctx,target:cr})}
   else watch(3500,k==='cat');break;
  case 'firefly':if((k==='cat'||k==='fox')&&Math.random()<.4)Brain.start(m,'hunt',t,{...ctx,prey:cr,catchChance:0});else watch(4500,k==='cat');break;
 }}
// Álbum: cada bicho novo que o seu animal nota (ou que você toca) entra no álbum.
async function discover(entry,cr){if(!entry||!p||p.died)return;p.album??=[];if(p.album.includes(entry))return;p.album.push(entry);save();
 const [name]=Wild.ALBUM_INFO[entry]||[entry];if(cr)sparks.push({x:cr.x,y:cr.y-cr.z*N.depthAt(sceneName(),cr.y)-14,t0:performance.now(),k:'star'});Sound.sfx.coin();
 let bonus=0;try{if(social?.online()&&p.id){const r=await social.call('rewards',{action:'discover',id:entry});p.coins=r.coins;bonus=r.reward}else{bonus=5+(p.album.length>=Object.keys(Wild.ALBUM_INFO).length?50:0);p.coins+=bonus}}catch{}
 save();toast('📖 Nova descoberta no álbum: '+name+(bonus?'! +'+bonus+' 🪙':'!'),4000);if(p.album.length>=Object.keys(Wild.ALBUM_INFO).length)setTimeout(()=>toast('🏅 Álbum completo! Você encontrou todos os bichos do jardim',5000),4200);if(!$('items').hidden&&shopTab==='ach')openItems()}
function drawSparks(t){if(stroke&&stroke.travel>6&&performance.now()-stroke.at<500){c.save();c.font='22px system-ui,"Apple Color Emoji","Noto Color Emoji",sans-serif';c.textAlign='center';c.globalAlpha=.9;c.fillText('🤚',stroke.x+6,stroke.y+8);c.restore()}   // a mãozinha que faz carinho
for(let i=sparks.length-1;i>=0;i--){const f=sparks[i],a=t-f.t0,life=f.k==='dust'?450:1500;if(a>life){sparks.splice(i,1);continue}if(a<0)continue;
 c.save();c.globalAlpha=Math.min(1,(life-a)/400);
 if(f.k==='heart'){const y=f.y-a*.02,x=f.x+Math.sin(a/200)*3;c.fillStyle='#e8657a';for(const [r,row] of ['.##.##.','#######','#######','.#####.','..###..','...#...'].entries())for(let k=0;k<7;k++)if(row[k]==='#')c.fillRect(Math.round(x-5+k*1.5),Math.round(y+r*1.5),1.5,1.5)}
 else if(f.k==='dust'){oval(f.x,f.y-a*.01,3+a/120,1.6+a/250,'rgba(233,226,207,.8)')}
 else if(f.k==='star'){const u=a/1500;c.font='bold 14px system-ui';c.textAlign='center';c.fillStyle='#ffd34d';c.strokeStyle='#7a5a2a';c.lineWidth=3;c.strokeText('★',f.x,f.y-u*24);c.fillText('★',f.x,f.y-u*24)}
 else if(f.k==='bang'){c.font='bold 13px system-ui';c.textAlign='center';c.fillStyle='#fff6e5';c.strokeStyle='#674939';c.lineWidth=3;c.strokeText('!',f.x,f.y-a*.01);c.fillText('!',f.x,f.y-a*.01)}
 c.restore()}}

// ---------- Tutorial (primeira vez) ----------
const TOUR=[['👋','Bem-vindo ao Pet Village!','Este é o seu bichinho. Ele tem vida própria: passeia, brinca, dorme e sente fome e sede ao longo do dia de verdade.'],
 ['💗','Carinho','Toque diretamente no seu bichinho para fazer carinho. Ele adora!'],
 ['🎒','Mochila','Tudo fica na mochila: na aba Cuidar você alimenta, dá água, limpa, brinca, põe o cobertor e dá remédio. Lá também estão seus itens, a loja, os prêmios e os ajustes.'],
 ['🏠','Casa e jardim','Use a casinha para entrar e sair. Quando chover, leve seu bichinho para dentro.'],
 ['🪙','Moedas','Brincar, cumprir missões e descobrir bichos do jardim rendem moedas. Veja tudo em 🎒 › Prêmios e gaste na loja da mochila.'],
 ['👥','Amigos','Troque códigos de amizade para visitar o jardim dos seus amigos e cuidar dos bichinhos deles.']];
let tourStep=0;function tour(k){tourStep=k;if(k>=TOUR.length){$('tour').hidden=true;localStorage.setItem('pv-tour','1');if(p&&!social?.online()&&p.daily?.last!==new Date().toDateString())showDaily();return}const [ic,ti,tx]=TOUR[k];$('tourIcon').textContent=ic;$('tourTitle').textContent=ti;$('tourText').textContent=tx;$('tourStep').textContent=(k+1)+' de '+TOUR.length;$('tourNext').textContent=k===TOUR.length-1?'Começar':'Próximo';$('tour').hidden=false}
$('tourNext').onclick=()=>tour(tourStep+1);$('tourSkip').onclick=()=>tour(TOUR.length);
function maybeTour(){if(authenticated&&p&&!p.died&&!localStorage.getItem('pv-tour'))tour(0)}

// ---------- Quadro ----------
let lastT=0,hudAt=0,portraitAt=0;
// Economia de bateria: 60 quadros por segundo só quando algo acontece; parado, 30; dormindo, 12.
let lastDraw=0,dtCap=40;const BUSY=new Set(['ball','fetch','airball','frolic','chase','hunt','run','box','spin','binky','welcome','fly','food','water','medicine','greet','dash','wheel','zoomies','stalk']);
// Celular mais fraco: se desenhar em alta definição pesar, volta sozinho para a definição normal.
let qSum=0,qN=0;function quality(ms){if(K<2)return;qSum+=ms;if(++qN<180)return;const avg=qSum/qN;qSum=qN=0;if(avg>12){lowRes=true;try{localStorage.setItem('pv-sd','1')}catch{}fitCanvas()}}
// 60 quadros sempre que o bichinho estiver se mexendo (andando a 30 ele parecia dar travadinhas); 30 só parado, 12 dormindo.
let pfx=0,pfy=0,movedAt=0;
function targetFps(){const m=motion,idle=Date.now()-lastActive,now=performance.now();if(Math.abs(m.fx-pfx)+Math.abs(m.fy-pfy)>.05||m.jump)movedAt=now;pfx=m.fx;pfy=m.fy;
 if(idle<8000||now-movedAt<600||BUSY.has(m.beh)||visitors.length||sparks.length)return 60;if(Brain.isAsleep(m))return 12;return 30}
// Com um minijogo/corrida em tela cheia por cima, o jardim de trás não é desenhado (economiza bateria e evita travadas).
const fullLayers=document.getElementsByClassName('mgbox');
function frame(t){if(fullLayers.length){lastDraw=t;requestAnimationFrame(frame);return}const fps=targetFps();if(fps<60&&t-lastDraw<1000/fps-4){requestAnimationFrame(frame);return}dtCap=fps<60?1000/fps+20:40;lastDraw=t;try{const a=performance.now();drawFrame(t);quality(performance.now()-a)}catch(err){reportError(err,'frame');if(!frame.warned){frame.warned=true;toast('Algo deu errado ao desenhar. Recarregue a página.',6000)}}requestAnimationFrame(frame)}
function drawFrame(t){c.setTransform(K,0,0,K,0,0);const dt=Math.min(dtCap,Math.max(0,t-lastT));lastT=t;
 const scene=sceneName(),ts=timeState(),cls=weatherClass(weather.code),env={t,ts,cls,foodFresh:p&&Date.now()-p.food<2*H,season:season(new Date(),coords?.lat),luxBed:hasDecor('camaluxo'),feeder:hasDecor('comedouro'),pond:hasDecor('laguinho'),lantern:hasDecor('lanterna'),rug:hasDecor('tapete'),flowers:hasDecor('flores'),xmas:isXmas(),ny:isNewYearSeason()?(new Date().getMonth()===11?new Date().getFullYear()+1:new Date().getFullYear()):0,gift:isXmas()&&giftDay()&&!!p&&!p.ach?.[giftKey()],fw:fwNow(),carnival:isCarnival(new Date(Date.now()+fwShift)),layout:(applyLayout(),appliedLayout),glayout:appliedGarden,lightsOff:lightFade,room:hostDecor?hostRoom:{wall:p?.layout?.wall,floor:p?.layout?.floor,curtain:p?.layout?.curtain}};
 giftSpot=env.gift&&scene==='house'?{x:env.layout.tree.x-22,y:env.layout.tree.y-2}:null;{const B=!hostDecor&&bdayInfo();cakeSpot=B?(scene==='house'?{x:env.layout.carpet.x-44,y:env.layout.carpet.y+18}:{x:96,y:456}):null}Sound.setFestive(env.xmas||!!env.ny);Sound.setCarnival(env.carnival);fireworkTick(env.fw,scene);carnivalTick(env.carnival,t);
 drawBackdrop(c,scene,t,env);
 if(!raining())rainDismissed=false;
 $('shelter').hidden=!(p&&authenticated&&!p.died&&!indoors&&raining()&&!rainDismissed);
 const items=props(scene,env);if(cakeSpot){const B=bdayInfo();if(B)items.push({y:cakeSpot.y,draw:()=>drawCake(t,B)})}
 if(p?.died){grave()}
 else if(!p){{c.save();c.translate(160,294);c.scale(1.25,1.25);c.translate(-160,-294);drawPet(c,{species:KIND[$('species').value],fur:colors[$('color').value],...look($('species').value),age:0,x:160,y:250,pose:'sit',facing:'front',mood:'happy',elapsed:t});c.restore()}}
 else{
  const ctx=ctxFor(t),m=motion;if(m.scene!==scene)Brain.enterScene(m,scene,t);
  if(scene==='house'&&ctx.kind==='bird')items.push({y:300,draw:()=>birdhouse(22,300,m.hidden,t)});
  if(scene==='house'&&ctx.kind!=='bird'&&ctx.kind!=='bat'){const k=items.findIndex(it=>it.id==='wallbranch');if(k>=0)items.splice(k,1)}
  if(scene==='house'&&ctx.kind==='hamster'){const k=items.findIndex(it=>it.id==='plant');if(k>=0){const Wh=N.SCENES.house.wheel;items.splice(k,1,{y:Wh.y,draw:()=>wheel(Wh.x-3,Wh.y,m.wheelSpin||0,false)});if(m.inWheel)items.push({y:Wh.y+.7,draw:()=>wheel(Wh.x-3,Wh.y,m.wheelSpin||0,true)})}}
  const hits0=m.hits||0,r=Brain.update(m,t,dt,ctx),d=N.depthAt(scene,m.fy),sz=[.76,.89,1][ctx.age],scale=d*sz;
  if((m.hits||0)>hits0)Sound.sfx.ball();
  if(m.onBed&&Brain.isAsleep(m))unlock('dormiu_cama');
  Sound.purr(m.beh==='purr',ctx.kind);
  nightTick(m,t,ctx);pottyTick(m,t,ctx);socialTick(t,scene);wildTick(m,t,dt,ctx,scene,ts);
  if(t>(m.nextVoice||0)){m.nextVoice=t+30000+Math.random()*50000;if(!Brain.isAsleep(m)&&m.nextVoice>40000)Sound.voice(ctx.kind,ctx.age,petMood())}
  if(t>(m.ambAt||0)){m.ambAt=t+250;Sound.ambience(performance.now(),{raining:raining(),night:ts.night,inside:indoors,scene})}
  let pose=r.pose;if(!['nap','walk','run','jump','reach','crouch','purr','love'].includes(pose)){if(p.sickSince)pose='sick';else if(p.coldSince||(p.fluSince&&(t%7000)<2200))pose='cold'}
  const rest=['nap','lie','roll'].includes(pose),ground=m.fy-r.jump*d;
  petTouch=m.hidden?{x:22,rx:20,top:200,bottom:250}:pose==='hang'?{x:m.fx,rx:30*scale,top:ground,bottom:ground+80*scale}:{x:m.fx+m.dir*4*scale,rx:43*scale,top:ground-(rest?43:84)*scale,bottom:ground+3*scale};
  for(const w of p.waste||[])if((w.scene||'garden')===scene)items.push({y:w.y-1,draw:()=>drawWaste(w,t)});
  // A bolinha é guardada aqui: o bichinho pode largar o brinquedo entre montar a lista e desenhar (antes dava erro).
  if(m.ball){const b=m.ball,k=toyKind();items.push({y:b.y-.2,draw:()=>(toyPhysics(b,k),toyAt(b,t,1,k))})}
  else if(m.toy&&t<m.toyUntil){const b=m.toy,k=toyKind(),a=Math.min(1,(m.toyUntil-t)/800);items.push({y:b.y-.2,draw:()=>(toyPhysics(b,k),toyAt(b,t,a,k))})}
  if(m.insect)items.push({y:m.insect.y,draw:()=>drawInsect(m.insect,t)});
  N.setObstacle('house','box',hasDecor('caixa')?{x:BOX.x,y:BOX.y-4,rx:26,ry:6}:null);   // a caixa é sólida: ninguém atravessa
  if(scene==='house'&&hasDecor('caixa')){items.push({y:BOX.y-9,draw:()=>drawBox(true)});items.push({y:BOX.y+.5,draw:()=>drawBox(false)})}
  for(const cr of wild.list)items.push({y:cr.y+(cr.type==='ants'?-2:cr.perched?2:.1),draw:()=>Wild.drawCritter(c,cr,t)});
  const bowlFor=(m,d)=>{if(['food','water','medicine'].includes(m.beh)&&m.stage===1&&scene==='garden'){const bx=m.fx+m.dir*40*d,e=t-m.start;items.push({y:m.fy-.3,draw:()=>{bowl(bx,m.fy+1,m.beh,d);if(m.beh==='food')for(let i=0;i<Math.max(0,5-Math.floor(e/700));i++)rect(bx+(-9+i*4)*d,m.fy-6*d,3*d,3*d,'#9d6637');if(m.beh==='water')oval(bx,m.fy-3*d,(4+Math.sin(t/120)*3)*d,2*d,'#d9f0f1')}})}};
  bowlFor(m,d);
  if(!m.hidden)items.push({y:frontOfTall(scene,m.fx,m.fy,r.sortY),draw:()=>{c.save();c.translate(m.fx,m.fy);if(r.tilt)c.rotate(r.tilt);c.scale(d,d);c.translate(-m.fx,-m.fy);
   const bp=bath?{pose:'sit',facing:'front'}:{},sx=bath?.stage==='shake'?Math.sin(t/35)*3:0,P={species:ctx.kind,fur:colors[p.color],...look(p.species),age:ctx.age,x:m.fx+sx,y:m.fy-44,dir:m.dir,facing:m.facing,mood:bath?'happy':petMood(),thirsty:!bath&&!p.died&&Date.now()-p.water>=5*H,stuffed:r.stuffed,ease:r.ease,acc:bath?null:petAcc(),pose,elapsed:t-m.start,distance:m.dist,jump:r.jump,blanket:p.covered,...bp};
   if(bath){bath.d=d;drawTub(m.fx,m.fy,t,false)}
   const dirt=(p.dirt||0)*(bath?1-Math.min(1,bath.foam):1);if(dirt>.22)drawDirty(P,dirt);else drawPet(c,P);
   if(bath)drawTub(m.fx,m.fy,t,true);c.restore()}});
  if(Brain.isAsleep(m))items.push({y:9999,draw:()=>{for(let i=0;i<3;i++){let u=(t/2600+i/3)%1;c.save();c.globalAlpha=Math.min(1,(1-u)*1.6);c.fillStyle=indoors?'#79553d':'#476c65';c.font=`bold ${8+u*5}px monospace`;c.fillText('z',m.hidden?30+u*12:m.fx+m.dir*14*scale+u*12+Math.sin(u*6)*3,(m.hidden?212:pose==='hang'?ground+70*scale:pose==='nap'&&r.jump>3?ground-60*scale:m.fy-48*scale)-u*26);c.restore()}}});
  const icon=needIcon(),sickNow=icon==='🤒';if(icon&&!m.hidden&&(sickNow||(!Brain.isAsleep(m)&&(t%9000)<2600)))items.push({y:9999,draw:()=>bubble(m.fx+m.dir*10*scale,(pose==='hang'?ground+20*scale:m.fy-r.jump*d-92*scale)+(sickNow?Math.sin(t/400)*1.5:0),icon,t)});
  // Animais não se sobrepõem: empurra suavemente quem estiver ocupando o mesmo espaço.
  if(visitors.length){const ag=[m,...visitors.map(v=>guestBrain(v,t))];for(let a=0;a<ag.length;a++)for(let k=a+1;k<ag.length;k++){const A=ag[a],B=ag[k];if(A.jump||B.jump||A.beh==='roost'||B.beh==='roost'||A.hidden||B.hidden)continue;const pal=(A.beh==='greet'||A.beh==='chase')&&(B.beh==='greet'||B.beh==='chase'),R=(pal?62:80)*N.depthAt(scene,(A.fy+B.fy)/2);const dx=B.fx-A.fx,dy=(B.fy-A.fy)*2.2,dd=Math.hypot(dx,dy);if(dd<R){const ux=dd>.01?dx/dd:(Math.random()-.5),uy=dd>.01?dy/dd/2.2:0,push=Math.min(3.2,(R-dd)*.12);for(const [Q,s] of [[A,-1],[B,1]]){const nx=Q.fx+ux*push*s,ny=Q.fy+uy*push*s;if(!N.blockedAt(scene,nx,ny)){Q.fx=nx;Q.fy=ny}}}}}
  for(const v of visitors){const b=guestBrain(v,t);bowlFor(b,N.depthAt(scene,b.fy));const age=Math.floor((Date.now()-Date.parse(v.born_at))/DAY),vk=v.species==='cockatiel'?'bird':v.species,vctx={scene,kind:vk,age:ageStage(age),raining:raining(),night:ts.night},vr=Brain.update(b,t,dt,vctx),vd=N.depthAt(scene,b.fy),vmood=b.beh==='greet'||b.beh==='chase'?'happy':(Date.now()-Date.parse(v.fed_at||0)>6*H||Date.now()-Date.parse(v.watered_at||0)>6*H)?'sad':'neutral';if(b.hidden)continue;
   if(b.ball)items.push({y:b.ball.y-.2,draw:()=>drawBall(b.ball,t)});
   items.push({y:frontOfTall(scene,b.fx,b.fy,vr.sortY),draw:()=>{c.save();c.translate(b.fx,b.fy);c.scale(vd,vd);c.translate(-b.fx,-b.fy);drawPet(c,{species:vk,fur:colors[v.color]||'#e6b37a',...look(API_NAME[v.species]),acc:accFor((v.acc||[]).filter(k=>CATALOG[k])),mood:vmood,thirsty:!!v.watered_at&&Date.now()-new Date(v.watered_at).getTime()>=5*H,age:ageStage(age),x:b.fx,y:b.fy-44,dir:b.dir,facing:b.facing,pose:vr.pose,ease:vr.ease,elapsed:t-b.start,distance:b.dist,jump:vr.jump,blanket:v.blanket});c.restore();
    c.save();c.font='bold 9px system-ui';c.textAlign='center';const w=c.measureText(v.name).width+10,ty=b.fy+10;c.fillStyle='rgba(255,246,229,.85)';c.beginPath();c.roundRect(b.fx-w/2,ty,w,13,6);c.fill();c.fillStyle='#674939';c.fillText(v.name,b.fx,ty+10);c.restore()}})}
 }
 items.sort((a,b)=>a.y-b.y);for(const it of items)if(it.y<9999)it.draw(c);
 drawAtmosphere(c,scene,t,env);drawBubbles(t);if(confetti.length)drawConfetti(t);if(editing&&scene===editing.scene)drawDecorHandles(t);
 if(scene==='garden')Wild.drawGlow(c,wild,t);   // vaga-lumes acendem por cima da noite
 if(scene==='garden'&&env.lantern&&ts.dark>.25){const L=Wild.LAMP,a=Math.min(1,(ts.dark-.25)*2)*(.85+Math.sin(t/700)*.05),g=c.createRadialGradient(L.x,L.y-51,2,L.x,L.y-51,60);g.addColorStop(0,`rgba(255,220,130,${.55*a})`);g.addColorStop(1,'rgba(255,220,130,0)');c.fillStyle=g;c.fillRect(L.x-60,L.y-111,120,120);c.fillStyle=`rgba(255,236,170,${a})`;c.fillRect(L.x-5,L.y-56,10,11)}
 for(const it of items)if(it.y>=9999)it.draw(c);   // balões e zzz por cima da luz da noite
 drawSparks(t);
 if(t-hudAt>500){hudAt=t;updateHud()}
 if(p&&t-portraitAt>1000){portraitAt=t;let pc=$('portrait').getContext('2d');pc.clearRect(0,0,64,64);drawPet(pc,{species:KIND[p.species],fur:colors[p.color],...look(p.species),x:23,y:13,age:0,pose:'sit',elapsed:t})}
 }

// Interface atualizada no máximo 2 vezes por segundo (evita reflow a cada quadro).
function updateHud(){if(!p)return;const n=Date.now(),age=ageDays(),elapsed=k=>Math.floor((n-p[k])/H);
 $('hudName').textContent=p.name;$('info').textContent=weather.temp===null?'Pet Village':weatherIcon(weather.code,weather.isDay)+' '+Math.round(weather.temp)+'°C';$('hudAge').textContent=stageName(age)+' · '+(age===0?'chegou hoje':age+(age===1?' dia':' dias'));
 const health=healthValue(n);
 for(const [key,value] of [['health',health],['food',Math.max(0,100-(n-p.food)/H*100/7)],['water',Math.max(0,100-(n-p.water)/H*100/5)]]){let v=Math.round(value);$(key+'Bar').style.width=v+'%';$(key+'Bar').style.filter=v<30?'saturate(1.6) hue-rotate(-40deg)':'';$(key+'Num').textContent=v+'%'}
 $('coins').textContent='🪙 '+p.coins;$('name').textContent=p.name;
 $('status').textContent=stageName(age)+' · '+(personality().label)+' · '+(elapsed('food')>=7?'Com fome':'Alimentado')+' · '+(elapsed('water')>=5?'Com sede':'Hidratado')+' · '+((p.waste||[]).length?'Precisa de limpeza':'Limpo')+(p.sickSince?(isWeak()?' · Muito fraquinho':' · Doente'):'')+(p.fluSince?' · Resfriadinho':'')+(p.coldSince?' · Com frio':'')+(fitOn()?' · Fortinho 💪':'')+(p.covered?' · Com cobertor':'')}

// ---------- Convite para a corrida ao vivo ----------
// Aparece na hora (o jardim consulta o servidor a cada 30 s) e também quando a pessoa toca na notificação do celular.
const seenKartInv=new Set((()=>{try{return JSON.parse(localStorage.getItem('pv-kart-inv')||'[]')}catch{return[]}})());let kartInvBox=null;
const kartInvSeen=id=>{seenKartInv.add(String(id));try{localStorage.setItem('pv-kart-inv',JSON.stringify([...seenKartInv].slice(-30)))}catch{}};
function kartInvite(inv){if(!inv||!p||p.died||seenKartInv.has(String(inv.id))||document.querySelector('.mgbox'))return;kartInvSeen(inv.id);kartInvBox?.remove();
 const box=document.createElement('div');box.className='nickbox helpbox';const d=document.createElement('div');const h=document.createElement('h2');h.textContent='🔴 Corrida ao vivo!';
 const t=document.createElement('p');t.textContent=`${inv.nick} te chamou para correr agora${inv.track?' na pista '+({jardim:'Jardim',praia:'Praia',horta:'Horta',neve:'Neve'}[inv.track]||inv.track):''}. Entre na sala para correrem juntos!`;
 const go=document.createElement('button');go.textContent='🏎️ Entrar na corrida';go.style.cssText='background:#d9534f;color:#fff;font-weight:700';go.onclick=()=>{box.remove();kartInvBox=null;openKartUI(inv.id)};
 const no=document.createElement('button');no.textContent='Agora não';no.onclick=()=>{box.remove();kartInvBox=null;social?.call('rewards',{action:'kart_live_decline',roomId:inv.id}).catch(()=>{})};
 d.append(h,t,go,no);box.append(d);document.body.append(box);kartInvBox=box;Sound.sfx.go?.();if(navigator.vibrate)try{navigator.vibrate([120,60,120])}catch{}}
function kartFromLink(){const id=new URLSearchParams(location.search).get('corrida');if(!/^\d+$/.test(id||''))return;history.replaceState(null,'',location.pathname);kartInvSeen(id);setTimeout(()=>openKartUI(id),600)}
navigator.serviceWorker?.addEventListener('message',e=>{const id=e.data?.corrida;if(/^\d+$/.test(String(id||''))&&authenticated){kartInvSeen(id);kartInvBox?.remove();if(!document.querySelector('.mgbox'))openKartUI(String(id))}});
social=setupSocial({onReactions:(list,myId,on)=>{$('reactbar').hidden=!on;for(const r of list){const k=r.owner_id+'|'+r.at;if(seenReacts.has(k))continue;seenReacts.add(k);if(r.owner_id===myId)continue;bubbles.set(r.owner_id,{emoji:r.emoji,t0:performance.now()});Sound.sfx.tap()}},onDecor:(d,l)=>{hostDecor=d;const k=d?JSON.stringify(l||null):'';if(k!==hostLayoutKey){hostLayoutKey=k;hostRoom=d&&l?{wall:l.wall,floor:l.floor,curtain:l.curtain}:null;hostHouse=d&&l?N.cleanLayout(l):N.HOUSE_DEFAULT;hostGarden=d&&l?N.cleanGarden(l):N.GARDEN_DEFAULT}},giftOptions:sp=>['petisco','laco','chapeu','cachecol','coroa','bone','flor','gravata','bandana',...customIds('accessory'),...customIds('consumable'),...Object.keys(TOY_FOR),...customIds('toy')].filter(k=>CATALOG[k]&&!hiddenItems.has(k)&&(!sp||toyOk(k,sp==='cockatiel'?'bird':sp))).map(id=>[id,CATALOG[id][0],CATALOG[id][1],CATALOG[id][3]]),
 onEvent:(e,x)=>{if(e==='visit')unlock('visitou_amigo');if(e==='accept')unlock('amigo_novo');if(e==='error')toast(x);
  if(e==='gift'&&p){p.coins=x.coins;save();Sound.sfx.coin();toast('🎁 '+x.name+' enviado para '+x.to+'!',3500);clearTimeout(missionT);missionT=setTimeout(loadMissions,1500)}
  if(e==='gifts'&&p)showGifts(x)},getPet:()=>p,onLogin:()=>{authenticated=true;const sl=social?.player?.()?.house_layout;if(sl&&p){p.layout=sl;save();houseLayout=N.cleanLayout(sl);gardenLayout=N.cleanGarden(sl)}show();showFarewell();maybeTour();acceptInviteLink();kartFromLink();if(localStorage.getItem('pv-notif')&&Notification?.permission==='granted')setTimeout(pushSubscribe,3000)},onLogout:()=>{authenticated=false;visitors=[];$('items').hidden=true;show()},onKartInvite:kartInvite,onAccountDeleted:()=>{p=null;pottyQueue=[];toast('Conta excluída. Você pode começar do zero!',5000);show()},onPet:q=>{if(!q){p=null;save();show();return}const map={cat:'Gato',dog:'Cachorro',fox:'Raposa',rabbit:'Coelho',hamster:'Hamster',cockatiel:'Calopsita',bat:'Morcego'};p={...p,id:q.id,name:q.name,species:map[q.species],color:q.color,born:Date.parse(q.born_at),food:Date.parse(q.fed_at),water:Date.parse(q.watered_at),clean:Date.parse(q.cleaned_at),love:Date.parse(q.loved_at),coins:q.coins,covered:q.blanket};if(q.sick_since){const s=Date.parse(q.sick_since);p.sickSince=p.sickSince?Math.max(p.sickSince,s):s;p.sickSynced=p.sickSince}save();show();loadShop();loadRewards()},onVisitors:(v,isHome)=>{for(const x of v)if(isHome&&!visitors.some(o=>o.id===x.id)&&x.owner_id!==social?.player?.()?.id){toast('👋 '+x.name+' chegou para visitar seu jardim!',3500);Sound.sfx.coin?.()}visitors=v;for(const id of guestBrains.keys())if(!v.some(x=>x.id===id))guestBrains.delete(id)},onCareTarget:v=>{careTarget=v;visitMoment(v)},onHostOnline:(on,hp)=>{if(on===null||on===undefined){hostWasOnline=null;return}if(on===hostWasOnline)return;const first=hostWasOnline===null;hostWasOnline=on;const n=hp?.name||'o bichinho do amigo';
  if(on==='away')toast('🚶 O dono de '+n+' está visitando outro jardim agora. Ele vai ver '+(p?.name||'seu bichinho')+' quando voltar para casa.',4500);
  else if(on)toast((first?'🟢 O dono de '+n+' está online agora: ele está vendo '+(p?.name||'seu bichinho')+' aí no jardim!':'🟢 O dono de '+n+' acabou de entrar e já vê '+(p?.name||'seu bichinho')+'!'),4000);
  else if(first)toast('⚪ O dono de '+n+' não está no jogo agora. Quando ele abrir, vai ver '+(p?.name||'seu bichinho')+' visitando.',4500)}});
social.open(true).catch(e=>toast(e.message));$('logoutBtn').onclick=()=>{$('items').hidden=true;social.logout()};addEventListener('online',()=>{if(!authenticated)social.open(true).catch(()=>{})});$('friends').onclick=()=>{$('items').hidden=true;social.open().catch(e=>toast(e.message))};
$('home').onclick=toggleHome;$('shelter').onclick=toggleHome;// ---------- Conquistas e recompensa diária ----------
const ACH={primeira_bolinha:['🎾','Primeira brincadeira','Brincar pela primeira vez',10],carinho_10:['💗','Carinhoso','Fazer 10 carinhos',10],carinho_100:['💞','Melhores amigos','Fazer 100 carinhos',30],limpeza_5:['🧹','Tudo limpinho','Limpar 5 vezes',10],
 comprou_item:['🛍️','Primeira compra','Comprar um item na loja',10],acessorio:['🎩','Estiloso','Usar um acessório',5],visitou_amigo:['🏡','Visita','Visitar o jardim de um amigo',15],amigo_novo:['🤝','Nova amizade','Aceitar um convite de amizade',15],
 sequencia_3:['🔥','3 dias seguidos','Entrar 3 dias seguidos',10],sequencia_7:['🔥','Uma semana','Entrar 7 dias seguidos',25],sequencia_30:['🏅','Um mês inteiro','Entrar 30 dias seguidos',80],curou:['💊','Doutor','Curar o bichinho com remédio',10],
 dormiu_cama:['🛏️','Bons sonhos','Ver o bichinho dormir na caminha',5],adulto:['🎂','Gente grande','O bichinho chegou à fase adulta',30],natal:['🎄','Feliz Natal','Usar o gorro de Natal',20]};
const DAILY=[5,7,9,11,13,15,30];
function stat(k,n=1){if(!p)return 0;p.stats??={};p.stats[k]=(p.stats[k]||0)+n;save();return p.stats[k]}
async function unlock(id){if(!p||!ACH[id])return;p.ach??={};if(p.ach[id])return;p.ach[id]=Date.now();save();let reward=ACH[id][3];
 if(social?.online()&&p.id){try{const r=await social.call('rewards',{action:'achievement',id});p.coins=r.coins;reward=r.reward}catch{delete p.ach[id];save();return}}else p.coins+=reward;   // servidor recusou ou sem rede: tenta de novo depois
 save();if(reward){Sound.sfx.coin();toast('🏆 '+ACH[id][1]+'  +'+reward+' 🪙',4000)}}
function checkAch(){if(!p)return;const s=p.stats||{};if(s.love>=10)unlock('carinho_10');if(s.love>=100)unlock('carinho_100');if(s.clean>=5)unlock('limpeza_5');if(ageDays()>=30&&!p.ach?.adulto){unlock('adulto')}const st=p.daily?.streak||0;if(st>=3)unlock('sequencia_3');if(st>=7)unlock('sequencia_7');if(st>=30)unlock('sequencia_30');if(accList().length)unlock('acessorio');if(p.acc==='gorro')unlock('natal')}
async function loadRewards(){if(!social?.online()||!p?.id)return;try{acceptInviteLink();const r=await social.call('rewards');p.coins=r.coins;p.daily=r.daily;p.missions=r.missions;syncTricks(r.tricks);mergeAlbum(r.album);badge();p.ach??={};for(const a of r.achievements)p.ach[a]??=1;save();checkAch();if(!r.daily.claimedToday)showDaily()}catch{}}
function localDaily(){p.daily??={streak:0,best:0,last:''};const today=new Date().toDateString(),y=new Date(Date.now()-DAY).toDateString();return{today,y}}
function showDaily(){if(!p||p.died)return;const d=p.daily||{streak:0};const next=(d.streak%7);$('dailyDays').replaceChildren(...DAILY.map((v,k)=>{const s=document.createElement('span');s.textContent='Dia '+(k+1)+'\n'+v+'🪙'+(k===6?'\n+🏅':'');s.style.whiteSpace='pre-line';if(k<next)s.className='done';if(k===next)s.className='today';return s}));
 $('dailyText').textContent=d.streak?'Você está há '+d.streak+(d.streak===1?' dia':' dias')+' seguidos cuidando de '+p.name+'. Volte amanhã para ganhar mais! No 7º dia seguido vem a 🏅 Medalha de dedicação.':'Entre todos os dias para ganhar moedas. No 7º dia seguido você ganha a 🏅 Medalha de dedicação!';$('daily').hidden=false}
$('dailyBtn').onclick=async()=>{try{if(social?.online()&&p.id){const r=await social.call('rewards',{action:'daily'});p.coins=r.coins;p.daily=r.daily;p.missions=r.missions||p.missions;toast('+'+r.reward+' 🪙  Sequência: '+r.daily.streak+(r.daily.streak===1?' dia':' dias'),3500);if(r.medal){setTimeout(()=>toast('🏅 7 dias seguidos! Você ganhou a Medalha de dedicação. Coloque em Itens › Acessórios',5000),3600);setTimeout(()=>moment('7 dias seguidos 🏅'),9000);loadShop()}badge()}
 else{const {today,y}=localDaily();if(p.daily.last===today)throw Error('Recompensa de hoje já resgatada');p.daily.streak=p.daily.last===y?p.daily.streak+1:1;p.daily.last=today;const rw=DAILY[(p.daily.streak-1)%7];p.coins+=rw;toast('+'+rw+' 🪙',3000)}
 Sound.sfx.coin();save();checkAch()}catch(e){toast(e.message)}$('daily').hidden=true};

// ---------- Mochila e loja ----------
const CATALOG={...(isXmas()?{gorro:['🎅','Gorro de Natal','Edição especial de fim de ano',20,'accessory']}:{}),roupa_branca:['🤍','Roupinha branca','Roupinha de Réveillon com brilhos dourados (só até 6/1)',30,'accessory'],roupa_vermelha:['❤️','Roupinha vermelha','Roupinha de Réveillon com brilhos dourados (só até 6/1)',30,'accessory'],roupa_preta:['🖤','Roupinha preta','Roupinha de Réveillon com brilhos dourados (só até 6/1)',30,'accessory'],tiara_ny:['✨','Tiara de estrelas','Tiara de Ano Novo com estrelinhas (só até 6/1)',25,'accessory'],oculos_ny:['🌟','Óculos de estrela','Óculos de festa dourados (só até 6/1)',25,'accessory'],festa:['🥳','Chapéu de festa','Edição de Ano Novo (só até 6/1)',25,'accessory'],plumas:['🪶','Tiara de plumas','Edição de Carnaval',30,'accessory'],parede_listras:['🎀','Parede listrada','Papel de parede de listras em tons pastel',40,'decor'],parede_flores:['🌼','Parede de florzinhas','Papel de parede florido e delicado',45,'decor'],parede_ceu:['☁️','Parede de céu','Papel de parede azul com nuvens',50,'decor'],piso_escuro:['🟫','Piso de madeira escura','Assoalho em madeira escura',40,'decor'],parede_rosa:['🩷','Parede rosa','Pintura rosinha, bem suave',30,'decor'],parede_azul:['💙','Parede azul','Pintura azul-clara',30,'decor'],parede_menta:['💚','Parede verde-menta','Pintura verde fresquinha',30,'decor'],parede_lilas:['💜','Parede lilás','Pintura lilás',30,'decor'],parede_amarela:['💛','Parede amarelinha','Pintura amarelo-sol',30,'decor'],parede_tijolo:['🧱','Parede de tijolinhos','Tijolinhos à vista',50,'decor'],parede_madeira:['🌲','Parede de madeira','Revestimento de tábuas, estilo chalé',45,'decor'],parede_estrelas:['⭐','Parede de estrelinhas','Azul-noite com estrelas',55,'decor'],piso_claro:['🟨','Piso de madeira clara','Assoalho claro',40,'decor'],piso_marmore:['⬜','Piso de mármore','Mármore branco com veios',55,'decor'],piso_cimento:['🩶','Cimento queimado','Piso cinza moderno',35,'decor'],piso_rosa:['🌸','Azulejo rosa','Azulejos em dois tons de rosa',45,'decor'],piso_azul:['🟦','Carpete azul','Carpete fofinho azul',40,'decor'],parede_preta:['🖤','Parede preta','Pintura preta, elegante',40,'decor'],piso_preto:['⬛','Porcelanato preto','Piso preto brilhante',45,'decor'],cortina_azul:['🔵','Cortina azul','Cortina azul-clara para a janela',25,'decor'],cortina_verde:['🟢','Cortina verde','Cortina verdinha para a janela',25,'decor'],cortina_amarela:['🟡','Cortina amarela','Cortina amarelo-sol para a janela',25,'decor'],cortina_lilas:['🟣','Cortina lilás','Cortina lilás para a janela',25,'decor'],cortina_rosa:['🌷','Cortina rosa','Cortina rosinha para a janela',25,'decor'],cortina_branca:['⚪','Cortina branca','Cortina branca, bem clarinha',25,'decor'],cortina_preta:['⚫','Cortina preta','Cortina preta, elegante',25,'decor'],cortina_bolinhas:['🔴','Cortina de bolinhas','Vermelha com bolinhas brancas',35,'decor'],piso_xadrez:['🔷','Piso xadrez','Azulejo xadrez azul e branco',45,'decor'],piso_carpete:['🟩','Carpete verde','Carpete macio para a sala inteira',40,'decor'],colar:['🌺','Colar havaiano','Edição de Carnaval',20,'accessory'],laco:['🎀','Laço','Acessório fofo para a cabeça',25,'accessory'],chapeu:['🎩','Chapéu','Cartola elegante',30,'accessory'],cachecol:['🧣','Cachecol','Quentinho para os dias frios',25,'accessory'],coroa:['👑','Coroa','Para um bichinho da realeza',60,'accessory'],
 bone:['🧢','Boné','Estiloso e esportivo',30,'accessory'],flor:['🌸','Flor','Uma flor delicada na orelha',15,'accessory'],gravata:['👔','Gravatinha','Gravata borboleta para ocasiões especiais',20,'accessory'],bandana:['🧡','Bandana','Lenço vermelho de bolinhas no pescoço',25,'accessory'],
 medalha:['🏅','Medalha de dedicação','Prêmio de 7 dias seguidos cuidando do seu bichinho',0,'accessory'],capacete:['⛑️','Capacete de corrida','Prêmio de quem vence um desafio de kart',0,'accessory'],capacete_ouro:['🏆','Capacete dourado','Prêmio do 1º lugar no Grande Prêmio da semana',0,'accessory'],oculos:['🥽','Óculos de piloto','Prêmio do pódio no Grande Prêmio da semana',0,'accessory'],
 novelo:['🧶','Novelo','Troca a bolinha por um novelo de lã',15,'toy'],bolapraia:['🏐','Bola de praia','Bola colorida e leve para brincar',20,'toy'],
 ratinho:['🐭','Ratinho de brinquedo','Corre e escorrega pelo chão: irresistível',15,'toy'],pena:['🪶','Pena colorida','Cai flutuando devagarinho',12,'toy'],
 osso:['🦴','Osso de brinquedo','Pesado e mordível, quase não quica',15,'toy'],frisbee:['🥏','Frisbee','Plana longe pelo jardim',25,'toy'],
 cenoura:['🥕','Cenoura de pelúcia','Macia, para morder e carregar',15,'toy'],semente:['🌻','Semente gigante','Uma semente de girassol de brinquedo',12,'toy'],
 sininho:['🔔','Sininho','Toca a cada pulinho',15,'toy'],fruta:['🍓','Morango de pelúcia','Docinho e fofinho',15,'toy'],
 tapete:['🛋️','Tapete','Tapete redondo e fofinho dentro de casa',30,'decor'],comedouro:['🐦','Comedouro','Atrai mais passarinhos e um raro sanhaço azul',35,'decor'],laguinho:['🪷','Laguinho','Traz sapos e libélulas para o jardim',45,'decor'],lanterna:['🏮','Lanterna','Ilumina o jardim e atrai mariposas à noite',25,'decor'],caixa:['📦','Caixa de papelão','Seu bichinho adora se esconder nela, dentro de casa',10,'decor'],camaluxo:['🛏️','Cama luxo','Caminha azul com almofada dourada',40,'decor'],flores:['🌷','Canteiro de flores','Flores coloridas no jardim',20,'decor'],petisco:['🍪','Petisco','Deixa o bichinho feliz na hora',5,'consumable']};
let shopTab='care',rTab='missoes',missionT=0,shopCat='accessory',iTab='coisas';
// ---------- Presentes recebidos: mostra cada item, de quem veio, e deixa usar na hora ----------
async function showGifts(list){await loadShop();if(list.some(g=>/^coins:/.test(g.item)))loadRewards();Sound.sfx.coin();Sound.voice(KIND[p.species],ageStage(ageDays()),'happy');
 const box=document.createElement('div');box.className='nickbox giftbox';const d=document.createElement('div');
 const h=document.createElement('h2');h.textContent=list.length>1?'🎁 Você ganhou '+list.length+' presentes!':'🎁 Você ganhou um presente!';d.append(h);
 for(const g of list){const coins=/^coins:(\d+)$/.exec(g.item),[icon,name,desc,,kind]=coins?['🪙',coins[1]+' moedas','',0,'coins']:CATALOG[g.item]||['🎁',g.item,'',0,''],row=document.createElement('div');row.className='gitem';
  const b=document.createElement('b');b.textContent=icon;const sp=document.createElement('span');const st=document.createElement('strong');st.textContent=name;const sm=document.createElement('small');sm.textContent='De '+g.from_name+(g.note?' · “'+g.note+'”':desc?' · '+desc:'');sp.append(st,sm);row.append(b,sp);
  if(kind==='accessory'){const u=document.createElement('button');u.textContent='Usar';u.onclick=async()=>{try{await shop('equip',g.item);checkAch();u.textContent='Usando ✓';u.disabled=true}catch(e){toast(e.message)}};row.append(u)}
  else if(kind==='consumable'){const u=document.createElement('button');u.textContent='Dar agora';u.onclick=async()=>{try{await shop('use',g.item);Sound.sfx.eat();Brain.trigger(motion,'love',performance.now(),ctxFor());p.love=Date.now();save();u.textContent='Ele adorou! ✓';u.disabled=true}catch(e){toast(e.message)}};row.append(u)}
  d.append(row)}
 const p2=document.createElement('p');p2.textContent='Tudo já está na sua mochila, em 🎒 Itens.';const ok=document.createElement('button');ok.textContent='Obrigado!';ok.className='primary';ok.onclick=()=>box.remove();d.append(p2,ok);box.append(d);document.body.append(box)}
// ---------- Convite por link (?amigo=CÓDIGO) ----------
{const q=new URLSearchParams(location.search),code=(q.get('amigo')||'').toUpperCase().replace(/[^0-9A-Z]/g,'');if(/^[0-9A-Z]{6}$/.test(code)){localStorage.setItem('pv-invite',code);q.delete('amigo');history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:''))}}
let inviteBusy=false;async function acceptInviteLink(){const code=localStorage.getItem('pv-invite');if(!code||inviteBusy||!social?.online()||!p?.id)return;inviteBusy=true;setTimeout(()=>inviteBusy=false,8000);
 try{await social.call('friends',{action:'invite',code});localStorage.removeItem('pv-invite');toast('👥 Pedido de amizade enviado pelo link! Quando seu amigo aceitar, vocês já podem se visitar',6000)}catch(e){if(/Inicialize/i.test(e.message||''))return;localStorage.removeItem('pv-invite');if(!/próprio|já/i.test(e.message||''))toast(e.message,4000)}}
// ---------- Itens criados no painel e eventos/avisos ----------
const customIds=kind=>Object.keys(CATALOG).filter(k=>CATALOG[k][5]&&CATALOG[k][4]===kind);
const hiddenItems=new Set(['medalha','capacete','capacete_ouro','oculos',...(isNewYearSeason()?[]:['festa','roupa_branca','roupa_vermelha','roupa_preta','tiara_ny','oculos_ny']),...(isCarnivalSeason()?[]:['plumas','colar'])]);   // chapéu de festa só aparece na loja no fim de ano
const accFor=id=>{if(Array.isArray(id))return id.map(accFor).filter(Boolean).join(',')||null;const C=id&&CATALOG[id];return C?.[5]?C[5]+(C[6]?'|'+C[6]:''):id};
// Região de cada acessório (um por região). Itens do painel usam a região do modelo.
// No dia do aniversário o bichinho usa chapéu de festa (se não estiver com nada na cabeça).
const petAcc=()=>{const a=accFor(accList());return bdayInfo()&&!accList().some(k=>accSlot(k)==='head')?(a?a+',festa':'festa'):a};
const accSlot=id=>ACC_SLOT[CATALOG[id]?.[5]||id]||'head',accList=()=>Array.isArray(p?.acc)?p.acc:p?.acc?[p.acc]:[];
let activeEvents=[];
async function loadGameConfig(){try{const j=await (await fetch('/api/config')).json();
 for(const [id,v] of Object.entries(j.items||{})){if(!/^c_[a-z0-9]{6}$/.test(id))continue;CATALOG[id]=[v.icon||'🎁',v.name,v.description||'',v.price,v.kind,v.template,v.tint,v.species||[]];if(!v.enabled)hiddenItems.add(id)}
 for(const o of j.overrides||[]){if(CATALOG[o.id]&&o.price!=null)CATALOG[o.id][3]=o.price;if(o.enabled===false)hiddenItems.add(o.id)}
 activeEvents=j.events||[];const seen=JSON.parse(localStorage.getItem('pv-ev-seen')||'[]'),fresh=activeEvents.filter(e=>!seen.includes(e.id));
 if(fresh.length){const e=fresh[0];setTimeout(()=>eventCard(e),2500);localStorage.setItem('pv-ev-seen',JSON.stringify([...seen,...fresh.map(e=>e.id)].slice(-50)))}}catch{}}
function eventCard(e){const box=document.createElement('div');box.className='nickbox giftbox';const d=document.createElement('div');const h=document.createElement('h2');h.textContent=(e.kind==='bonus'?'🎉 ':'📣 ')+e.title;const m=document.createElement('p');m.textContent=e.message||'';d.append(h,m);
 if(e.kind==='bonus'){const b=document.createElement('p');b.textContent='Brincar rende '+(e.data?.mult||2)+'× mais moedas'+(e.ends_at?' até '+new Date(e.ends_at).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):'')+'!';b.style.fontWeight='700';d.append(b)}
 const ok=document.createElement('button');ok.className='primary';ok.textContent='Legal!';ok.onclick=()=>box.remove();d.append(ok);box.append(d);document.body.append(box)}
loadGameConfig();
// ---------- Brincar: escolher com o que brincar ----------
function playPicker(){if(!p||p.died)return;const box=document.createElement('div');box.className='nickbox giftbox';const d=document.createElement('div');
 const h=document.createElement('h2');h.textContent='🎾 Brincar com '+p.name;const sub=document.createElement('p');sub.textContent='Escolha o brinquedo:';d.append(h,sub);
 const list=document.createElement('div');list.className='giftlist';
 const opts=[['bola','⚽','Bolinha','A bolinha de sempre'],...[...Object.keys(TOY_FOR),...customIds('toy')].filter(k=>p.inv?.[k]&&CATALOG[k]&&toyOk(k)).map(k=>[k,CATALOG[k][0],CATALOG[k][1],CATALOG[k][2]])];
 const cur=(p.toy&&p.inv?.[p.toy]?p.toy:toyKind())||'bola';
 for(const [id,icon,name,desc] of opts){const b=document.createElement('button');const ic=document.createElement('b');ic.textContent=icon;const sp=document.createElement('span');const st=document.createElement('strong');st.textContent=name;const sm=document.createElement('small');sm.textContent=(id===cur?'Último usado · ':'')+desc;sp.append(st,sm);b.append(ic,sp);b.className='pick';if(id===cur)b.classList.add('cur');
  b.onclick=()=>{p.toy=id;save();box.remove();$('items').hidden=true;care('play')};list.append(b)}
 d.append(list);
 const mg=document.createElement('button');mg.className='pick';mg.style.cssText='display:grid;grid-template-columns:32px 1fr;text-align:left;margin-top:4px;background:#e6f4dc;border-color:#9ccf8c';mg.innerHTML='<b>🎮</b><span><strong>Chuva de petiscos</strong><small>Minijogo · ganhe moedas</small></span>';mg.onclick=()=>{box.remove();$('items').hidden=true;openMg()};d.append(mg);
  const hs=document.createElement('button');hs.className='pick';hs.style.cssText='display:grid;grid-template-columns:32px 1fr;text-align:left;margin-top:4px;background:#e6f4dc;border-color:#9ccf8c';hs.innerHTML='<b>🙈</b><span><strong>Esconde-esconde</strong><small>Minijogo · ache seu bichinho pelas pistas</small></span>';hs.onclick=()=>{box.remove();$('items').hidden=true;openHide()};d.append(hs);
  const wk=document.createElement('button');wk.className='pick';wk.style.cssText='display:grid;grid-template-columns:32px 1fr;text-align:left;margin-top:4px;background:#e6f4dc;border-color:#9ccf8c';wk.innerHTML='<b>🚶</b><span><strong>Passeio</strong><small>Parque ou praia · traga coisinhas para a coleção</small></span>';wk.onclick=()=>{box.remove();$('items').hidden=true;openWalkUI()};d.append(wk);
  const kt=document.createElement('button');kt.className='pick';kt.style.cssText='display:grid;grid-template-columns:32px 1fr;text-align:left;margin-top:4px;background:#fff1c9;border-color:#e6c56a';kt.innerHTML='<b>🏎️</b><span><strong>Corrida de kart</strong><small>GP da semana e desafios entre amigos</small></span>';kt.onclick=()=>{box.remove();$('items').hidden=true;openKartUI()};d.append(kt);
 const more=Object.keys(TOY_FOR).filter(k=>toyOk(k)&&!p.inv?.[k]).length;
 if(more){const shopB=document.createElement('button');shopB.textContent='🛍️ Ver '+(more>1?'mais '+more+' brinquedos':'mais 1 brinquedo')+' na loja';shopB.onclick=()=>{box.remove();shopTab='shop';openItems()};d.append(shopB)}
 const x=document.createElement('button');x.textContent='Cancelar';x.onclick=()=>box.remove();d.append(x);box.append(d);box.onclick=e=>{if(e.target===box)box.remove()};document.body.append(box)}
// ---------- Modo decorar (casa e jardim) ----------
// Cada coisa: [meia largura, meia altura, quanto o desenho sobe acima da base] (para a área de toque e o contorno).
const DECOR_BOX={bed:[46,20,4],bowls:[34,12,0],box:[20,22,12],rug:[62,20,0],carpet:[100,46,0],plant:[16,26,22],drawer:[32,46,40],tree:[20,40,34],
 bush:[26,20,12],rocks:[20,12,4],feeder:[16,34,30],pond:[30,12,0],lantern:[12,34,30],flowers:[32,14,8]};
const DECOR_NAME={bed:'🛏️ Caminha',bowls:'🥣 Potes',box:'📦 Caixa',rug:'🟠 Tapete',carpet:'🟤 Tapete grande',plant:'🪴 Vaso',drawer:'🗄️ Gaveteiro',tree:'🎄 Árvore',
 bush:'🌳 Arbusto',rocks:'🪨 Pedras',feeder:'🐦 Comedouro',pond:'🪷 Laguinho',lantern:'🏮 Lanterna',flowers:'🌷 Canteiro'};
const FLOOR=new Set(['carpet','rug','pond']);   // coisas baixinhas: ficam com prioridade menor no toque
const decorItems=()=>editing?.scene==='garden'?['pond','flowers','rocks','bush','feeder','lantern'].filter(k=>!GARDEN_ITEM[k]||hasDecor(GARDEN_ITEM[k])):['carpet','bed','bowls','plant','drawer',...(isXmas()?['tree']:[]),...(hasDecor('caixa')?['box']:[]),...(hasDecor('tapete')?['rug']:[])];
const clashes=L=>editing.scene==='garden'?N.gardenClashes(L,gardenOwned()):N.layoutClashes(L,{box:hasDecor('caixa')});
const cleanDraft=L=>editing.scene==='garden'?N.cleanGarden(L):N.cleanLayout(L);
function drawDecorHandles(t){const L=editing.draft,bad=new Set(clashes(L));c.save();c.lineWidth=2;c.setLineDash([5,4]);c.lineDashOffset=-t/60;c.font='700 9px system-ui,sans-serif';c.textAlign='center';
 for(const k of decorItems()){const [hw,hh,up]=DECOR_BOX[k],x=L[k].x,y=L[k].y-up,on=editing.drag===k;if((k==='carpet'||k==='rug')&&!on&&editing.drag)continue;c.strokeStyle=bad.has(k)?'#e0484d':on?'#ffffff':'rgba(255,255,255,.75)';c.fillStyle=bad.has(k)?'rgba(224,72,77,.18)':on?'rgba(255,255,255,.18)':'rgba(255,255,255,.06)';c.beginPath();c.roundRect(x-hw,y-hh,hw*2,hh*2,8);c.fill();c.stroke();
  const lbl=DECOR_NAME[k].slice(DECOR_NAME[k].indexOf(' ')+1),lw=c.measureText(lbl).width+10;c.fillStyle='rgba(60,40,30,.75)';c.fillRect(x-lw/2,y-hh-13,lw,11);c.fillStyle='#fff';c.fillText(lbl,x,y-hh-4)}
 c.restore()}
// Guardar / trazer de volta decorações compradas (o item continua seu).
function storeSheet(names,owned){const box=document.createElement('div');box.className='nickbox';box.style.zIndex='70';   /* acima da camada do modo Decorar (antes ficava por baixo e não recebia toque) */
 const d=document.createElement('div');d.style.position='relative';const h=document.createElement('h2');h.textContent='📦 Guardar itens';const xb=document.createElement('button');xb.textContent='✕';xb.setAttribute('aria-label','Fechar');xb.style.cssText='position:absolute;right:10px;top:10px;width:36px;height:36px;padding:0;border-radius:50%';xb.onclick=()=>box.remove();d.append(xb);const tip=document.createElement('p');tip.textContent='Guarde o que não quer ver agora. O item continua seu e volta quando você quiser.';d.append(h,tip);
 const draw=()=>{d.querySelectorAll('.srow').forEach(e=>e.remove());for(const k of owned){const st=p.stored?.includes(k),r=document.createElement('div');r.className='srow';r.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0';const n=document.createElement('span');n.textContent=names[k]+(st?' · guardado':'');const b=document.createElement('button');b.textContent=st?'Trazer de volta':'Guardar';b.style.cssText='flex:0 0 auto;padding:6px 12px';
  b.onclick=async()=>{b.disabled=true;try{if(!social?.online())throw Error('Entre com Google para guardar itens');invSet(await social.call('shop',{action:'store',item:k,stored:!st}));appliedLayout=null;applyLayout();Sound.sfx.tap();toast(st?names[k]+' voltou ✨':names[k]+' guardado 📦',2200)}catch(e){toast(e.message)}draw()};r.append(n,b);d.insertBefore(r,close)}};
 const close=document.createElement('button');close.textContent='Pronto';close.onclick=()=>box.remove();d.append(close);box.append(d);box.onclick=e=>{if(e.target===box)box.remove()};document.body.append(box);draw()}
// 🎨 Cores da casa: mostra as paredes e pisos que você já tem para trocar; se ainda não tem nenhum, abre a loja nessa seção.
function openColors(){if(!p||p.died||hostDecor)return;const mine=[...Object.keys(WALLS),...Object.keys(FLOORS),...Object.keys(CURTAINS)].some(id=>p.inv[id]);
 if(mine){shopTab='items';iTab='coisas'}else{shopTab='shop';shopCat='room'}openItems();
 if(mine)requestAnimationFrame(()=>{const h=[...document.querySelectorAll('#itemsBody .sect, #itemsBody h4, #itemsBody h3')].find(x=>/Paredes, pisos/i.test(x.textContent));h?.scrollIntoView({block:'start'});const more=document.createElement('button');more.className='ghost';more.textContent='🛍️ Ver mais cores na loja';more.style.cssText='width:100%;margin:6px 0 10px';more.onclick=()=>{shopTab='shop';shopCat='room';openItems()};const last=[...document.querySelectorAll('#itemsBody .item')].filter(x=>/Parede|Piso|Azulejo|Carpete|Cimento|Porcelanato|Cortina/.test(x.textContent)).pop();last?.after(more)})}
// Decorar: um botão só, que pergunta se é para mudar os móveis de lugar ou as cores (parede, piso e cortina).
// Móveis altos (gaveteiro, árvore de Natal, vaso) não podem "cortar" o bichinho: se ele está colado neles,
// logo atrás da base, é desenhado na frente. Antes o gaveteiro cobria a cabeça do morcego quando ele pousava ali.
function frontOfTall(scene,x,y,sortY){if(scene!=='house')return sortY;const L=editing?.scene==='house'?editing.draft:(hostDecor?hostHouse:houseLayout),T=[['drawer',32],['plant',16],...(isXmas()?[['tree',36]]:[])];
 for(const [k,hw] of T){const o=L[k];if(o&&Math.abs(x-o.x)<hw+20&&sortY<=o.y+.4&&y>o.y-26)sortY=o.y+.5}return sortY}
function decorPick(){if(!p||p.died||hostDecor)return;const box=document.createElement('div');box.className='nickbox decorpick';box.style.zIndex='70';const d=document.createElement('div');d.style.position='relative';
 const h=document.createElement('h2');h.textContent='🏡 Decorar';const xb=document.createElement('button');xb.textContent='✕';xb.setAttribute('aria-label','Fechar');xb.style.cssText='position:absolute;right:10px;top:10px;width:36px;height:36px;padding:0;border-radius:50%;margin:0';xb.onclick=()=>box.remove();
 const opt=(t,sub,fn)=>{const b=document.createElement('button');b.textContent=t;const sm=document.createElement('small');sm.textContent=sub;b.append(sm);b.onclick=()=>{box.remove();fn()};return b};
 d.append(xb,h,opt('🛋️ Mover os móveis','Arraste as coisas da casa ou do jardim',startDecor),opt('🎨 Cores da casa','Parede, piso e cortina',openColors));box.append(d);box.onclick=e=>{if(e.target===box)box.remove()};document.body.append(box)}
function startDecor(){if(!p||p.died||hostDecor||editing)return;$('items').hidden=true;const scene=indoors?'house':'garden';
 editing={scene,draft:scene==='house'?{...houseLayout}:{...gardenLayout},drag:null,off:null};const bar=document.createElement('div');bar.className='decorbar';
 const tx=document.createElement('p');tx.textContent=scene==='house'?'Arraste os móveis para qualquer lugar da casa 🛋️':'Arraste as coisas do jardim para onde quiser 🌳';const row=document.createElement('div');
 const mk=(t,f,main)=>{const b=document.createElement('button');b.textContent=t;b.onclick=f;if(main)b.className='go';return b};
 const end=()=>{bar.remove();layer.remove();editing=null;applyLayout();const m=motion;if(scene==='house'&&m.onBed){const b=N.SCENES.house.bed;m.fx=b.x;m.fy=b.y}else{const q=N.nearestFree(scene,m.fx,m.fy);m.fx=q.x;m.fy=q.y}};
 const storeList=scene==='house'?{caixa:'📦 Caixa de papelão',tapete:'🟠 Tapete',camaluxo:'🛏️ Cama de luxo'}:{laguinho:'🪷 Laguinho',flores:'🌷 Canteiro',comedouro:'🐦 Comedouro',lanterna:'🏮 Lanterna'};
 const owned=Object.keys(storeList).filter(k=>p.inv?.[k]);
 if(owned.length)row.append(mk('📦 Guardar itens',()=>storeSheet(storeList,owned)));
 row.append(mk('Cancelar',end),mk('Arrumação original',()=>{editing.draft=cleanDraft(null)}),mk('Salvar',async()=>{const bad=clashes(editing.draft);if(bad.length){toast('Não dá para deixar um em cima do outro: '+bad.map(k=>DECOR_NAME[k]).join(', '),3500);return}
  if(scene==='house')houseLayout=N.cleanLayout(editing.draft);else gardenLayout=N.cleanGarden(editing.draft);p.layout={...houseLayout,...gardenLayout,...(p.layout?.wall?{wall:p.layout.wall}:{}),...(p.layout?.floor?{floor:p.layout.floor}:{}),...(p.layout?.curtain?{curtain:p.layout.curtain}:{})};save();end();toast(scene==='house'?'Casa arrumada! 🏡':'Jardim arrumado! 🌳');Sound.sfx.coin();
  if(social?.online())social.call('pet',{layout:p.layout}).catch(e=>reportError(e,'layout'))},true));
 bar.append(tx,row);document.body.append(bar);
 const layer=document.createElement('div');layer.className='decorlayer';document.body.append(layer);
 const pt=e=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*320,y:(e.clientY-r.top)/r.height*LH}};
 layer.onpointerdown=e=>{const q=pt(e),L=editing.draft;let best=null,bd=1e9;for(const k of decorItems()){const [hw,hh,up]=DECOR_BOX[k],cy=L[k].y-up;if(Math.abs(q.x-L[k].x)<hw+6&&Math.abs(q.y-cy)<hh+10){const d=Math.hypot(q.x-L[k].x,q.y-cy)+(k==='rug'?60:k==='carpet'?120:FLOOR.has(k)?30:0);if(d<bd){bd=d;best=k}}}
  if(best){editing.drag=best;editing.off={x:L[best].x-q.x,y:L[best].y-q.y};layer.setPointerCapture?.(e.pointerId);Sound.sfx.tap()}};
 layer.onpointermove=e=>{if(!editing?.drag)return;const q=pt(e),k=editing.drag;editing.draft=cleanDraft({...editing.draft,[k]:{x:q.x+editing.off.x,y:q.y+editing.off.y}})};
 layer.onpointerup=layer.onpointercancel=()=>{if(editing)editing.drag=null}}
$('decor').onclick=startDecor;
// ---------- Passeio ----------
function openWalkUI(){if(!p||p.died)return;const online=()=>social?.online()&&p.id;
 return openWalk({pet:{name:p.name,fur:colors[p.color],look:look(p.species),acc:petAcc(),age:ageStage(ageDays())},kind:KIND[p.species],sound:Sound.sfx,
  onStart:async place=>online()?social.call('rewards',{action:'walk_start',place}):null,
  onFinish:async(walkId,place,found,early)=>{fitBump(early?.06:.18,'Passear faz bem.');p.dirt=Math.min(1,(p.dirt||0)+(early?.15:.4));p.collection=[...new Set([...(p.collection||[]),...found])];save();if(!online()||!walkId)return{offline:true};const r=await social.call('rewards',{action:'walk_finish',walkId,found,early:!!early});if(Number.isFinite(r.coins)){p.coins=r.coins;save()}return r}})}
// ---------- Corrida de kart ----------
function openKartUI(liveRoom){if(!p||p.died)return;const online=!!(social?.online()&&p.id);
 return openKartGame({liveRoom:typeof liveRoom==='string'?liveRoom:null,pet:{name:p.name,kind:KIND[p.species],fur:colors[p.color],look:look(p.species),acc:petAcc(),age:ageStage(ageDays())},me:'Você',online,sound:Sound.sfx,engine:Sound.engine,
  call:async(action,extra)=>{const r=await social.call('rewards',{action,...extra});if(action==='kart_finish')fitBump(.08,'Correr faz bem.');return r},
  petLook:(sp,col,acc)=>({species:sp==='cockatiel'?'bird':KIND[API_NAME[sp]]?sp:'cat',fur:colors[col]||'#e6b37a',...look(API_NAME[sp]),acc:accFor(acc||[]),age:2}),
  onCoins:n=>{if(Number.isFinite(n)){p.coins=n;save()}},onInventory:()=>loadShop()})}
// ---------- Minijogo: esconde-esconde ----------
function openHide(){if(!p||p.died)return;const online=()=>social?.online()&&p.id;
 return openHideSeek({pet:{name:p.name,fur:colors[p.color],look:look(p.species),acc:petAcc(),age:ageStage(ageDays())},kind:KIND[p.species],sound:Sound.sfx,
  onStart:async()=>online()?social.call('rewards',{action:'mg_start',game:'esconde'}):null,
  loadRank:async()=>online()?(await social.call('rewards',{action:'mg_rank',game:'esconde'})).rank:[],
  onFinish:async(playId,score)=>{fitBump(.08,'Brincar faz bem.');if(!online()||!playId)return{offline:true};const r=await social.call('rewards',{action:'mg_finish',playId,score});if(Number.isFinite(r.coins)){p.coins=r.coins;save()}return r}})}
// ---------- Minijogo ----------
function openMg(){if(!p||p.died)return;const online=()=>social?.online()&&p.id;
 openMinigame({pet:{name:p.name,fur:colors[p.color],look:look(p.species),acc:accFor(p.acc),age:ageStage(ageDays())},kind:KIND[p.species],sound:Sound.sfx,
  onStart:async()=>online()?social.call('rewards',{action:'mg_start'}):null,
  loadRank:async()=>online()?(await social.call('rewards',{action:'mg_rank'})).rank:[],
  onFinish:async(playId,score)=>{fitBump(.08,'Brincar faz bem.');if(!online()||!playId)return{offline:true};const r=await social.call('rewards',{action:'mg_finish',playId,score});if(Number.isFinite(r.coins)){p.coins=r.coins;save()}return r}})}
// ---------- Truques ----------
const TRICKS={sentar:['🐾','Sentar','sit'],deitar:['💤','Deitar','lie'],rolar:['🙃','Rolar','roll'],girar:['🌀','Girar','spin'],pular:['⬆️','Pular','binky'],voar:['🪽','Dar uma volta voando','fly']};
const trickList=()=>KIND[p.species]==='bird'||KIND[p.species]==='bat'?['sentar','girar','pular','voar']:['sentar','deitar','rolar','girar','pular'];
function syncTricks(list){if(list){p.tricks={};for(const r of list)p.tricks[r.id]={lv:r.level,at:Date.parse(r.last_at)||0}}motion.tricks=Object.keys(p.tricks||{}).filter(k=>p.tricks[k].lv>=5&&trickList().includes(k))}
function doTrick(id,training){const [ic,,beh]=TRICKS[id],t=performance.now(),m=motion,lv=p.tricks?.[id]?.lv||0,ok=!training||lv>=4||Math.random()<.35+lv*.15;
 if(m.onBed)return;Brain.start(m,ok?beh:'sit',t,{...ctxFor(),...(beh==='binky'?{}:{})});if(beh==='binky')m.reps=1;
 sparks.push({x:m.fx,y:m.fy-80*N.depthAt(sceneName(),m.fy),t0:t,k:ok?'star':'bang'});if(ok)Sound.voice(KIND[p.species],ageStage(ageDays()),'happy');return ok}
async function train(id){if(p.sickSince||p.coldSince){toast(p.name+' está doente. Cuide dele antes de treinar 💊');return}
 const T=p.tricks?.[id]||{lv:0,at:0};if(T.lv>=5){$('items').hidden=true;doTrick(id,false);return}
 if(Date.now()-T.at<2*H){const min=Math.ceil((2*H-(Date.now()-T.at))/60000);toast('Ele precisa descansar. Treine de novo em '+(min>=60?Math.floor(min/60)+' h '+(min%60)+' min':min+' min'),3500);return}
 let reward=0;if(social?.online()&&p.id){const r=await social.call('rewards',{action:'train',id});p.coins=r.coins;syncTricks(r.tricks);reward=r.reward}else{p.tricks??={};p.tricks[id]={lv:T.lv+1,at:Date.now()};if(p.tricks[id].lv===5){reward=10;p.coins+=10}syncTricks()}
 save();$('items').hidden=true;const lv=p.tricks[id].lv,ok=doTrick(id,true),name=TRICKS[id][1].toLowerCase();
 setTimeout(()=>toast(lv>=5?'🎓 '+p.name+' aprendeu a '+name+'! +'+reward+' 🪙 Agora ele faz sozinho de vez em quando':ok?'Muito bem! '+p.name+' está aprendendo a '+name+' ('+lv+' de 5)':p.name+' ainda não entendeu, mas o treino valeu ('+lv+' de 5)',4000),300)}
// ---------- Missões e álbum ----------
const MISSION_TXT={fs_comer:['🐟','Dê comida ao seu bichinho'],fs_carinho:['💗','Faça carinho nele'],fs_loja:['🛍️','Compre algo na loja'],fs_album:['📖','Descubra um bicho para o álbum (toque em um no jardim)'],fs_truque:['🎓','Treine um truque (em Itens)'],fs_amigo:['👥','Adicione um amigo'],fs_all:['🏅','Complete todos os primeiros passos'],d_food:['🐟','Alimente 2 vezes'],d_water:['💧','Dê água 2 vezes'],d_love:['💗','Faça carinho em 5 momentos do dia'],d_play:['🎾','Brinque 3 vezes'],d_clean:['🧹','Limpe o jardim'],d_friend:['👥','Cuide do bichinho de um amigo'],d_gift:['🎁','Mande um presente para um amigo'],d_all:['⭐','Complete as 3 missões de hoje'],
 d_mini:['🍪','Jogue um minijogo (Chuva de petiscos ou Esconde-esconde)'],d_walk:['🌳','Leve seu bichinho para passear'],d_kart:['🏎️','Termine uma corrida de kart'],
 w_love:['💞','Faça carinho em 25 momentos'],w_play:['🎾','Brinque 12 vezes'],w_days:['📅','Cuide em 5 dias diferentes'],w_friend:['👥','Cuide de amigos 3 vezes'],w_clean:['🧹','Limpe o jardim 5 vezes']};
const claimable=()=>!!p?.missions&&[...(p.missions.first||[]),...p.missions.daily,...p.missions.weekly].some(m=>m.progress>=m.n&&!m.claimed);
async function loadMissions(){if(!social?.online()||!p?.id)return;try{const r=await social.call('rewards');p.coins=r.coins;p.missions=r.missions;mergeAlbum(r.album);save();if(!$('items').hidden&&shopTab==='ach')openItems();badge()}catch{}}
function mergeAlbum(server){if(!server)return;p.collection=[...new Set([...(p.collection||[]),...server.filter(e=>e.startsWith('col_')).map(e=>e.slice(4))])];server=server.filter(e=>!e.startsWith('col_'));p.album??=[];p.album=p.album.filter(e=>!e.startsWith('col_'));const missing=p.album.filter(e=>!server.includes(e));p.album=[...new Set([...server,...p.album])];for(const e of missing.slice(0,8))social.call('rewards',{action:'discover',id:e}).then(r=>{p.coins=r.coins;save()}).catch(()=>{})}
function badge(){const on=claimable();$('tabAch').classList.toggle('dot',on);$('bag').classList.toggle('dot',on);missionHud()}
// Botão 🎯 na tela: mostra quantas missões de hoje já foram feitas e pisca quando tem prêmio para resgatar.
let missionDone=null;
function missionHud(){const b=$('streakChip');if(!b)return;const on=!!(social?.online()&&p?.id&&p.missions);b.hidden=!on;
 if(!on)return;const n=p.daily?.streak||0,ds=p.missions.daily.filter(m=>m.id!=='d_all'),done=ds.filter(m=>m.progress>=m.n).length,ready=claimable();b.textContent=(n?'🔥 '+n+' · ':'')+'🎯 '+done+'/'+ds.length;b.classList.toggle('ready',ready);
 const key=ds.filter(m=>m.progress>=m.n&&!m.claimed).map(m=>m.id).join();if(missionDone!==null&&key&&key!==missionDone&&key.length>missionDone.length){toast('🎯 Missão cumprida! Toque no 🎯 lá em cima para resgatar o prêmio',3500);Sound.sfx.coin?.()}missionDone=key}
let missionsAt=0;function refreshMissions(){if(Date.now()-missionsAt<15000)return;missionsAt=Date.now();loadMissions()}
function missionRows(row){
 if(!social?.online()||!p?.id)return [row('🎯','Missões','Entre com Google para receber missões diárias e semanais com moedas de prêmio','',null)];
 if(!p.missions){loadMissions();return [row('⏳','Carregando missões…','','',null)]}
 const one=m=>{const [ic,tx]=MISSION_TXT[m.id]||['🎯',m.id],bar=document.createElement('div');bar.className='mbar';const fill=document.createElement('i');fill.style.width=Math.round(m.progress/m.n*100)+'%';bar.append(fill);const st=document.createElement('div');st.className='price';st.textContent=m.claimed?'Resgatada ✓':m.progress+' de '+m.n+' · '+m.reward+' 🪙';
  const d=row(ic,tx,'',m.progress>=m.n&&!m.claimed?'Resgatar':'',async()=>{const r=await social.call('rewards',{action:'mission',id:m.id});p.coins=r.coins;p.missions=r.missions;save();Sound.sfx.coin();toast('🎯 Missão cumprida! +'+r.reward+' 🪙',3000);openItems();badge()},st);d.querySelector('span').insertBefore(bar,st);if(m.claimed)d.classList.add('done');return d};
 const h=t=>{const e=document.createElement('h4');e.className='sect';e.textContent=t;return e};
 const sk=document.createElement('p');{const n=p.daily?.streak||0;sk.textContent='🔥 '+n+(n===1?' dia seguido':' dias seguidos')+' cuidando de '+p.name+(n%7===0&&n?' · Medalha conquistada! 🏅':' · faltam '+(7-n%7)+' para a 🏅 Medalha de dedicação');sk.style.cssText='font-weight:700;margin:2px 0 6px'}
 return [sk,...(p.missions.first?.length?[h('🌱 Primeiros passos'),...p.missions.first.map(one)]:[]),h('Missões de hoje'),...p.missions.daily.map(one),h('Missões da semana'),...p.missions.weekly.map(one)]}
function albumRows(){p.album??=[];const all=Object.keys(Wild.ALBUM_INFO),head=document.createElement('p');head.textContent=p.album.length+' de '+all.length+' bichos descobertos · cada novo vale 5 🪙 e completar vale 50 🪙. Toque nos bichos do jardim ou espere seu bichinho notá-los.';
 const grid=document.createElement('div');grid.className='album';
 for(const e of all){const got=p.album.includes(e),[name,hint]=Wild.ALBUM_INFO[e],card=document.createElement('div');card.className='acard'+(got?'':' unk');const cv=document.createElement('canvas');cv.width=60;cv.height=44;const cx=cv.getContext('2d');cx.imageSmoothingEnabled=false;const cr=Wild.sample(e);cx.translate(30,cr.type==='ants'?32:36);cx.scale(1.25,1.25);cx.translate(0,-446);if(!got)cx.filter='brightness(0) opacity(.35)';Wild.drawCritter(cx,cr,800);
  const b=document.createElement('b');b.textContent=got?name:'???';const sm=document.createElement('small');sm.textContent=got?'Descoberto ✓':hint;card.append(cv,b,sm);grid.append(card)}
 // Coleção dos passeios (parque e praia)
 const h2=document.createElement('p');const col=p.collection||[],allc=Object.values(WALK_ITEMS).flatMap(o=>Object.keys(o));h2.textContent='🧺 Coleção dos passeios · '+col.length+' de '+allc.length;h2.style.cssText='font-weight:800;margin-top:12px';
 const g2=document.createElement('div');g2.className='album';for(const [pl,items] of Object.entries(WALK_ITEMS))for(const [id,[ic,name,rare]] of Object.entries(items)){const got=col.includes(id),card=document.createElement('div');card.className='acard'+(got?'':' unk');const em=document.createElement('div');em.style.cssText='font-size:28px;height:44px;display:grid;place-items:center;'+(got?'':'filter:grayscale(1) opacity(.35)');em.textContent=ic;
  const b=document.createElement('b');b.textContent=got?name:'???';const sm=document.createElement('small');sm.textContent=got?'No '+(pl==='praia'?'passeio na praia':'passeio no parque')+' ✓':(rare?'Raro · ':'')+(pl==='praia'?'Passeio na praia':'Passeio no parque');card.append(em,b,sm);g2.append(card)}
 // Momentos: fotinhas automáticas dos momentos especiais (ficam neste aparelho)
 const ms=moments(),h3=document.createElement('p');h3.textContent='📸 Momentos · '+ms.length+(ms.length?'':' (as fotos aparecem sozinhas em aniversários, 7 dias seguidos, visitas e outros momentos especiais)');h3.style.cssText='font-weight:800;margin-top:12px';
 const g3=document.createElement('div');g3.className='album';for(const m of ms){const card=document.createElement('div');card.className='acard';const im=document.createElement('img');im.src=m.img;im.style.cssText='width:100%;border-radius:8px;display:block';const b=document.createElement('b');b.textContent=m.caption;const sm=document.createElement('small');sm.textContent=new Date(m.at).toLocaleDateString('pt-BR');card.append(im,b,sm);card.onclick=()=>showMoment(m);g3.append(card)}
 return [head,grid,h2,g2,h3,g3]}
function showMoment(m){const box=document.createElement('div');box.className='nickbox';const d=document.createElement('div');const h=document.createElement('h2');h.textContent='📸 '+m.caption;const im=document.createElement('img');im.src=m.img;im.style.cssText='width:100%;max-height:60vh;object-fit:contain;border-radius:12px';
 const sm=document.createElement('p');sm.textContent=(m.pet||'')+' · '+new Date(m.at).toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric'});const row=document.createElement('div');row.style.cssText='display:flex;gap:8px';
 const sh=document.createElement('button');sh.textContent='Compartilhar';sh.className='primary';sh.style.cssText='flex:1;background:#5aa55a;color:#fff;font-weight:700';sh.onclick=async()=>{try{const bin=atob(m.img.split(',')[1]),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);const blob=new Blob([u8],{type:'image/jpeg'}),f=new File([blob],'pet-village-momento.jpg',{type:'image/jpeg'});if(navigator.canShare?.({files:[f]}))await navigator.share({files:[f],title:'Pet Village',text:m.caption});else{const a=document.createElement('a');a.href=m.img;a.download='pet-village-momento.jpg';a.click()}}catch{}};
 const x=document.createElement('button');x.textContent='Fechar';x.onclick=()=>box.remove();row.append(x,sh);d.append(h,im,sm,row);box.append(d);box.onclick=e=>{if(e.target===box)box.remove()};document.body.append(box)}
function invSet(j){if(!p)return;p.coins=j.coins;p.inv={};p.acc=[];p.stored=[];for(const it of j.items){p.inv[it.item]=it.qty;if(it.equipped)p.acc.push(it.item);if(it.stored)p.stored.push(it.item)}save()}
async function loadShop(){if(!social?.online()||!p?.id)return;try{invSet(await social.call('shop'))}catch{}}
async function shop(action,item,off){
 if(social?.online()&&p.id){invSet(await social.call('shop',{action,item,...(off?{off:true}:{})}));return}
 // Sem servidor (modo local): aplica no aparelho.
 p.inv??={};const c=CATALOG[item];
 if(action==='buy'){if(p.coins<c[3])throw Error('Moedas insuficientes');if(c[4]!=='consumable'&&p.inv[item])throw Error('Você já tem esse item');p.coins-=c[3];p.inv[item]=(p.inv[item]||0)+1}
 if(action==='equip'){const l=accList();p.acc=item==null?[]:off?l.filter(k=>k!==item):[...l.filter(k=>accSlot(k)!==accSlot(item)),item]}
 if(action==='use'){if(!p.inv[item])throw Error('Você não tem esse item');p.inv[item]--}
 save()}
// Destaca na aba Cuidar o que o bichinho precisa agora.
function careTiles(){if(!p)return;const elapsed=k=>Math.floor((Date.now()-p[k])/H);const T=(id,cls,txt)=>{const el=$(id);if(!el)return;el.classList.remove('need','alert','on');if(cls)el.classList.add(cls);if(txt!=null)el.querySelector('small').textContent=txt};
 const visiting=careTarget&&careTarget.id!==p.id;$('careFor').hidden=!visiting;for(const el of document.querySelectorAll('#carePanel .own'))el.hidden=!!visiting;for(const id of ['tBath'])$(id).hidden=!!visiting;
 T('tLight',p.lightsOff?'on':null,p.lightsOff?'acender a luz':'apagar e dormir');if(visiting)$('careFor').textContent='Cuidando de '+(careTarget.name||'um amigo')+' · os custos saem das suas moedas';
 if(visiting){T('tFood',null,'3 🪙');T('tWater',null,'grátis');T('tClean',null,'grátis');T('tPlay',null,'brincar');T('tBlanket',null,'liga/desliga');T('tMed',null,'10 🪙');$('tMed').hidden=false;return}
 const ff=freeFood();T('tFood',elapsed('food')>=7?'need':null,(elapsed('food')>=7?'com fome · ':'')+(ff?'grátis hoje':'3 🪙'));
 T('tWater',elapsed('water')>=5?'need':null,elapsed('water')>=5?'com sede · grátis':'grátis');
 const dirty=(p.waste||[]).length;T('tClean',dirty?'need':null,dirty?'precisa limpar':'grátis');
 const reward=Date.now()-(p.playReward||0)>=4*H;T('tPlay',null,reward?'rende +5 🪙':'brincar');
 T('tBlanket',p.covered?'on':(p.coldSince?'need':null),p.covered?'ligado':(p.coldSince?'está com frio!':'desligado'));
 $('tMed').hidden=!(p.sickSince||p.coldSince||p.fluSince);T('tMed',p.sickSince||p.coldSince||p.fluSince?'alert':null,p.sickSince||p.coldSince?(emergencyMed()?'grátis · cuide já!':isWeak()?'10 🪙 · urgente!':'10 🪙 · doente!'):(p.fluSince?'10 🪙 · resfriado':'10 🪙'))}
function chips(opts,cur,pick){const d=document.createElement('div');d.className='chips';for(const [k,l,n] of opts){const b=document.createElement('button');b.textContent=l;if(n!=null){const i=document.createElement('i');i.textContent=n;b.append(i)}if(k===cur)b.className='on';b.onclick=()=>{pick(k);openItems();$('items').scrollTop=0};d.append(b)}return d}
const sect=t=>{const h=document.createElement('h4');h.className='sect';h.textContent=t;return h};
const GARDEN_DECOR=new Set(['flores','comedouro','laguinho','lanterna']);
const shopCatOf=(id,kind)=>kind==='decor'?(GARDEN_DECOR.has(id)?'garden':/^(parede|piso|cortina)_/.test(id)?'room':'house'):kind;
function openItems(){
 // Mochila única: abas Cuidar · Itens · Loja · Prêmios · Mais.
 for(const [id,k] of [['tabCare','care'],['tabItems','items'],['tabShop','shop'],['tabAch','ach'],['tabMore','more']])$(id).className=shopTab===k?'on':'';
 const panel=shopTab==='care'||shopTab==='more';$('carePanel').hidden=shopTab!=='care';$('morePanel').hidden=shopTab!=='more';$('itemsBody').hidden=panel;
 if(panel){if(shopTab==='care')careTiles();$('items').hidden=false;return}if(!p||p.died)return;const P=personality(),n=Date.now(),next=Math.max(0,4*H-(n-(p.playReward||0)));p.inv??={};
 $('tabItems').className=shopTab==='items'?'on':'';$('tabShop').className=shopTab==='shop'?'on':'';
 const row=(icon,title,sub,label,fn,extra)=>{const d=document.createElement('div');d.className='item';d.innerHTML='<b></b><span><strong></strong><small></small></span>';d.querySelector('b').textContent=icon;d.querySelector('strong').textContent=title;d.querySelector('small').textContent=sub;if(extra)d.querySelector('span').append(extra);if(label){const btn=document.createElement('button');btn.textContent=label;btn.onclick=async()=>{try{await fn()}catch(e){toast(e.message)}};d.append(btn)}return d};
 const go=fn=>async()=>{$('items').hidden=true;await fn()};
 $('tabAch').className=shopTab==='ach'?'on':'';
 if(shopTab==='ach'){const seg=document.createElement('div');seg.className='seg';for(const [k,l] of [['missoes','🎯 Missões'],['album','📖 Álbum'],['conq','🏆 Conquistas']]){const b=document.createElement('button');b.textContent=l;if(rTab===k)b.className='on';b.onclick=()=>{rTab=k;openItems()};seg.append(b)}
  if(rTab==='missoes'){$('itemsBody').replaceChildren(seg,...missionRows(row));$('items').hidden=false;return}
  if(rTab==='album'){$('itemsBody').replaceChildren(seg,...albumRows());$('items').hidden=false;return}
  p.ach??={};const got=Object.keys(ACH).filter(k=>p.ach[k]).length;const head=document.createElement('p');head.textContent=got+' de '+Object.keys(ACH).length+' conquistas · sequência atual: '+(p.daily?.streak||0)+' dias';
  $('itemsBody').replaceChildren(seg,head,...Object.entries(ACH).filter(([k])=>k!=='natal'||isXmas()||p.ach.natal).map(([k,[ic,ti,ds,co]])=>{const d=row(ic,ti,ds+' · '+co+' 🪙','',null);d.classList.add('ach');if(!p.ach[k])d.classList.add('locked');else d.querySelector('small').textContent=ds+' · conquistada ✓';return d}));$('items').hidden=true;$('items').hidden=false;return}
 if(shopTab==='shop'){const CATS=[['accessory','🎀 Acessórios'],['toy','🎾 Brinquedos'],['consumable','🍪 Petiscos'],['house','🛋️ Casa'],['room','🖼️ Paredes, pisos e cortinas'],['garden','🌷 Jardim']];
  const avail=Object.entries(CATALOG).filter(([id,[,,,,kind]])=>!(hiddenItems.has(id)||(kind==='toy'&&!toyOk(id))||((kind==='accessory'||kind==='consumable')&&!toyOk(id))));
  const cnt=k=>avail.filter(([id,v])=>shopCatOf(id,v[4])===k).length;const cats=CATS.filter(([k])=>cnt(k));if(!cats.some(([k])=>k===shopCat))shopCat=cats[0]?.[0]||'accessory';
  const list=[];const items=avail.filter(([id,v])=>shopCatOf(id,v[4])===shopCat);
  // o que ainda não é seu aparece primeiro; o que você já tem vai para o fim
  const isOwned=(id,kind)=>kind!=='consumable'&&(p.inv[id]||0)>0;items.sort((a,b)=>isOwned(a[0],a[1][4])-isOwned(b[0],b[1][4]));
  let ownedHead=false;
  for(const [id,[icon,name,desc,price,kind]] of items){const owned=p.inv[id]||0;if(isOwned(id,kind)&&!ownedHead){ownedHead=true;list.push(sect('✓ Já são seus'))}const pr=document.createElement('div');pr.className='price';pr.textContent=(price?price+' 🪙':'grátis')+(kind==='consumable'&&owned?' · você tem '+owned:'')+(price>p.coins&&!isOwned(id,kind)?' · faltam '+(price-p.coins):'');
   // Parede e piso que já são seus: dá para trocar direto daqui (antes só aparecia "Já é seu ✓", sem botão)
   const rk=/^parede_/.test(id)?'wall':/^piso_/.test(id)?'floor':/^cortina_/.test(id)?'curtain':null,putRoom=()=>{p.layout={...(p.layout||{}),[rk]:id};save();if(social?.online())social.call('pet',{layout:p.layout}).catch(e=>reportError(e,'room'));if(!indoors)toggleHome()};
   if(rk&&owned){const inUse=p.layout?.[rk]===id;pr.textContent=inUse?'Na casa agora ✓':'Já é seu ✓';list.push(row(icon,name,desc,inUse?'':'Usar',()=>{putRoom();Sound.sfx.coin();toast(name+' na casa! 🏡');openItems()},pr));continue}
   list.push(row(icon,name,desc,kind!=='consumable'&&owned?'':'Comprar',async()=>{await shop('buy',id);Sound.sfx.coin();toast(name+' comprado!');unlock('comprou_item');if(rk){putRoom();toast(name+' já está na casa! 🏡')}openItems()},kind!=='consumable'&&owned?(pr.textContent='Já é seu ✓',pr):pr))}
  $('itemsBody').replaceChildren(row('🪙','Suas moedas',p.coins+' moedas · brinque com o bichinho para ganhar mais','',null),chips(cats.map(([k,l])=>[k,l,cnt(k)]),shopCat,k=>shopCat=k),...list);$('items').hidden=true;$('items').hidden=false;return}
 const head=document.createElement('p');head.append('Personalidade de '+p.name+': ');for(const t of [P.label,P.second]){const sp=document.createElement('span');sp.className='trait';sp.textContent=t;head.append(sp)}
 const nTr=trickList().filter(id=>(p.tricks?.[id]?.lv||0)>=5).length;
 const rows=[chips([['coisas','🎒 Coisas de '+p.name],['truques','🎓 Truques',nTr+'/'+trickList().length]],iTab,k=>iTab=k)];
 if(iTab==='truques'){rows.push(head,sect('5 treinos cada, com 2 h de descanso'));
  for(const id of trickList()){const [ic,name]=TRICKS[id],T=p.tricks?.[id]||{lv:0,at:0},learned=T.lv>=5,wait=!learned&&Date.now()-T.at<2*H,bar=document.createElement('div');bar.className='mbar';const fi=document.createElement('i');fi.style.width=T.lv*20+'%';bar.append(fi);
   const st=document.createElement('div');st.className='price';st.textContent=learned?'Aprendido ✓':wait?'Descansando · '+T.lv+' de 5':T.lv+' de 5 treinos';const d=row(ic,name,'',learned?'Fazer!':'Treinar',()=>train(id),st);d.querySelector('span').insertBefore(bar,st);if(wait)d.querySelector('button').classList.add('soft');rows.push(d)}
 $('itemsBody').replaceChildren(...rows);$('items').hidden=true;$('items').hidden=false;return}
 const grp=(title,fn)=>{const before=rows.length;rows.push(sect(title));fn();if(rows.length===before+1)rows.pop()};
 grp('🎀 Acessórios',()=>{
 for(const id of ['gorro','festa','roupa_branca','roupa_vermelha','roupa_preta','tiara_ny','oculos_ny','plumas','colar','laco','chapeu','cachecol','coroa','bone','flor','gravata','bandana','capacete','capacete_ouro','oculos','medalha',...customIds('accessory')])if(p.inv[id]&&CATALOG[id]){const [icon,name]=CATALOG[id]||['🎅','Gorro de Natal'],on=accList().includes(id),where={head:'cabeça',neck:'pescoço',deco:'enfeite'}[accSlot(id)];rows.push(row(icon,name,on?'Usando agora · '+where:'Acessório · '+where,on?'Tirar':'Usar',async()=>{await shop('equip',id,on);checkAch();openItems()}))}
 });
 grp('🎾 Brinquedos',()=>{
 for(const id of Object.keys(TOY_FOR))if(p.inv[id]&&toyOk(id)){const [icon,name]=CATALOG[id],on=toyKind()===id;rows.push(row(icon,name,on?'Brinquedo favorito: aparece quando você brinca':'Brinquedo',on?'':'Usar',async()=>{p.toy=id;save();openItems()}))}
 });
 grp('🍪 Petiscos',()=>{
 for(const id of ['petisco',...customIds('consumable')])if(p.inv[id]&&CATALOG[id])rows.push(row(CATALOG[id][0],CATALOG[id][1],'Você tem '+p.inv[id],'Dar',go(async()=>{await shop('use',id);Sound.sfx.eat();Brain.trigger(motion,'love',performance.now(),ctxFor());p.love=Date.now();fitBump(.05,'Petisco gostoso!');save();toast(p.name+' adorou: '+CATALOG[id][1]+'!')})));
 });
 grp('🖼️ Paredes, pisos e cortinas',()=>{
 // Papel de parede e piso: escolha qual usar (um de cada); "padrão" volta ao original.
 for(const [kind,ids,lbl] of [['wall',Object.keys(WALLS),'a parede'],['floor',Object.keys(FLOORS),'o piso'],['curtain',Object.keys(CURTAINS),'a cortina']]){const mine=ids.filter(id=>p.inv[id]);if(!mine.length)continue;const cur=p.layout?.[kind]||null;
  for(const id of [null,...mine]){const [icon,name]=id?CATALOG[id]:[{wall:'🏠',floor:'🪵',curtain:'🪟'}[kind],{wall:'Parede original',floor:'Piso original',curtain:'Cortina original'}[kind]],on=cur===id;rows.push(row(icon,name,on?'Usando agora na casa':'Trocar '+lbl+' da casa',on?'':'Usar',async()=>{p.layout={...(p.layout||{}),[kind]:id||undefined};if(!id)delete p.layout[kind];save();Sound.sfx.coin();if(!indoors)toggleHome();if(social?.online())social.call('pet',{layout:p.layout}).catch(e=>{reportError(e,'room');toast(e.message)});openItems()}))}}
 });
 grp('🏡 Casa e jardim',()=>{
 for(const id of ['camaluxo','tapete','caixa','flores','comedouro','laguinho','lanterna'])if(p.inv[id]){const [icon,name,desc]=CATALOG[id];rows.push(row(icon,name,desc+' · já está no cenário','',null))}
 });
 if(!Object.keys(p.inv).some(k=>p.inv[k]))rows.push(row('🎒','Mochila vazia','Compre acessórios, brinquedos e decoração com suas moedas','Ver loja',()=>{shopTab='shop';openItems()}));
 $('itemsBody').replaceChildren(...rows);$('items').hidden=true;$('items').hidden=false}
$('tabCare').onclick=()=>{shopTab='care';openItems()};$('tabMore').onclick=()=>{shopTab='more';openItems()};$('tabItems').onclick=()=>{shopTab='items';openItems()};$('tabShop').onclick=()=>{shopTab='shop';openItems()};$('tabAch').onclick=()=>{shopTab='ach';openItems();loadMissions()};
$('streakChip').onclick=()=>{if(!p||p.died)return;shopTab='ach';rTab='missoes';missionsAt=0;refreshMissions();openItems()};   // selo 🔥 dias · 🎯 missões
$('bag').onclick=()=>{if(!p||p.died)return;if($('items').hidden){shopTab='care';openItems()}else $('items').hidden=true};$('itemsClose').onclick=()=>$('items').hidden=true;$('socialQuick').onclick=()=>$('friends').click();
requestAnimationFrame(frame);

if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
