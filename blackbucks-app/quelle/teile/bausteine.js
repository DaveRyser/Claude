// Seiten aus Bausteinen: Info vom Verein und vom Verband, Neu im Team, Refkurse. Admins und Vorstand ändern sie hier selbst.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,leitung,root,sheet,linked} from './hilfe.js';
import {draw} from '../app.js';
import {anfang} from './sprache.js';
import {paint,shrink} from './fotos.js';

// So stehen die Seiten da, bis ein Admin sie ändert. Interna des Vereins gehören nie hierher, sondern in die Datenbank: Diese Datei ist öffentlich.
const z=(...a)=>a.join('\n');
const START={
 info:{blocks:[]},
 verband:{blocks:[
  {id:'v1',t:'text',a:'Wer ist der SAFV?',b:'Der Schweizerische American Football Verband (SAFV) ist der Dachverband für American Football und Flagfootball in der Schweiz. Er organisiert die Schweizer Meisterschaft.'},
  {id:'v2',t:'text',a:'Lizenz',b:'Für Spiele der Schweizer Meisterschaft brauchst du eine gültige Lizenz vom Verband. Vor jedem Spiel wird sie kontrolliert.'},
  {id:'v3',t:'text',a:'Regeln',b:'Gespielt wird nach den Regeln der IFAF, dem internationalen Verband. Was in der Schweiz anders ist, steht im Spielreglement vom SAFV.'},
  {id:'v4',t:'link',a:'Refkurse',b:'Pflicht für alle bei uns',url:'app:ref'}]},
 neu:{blocks:[
  {id:'n1',t:'schritte',a:'Deine ersten Schritte',b:z('Profil ausfüllen, mit Foto und Trikotnummer','Fürs erste Training anmelden','Trikot und Flags abholen','Deinem Coach auf WhatsApp Hey sagen','Dich für den Refkurs F4 anmelden')},
  {id:'n2',t:'link',a:'Refkurs',b:'So meldest du dich an',url:'app:ref'},
  {id:'n3',t:'link',a:'Alles vom Verein',b:'Jahresprogramm und das Wichtigste von der HV',url:'app:info'},
  {id:'n4',t:'begriffe',a:'Kurz erklärt',b:z('QB: Quarterback. Wirft den Ball und liest die Defense.','WR: Wide Receiver. Läuft Routen und fängt Pässe.','DB: Defensive Back. Deckt die Receiver.','Blitz: Jemand aus der Defense rennt direkt auf den QB.','Pull: Flagge ziehen. Damit ist der Spielzug vorbei.')}]},
 ref:{blocks:[{id:'r1',t:'text',a:'',b:'Als Ref leitest du Spiele der Schweizer Meisterschaft. Im Kurs lernst du Regeln, Zeichen und Laufwege. Vorwissen brauchst du keines.'}],rule:'Jedes Team braucht 5 lizenzierte Refs. Welche Stufen es sein müssen, hängt von der Liga ab.',need:5,have:{}},
};
// Wie man Hudl braucht (teile/lernen.js): ein Anfang, den Admins und Vorstand ergänzen. Einladung, Konto und App stehen so in der Hilfe von Hudl.
const HUDL2={t:'text',a:'Ein Video anschauen',b:z('- Öffne in dieser App die Filmstudy und tippe auf «Auf Hudl ansehen».','- Halte vor dem Snap an und schau die Szene mehrmals.','- Die Notizen vom Coach stehen in dieser App, mit der Zeit im Video.')};
START['hudl-handy']={blocks:[{id:'hh1',t:'text',a:'Einrichten',b:z('- Lade die App «Hudl» im App Store oder bei Google Play.','- Öffne die Einladung in deinen E-Mails, oder gib den Code vom Coach ein.','- Melde dich an und wähle dein Team.')},{id:'hh2',...HUDL2}]};
START['hudl-laptop']={blocks:[{id:'hl1',t:'text',a:'Einrichten',b:z('- Öffne https://www.hudl.com im Browser und melde dich an.','- Noch kein Konto? Öffne zuerst die Einladung in deinen E-Mails, oder gib den Code vom Coach ein.')},{id:'hl2',...HUDL2}]};
export const TITLE={'hudl-handy':'Hudl: Smartphone','hudl-laptop':'Hudl: Laptop',info:'Info: Verein',verband:'Info: Verband',neu:'Neu im Team',ref:'Refkurse'};
export const page=k=>{const d=S.kurse?.pages?.[k]||{};return {...START[k],...d,blocks:Array.isArray(d.blocks)?d.blocks:d.text?[{id:'r1',t:'text',a:'',b:d.text}]:START[k].blocks};};
export const canEdit=()=>leitung(S.data)&&'new_days'in S.data.me;

// ---- Anzeigen ------------------------------------------------------------------------------------
const lines=t=>String(t||'').split('\n').map(x=>x.trim()).filter(Boolean),pair=x=>{const i=x.indexOf(': ');return i<0?['',x]:[x.slice(0,i),x.slice(i+2)];};
// Zeilen mit - am Anfang werden zu Punkten
export const prose=t=>{const out=[];for(const x of lines(t)){const m=x.match(/^[-•–*]\s+(.*)/),l=out[out.length-1];if(!m)out.push(x);else if(Array.isArray(l))l.push(m[1]);else out.push([m[1]]);}
 return out.map(x=>Array.isArray(x)?`<ul>${x.map(y=>`<li>${linked(y)}</li>`).join('')}</ul>`:`<p>${linked(x)}</p>`).join('');};
const key=s=>{let h=5381;for(const c of s)h=(h*33^c.codePointAt(0))>>>0;return 's'+h.toString(36);};
const url=u=>/^https?:\/\//i.test(u||'')?u:'';
function block(b){
  const A=esc(anfang(b.a)),title=k=>b.a?fill(T(k),{A}):'';
  if(b.t==='termine')return fill(T('b-termine'),{H:title('b-title'),B:lines(b.b).map(x=>{const [d,w]=pair(anfang(x));return d?fill(T('b-zeile'),{A:esc(d),B:linked(w)}):fill(T('b-zwischen'),{A:esc(w)});}).join('')});
  if(b.t==='schritte')return fill(T('b-group'),{H:title('b-h2'),B:`<div>${lines(b.b).map(x=>{const K=key(x);return fill(T('b-schritt-'+(S.data.me.done?.includes(K)?1:0)),{A:esc(anfang(x)),KEY:K});}).join('')}</div>`});
  if(b.t==='begriffe')return fill(T('b-group'),{H:title('b-h2'),B:`<dl class="begriffe">${lines(b.b).map(x=>{const [w,e]=pair(anfang(x));return fill(T('b-term'),{A:esc(w||'?'),B:linked(e)});}).join('')}</dl>`});
  if(b.t==='bild')return b.photo?fill(T('b-bild'),{PIC:esc(b.photo),W:+b.w||16,HH:+b.h||9,H:b.a?fill(T('b-cap'),{A}):''}):'';
  if(b.t==='link')return /^app:\w+$/.test(b.url||'')?fill(T('b-app'),{A,B:esc(anfang(b.b)),URL:esc(b.url.slice(4))}):url(b.url)?fill(T('b-link'),{A,B:esc(anfang(b.b)),URL:esc(url(b.url))}):'';
  return fill(T(b.gold?'b-gold':'b-text'),{H:title('b-title'),B:prose(lines(b.b).map(anfang).join('\n'))});
}
// Karten stehen nah beieinander, Listen mit Titel bekommen mehr Luft
export const blocks=k=>{const out=[];for(const b of page(k).blocks){const h=block(b),frei=b.t==='schritte'||b.t==='begriffe';if(!h)continue;if(!frei&&out[out.length-1]?.eng)out[out.length-1].h+=h;else out.push({eng:!frei,h});}
 return out.map(x=>x.eng?`<div class="karten">${x.h}</div>`:x.h).join('');};
export function bindBlocks(go){
  $$('#app [data-app]').forEach(b=>b.onclick=()=>go(b.dataset.app));
  $$('#app [data-gross]').forEach(b=>b.onclick=()=>zoom(b.querySelector('.foto')?.src));
  $$('#app [data-schritt]').forEach(b=>b.onclick=async()=>{const K=b.dataset.schritt,d=S.data.me.done||[],on=!d.includes(K);S.data.me.done=on?[...d,K]:d.filter(x=>x!==K);draw();
    try{const r=await rpc('tick_step',{p_key:K,p_on:on});if(r!=='ok')throw{message:r};}catch(e){S.data.me.done=d;if(S.view==='app')draw();toast(why(e));}});
  if($('#stift'))$('#stift').onclick=()=>editPage($('#stift').dataset.k);
}
// Bild auf dem ganzen Bildschirm. Ein Tipp vergrössert dort, wo man hintippt, der nächste verkleinert wieder.
function zoom(src){
  if(!src)return;const o=document.createElement('div'),from=document.activeElement;o.id='gross';o.innerHTML=T('b-gross');const bild=o.querySelector('img');bild.src=src;document.body.append(o);root.inert=$('#nav').inert=true;
  bild.parentNode.onclick=e=>{const r=bild.getBoundingClientRect(),x=e.clientX?(e.clientX-r.left)/r.width:.5,y=e.clientY?(e.clientY-r.top)/r.height:.5;if(o.classList.toggle('nah'))o.scrollTo(x*bild.offsetWidth-innerWidth/2,y*bild.offsetHeight-innerHeight/2);};
  const weg=()=>{o.remove();root.inert=$('#nav').inert=false;from?.focus?.({preventScroll:true});};o.querySelector('button').onclick=weg;o.onkeydown=e=>{if(e.key==='Escape')weg();};o.querySelector('button').focus();
}

// ---- Bearbeiten ------------------------------------------------------------------------------------
const KIND={text:'Text',termine:'Termine',schritte:'Liste zum Abhaken',begriffe:'Begriffe',bild:'Bild',link:'Link'};
// Vor dem Speichern holt die App den neuesten Stand. So überschreiben sich zwei Admins nicht gegenseitig.
async function change(k,run){
  S.kurse=await rpc('courses');const p=page(k),r=await rpc('save_page',{p_key:k,p_data:{...p,text:undefined,blocks:run(p.blocks.map(b=>({...b})))}});
  if(r==='ok')S.kurse=await rpc('courses');return r;
}
let from=null; // der Reiter, von dem man kam
export function editPage(k,to){
  if(S.view==='app'){
    from=to||S.page;
    // Hat inzwischen jemand anders etwas geändert, erscheint es gleich in der Liste
    rpc('courses').then(d=>{if(!d||JSON.stringify(d)===JSON.stringify(S.kurse))return;S.kurse=d;if(S.view==='form'&&$('#fertig')?.dataset.k===k)editPage(k);}).catch(()=>{});
  }
  S.view='form';hush();
  const l=page(k).blocks;
  root.innerHTML=fill(T('be-page'),{TITLE:TITLE[k],ITEMS:l.map((b,i)=>fill(T('be-block'),{ID:esc(b.id),A:esc(b.a||KIND[b.t]||'Text'),AN:i===0,ENDE:i===l.length-1,B:b.t==='bild'?'<p>Bild</p>':b.t==='link'?`<p>${esc(b.b||b.url)}</p>`:prose(b.b)})).join('')});scrollTo(0,0);
  $('#fertig').dataset.k=k;$('#fertig').onclick=()=>{if(from)S.page=from;draw(true);};
  $$('[data-pen]').forEach(n=>n.onclick=()=>edit(k,l.find(b=>b.id===n.dataset.pen)));
  $$('[data-zug]').forEach(n=>n.onclick=async()=>{
    if(n.getAttribute('aria-disabled')==='true')return;const id=n.dataset.zug,d=+n.dataset.d;$$('[data-zug]').forEach(x=>x.disabled=true);
    try{const r=await change(k,a=>{const i=a.findIndex(b=>b.id===id),j=i+d;if(i>=0&&a[j])[a[i],a[j]]=[a[j],a[i]];return a;});if(r!=='ok')toast(TXT[r]||r);}catch(e){toast(why(e));}
    const y=scrollY;editPage(k);scrollTo(0,y);byId((d<0?'hoch-':'runter-')+id)?.focus();
  });
  $('#dazu').onclick=()=>sheet('Was kommt dazu?',T('be-typen'),b=>edit(k,{t:b.dataset.typ}));
}
function edit(k,b){
  const neu=!b.id,t=KIND[b.t]?b.t:'text';S.view='form';hush();
  root.innerHTML=fill(T('b-form-'+t),{TITLE:neu?`${KIND[t]} hinzufügen`:`${KIND[t]} ändern`,DELETE:neu?'':T('del-baustein')});scrollTo(0,0);
  const f=$('form').elements;let pic=null;for(const x of ['a','b','url'])if(f[x])f[x].value=b[x]||'';if(f.gold)f.gold.checked=!!b.gold;
  $('#close').onclick=()=>editPage(k);
  if(t==='bild'){
    const box=$('#vorschau'),show=()=>{box.innerHTML=pic?`<img alt="" src="${pic.src}" style="display:block;width:100%">`:b.photo?`<span data-foto="${esc(b.photo)}" style="display:block;width:100%;aspect-ratio:${+b.w||16}/${+b.h||9}"></span>`:'Noch kein Bild';paint();};show();
    $('#own').onclick=()=>$('#file').click();
    $('#file').onchange=async()=>{const x=$('#file').files[0];if(!x)return;say('');try{pic=await shrink(x,1400,380000);show();}catch(e){say(TXT.foto);}$('#file').value='';};
  }
  const save=async run=>{const r=await change(k,run);if(r!=='ok')return say(TXT[r]||r);editPage(k);toast('Gespeichert.');};
  submit(async()=>{
    const o={id:b.id||Math.random().toString(36).slice(2,10),t,a:f.a.value.trim()};
    if(f.b)o.b=f.b.value.trim();if(f.gold?.checked)o.gold=true;
    if(t==='bild'){
      if(!pic&&!b.photo)return say('Wähle zuerst ein Bild.');
      if(pic){const r=await rpc('add_page_photo',{p_key:k,p_data:pic.data});if(r.r!=='ok')return say(TXT[r.r]||r.r);Object.assign(o,{photo:r.id,w:pic.w,h:pic.h});}else Object.assign(o,{photo:b.photo,w:b.w,h:b.h});
    }else if(t==='link'){
      if(!o.a)return say('Gib einen Titel ein.');const u=f.url.value.trim();o.url=/^(https?:\/\/|app:)/i.test(u)?u:u&&'https://'+u;if(!/^(https?:\/\/[^\s<>"]+\.[^\s<>"]+|app:\w+)$/i.test(o.url))return say(TXT.link);
    }else if(!o.b)return say('Das Textfeld ist noch leer.');
    await save(a=>{const i=a.findIndex(x=>x.id===o.id);i<0?a.push(o):a[i]=o;return a;});
  });
  if(!neu){
    const box=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
    $('#del-t').onclick=()=>box(true);$('#del-no').onclick=()=>box(false);
    $('#del-1').onclick=async e=>{const n=e.currentTarget;n.disabled=true;try{await save(a=>a.filter(x=>x.id!==b.id));}catch(x){say(why(x));}n.disabled=false;};
  }
}
