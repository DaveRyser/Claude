// Roter Punkt bei allem, was auf der Startseite neu ist: Mitteilungen, das nächste Training, Events und Ref-Einsätze. Keine Glocke und keine Liste.
// Neu heisst: Dieses Handy hat es noch nie gezeigt, oder Zeit, Ort oder Absage haben seither geändert. Einmal angesehen, steht beim nächsten Mal kein Punkt mehr da.
// Gemerkt wird das nur auf dem Handy, für das Konto, das gerade angemeldet ist, und ohne Text: pro Eintrag eine Prüfsumme. In der Datenbank steht nichts davon.
import {$$,byId,T,S,fill} from './hilfe.js';
import {naechstes} from './training.js';
import {startRefs,meine} from './ref.js';

const KEY='bb-gesehen',MAX=300,BLICK=1000; // so lange (Millisekunden) muss eine Karte zu sehen sein, bis sie als angesehen gilt
let kennt={wer:'',k:{}},jetzt=new Map(),da=new Set(),war='',augen;
const wer=()=>S.session?.user?.id||'';
const summe=(...a)=>{let h=5381;for(const c of a.join('|'))h=(h*33^c.codePointAt(0))>>>0;return h.toString(36);};
const zeit=d=>new Date(d).getTime(),offen=k=>jetzt.has(k)&&kennt.k[k]!==jetzt.get(k);
function lerne(k,s){delete kennt.k[k];kennt.k[k]=s;} // was zuletzt dazukam, steht am Schluss
function speichere(){const l=Object.entries(kennt.k);if(l.length>MAX)kennt.k=Object.fromEntries(l.slice(-MAX));try{localStorage.setItem(KEY,JSON.stringify(kennt));}catch(e){}}

// Nach jedem Laden der Daten: Was gibt es, und was davon hat dieses Handy noch nie gezeigt?
export function pruefe(){
  const alt=jetzt,d=S.data,t=naechstes(d),tr=x=>summe(zeit(x.starts_at),x.place,x.status==='abgesagt');
  jetzt=new Map([...(d.notices||[]).map(n=>['m'+n.id,'1']),...(t?[['t'+t.id,tr(t)]]:[]),
    ...(d.events||[]).filter(e=>e.member).map(e=>['e'+e.id,summe(zeit(e.starts_at),e.place,!!e.cancelled)]),
    ...startRefs().map(r=>['r'+r.id,summe(r.day,r.place,meine(r).map(x=>`${x.g.id}/${x.p}/${x.g.at}`))])]);
  let l=null;try{l=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}
  if(l?.wer===wer()&&l.k)kennt=l;
  const neuHier=kennt.wer!==wer();if(neuHier){kennt={wer:wer(),k:{}};da.clear();}
  const vorher=JSON.stringify(kennt.k);
  // Das erste Mal auf diesem Handy ist alles neu, also gibt es keine Punkte. Und was jemand gerade selbst erstellt oder geändert hat, kennt er schon:
  // alles, was in den zehn Sekunden danach dazukommt. Was vorher schon einen Punkt hatte, behält ihn.
  const selbst=Date.now()-(S.eigen||0)<1e4;if(neuHier||selbst)jetzt.forEach((s,k)=>{if(offen(k)&&(neuHier||alt.get(k)!==s))lerne(k,s);});
  // Die Trainings danach stehen noch nicht auf der Startseite. Rückt eines nach, ist es nichts Neues, ausser es hat in der Zwischenzeit geändert.
  for(const x of d.trainings||[])if(!jetzt.has('t'+x.id)&&!('t'+x.id in kennt.k))lerne('t'+x.id,tr(x));
  if(neuHier||vorher!==JSON.stringify(kennt.k))speichere();leiste();
}
export const istNeu=k=>da.has(k)||offen(k);
// Das Bild einer Karte, mit dem Punkt an der Ecke, wenn sie neu ist. voll: Das Bild ist so hoch wie die Karte, wie das Datum beim Training.
export const punkt=(k,bild,voll)=>istNeu(k)?`<span class="rpw${voll?' voll':''}">${bild}${fill(T('rp'),{K:k})}</span>`:bild;
// Ein Punkt vor einem Text, zum Beispiel vor «1 weitere Mitteilung». Er bleibt, bis das Neue selbst zu sehen war.
export const vorText=(...ks)=>ks.some(istNeu)?T('rp-text'):'';

function gesehen(k){if(offen(k)){lerne(k,jetzt.get(k));speichere();da.add(k);leiste();}}
// Auf einem anderen Reiter zeigt ein Punkt bei «Start», dass es dort etwas Neues gibt
function leiste(){
  const b=byId('n-start'),an=S.page!=='start'&&[...jetzt.keys()].some(offen);if(!b)return;
  b.classList.toggle('neues',an);if(an)b.setAttribute('aria-label','Start, es gibt Neues');else b.removeAttribute('aria-label');
}
// Vor dem Zeichnen: Auf einer anderen Seite ist, was schon angesehen ist, nicht mehr neu
export const seite=()=>{if(war!==S.page){war=S.page;da.clear();}};
// Schaut zu, welche Punkte im Bild sind. Unten liegen die Reiter, die zählen nicht dazu.
function schau(){
  augen?.disconnect();
  augen=new IntersectionObserver(es=>es.forEach(({target:i,isIntersecting:an})=>{clearTimeout(i.uhr);if(an)i.uhr=setTimeout(()=>{if(i.isConnected&&!document.hidden)gesehen(i.dataset.rp);},BLICK);}),{threshold:1,rootMargin:'0px 0px -70px'});
  $$('#app [data-rp]').forEach(i=>augen.observe(i));
}
export function bindNeu(){
  leiste();schau();
  // Wer auf die Karte tippt, hat sie angesehen. Dann ist der Punkt gleich weg.
  $$('#app [data-rp]').forEach(i=>i.closest('article')?.addEventListener('click',()=>{const k=i.dataset.rp;gesehen(k);da.delete(k);i.remove();},{capture:true,once:true}));
}
// Die App war zu: Beim Zurückkommen sind die Punkte weg, die man vorher schon gesehen hat. Bei den anderen beginnt die Sekunde von vorn.
document.addEventListener('visibilitychange',()=>{if(document.hidden)return da.clear();$$('#app [data-rp]').forEach(i=>{if(!istNeu(i.dataset.rp))i.remove();});if(augen)schau();});
