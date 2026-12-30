// Der Grundkurs: im Reiter «Neu» unter dem zweiten Button, und für alle unter «Info». Vierzehn Lektionen, die letzten zwei sind die Spielzüge und die Begriffe.
// Texte und Spielzüge stehen in teile/kursdaten.js, das Spielfeld zeichnet teile/brett.js. Videos und Bilder bei «Technik» und «Material» laden die Coaches hoch (teile/kursmedien.js).
// Welche Lektionen jemand erledigt hat, merkt sich die Datenbank bei der Person, in der gleichen Liste wie die ersten Schritte (tick_step).
// So gilt es auf jedem Handy. Wer alle abgehakt hat, ist Pro. Das steht dann auf der Startseite unter dem Namen (teile/seiten.js).
import {$$,T,byId,esc,fill,rpc,S,TXT,why,toast,main,back,halte} from './hilfe.js';
import {draw} from '../app.js';
import {LEKTIONEN,SEITEN,ROUTEN,SPIELZUG,OFFENSE,DEFENSE,ZONEN,FILM,SPIELZUEGE,BEGRIFFE} from './kursdaten.js';
import {feld,aufstellung,routen,spielzug,mini,ruhig,fest} from './brett.js';
import {ladeMedien,nachsehen,hinweis,karteMit,bindMedien} from './kursmedien.js';
import {SP,neu} from './sprache.js';
// die Begriffe der Reihe nach, auf Englisch nach dem englischen Wort
let REIHE;const ordne=()=>{REIHE??=[...BEGRIFFE];BEGRIFFE.splice(0,BEGRIFFE.length,...REIHE);if(SP!=='de')BEGRIFFE.sort((a,b)=>a[0].localeCompare(b[0],'en'));};ordne();neu(ordne);

const nr=k=>LEKTIONEN.findIndex(l=>l[0]===k),N=LEKTIONEN.length,MARKE=k=>'kurs'+k,ZUEGE=SPIELZUEGE.flatMap(g=>g[2]);
// Vor Schritt 7 merkt sich die Datenbank nichts. Dann gibt es den Kurs ohne Fortschritt.
const merkt=()=>Array.isArray(S.data?.me?.done),fertig=k=>merkt()&&S.data.me.done.includes(MARKE(k));
export const pro=()=>LEKTIONEN.every(l=>fertig(l[0]));
const DREI=['routen','offense','defense'];

// Was gerade offen ist: st der Stand auf dem Spielfeld, falte der offene Balken, suche bei den Begriffen, zug der offene Spielzug, von und vonZug: wo man in der Übersicht und in der Liste der Spielzüge war
const frisch=k=>({n:k==='routen'?1:0,ro:null,t:k==='routen'?1:null,lauf:false,lang:false});
const z=()=>S.kz||(S.kz={st:frisch(),falte:null,suche:'',zug:null,von:[0,null],vonZug:[0,null]});

// ---- Übersicht: Fortschritt, die Kacheln und alle Lektionen. In «Neu» und in «Info» gleich ----
const MIT={spiel:'dem Spiel',film:'Film',spielzuege:'den Spielzügen',begriffe:'den Begriffen'}; // «Weiter mit …»
export function kursStart(){
  const n=LEKTIONEN.filter(l=>fertig(l[0])).length,w=LEKTIONEN.find(l=>!fertig(l[0]));
  const zeile=([k,A,B])=>fill(T('ku-zeile'),{KEY:k,A,B,PANEL:T(fertig(k)?'ku-i-ok':'ku-i-'+k),OK:fertig(k)?'<span class="ku-nur">Erledigt: </span>':''});
  return (merkt()?fill(T('ku-stand'),{N:n,VON:N,PCT:n?Math.max(8,Math.round(n/N*100)):0,DAZU:w?fill(T('ku-los-0'),{KEY:w[0],WEITER:!n?'Kurs beginnen':`Weiter mit ${weiterMit(w)}`}):T('ku-pro')}):'')+T('ku-direkt')+fill(T('ku-liste'),{ROWS:LEKTIONEN.map(zeile).join('')});
}

// ---- Eine Lektion ----
const karte=(titel,b,art='b-text')=>fill(T(art),{H:fill(T('b-title'),{A:titel}),B:b});
const TEILE={
  lead:t=>`<p class="ku-lead">${t}</p>`,titel:t=>`<h2 class="ku-titel">${t}</h2>`,fein:t=>`<p class="fein">${t}</p>`,
  // Mit Schlüssel gehört ein Video oder gehören Bilder dazu
  karte:(a,b,p)=>p?karteMit(fill(T('b-title'),{A:a}),b,p):karte(a,b),zu:(KEY,A,B)=>fill(T('ku-zeile'),{KEY,A,B,PANEL:T('ku-i-'+KEY),OK:''}),gold:(a,b)=>karte(a,b,'b-gold'),link:(A,B,URL)=>fill(T('b-app'),{A,B,URL}),
  feld:(a,b)=>`<div class="ku-kopf"><h2>${a}</h2><p>${b}</p></div>${feld()}`,aufstellung,
  punkte:(a,l)=>`<section class="ku-rolle"><h2>${a}</h2><dl class="ku-p">${l.map(([n,t])=>`<div><dt>${n}</dt><dd>${t}</dd></div>`).join('')}</dl></section>`,
  begriffe:(a,l)=>fill(T('b-group'),{H:fill(T('b-h2'),{A:a}),B:`<dl class="begriffe">${l.map(([A,B])=>fill(T('b-term'),{A,B})).join('')}</dl>`}),
  strafen:(a,l)=>karte(a,`<ul class="ku-s">${l.map(([t,y,b])=>`<li><b>${t}</b><em>${y}</em><span>${b}</span></li>`).join('')}</ul>`),
  falten:(l,h='Gut zu wissen')=>`<section class="ku-rolle"><h2>${h}</h2>${l.map(([TITLE,b],i)=>fill(T('ku-falte'),{KEY:'ku'+i,TITLE,BODY:b})).join('')}</section>`,
  ...Object.fromEntries(['spielzug','routen','offense','defense','zonen','film'].map(k=>[k,()=>'<div id="ku-teil"></div>']))};
const ende=(k,i)=>{const w=LEKTIONEN[i+1],an=fertig(k)||!merkt()?1:0;return `<div class="ku-ende">${merkt()?T('ku-ok-'+(fertig(k)?1:0)):''}${w?fill(T('ku-weiter-'+an),{KEY:w[0],A:`Nächste Lektion: ${w[1]}`}):T('ku-alle-'+an)}</div>`;};
// Seiten aus den gleichen Teilen wie eine Lektion, für «Filmstudy» und «Hudl» im Reiter «Lernen» (teile/lernen.js)
export const teile=l=>l.map(([art,...x])=>TEILE[art](...fest(x))).join('');
export const stand=()=>({n:LEKTIONEN.filter(l=>fertig(l[0])).length,von:N,weiter:LEKTIONEN.find(l=>!fertig(l[0])),merkt:merkt()}),weiterMit=w=>MIT[w[0]]||w[1];
export function lektion(){
  const k=S.ku,i=nr(k),wo=`Grundkurs, Lektion ${i+1} von ${N}`,drei=DREI.includes(k)?fill(T('ku-wechsel'),Object.fromEntries(DREI.map(x=>[x.toUpperCase(),x===k]))):'';
  if(k==='spielzuege')return z().zug==null?back('Spielzüge',wo)+main(liste()+ende(k,i),24):zugSeite(z().zug);
  const body=k==='begriffe'?T('ku-suche')+'<dl class="ku-gl" id="ku-gl"></dl>':drei+SEITEN[k].map(([art,...x],j)=>TEILE[art](...fest(x))+(j?'':hinweis(k))).join('');
  return back(LEKTIONEN[i][1],wo)+main(body+ende(k,i),20);
}

// ---- Spielzüge: eine Liste mit kleinen Bildern, sortiert nach dem, was die Defense macht. Angetippt läuft der Spielzug gleich los ----
const liste=()=>`<p class="ku-lead">Such dir einen aus. Das kleine Bild zeigt alle Wege, in Gold den Weg zum Ball.</p>`+SPIELZUEGE.map(([a,b,l])=>`<section class="ku-rolle"><h2>${a}</h2><p class="fein">${fest(b)}</p>${l.map(p=>fill(T('ku-zug'),{I:ZUEGE.indexOf(p),A:p.n,B:fest(p.k),BILD:mini(p)})).join('')}</section>`).join('');
function zugSeite(i){
  const p=ZUEGE[i],w=ZUEGE[i+1];
  return back(p.n,`Spielzug ${p.u}`)+main(`<p class="ku-lead">${fest(p.d)}</p><div id="ku-teil"></div><div class="ku-ende">${w?fill(T('ku-zug-next'),{I:i+1,A:w.n}):T('ku-zug-alle')}</div>`,20);
}
function zeigeZug(i,id){
  if(z().zug==null)z().vonZug=[scrollY,id];z().zug=i;z().st={...frisch(),n:0,t:ruhig()?null:0,lauf:!ruhig()};
  draw(true);byId('back').focus({preventScroll:true});
}

// ---- Öffnen und zurück. Zurück in der Übersicht steht man wieder dort, wo man war ----
function oeffne(k,id){
  if(!S.ku)z().von=[scrollY,id];S.ku=k;Object.assign(z(),{st:frisch(k),falte:null,suche:'',zug:null});nachsehen(k);
  draw(true);if(!/^ks-/.test(id))byId('back').focus({preventScroll:true}); // beim Wechsel zwischen Routen, Offense und Defense bleibt man auf dem Button
}
export const neuerStand=()=>{Object.assign(z(),{st:frisch(),falte:null});};
function zurueck(){
  const zug=S.ku==='spielzuege'&&z().zug!=null,[y,id]=zug?z().vonZug:z().von;if(zug)z().zug=null;else S.ku=null;
  draw(true);scrollTo(0,y);byId(id)?.focus({preventScroll:true});
}
// Erledigt oder doch nicht: zuerst in der App, dann in der Datenbank. Geht das nicht, gilt wieder, was vorher war.
async function haken(k){
  const m=MARKE(k),an=!fertig(k),setz=da=>{if(!S.data?.me)return;const l=(S.data.me.done||[]).filter(x=>x!==m);S.data.me.done=da?[...l,m]:l;if(S.view==='app')draw();};
  setz(an);try{const r=await rpc('tick_step',{p_key:m,p_on:an});if(r!=='ok')throw{message:TXT[r]||r};if(fertig(k)!==an)setz(an);if(an&&pro())toast('Alles erledigt! Auf der Startseite steht jetzt «Pro» unter deinem Namen.');}catch(e){setz(!an);toast(why(e));}
}

// ---- Begriffe mit Suche ----
function zeigeBegriffe(){
  const w=z().suche.trim(),s=w.toLowerCase(),l=BEGRIFFE.filter(b=>b.join(' ').toLowerCase().includes(s));
  byId('ku-gl').innerHTML=l.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')||`<div><dd>«${esc(w)}» gibt es hier nicht. Frag im Training nach.</dd></div>`;
}

export function bindKurs(){
  $$('#app [data-ku]').forEach(b=>b.onclick=()=>oeffne(b.dataset.ku,b.id));
  const k=S.ku;if(!k)return ladeMedien();
  byId('back').onclick=zurueck;if(byId('ku-ok'))byId('ku-ok').onclick=()=>haken(k);
  $$('#app [data-zug]').forEach(b=>b.onclick=()=>zeigeZug(+b.dataset.zug,b.id));if(byId('ku-zug-alle'))byId('ku-zug-alle').onclick=zurueck;if(byId('ku-alle'))byId('ku-alle').onclick=()=>{z().von=[0,'seg-kurs'];zurueck();}; // nach der letzten Lektion zuoberst in die Übersicht
  const el=byId('ku-teil'),{st}=z();
  if(k==='routen')routen(el,ROUTEN,st);else if(k==='offense')spielzug(el,OFFENSE,st,'Spielzug');else if(k==='defense')spielzug(el,DEFENSE,st,'Coverage');else if(k==='zonen')spielzug(el,ZONEN,st,'Zone');else if(k==='film')spielzug(el,FILM,st,'Durchgang');else if(k==='spiel')spielzug(el,SPIELZUG,st,'Spielzug');else if(k==='spielzuege'&&el)spielzug(el,[ZUEGE[z().zug]],st,'Spielzug',true);
  bindMedien();bindFalten();
  if(k==='begriffe'){const f=byId('ku-find');f.value=z().suche;f.oninput=()=>{z().suche=f.value;zeigeBegriffe();};zeigeBegriffe();}
}
// Der Spielzug zum Üben auf der ausführlichen Seite «How to watch film»
export const bindFilm=()=>{const el=byId('ku-teil');if(el)spielzug(el,FILM,z().st,'Durchgang');bindFalten();};
// Balken zum Aufklappen, wie im Profil: immer nur einer ist offen, und der angetippte bleibt unter dem Finger
export function bindFalten(){
  const balken=$$('#app [data-klapp]'),klapp=()=>balken.forEach(b=>{const on=b.dataset.klapp===z().falte;b.setAttribute('aria-expanded',on);byId('kb-'+b.dataset.klapp).hidden=!on;});
  klapp();balken.forEach(b=>b.onclick=()=>halte(b,()=>{const k=b.dataset.klapp;z().falte=z().falte===k?null:k;klapp();}));
}
