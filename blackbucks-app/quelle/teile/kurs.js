// Der Grundkurs: im Reiter «Neu» unter dem zweiten Button, und für alle unter «Info». Elf Lektionen, dazu ein Quiz, die Spielzüge und die Begriffe.
// Texte und Spielzüge stehen in teile/kursdaten.js, das Spielfeld zeichnet teile/brett.js.
// Welche Lektionen jemand erledigt hat, merkt sich die Datenbank bei der Person, in der gleichen Liste wie die ersten Schritte (tick_step).
// So gilt es auf jedem Handy, und es braucht keinen neuen Schritt. Das Quiz bleibt nur auf dem Handy, bis man die App schliesst.
import {$$,T,byId,esc,fill,rpc,S,TXT,why,toast,main,back,halte} from './hilfe.js';
import {draw} from '../app.js';
import {LEKTIONEN,SEITEN,ROUTEN,SPIELZUG,OFFENSE,DEFENSE,ZONEN,SPIELZUEGE,QUIZ,BEGRIFFE} from './kursdaten.js';
import {feld,aufstellung,routen,spielzug,mini,ruhig,fest} from './brett.js';

const nr=k=>LEKTIONEN.findIndex(l=>l[0]===k),N=nr('quiz'),lektionen=LEKTIONEN.slice(0,N),MARKE=k=>'kurs'+k,ZUEGE=SPIELZUEGE.flatMap(g=>g[2]);
// Vor Schritt 7 merkt sich die Datenbank nichts. Dann gibt es den Kurs ohne Fortschritt.
const merkt=()=>Array.isArray(S.data?.me?.done),fertig=k=>merkt()&&S.data.me.done.includes(MARKE(k));
const DREI=['routen','offense','defense'];

// Was gerade offen ist: st der Stand auf dem Spielfeld, falte der offene Balken, suche bei den Begriffen, quiz [Frage, Antworten], zug der offene Spielzug, von und vonZug: wo man in der Übersicht und in der Liste der Spielzüge war
const frisch=k=>({n:k==='routen'?1:0,ro:null,t:k==='routen'?1:null,lauf:false,lang:false});
const z=()=>S.kz||(S.kz={st:frisch(),falte:null,suche:'',quiz:[0,[]],zug:null,von:[0,null],vonZug:[0,null]});

// ---- Übersicht: Fortschritt, die Kacheln und alle Lektionen. In «Neu» und in «Info» gleich ----
export function kursStart(){
  const n=lektionen.filter(l=>fertig(l[0])).length,w=lektionen.find(l=>!fertig(l[0]))||LEKTIONEN[N];
  const zeile=([k,A,B])=>fill(T('ku-zeile'),{KEY:k,A,B,PANEL:T(fertig(k)?'ku-i-ok':'ku-i-'+k),OK:fertig(k)?'<span class="ku-nur">Erledigt: </span>':''});
  return (merkt()?fill(T('ku-stand'),{N:n,VON:N,PCT:n?Math.max(8,Math.round(n/N*100)):0,KEY:w[0],WEITER:!n?'Kurs beginnen':n===N?'Weiter zum Quiz':'Weiter mit '+(w[0]==='spiel'?'dem Spiel':w[1])}):'')+T('ku-direkt')+fill(T('ku-liste'),{ROWS:LEKTIONEN.map(zeile).join('')});
}

// ---- Eine Lektion ----
const karte=(titel,b,art='b-text')=>fill(T(art),{H:fill(T('b-title'),{A:titel}),B:b});
const TEILE={
  lead:t=>`<p class="ku-lead">${t}</p>`,titel:t=>`<h2 class="ku-titel">${t}</h2>`,fein:t=>`<p class="fein">${t}</p>`,
  karte:(a,b)=>karte(a,b),zu:(KEY,A,B)=>fill(T('ku-zeile'),{KEY,A,B,PANEL:T('ku-i-'+KEY),OK:''}),gold:(a,b)=>karte(a,b,'b-gold'),link:(A,B,URL)=>fill(T('b-app'),{A,B,URL}),
  feld:(a,b)=>`<div class="ku-kopf"><h2>${a}</h2><p>${b}</p></div>${feld()}`,aufstellung,
  punkte:(a,l)=>`<section class="ku-rolle"><h2>${a}</h2><dl class="ku-p">${l.map(([n,t])=>`<div><dt>${n}</dt><dd>${t}</dd></div>`).join('')}</dl></section>`,
  begriffe:(a,l)=>fill(T('b-group'),{H:fill(T('b-h2'),{A:a}),B:`<dl class="begriffe">${l.map(([A,B])=>fill(T('b-term'),{A,B})).join('')}</dl>`}),
  strafen:(a,l)=>karte(a,`<ul class="ku-s">${l.map(([t,y,b])=>`<li><b>${t}</b><em>${y}</em><span>${b}</span></li>`).join('')}</ul>`),
  falten:l=>`<section class="ku-rolle"><h2>Gut zu wissen</h2>${l.map(([TITLE,b],i)=>fill(T('ku-falte'),{KEY:'ku'+i,TITLE,BODY:b})).join('')}</section>`,
  ...Object.fromEntries(['spielzug','routen','offense','defense','zonen'].map(k=>[k,()=>'<div id="ku-teil"></div>']))};
const ende=(k,i)=>{const w=LEKTIONEN[i+1];return `<div class="ku-ende">${merkt()?T('ku-ok-'+(fertig(k)?1:0)):''}${fill(T('ku-weiter-'+(fertig(k)||!merkt()?1:0)),{KEY:w[0],A:i+1<N?'Nächste Lektion: '+w[1]:'Weiter zum Quiz'})}</div>`;};
export function lektion(){
  const k=S.ku,i=nr(k),drei=DREI.includes(k)?fill(T('ku-wechsel'),Object.fromEntries(DREI.map(x=>[x.toUpperCase(),x===k]))):'';
  if(k==='spielzuege')return z().zug==null?back('Spielzüge','Grundkurs')+main(liste(),24):zugSeite(z().zug);
  const body=k==='quiz'?'<div id="ku-quiz"></div>':k==='begriffe'?T('ku-suche')+'<dl class="ku-gl" id="ku-gl"></dl>':drei+SEITEN[k].map(([art,...x])=>TEILE[art](...fest(x))).join('')+ende(k,i);
  return back(LEKTIONEN[i][1],i<N?`Grundkurs, Lektion ${i+1} von ${N}`:'Grundkurs')+main(body,20);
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
  if(!S.ku)z().von=[scrollY,id];S.ku=k;Object.assign(z(),{st:frisch(k),falte:null,suche:'',zug:null});if(z().quiz[0]>=QUIZ.length)z().quiz=[0,[]];
  draw(true);if(!/^ks-/.test(id))byId('back').focus({preventScroll:true}); // beim Wechsel zwischen Routen, Offense und Defense bleibt man auf dem Button
}
function zurueck(){
  const zug=S.ku==='spielzuege'&&z().zug!=null,[y,id]=zug?z().vonZug:z().von;if(zug)z().zug=null;else S.ku=null;
  draw(true);scrollTo(0,y);byId(id)?.focus({preventScroll:true});
}
// Erledigt oder doch nicht: zuerst in der App, dann in der Datenbank. Geht das nicht, gilt wieder, was vorher war.
async function haken(k){
  const m=MARKE(k),an=!fertig(k),setz=da=>{if(!S.data?.me)return;const l=(S.data.me.done||[]).filter(x=>x!==m);S.data.me.done=da?[...l,m]:l;if(S.view==='app')draw();};
  setz(an);try{const r=await rpc('tick_step',{p_key:m,p_on:an});if(r!=='ok')throw{message:TXT[r]||r};}catch(e){setz(!an);toast(why(e));}
}

// ---- Quiz: eine Frage nach der anderen ----
function zeigeQuiz(fokus){
  const el=byId('ku-quiz'),quiz=z().quiz,[i,a]=quiz,q=fest(QUIZ[i]),M=QUIZ.length;if(!el)return;
  if(!q){
    const falsch=QUIZ.filter((x,j)=>a[j]!==x[2]),r=M-falsch.length;
    el.innerHTML=fill(T('ku-q-ende'),{N:r,VON:M,TEXT:r===M?'Alles richtig. Du bist bereit fürs Feld.':r>=M*.8?'Stark. Du bist bereit fürs Feld.':r>=M*.6?'Gute Basis. Schau dir die falschen nochmals an.':'Lies die Regeln nochmals durch und versuche es dann wieder.',
      ROWS:falsch.length?`<section class="ku-rolle"><h2>Das war noch nicht richtig</h2>${falsch.map(fest).map(x=>karte(x[0],`<p><b>${x[1][x[2]]}.</b> ${x[3]}</p>`)).join('')}</section>`:''});
    byId('ku-neu').onclick=()=>{z().quiz=[0,[]];zeigeQuiz(true);scrollTo(0,0);};
  }else{
    const da=a[i]!=null,ok=a[i]===q[2];
    el.innerHTML=fill(T('ku-q'),{I:i+1,VON:M,PCT:Math.round((i+(da?1:0))/M*100),FRAGE:q[0],
      ANTWORTEN:q[1].map((t,j)=>`<button type="button" id="ka-${j}" data-ka="${j}"${da?` disabled class="${j===q[2]?'r':j===a[i]?'f':'x'}"`:''}><span>${t}</span>${da&&j===q[2]?T('ku-ja'):da&&j===a[i]?T('ku-nein'):''}</button>`).join(''),
      WEITER:da?fill(T('ku-q-weiter'),{TEXT:`<b>${ok?'Richtig.':'Nicht ganz.'}</b> ${q[3]}`,W:i+1<M?'Weiter':'Resultat ansehen'}):''});
    $$('#app [data-ka]').forEach(b=>b.onclick=()=>{a[i]=+b.dataset.ka;zeigeQuiz(true);});
    if(da)byId('ku-w').onclick=()=>{quiz[0]++;zeigeQuiz(true);scrollTo(0,0);};
  }
  // Mit Tastatur oder Vorlesen geht es bei der neuen Frage weiter, oder nach der Antwort beim Button darunter
  if(!fokus)return;const w=byId('ku-w');(w||byId('ku-frage')).focus({preventScroll:true});w?.scrollIntoView({block:'nearest',behavior:ruhig()?'auto':'smooth'});
}

// ---- Begriffe mit Suche ----
function zeigeBegriffe(){
  const w=z().suche.trim(),s=w.toLowerCase(),l=BEGRIFFE.filter(b=>b.join(' ').toLowerCase().includes(s));
  byId('ku-gl').innerHTML=l.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')||`<div><dd>«${esc(w)}» gibt es hier nicht. Frag im Training nach.</dd></div>`;
}

export function bindKurs(){
  $$('#app [data-ku]').forEach(b=>b.onclick=()=>oeffne(b.dataset.ku,b.id));
  const k=S.ku;if(!k)return;
  byId('back').onclick=zurueck;if(byId('ku-ok'))byId('ku-ok').onclick=()=>haken(k);
  $$('#app [data-zug]').forEach(b=>b.onclick=()=>zeigeZug(+b.dataset.zug,b.id));if(byId('ku-zug-alle'))byId('ku-zug-alle').onclick=zurueck;
  const el=byId('ku-teil'),{st}=z();
  if(k==='routen')routen(el,ROUTEN,st);else if(k==='offense')spielzug(el,OFFENSE,st,'Spielzug');else if(k==='defense')spielzug(el,DEFENSE,st,'Coverage');else if(k==='zonen')spielzug(el,ZONEN,st,'Zone');else if(k==='spiel')spielzug(el,SPIELZUG,st,'Spielzug');else if(k==='spielzuege'&&el)spielzug(el,[ZUEGE[z().zug]],st,'Spielzug',true);
  if(k==='quiz')zeigeQuiz();
  if(k==='begriffe'){const f=byId('ku-find');f.value=z().suche;f.oninput=()=>{z().suche=f.value;zeigeBegriffe();};zeigeBegriffe();}
  // Balken zum Aufklappen, wie im Profil: immer nur einer ist offen, und der angetippte bleibt unter dem Finger
  const balken=$$('#app [data-klapp]'),klapp=()=>balken.forEach(b=>{const on=b.dataset.klapp===z().falte;b.setAttribute('aria-expanded',on);byId('kb-'+b.dataset.klapp).hidden=!on;});
  klapp();balken.forEach(b=>b.onclick=()=>halte(b,()=>{const k=b.dataset.klapp;z().falte=z().falte===k?null:k;klapp();}));
}
