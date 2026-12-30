// Ein Training auf dem Feld laufen lassen (ab Schritt 33): grosse Uhr pro Übung, Skizze oder Foto, was zu tun ist und was danach kommt.
// Wo das Training steht, merkt sich nur dieses Handy, ohne Namen und ohne Texte. So geht es nach dem Neuladen an der gleichen Stelle weiter.
import {$,$$,T,esc,fill,S,HM,hush,root,toast} from './hilfe.js';
import {draw} from '../app.js';
import {paint} from './fotos.js';
import {medien,bindSchau,wischt} from './schau.js';

const KEY='bb-feld';let st=null,uhr=null,wl=null,plan=null;
const lies=()=>{if(st)return st;try{st=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}return st;};
const merke=x=>{st=x;try{x?localStorage.setItem(KEY,JSON.stringify(x)):localStorage.removeItem(KEY);}catch(e){}};
// Läuft dieses Training schon? Nach drei Stunden gilt es als beendet.
export const laeuft=id=>{const x=lies();return !!x&&x.id===id&&x.wer===S.session?.user?.id&&Date.now()-x.seit<108e5;};
// Solange die Uhr läuft, meldet die App niemanden ab (app.js)
export const feldBis=()=>{const x=lies();return x&&x.rest==null&&Date.now()-x.seit<108e5?x.end:0;};
export const wach=async an=>{try{if(an&&!wl&&navigator.wakeLock&&!document.hidden){wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null;});}else if(!an&&wl){const w=wl;wl=null;await w.release();}}catch(e){wl=null;}};

export function starte(d){
  plan=d;if(!laeuft(d.id))merke({id:d.id,wer:S.session?.user?.id,seit:Date.now(),i:0,end:Date.now()+d.teile[0].m*6e4,rest:null});
  if(st.i>=d.teile.length)st.i=0;
  S.view='feld';hush();document.body.classList.add('feld');document.body.classList.remove('tabs');wach(true);zeichne();scrollTo(0,0);clearInterval(uhr);uhr=setInterval(tick,250);
}
const uebrig=()=>st.rest??st.end-Date.now(),zeit=ms=>{const s=Math.ceil(Math.abs(ms)/1000);return `${ms<0&&s?'+':''}${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;};
// Die Uhr zählt neben Bild und Video. Schreibt sie etwas, während jemand wischt, springt das Bild mittendrin zurück. Darum wartet sie so lange (wischt),
// und sonst ändert sie nur einmal pro Sekunde etwas.
function tick(){
  if(S.view!=='feld'){clearInterval(uhr);return;}
  const r=uebrig(),m=plan.teile[st.i].m*6e4,t=$('#fe-uhr'),z=zeit(r),bis=r<=0?'Zeit um':st.rest!=null?'Pause':'bis '+HM(st.end);if(!t||wischt()||t.textContent===z&&$('#fe-bis').textContent===bis)return;
  t.textContent=z;t.classList.toggle('um',r<=0);$('#fe-bis').textContent=bis;$('#fe-bar').style.width=Math.min(100,Math.max(0,(1-r/m)*100))+'%';
}
function zu(){clearInterval(uhr);wach(false);document.body.classList.remove('feld');S.view='app';draw(true);}
function zu_i(i){merke({...st,i,end:Date.now()+plan.teile[i].m*6e4,rest:null});zeichne();scrollTo(0,0);$('#fe-weiter').focus({preventScroll:true});}
// Was zu tun ist, Schritt für Schritt mit Nummern. Hat die Übung keine eigenen Schritte, sind es die Zeilen oder Sätze der Durchführung, sonst die vom Kurzbeschrieb.
// Nach einer Abkürzung wie «z.B.» und vor einem kleinen Buchstaben geht der Satz weiter. Eigene Nummern und Striche am Anfang fallen weg, die App zählt selbst.
const EIGEN=/^(\d{1,2}[.)]|[-–•*])$/,WEITER=/^((\w\.)+\w|\d{1,2}|bzw|max|evtl|inkl|resp|ca|nr)\.$/i;
const saetze=t=>{const l=[''],w=(t||'').split(/\s+/);w.forEach((x,i)=>{if(!l[l.length-1]&&EIGEN.test(x))return;l.push((l.pop()+' '+x).trim());if(/[.!?]$/.test(x)&&!WEITER.test(x)&&(EIGEN.test(w[i+1])||!/^[a-zäöü\d]/.test(w[i+1]||'')))l.push('');});return l.filter(Boolean);};
const absatz=t=>t?`<p class="fe-n">${esc(t)}</p>`:'';
function schritte(l){
  const zeile=s=>{const m=/^([^:]{2,60}):\s+([\s\S]+)$/.exec(s);return m?`<b>${esc(m[1])}</b> ${esc(m[2])}`:esc(s);};
  return l.length>1?`<ol class="fe-p">${l.map(s=>`<li><span>${zeile(s)}</span></li>`).join('')}</ol>`:absatz(l[0]);
}
// Ein einzelner Schritt sagt oft zu wenig, dann steht die Durchführung ganz dabei.
function was(x){
  const u=x.u,s=u?.schritte||[],zeilen=(u?.text||'').split(/\n+/).map(s=>s.trim().replace(/^(\d{1,2}[.)]|[-–•*])\s+/,'')).filter(Boolean);
  return absatz(x.n)+(s.length?schritte(s)+(s.length<2?absatz(u.text):''):schritte((zeilen.length>1?zeilen:saetze(zeilen[0]||u?.kurz)).slice(0,12)));
}
function zeichne(){
  const l=plan.teile,x=l[st.i];
  root.innerHTML=fill(T('feld'),{NR:st.i+1,N:l.length,TITLE:esc(x.t),SIZE:x.t.length>26?26:x.t.length>16?30:36,BILD:medien(x.u,true),PUNKTE:was(x)});
  $('#nav').hidden=true;$('#close').onclick=zu;bindSchau(x.u);fuss();paint();tick();
}
// Unten: was danach kommt, und die Buttons. «Pause» zeichnet nur das neu, damit oben das Video weiterläuft.
function fuss(){
  const l=plan.teile;let z=st.end;const danach=l.slice(st.i+1,st.i+4).map(y=>{const h=fill(T('fe-danach'),{Z:st.rest!=null?'':HM(z),TEXT:esc(y.t),M:y.m});z+=y.m*6e4;return h;}).join(''),letzte=st.i===l.length-1;
  $('.fe footer').innerHTML=fill(T('feld-fuss'),{DANACH:danach?`<div class="fe-d"><b>Danach</b>${danach}</div>`:'',PAUSE:st.rest!=null?'Weiter':'Pause',ICON:T(st.rest!=null?'fe-play':'fe-pause'),CTA:letzte?'Training beenden':'Nächste Übung'});
  $('#fe-pause').onclick=()=>{st.rest!=null?merke({...st,end:Date.now()+st.rest,rest:null}):merke({...st,rest:uebrig()});fuss();tick();$('#fe-pause').focus({preventScroll:true});};
  $('#fe-zurueck').disabled=!st.i;$('#fe-zurueck').onclick=()=>zu_i(st.i-1);
  $('#fe-weiter').onclick=()=>{if(!letzte)return zu_i(st.i+1);merke(null);zu();toast('Training beendet.');};
}
document.addEventListener('visibilitychange',()=>{if(S.view==='feld'&&!document.hidden){wach(true);tick();}});
