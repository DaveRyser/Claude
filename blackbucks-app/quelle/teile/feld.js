// Ein Training auf dem Feld laufen lassen (ab Schritt 33): grosse Uhr pro Übung, Skizze oder Foto, was zu tun ist und was danach kommt.
// Wo das Training steht, merkt sich nur dieses Handy, ohne Namen und ohne Texte. So geht es nach dem Neuladen an der gleichen Stelle weiter.
import {$,$$,T,esc,fill,S,HM,hush,root,toast} from './hilfe.js';
import {draw} from '../app.js';
import {paint} from './fotos.js';

const KEY='bb-feld';let st=null,uhr=null,wl=null,plan=null;
const lies=()=>{if(st)return st;try{st=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}return st;};
const merke=x=>{st=x;try{x?localStorage.setItem(KEY,JSON.stringify(x)):localStorage.removeItem(KEY);}catch(e){}};
// Läuft dieses Training schon? Nach drei Stunden gilt es als beendet.
export const laeuft=id=>{const x=lies();return !!x&&x.id===id&&x.wer===S.session?.user?.id&&Date.now()-x.seit<108e5;};
// Solange die Uhr läuft, meldet die App niemanden ab (app.js)
export const feldBis=()=>{const x=lies();return x&&x.rest==null&&Date.now()-x.seit<108e5?x.end:0;};
const wach=async an=>{try{if(an&&!wl&&navigator.wakeLock&&!document.hidden){wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null;});}else if(!an&&wl){const w=wl;wl=null;await w.release();}}catch(e){wl=null;}};

export function starte(d){
  plan=d;if(!laeuft(d.id))merke({id:d.id,wer:S.session?.user?.id,seit:Date.now(),i:0,end:Date.now()+d.teile[0].m*6e4,rest:null});
  if(st.i>=d.teile.length)st.i=0;
  S.view='feld';hush();document.body.classList.add('feld');document.body.classList.remove('tabs');wach(true);zeichne();scrollTo(0,0);clearInterval(uhr);uhr=setInterval(tick,250);
}
const uebrig=()=>st.rest??st.end-Date.now(),zeit=ms=>{const s=Math.ceil(Math.abs(ms)/1000);return `${ms<0&&s?'+':''}${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;};
function tick(){
  if(S.view!=='feld'){clearInterval(uhr);return;}
  const r=uebrig(),m=plan.teile[st.i].m*6e4,t=$('#fe-uhr');if(!t)return;
  t.textContent=zeit(r);t.classList.toggle('um',r<=0);$('#fe-bis').textContent=r<=0?'Zeit um':st.rest!=null?'Pause':'bis '+HM(st.end);$('#fe-bar').style.width=Math.min(100,Math.max(0,(1-r/m)*100))+'%';
}
function zu(){clearInterval(uhr);wach(false);document.body.classList.remove('feld');S.view='app';draw(true);}
function zu_i(i){merke({...st,i,end:Date.now()+plan.teile[i].m*6e4,rest:null});zeichne();scrollTo(0,0);$('#fe-weiter').focus({preventScroll:true});}
function zeichne(){
  const l=plan.teile,x=l[st.i],u=x.u,punkte=u?u.schritte?.length?u.schritte:((u.kurz||u.text||'').match(/[^.!?]+[.!?]*/g)||[]).map(s=>s.trim()).filter(Boolean).slice(0,4):[];
  let z=st.end;const danach=l.slice(st.i+1,st.i+4).map(y=>{const h=fill(T('fe-danach'),{Z:st.rest!=null?'':HM(z),TEXT:esc(y.t),M:y.m});z+=y.m*6e4;return h;}).join(''),letzte=st.i===l.length-1;
  root.innerHTML=fill(T('feld'),{NR:st.i+1,N:l.length,TITLE:esc(x.t),SIZE:x.t.length>26?26:x.t.length>16?30:36,BILD:u?.bild?fill(T('fe-foto'),{PIC:u.bild}):'',PUNKTE:punkte.length||x.n?`<ul class="fe-p">${[x.n,...punkte].filter(Boolean).map(p=>`<li>${esc(p)}</li>`).join('')}</ul>`:'',
    DANACH:danach?`<div class="fe-d"><b>Danach</b>${danach}</div>`:'',PAUSE:st.rest!=null?'Weiter':'Pause',ICON:T(st.rest!=null?'fe-play':'fe-pause'),CTA:letzte?'Training beenden':'Nächste Übung'});
  $('#nav').hidden=true;paint();tick();
  $('#close').onclick=zu;
  $('#fe-pause').onclick=()=>{st.rest!=null?merke({...st,end:Date.now()+st.rest,rest:null}):merke({...st,rest:uebrig()});zeichne();$('#fe-pause').focus({preventScroll:true});};
  $('#fe-zurueck').disabled=!st.i;$('#fe-zurueck').onclick=()=>zu_i(st.i-1);
  $('#fe-weiter').onclick=()=>{if(!letzte)return zu_i(st.i+1);merke(null);zu();toast('Training beendet.');};
}
document.addEventListener('visibilitychange',()=>{if(S.view==='feld'&&!document.hidden){wach(true);tick();}});
