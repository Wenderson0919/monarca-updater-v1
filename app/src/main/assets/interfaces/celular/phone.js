(()=>{'use strict';
const $=id=>document.getElementById(id),C=PhoneCore,esc=C.esc,bridge=window.AndroidPhone;
let store={contacts:[],messages:[],notes:[],images:{},theme:'light'},screen='home',peer='',photoId='',feed=[],feedPage=0,feedLoading=false,feedError='',rides=null,connected=false,active=false,clockTimer=0,pollTimer=0,polling=false,uploading=false,calc='',req=10000+Math.floor(Math.random()*800000),queue=[],pending=false;
let previewTimer=0,lastRideSync=0,postDraft='',nextRequestAt=0,pumpTimer=0;
let owner='Jogador';try{if(bridge){owner=bridge.playerName()||owner;const saved=JSON.parse(bridge.loadStore());store={...store,...saved};}}catch(e){}
for(const k of ['contacts','messages','notes'])if(!Array.isArray(store[k]))store[k]=[];
if(!store.images||typeof store.images!=='object')store.images={};
function save(){store.messages=store.messages.slice(-300);store.notes=store.notes.slice(-50);store.contacts=store.contacts.slice(0,100);const keys=Object.keys(store.images);for(const k of keys.slice(0,Math.max(0,keys.length-10)))delete store.images[k];try{bridge&&bridge.saveStore(JSON.stringify(store));}catch(e){}}
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,3800);}
async function run(fn){try{await fn();}catch(e){toast(e.message||'Não foi possível concluir.');}}
function backendReady(){try{return !!bridge&&JSON.parse(bridge.reply()).proto===2;}catch(e){return false;}}
function fitPhone(){const scale=Math.max(.05,Math.min(window.innerWidth/390,window.innerHeight/844));document.documentElement.style.setProperty('--phone-scale',scale);}
window.addEventListener('resize',fitPhone);fitPhone();
function rpc(op,args='0'){
 return new Promise((resolve,reject)=>{if(!bridge)return reject(Error('Abra o celular dentro do jogo.'));if(!backendReady())return reject(Error('Sem conexão com o servidor do celular. Confira a atualização da GM na host.'));queue.push({op,args:String(args),resolve,reject});pump();});
}
function pump(){
 if(pending||!queue.length)return;if(Date.now()<nextRequestAt){clearTimeout(pumpTimer);pumpTimer=setTimeout(pump,Math.max(1,nextRequestAt-Date.now()));return;}if(!backendReady()){while(queue.length)queue.shift().reject(Error('Servidor do celular indisponível.'));return;}const task=queue.shift(),id=++req;if(req>999999999)req=10000;const command=`/vphone ${task.op} ${id} ${task.args}`;
 if(command.length>143){task.reject(Error('Pedido muito grande. Use um texto menor.'));pump();return;}
 try{if(!bridge.request(command)){task.reject(Error('Não foi possível enviar o pedido.'));pump();return;}}catch(e){task.reject(Error('Atualize o aplicativo para usar o celular.'));pump();return;}
 pending=true;const start=Date.now();
 const wait=()=>{let data={};try{data=JSON.parse(bridge.reply());}catch(e){}
  if(data.req===id){pending=false;connected=true;nextRequestAt=Date.now()+110;
   if(!data.ok&&data.error==='Aguarde um instante.'&&!task.retried){task.retried=true;queue.unshift(task);}
   else data.ok?task.resolve(data):task.reject(Error(data.error||'O servidor recusou o pedido.'));
   clearTimeout(pumpTimer);pumpTimer=setTimeout(pump,110);return;}
  if(Date.now()-start>7000){pending=false;connected=false;task.reject(Error('O servidor do celular não respondeu. Tente novamente em instantes.'));while(queue.length)queue.shift().reject(Error('Conexão interrompida.'));return;}
  setTimeout(wait,70);
 };setTimeout(wait,70);
}
function appendMessage(who,text,mine){store.messages.push({peer:who,text,mine,time:Date.now()});save();}
async function sendParts(target,text){if(!/^(?:[A-Za-z0-9_\[\]().$=+@-]{1,24})$/.test(target))throw Error('Confira o nick do jogador.');const parts=C.parts(text);for(let i=0;i<parts.length;i++)await rpc('part',`${target} ${i} ${parts.length} ${parts[i]}`);}
async function poll(){
 if(!active||polling)return;if(!backendReady()){connected=false;if(screen==='home')render();pollTimer=setTimeout(poll,1500);return;}polling=true;
 try{const data=await rpc('poll',store.cursor||0);if(data.nick)owner=data.nick;
  if(store.session!==data.session){store.session=data.session;if(Number.isFinite(data.latest)&&data.latest<(store.cursor||0))store.cursor=0;save();}
  if(data.event&&data.event.n>(store.cursor||0)){appendMessage(data.event.peer,C.decode(data.event.body),false);store.cursor=data.event.n;save();if(screen==='chat'&&peer.toLowerCase()===data.event.peer.toLowerCase())render();else{if(screen==='whatsapp')render();toast('Nova mensagem de '+data.event.peer);}}
  if(screen==='home')render();if(screen==='uber'&&Date.now()-lastRideSync>3000)await loadRides();
 }catch(e){if(screen==='home')render();}finally{polling=false;if(active)pollTimer=setTimeout(poll,1200);}
}
const icons={whatsapp:'<path d="M4 20l1-4a8 8 0 1 1 3 3z"/><path d="M9 8c-2 2 3 7 5 6l1-2-3-1-1 1-2-2 1-1z"/>',instagram:'<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.1"/>',camera:'<path d="M3 7h5l2-3h4l2 3h5v13H3z"/><circle cx="12" cy="13" r="4"/>',photos:'<path d="M12 3v18M3 12h18M5 5l14 14M5 19L19 5" stroke-width="4"/>',contacts:'<circle cx="12" cy="8" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',uber:'<path d="M3 16V9h18v7M5 9l2-5h10l2 5M4 16v4M20 16v4M6 13h2M16 13h2"/>',calculator:'<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M8 7h8M8 12h2M14 12h2M8 17h2M14 17h2"/>',notes:'<path d="M5 5h14M5 10h14M5 15h14M5 20h9"/>',maps:'<path d="M3 5l6-2 6 3 6-2v16l-6 2-6-3-6 2zM9 3v16M15 6v16"/>',clockapp:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>',settings:'<circle cx="12" cy="12" r="4"/><path d="M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z"/>'};
const apps=[['tiger','Tigre'],['whatsapp','WhatsApp'],['instagram','Instagram'],['camera','Câmera'],['photos','Fotos'],['contacts','Contatos'],['uber','Uber'],['calculator','Calculadora'],['notes','Notas'],['maps','Mapas'],['clockapp','Relógio'],['settings','Ajustes']];
icons.photos=Array.from({length:8},(_,i)=>`<ellipse cx="12" cy="7" rx="3.2" ry="5.5" fill="${['#ffb23c','#ffcc36','#a7d350','#45bd91','#4cacf0','#667ed8','#b774bf','#f06c85'][i]}" fill-opacity=".82" stroke="none" transform="rotate(${i*45} 12 12)"/>`).join('');
icons.uber='<text x="12" y="15" text-anchor="middle" fill="white" stroke="none" font-size="9" font-family="Arial" font-weight="600">Uber</text>';
icons.clockapp='<circle cx="12" cy="12" r="10" fill="white" stroke="none"/><path d="M12 5v7l4 2" stroke="#111" stroke-width="1.4"/><path d="M12 3v1m9 8h-1M12 21v-1M3 12h1" stroke="#333"/><circle cx="12" cy="12" r=".8" fill="#ef6b25" stroke="none"/>';
function icon(id,label){return `<button class="app-icon" data-action="open" data-screen="${id}"><span class="${id}"><svg viewBox="0 0 24 24" aria-hidden="true">${icons[id]||''}</svg></span><small>${esc(label)}</small></button>`;}

function uiSvg(name){const paths={search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',compose:'<path d="M14 4H5v15h15v-9M11 13l2-5 6-6 3 3-6 6z"/>',chat:'<path d="M21 11a9 9 0 0 1-13 8l-5 2 1-5a9 9 0 1 1 17-5z"/>',plus:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 7v10M7 12h10"/>',lock:'<rect x="6" y="10" width="12" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',signal:'<path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0M12 20h.01M3 3l18 18"/>',heart:'<path d="M12 21 3 12C-3 4 7-2 12 5c5-7 15-1 9 7z"/>',camera:icons.camera,contacts:icons.contacts,settings:icons.settings,home:'<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/>',photos:'<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1"/><path d="m3 17 6-6 4 4 3-3 5 5"/>',back:'<path d="m15 4-8 8 8 8"/>'};return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.home}</svg>`;}

function header(title){return `<header class="app-head"><button class="back" data-action="back" aria-label="Voltar">‹</button><h1>${esc(title)}</h1></header>`;}
function page(title,body){return `<section class="app-page" data-screen="${screen}">${header(title)}${body}</section>`;}
function avatar(n){return `<span class="avatar">${esc((n||'?').slice(0,1).toUpperCase())}</span>`;}
function getContact(n){return store.contacts.find(c=>String(c.nick).toLowerCase()===n.toLowerCase());}
function displayName(n){const c=getContact(n);return c?c.name:n;}
function conversations(){const map=new Map();for(const c of store.contacts)map.set(c.nick.toLowerCase(),{nick:c.nick,name:c.name,text:'Toque para conversar',time:0});for(const m of store.messages){if(!m.peer)continue;map.set(m.peer.toLowerCase(),{nick:m.peer,name:displayName(m.peer),text:m.text,time:m.time});}return [...map.values()].sort((a,b)=>b.time-a.time);}
function contactButton(c,action='chat'){return `<button class="contact" data-action="${action}" data-peer="${esc(c.nick)}">${avatar(c.name)}<span class="grow"><span class="name">${esc(c.name)}</span><small>${esc(c.text||c.nick)}</small></span><span>›</span></button>`;}
function home(){return `<section class="home-screen"><div class="home-date">${esc(new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'}))}</div><div class="home-time">${time()}</div><div class="connection ${connected?'online':''}">${connected?'CONECTADO AO MONARCA RP':'○ SEM CONEXÃO COM A CIDADE'}</div><div class="apps">${apps.map(a=>icon(...a)).join('')}</div><div class="dock">${[['whatsapp','WhatsApp'],['camera','Câmera'],['contacts','Contatos'],['uber','Uber']].map(a=>icon(...a)).join('')}</div></section>`;}
function chatList(){const list=conversations();return page('Conversas',`<div class="wa-actions"><span class="wa-brand">WhatsApp</span><button data-action="newchat" aria-label="Nova conversa">${uiSvg('compose')}</button></div><div class="searchbar">${uiSvg('search')}<input id="chat-search" placeholder="Pergunte ou pesquise" aria-label="Pesquisar conversas"></div><div class="wa-filters"><button class="chosen" data-action="chatfilter" data-filter="all">Tudo</button><button data-action="chatfilter" data-filter="unread">Não lidas</button><button data-action="open" data-screen="contacts">Contatos</button></div><div class="conversation-list">${list.length?list.map(c=>contactButton(c)).join(''):`<div class="empty-state"><div class="empty-illustration">${uiSvg('chat')}</div><h2>Suas conversas começam aqui</h2><p>Converse com os jogadores da cidade.<br>Adicione o nick de alguém para começar.</p><button class="primary green" data-action="newchat">Iniciar conversa</button></div>`}</div><div class="encrypted">${uiSvg('lock')} Conversas do seu personagem</div>`); }
function chat(){let changed=false;for(const m of store.messages)if(m.peer&&m.peer.toLowerCase()===peer.toLowerCase()&&!m.mine&&!m.read){m.read=true;changed=true;}if(changed)save();const list=store.messages.filter(m=>m.peer&&m.peer.toLowerCase()===peer.toLowerCase());return page(displayName(peer),`<p class="sub">${esc(peer)} · Mensagens de RP</p><div class="chat-log">${list.map(m=>`<div class="bubble ${m.mine?'me':''}">${esc(m.text)}<small>${new Date(m.time).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</small></div>`).join('')||'<p class="empty">Comece uma conversa.</p>'}</div><form class="chat-form" data-form="message"><textarea id="message" maxlength="120" placeholder="Mensagem…" required></textarea><button aria-label="Enviar" ${uploading?'disabled':''}>➤</button></form><p class="tiny">O destinatário precisa estar online. Conversas salvas neste aparelho.</p>`);}
function contacts(){return page('Contatos',`<p class="sub">Salvos para seu personagem neste aparelho.</p>${store.contacts.map(c=>contactButton(c,'contact')).join('')||'<p class="empty">Nenhum contato salvo.</p>'}<div class="section-label">NOVO CONTATO</div><form data-form="contact"><label>Nome</label><input id="contact-name" maxlength="30" required placeholder="Como quer salvar"><label>Nick no servidor</label><input id="contact-nick" maxlength="24" required placeholder="Nome_Sobrenome"><button class="primary">Salvar contato</button></form>`);}
function instagram(){return page('Instagram',`<div class="ig-tools"><button data-action="compose" aria-label="Criar publicação">${uiSvg('plus')}</button><button data-action="open" data-screen="whatsapp" aria-label="Mensagens">${uiSvg('chat')}</button></div><div class="stories"><button class="my-story" data-action="compose"><span class="story-circle">${avatar(owner)}<b>+</b></span><small>Sua publicação</small></button><div class="stories-caption"><strong>A vida acontece na cidade.</strong><span>Fotos e momentos dos jogadores.</span></div></div>${feedLoading&&!feed.length?'<p class="busy">Atualizando seu feed…</p>':''}${feedError?`<div class="connection-card">${uiSvg('signal')}<h2>Sem conexão com a cidade</h2><p>As publicações dependem do celular instalado no servidor.</p><button class="secondary" data-action="reloadfeed">Tentar novamente</button></div>`:''}${feed.map(p=>`<article class="ig-post"><div class="row">${avatar(p.author)}<span class="post-author">${esc(p.author)}<small>Monarca Roleplay</small></span><span class="ig-more">•••</span></div>${p.image?`<img class="post-photo" data-image="${esc(p.image)}" alt="Foto publicada no RP">`:`<div class="text-post">${esc(C.decode(p.body))}</div>`}<div class="ig-post-tools"><button class="like ${p.liked?'liked':''}" data-action="like" data-id="${p.id}" aria-label="Curtir">${uiSvg('heart')}</button><span>${p.likes} curtidas</span></div>${p.image?`<div class="post-body"><strong>${esc(p.author)}</strong> ${esc(C.decode(p.body))}</div>`:''}</article>`).join('')}${!feed.length&&!feedLoading&&!feedError?`<div class="empty-state"><div class="empty-illustration">${uiSvg('camera')}</div><h2>Seu primeiro momento</h2><p>Fotografe sua vida no RP e compartilhe com a cidade.</p><button class="primary" data-action="compose">Criar publicação</button></div>`:''}<button class="secondary" data-action="morefeed" ${feedLoading?'disabled':''}>Atualizar feed</button>`); }
function compose(){const photos=localPhotos();return page('Nova publicação',`<form data-form="post"><div class="compose-heading"><span>COMPARTILHE SEU MOMENTO</span><button type="button" data-action="open" data-screen="camera">Abrir câmera</button></div><div class="compose-preview">${photoId?`<img id="post-preview" alt="Foto escolhida"><button type="button" data-action="removepostphoto">Remover foto</button>`:'<p>Selecione uma foto abaixo<br><small>ou publique somente um texto.</small></p>'}</div><input type="hidden" id="post-photo" value="${esc(photoId)}"><div class="compose-gallery">${photos.map(p=>`<button type="button" data-action="pickpostphoto" data-id="${esc(p.id)}" class="${photoId===p.id?'selected':''}"><img data-local-photo="${esc(p.id)}" alt="Selecionar foto"></button>`).join('')}</div>${!photos.length?'<p class="tiny">Sua galeria está vazia. Use a câmera para fotografar o jogo.</p>':''}<label for="caption">Legenda (opcional para fotos)</label><textarea id="caption" maxlength="120" placeholder="Escreva uma legenda…">${esc(postDraft)}</textarea><button class="primary" ${uploading?'disabled':''}>Compartilhar</button></form><div id="upload-status"></div>`);}

function localPhotos(){try{return bridge?JSON.parse(bridge.photos()):[];}catch(e){return [];}}
function photos(){const list=localPhotos();return page('Fotos',`<p class="sub">Galeria deste personagem no aparelho.</p><div class="photo-grid">${list.map(p=>`<button class="photo-tile" data-action="photo" data-id="${esc(p.id)}"><img data-local-photo="${esc(p.id)}" alt="Captura do jogo"></button>`).join('')}</div>${list.length?'':'<p class="empty">Nenhuma foto ainda.<br>Abra a Câmera para registrar o jogo.</p>'}<button class="secondary" data-action="open" data-screen="camera">Abrir câmera</button>`);}
function camera(){return page('Câmera',`<div class="camera-view"><img id="camera-preview" hidden alt="Imagem do jogo"><div id="camera-placeholder"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1">${icons.camera}</svg><br>Registre sua vida na cidade.<br><small>A foto captura a imagem do jogo.</small></div></div><button class="shutter" data-action="capture" aria-label="Tirar foto"></button><button class="secondary" data-action="open" data-screen="photos">Ver galeria</button>`);}
function photo(){return page('Sua foto',`<img class="photo-full" id="full-photo" alt="Foto do jogo"><button class="primary" data-action="compose">Publicar no Instagram RP</button><button class="secondary" data-action="open" data-screen="photos">Voltar para fotos</button>`);}
function calculator(){return page('Calculadora',`<div class="calc-display" id="calc-display">${esc(calc||'0')}</div><div class="calc-grid">${['AC','(',')','÷','7','8','9','×','4','5','6','−','1','2','3','+','⌫','0','.','='].map(k=>`<button type="button" class="${['÷','×','−','+','='].includes(k)?'op':['AC','(',')','⌫'].includes(k)?'fn':''}" data-action="calc" data-key="${k}">${k}</button>`).join('')}</div>`);}
function notes(){return page('Notas',`${store.notes.map((n,i)=>`<article class="card"><div class="note">${esc(n)}</div><button class="danger" data-action="deletenote" data-id="${i}">Apagar</button></article>`).join('')}<form data-form="note"><label>Nova nota</label><textarea id="note" maxlength="1000" required></textarea><button class="primary">Salvar nota</button></form>`);}
function destination(){try{return bridge?JSON.parse(bridge.destination()):null;}catch(e){return null;}}
function uber(){const d=destination(),r=rides;return page('Uber',`<p class="sub">Passageiros e motoristas reais do RP. Tarifa negociada entre os jogadores.</p><div class="tabbar"><button class="${r&&r.driver?'':'active'}" data-action="driver" data-value="0">Passageiro</button><button class="${r&&r.driver?'active':''}" data-action="driver" data-value="1">Motorista</button></div>${!r?'<p class="busy">Buscando corridas…</p>':r.rider>=0?`<div class="card"><h2>Passageiro #${r.rider}</h2><p>Siga o GPS até o passageiro. Depois, siga ao destino.</p><button class="primary black" data-action="pickup">Passageiro embarcou</button><button class="secondary" data-action="finish">Finalizar no destino</button><button class="danger" data-action="cancelride">Cancelar corrida</button></div>`:r.state?`<div class="card"><h2>${r.state===2?'Em viagem':r.assigned>=0?'Motorista a caminho':'Procurando motorista'}</h2><p>${r.assigned>=0?'Motorista #'+r.assigned:'Aguardando um motorista aceitar.'}</p><button class="danger" data-action="cancelride">Cancelar</button></div>`:r.driver?`<p class="sub">Entre como motorista de um veículo para aceitar.</p>${r.requests.map(x=>`<div class="card"><h2>${esc(x.nick)}</h2><button class="primary black" data-action="accept" data-id="${x.id}">Aceitar corrida</button></div>`).join('')||'<p class="empty">Nenhuma solicitação agora.</p>'}`:`<div class="card"><h2>Seu destino</h2><p>${d?esc(d.name||'Local marcado'):'Marque um destino no mapa do jogo antes de pedir.'}</p><button class="primary black" data-action="requestride" ${d?'':'disabled'}>Solicitar corrida</button><button class="secondary" data-action="map">Escolher no mapa</button></div>`}<button class="secondary" data-action="reloadrides">Atualizar corridas</button>`);}
function settings(){return page('Ajustes',`<div class="card"><h2>${esc(owner)}</h2><p>Monarca Phone · RP</p><p class="tiny">Servidor: 190.102.40.7:7785</p></div><button class="secondary" data-action="theme">${store.theme==='dark'?'Usar tema claro':'Usar tema escuro'}</button><p class="sub">Contatos, notas e conversas ficam salvos para este personagem. O Instagram e as corridas são compartilhados no RP.</p>`);}
let tigerController=null;
function render(){
 if(tigerController){tigerController.destroy();tigerController=null;}
 clearInterval(previewTimer);
 document.body.classList.toggle('theme-dark',store.theme==='dark');
 const views={contact:()=>page('Contato',`<div class="card"><h2>${esc(displayName(peer))}</h2><p>${esc(peer)}</p></div><button class="primary green" data-action="chat" data-peer="${esc(peer)}">Enviar mensagem</button><button class="danger" data-action="deletecontact">Apagar contato</button>`),tiger:()=>TigreGame.markup(),home,whatsapp:chatList,chat,contacts,instagram,compose,photos,camera,photo,calculator,notes,uber,settings,clockapp:()=>page('Relógio',`<div class="home-time" style="padding-top:40px">${time()}</div><p class="empty">${esc(new Date().toLocaleDateString('pt-BR',{dateStyle:'full'}))}</p>`)};
 $('app').innerHTML=(views[screen]||home)();
 if(screen==='tiger'){tigerController=TigreGame.mount($('app'),{load:()=>store.tiger,save:state=>{store.tiger=state;save();},back:()=>{screen='home';render();}});tigerController.setActive(true);}
 if(screen==='whatsapp'||screen==='instagram'){
  const nav=document.createElement('nav');nav.className='ios-tabs';
  const items=screen==='whatsapp'?[['whatsapp','chat','Conversas'],['contacts','contacts','Contatos'],['settings','settings','Ajustes']]:[['instagram','home','Início'],['compose','plus','Criar'],['photos','photos','Fotos']];
  nav.innerHTML=items.map(([id,glyph,label])=>`<button data-action="open" data-screen="${id}" class="${screen===id?'selected':''}"><b>${uiSvg(glyph)}</b>${label}</button>`).join('');
  $('app').appendChild(nav);
 }
 const search=$('chat-search');if(search)search.oninput=()=>document.querySelectorAll('.contact').forEach(c=>c.hidden=!c.textContent.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()));
 if(screen==='chat')$('app').scrollTop=$('app').scrollHeight;
 if(screen==='instagram')loadFeedPhotos();
 if(screen==='photos'||screen==='compose')document.querySelectorAll('[data-local-photo]').forEach(img=>{try{const b=bridge.photoForPost(img.dataset.localPhoto);if(b)img.src='data:image/jpeg;base64,'+b;}catch(e){}});
 if(screen==='camera'&&active&&bridge){bridge.preview();previewTimer=setInterval(()=>bridge.preview(),1000);}
 if(screen==='photo'&&photoId)try{$('full-photo').src=bridge.photo(photoId);}catch(e){}
 if(screen==='compose'){const caption=$('caption');if(caption)caption.oninput=()=>postDraft=caption.value;if(photoId){const preview=$('post-preview');if(preview)preview.src=bridge.photo(photoId);}}
}
function open(next){if(next==='maps'){map();return;}screen=next;render();if(next==='instagram')run(()=>loadFeed(true));if(next==='uber')run(loadRides);}
function map(){if(window.Android&&Android.runCommand)Android.runCommand('/mapa');if(window.Android&&Android.closePhone)Android.closePhone();}
function time(){return new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});}
function refreshClock(){$('clock').textContent=time();if(screen==='clockapp')render();}
async function loadFeed(reset){if(feedLoading)return;feedLoading=true;feedError='';if(reset){feed=[];feedPage=0;}if(screen==='instagram')render();try{for(let i=0;i<3&&feedPage<32;i++){const d=await rpc('feed',feedPage++);if(!d.items.length)break;for(const p of d.items){const at=feed.findIndex(x=>x.id===p.id);if(at>=0)feed[at]=p;else feed.push(p);}}}catch(e){feedError=e.message;}finally{feedLoading=false;if(screen==='instagram')render();}}
let fetchingImages=new Set();
function loadFeedPhotos(){document.querySelectorAll('[data-image]').forEach(img=>{const id=img.dataset.image;if(store.images[id]){img.src=store.images[id];return;}if(fetchingImages.has(id))return;fetchingImages.add(id);run(async()=>{try{let data='',offset=0;for(let i=0;i<40;i++){const r=await rpc('imageget',`${id} ${offset}`);if(!/^[A-Za-z0-9+/=]*$/.test(r.data)||r.next<=offset&& !r.done)throw Error('Foto indisponível.');data+=r.data;offset=r.next;if(r.done)break;}if(!data||data.length>16000)throw Error('Foto indisponível.');store.images[id]='data:image/jpeg;base64,'+data;save();document.querySelectorAll('[data-image]').forEach(node=>{if(node.dataset.image===id)node.src=store.images[id];});}finally{fetchingImages.delete(id);}});});}
async function loadRides(){rides=await rpc('rides');lastRideSync=Date.now();if(screen==='uber')render();}
function busyProgress(text,percent){const el=$('upload-status');if(el)el.innerHTML=`<p class="busy">${esc(text)}</p><div class="progress"><i style="width:${Math.max(0,Math.min(100,percent))}%"></i></div>`;}
$('app').addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b||b.disabled)return;run(async()=>{
 const a=b.dataset.action;
 if(a==='deletecontact'){store.contacts=store.contacts.filter(c=>c.nick.toLowerCase()!==peer.toLowerCase());save();screen='contacts';render();toast('Contato removido.');}
 else if(a==='open')open(b.dataset.screen);
 else if(a==='back'){screen=screen==='chat'?'whatsapp':screen==='compose'?'instagram':'home';render();}
 else if(a==='chat'){peer=b.dataset.peer;screen='chat';render();}else if(a==='contact'){peer=b.dataset.peer;screen='contact';render();}
 else if(a==='chatfilter'){document.querySelectorAll('.wa-filters button').forEach(button=>button.classList.toggle('chosen',button===b));const unread=b.dataset.filter==='unread';document.querySelectorAll('.contact').forEach(c=>{const n=c.dataset.peer;c.hidden=unread&&!store.messages.some(m=>m.peer===n&&!m.mine&&!m.read);});}
 else if(a==='newchat'){screen='newchat';$('app').innerHTML=page('Nova conversa','<form data-form="newchat"><label>Nick do jogador online</label><input id="new-peer" maxlength="24" placeholder="Nome_Sobrenome" required><button class="primary green">Conversar</button></form>');}
 else if(a==='calc'){const k=b.dataset.key;if(k==='AC')calc='';else if(k==='⌫')calc=calc.slice(0,-1);else if(k==='=')calc=C.calculate(calc.replace(/−/g,'-'));else if(calc.length<70)calc+=k;$('calc-display').textContent=calc||'0';}
 else if(a==='compose')open('compose');
 else if(a==='pickpostphoto'){postDraft=$('caption').value;photoId=b.dataset.id;render();}
 else if(a==='removepostphoto'){postDraft=$('caption').value;photoId='';render();}
 else if(a==='reloadfeed')await loadFeed(true);
 else if(a==='morefeed')await loadFeed(false);
 else if(a==='like'){await rpc('like',Number(b.dataset.id));await loadFeed(true);}
 else if(a==='capture'){if(!bridge)throw Error('Câmera disponível dentro do jogo.');b.disabled=true;bridge.takePhoto();toast('Capturando a imagem do jogo…');}
 else if(a==='photo'){photoId=b.dataset.id;open('photo');}
 else if(a==='deletenote'){store.notes.splice(Number(b.dataset.id),1);save();render();}
 else if(a==='theme'){store.theme=store.theme==='dark'?'light':'dark';save();render();}
 else if(a==='map')map();
 else if(a==='reloadrides')await loadRides();
 else if(a==='driver'){await rpc('driver',b.dataset.value);await loadRides();}
 else if(a==='accept'){await rpc('accept',b.dataset.id);await loadRides();toast('Siga o GPS até o passageiro.');}
 else if(a==='pickup'||a==='finish'){await rpc(a);await loadRides();toast(a==='pickup'?'Siga o GPS até o destino.':'Corrida concluída.');}
 else if(a==='cancelride'){await rpc('cancel');await loadRides();}
 else if(a==='requestride'){const d=destination();if(!d)throw Error('Marque um destino no mapa.');await rpc('request',`${Number(d.x).toFixed(2)} ${Number(d.y).toFixed(2)} ${Number(d.z||0).toFixed(2)}`);await loadRides();}
 });});
$('app').addEventListener('submit',e=>{const form=e.target;if(!form.dataset.form)return;e.preventDefault();run(async()=>{
 const kind=form.dataset.form;
 if(kind==='newchat'){const n=$('new-peer').value.trim();if(!/^[A-Za-z0-9_\[\]().$=+@-]{1,24}$/.test(n))throw Error('Confira o nick do jogador.');peer=n;screen='chat';render();}
 if(kind==='contact'){const name=$('contact-name').value.trim(),nick=$('contact-nick').value.trim();if(!name||!/^[A-Za-z0-9_\[\]().$=+@-]{1,24}$/.test(nick))throw Error('Confira o nome e o nick.');if(store.contacts.length>=100)throw Error('Você já tem 100 contatos.');const old=getContact(nick);if(old){old.name=name;old.nick=nick;}else store.contacts.push({name,nick});save();toast('Contato salvo.');render();}
 if(kind==='note'){const text=$('note').value.trim();if(!text)return;store.notes.push(text);save();render();}
 if(kind==='message'){if(uploading)return;const text=$('message').value.trim();C.parts(text);uploading=true;try{await sendParts(peer,text);appendMessage(peer,text,true);render();}finally{uploading=false;if(screen==='chat'){const button=document.querySelector('.chat-form button');if(button)button.disabled=false;}}}
 if(kind==='post'){
  if(uploading)return;const caption=$('caption').value.trim(),id=$('post-photo').value;
  if(!caption&&!id)throw Error('Escolha uma foto ou escreva sua publicação.');if(caption)C.parts(caption);
  let encoded='',uploadedId='';if(id){encoded=bridge.photoForPost(id);if(!encoded||!encoded.startsWith('/9j/'))throw Error('Não foi possível preparar essa foto. Tire outra e tente novamente.');}
  uploading=true;form.querySelector('button.primary').disabled=true;
  try{busyProgress('Preparando publicação…',0);await rpc('discardimage');
   if(id){const chunks=encoded.match(/.{1,80}/g);for(let i=0;i<chunks.length;i++){
    busyProgress(`Enviando foto: ${Math.round(i/chunks.length*100)}%`,i/chunks.length*95);
    let ack;for(let attempt=0;attempt<2;attempt++){try{ack=await rpc('imagepart',`${i} ${chunks.length} ${chunks[i]}`);break;}catch(e){if(attempt||!String(e.message).includes('não respondeu'))throw e;}}
    if(ack.next!==undefined&&ack.next!==i+1)throw Error('O servidor não confirmou a foto. Tente novamente.');
    if(i===chunks.length-1){if(ack.length!==undefined&&ack.length!==encoded.length)throw Error('A foto chegou incompleta ao servidor.');uploadedId=ack.image||'';}
   }}
   busyProgress('Publicando na cidade…',98);
   if(caption)await sendParts('@feed',caption);else await rpc('part','@feed 0 1 20');
   if(uploadedId){store.images[uploadedId]='data:image/jpeg;base64,'+encoded;save();}
   photoId='';postDraft='';feed=[];screen='instagram';render();await loadFeed(true);toast('Publicação enviada para a cidade.');
  }catch(error){const status=$('upload-status');if(status)status.innerHTML=`<div class="publish-error" role="alert"><strong>Não foi possível publicar</strong><p>${esc(error.message||'Tente novamente.')}</p><small>Sua foto e legenda continuam selecionadas. Você pode tentar de novo.</small></div>`;throw error;
  }finally{uploading=false;const button=form.querySelector('button.primary');if(button)button.disabled=false;}
 }

 });});
$('home').onclick=()=>{screen='home';render();};$('exit').onclick=()=>{if(window.Android&&Android.closePhone)Android.closePhone();};
window.VerticePhonePreview=data=>{if(screen!=='camera'||!active)return;const img=$('camera-preview');if(img){img.src=data;img.hidden=false;$('camera-placeholder').hidden=true;}};
window.VerticePhonePhoto=(id,error)=>{if(error){toast(error);if(screen==='camera')render();return;}photoId=id;open('photo');toast('Foto salva na sua galeria.');};
window.XyronOverlayVisibilityChanged=function(value){active=!!value;if(tigerController)tigerController.setActive(active);clearTimeout(pollTimer);clearInterval(clockTimer);clearInterval(previewTimer);if(active){refreshClock();clockTimer=setInterval(refreshClock,1000);if(screen==='camera')render();poll();}};
window.XyronHydrate=()=>{refreshClock();};
render();refreshClock();window.XyronOverlayVisibilityChanged(document.documentElement.dataset.xyronVisible==='1');
})();
