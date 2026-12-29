// Die Leiste unten: welche Reiter es gibt, in welcher Reihenfolge, und was unter «Mehr» steht (teile/mehr.js). Alles davon stellt jede Person im Profil selber ein.
// Gemerkt wird das bei der Person in der Datenbank, in der gleichen Liste wie die abgehakten ersten Schritte (tick_step, seit Schritt 7).
// So gilt es auf jedem Handy, und es braucht keinen neuen Schritt.
import {S,rpc,iso,TXT} from './hilfe.js';

// Diese Reiter lassen sich ausblenden, dazu «Mehr»: Dann stehen alle unten nebeneinander.
// «Meine Stats» auf der eigenen Seite (teile/saison.js) und die Aktionstage (teile/aktionstage.js) lassen sich genauso ausblenden.
const AUS={ref:'ausref',ordner:'ausordner',lernen:'auslernen',neu:'ausneu',profil:'ausprofil',mehr:'ausmehr',stats:'ausstats',tage:'austage'};
export const ausgeblendet=(d,k)=>!!AUS[k]&&!!d.me.done?.includes(AUS[k]);

// «Ref-App öffnen» bei einem Ref-Einsatz holt den ausgeblendeten Reiter zurück, bis der Tag vorbei ist. Das weiss nur dieses Handy.
const TAG='bb-ref-heute';let mem='';
const heute=()=>iso(Date.now())+' '+(S.session?.user?.id||''),gemerkt=()=>{try{return localStorage.getItem(TAG)??mem;}catch(e){return mem;}};
const merke=v=>{mem=v;try{v?localStorage.setItem(TAG,v):localStorage.removeItem(TAG);}catch(e){}};
export const refHeute=()=>merke(heute());

// Steht der Reiter unten? Die offene Seite behält ihren Reiter immer, sonst verschwände sie einem unter den Fingern.
// «Lernen» ist rund um eine Filmstudy immer da, 4 Tage vorher bis 4 Tage nachher. Das sagt die Datenbank (me.film).
// Das Profil verschwindet dagegen gleich: Dort stellt man die Reiter ein, und das Bild auf dem Start öffnet es weiterhin. Nur das Tutorial zeigt den Reiter trotzdem.
// Mit «Einfache Sprache» bleiben nur die wichtigsten Reiter (teile/einfach.js)
const offene=k=>k===S.page&&(k!=='profil'||S.view==='tut');
const EINFACH=['start','training','kalender','kontakt','admin','vorstand','profil'];
export const sichtbar=(d,k)=>d.me.done?.includes('einfach')?EINFACH.includes(k)||k==='ordner'&&!!d.me.ordner&&!!d.manages?.length||offene(k):!ausgeblendet(d,k)||k==='lernen'&&!!d.me.film||offene(k)||k==='ref'&&gemerkt()===heute();

// Ein- oder ausblenden: zuerst in der App, damit man es sofort sieht, dann in der Datenbank. Geht das nicht, gilt wieder, was vorher war.
export async function zeige(k,on){
  const set=an=>{const m=S.data?.me;if(!m)return;const l=(m.done||[]).filter(x=>x!==AUS[k]);m.done=an?l:[...l,AUS[k]];};
  if(k==='ref'&&!on)merke('');
  set(on);
  try{const r=await rpc('tick_step',{p_key:AUS[k],p_on:!on});if(r!=='ok')throw{message:TXT[r]||r};set(on);}catch(e){set(!on);throw e;}
}

// ---- Wie viele unten Platz haben ----
// Bis sechs Reiter stehen alle unten. Sind es mehr, bleiben die ersten fünf, und der sechste ist «Mehr» mit allen übrigen.
export const PLATZ=6;
export const aufteilen=(d,l)=>ausgeblendet(d,'mehr')||l.length<=PLATZ?{unten:l,mehr:[]}:{unten:l.slice(0,PLATZ-1),mehr:l.slice(PLATZ-1)};

// ---- Reihenfolge ----
// «Start» steht immer zuerst. Danach gilt, was jemand im Profil verschoben hat, sonst diese Reihenfolge.
// In der Datenbank ist das ein einziges Wort: «folge» und für jeden Reiter ein Buchstabe. Ein Reiter, den es erst später gibt, kommt an seinen gewohnten Platz am Schluss.
const ZEICHEN={training:'t',kalender:'k',info:'i',kontakt:'o',neu:'n',ref:'r',ordner:'d',lernen:'l',vorstand:'v',admin:'a',profil:'p'},NORMAL=Object.keys(ZEICHEN);
const wort=l=>l.join()===NORMAL.join()?'':'folge'+l.map(k=>ZEICHEN[k]).join(''),worte=d=>(d.me.done||[]).filter(x=>/^folge[a-z]+$/.test(x));
// Was hier eben verschoben wurde, gilt sofort, bis die Datenbank dasselbe sagt. So springt nichts zurück, wenn dazwischen ein älterer Stand geladen wird.
let wunsch=null,uhr=0,kette=Promise.resolve();
const wer=()=>S.session?.user?.id;
function lies(d){
  const w=worte(d).pop()||'';if(wunsch&&(wunsch.wer!==wer()||wunsch.da&&w===wunsch.wort))wunsch=null;
  return wunsch?wunsch.wort:w;
}
export function folge(d){
  const eigen=[...lies(d).slice(5)].map(z=>NORMAL.find(k=>ZEICHEN[k]===z)).filter(Boolean);return ['start',...new Set([...eigen,...NORMAL])];
}
export const geordnet=(d,l)=>{const f=folge(d);return [...l].sort((a,b)=>f.indexOf(a)-f.indexOf(b));};
export const verschoben=d=>!!lies(d);
// Einen Reiter um einen Platz verschieben. l: alle, die es für diese Person gibt, denn nur die sieht sie. fehler: was zu tun ist, wenn das Speichern nicht klappt.
export function verschiebe(k,um,l,fehler){
  const f=folge(S.data).slice(1),i=l.indexOf(k),n=l[i+um];if(!n||n==='start')return;
  f.splice(f.indexOf(k),1);f.splice(f.indexOf(n)+(um>0?1:0),0,k);wuensche(wort(f),fehler);
}
export const zuruecksetzen=fehler=>wuensche('',fehler);
function wuensche(w,fehler){wunsch={wer:wer(),wort:w,da:false,fehler};clearTimeout(uhr);uhr=setTimeout(sichern,600);}
// Gespeichert wird erst, wenn eine Weile niemand mehr tippt. Zuerst kommt das neue Wort dazu, dann gehen die alten weg.
function sichern(){
  clearTimeout(uhr);uhr=0;
  kette=kette.then(async()=>{
    const w=wunsch;if(!w||w.da||w.wer!==wer())return;
    const alt=worte(S.data),tu=async(p_key,p_on)=>{const r=await rpc('tick_step',{p_key,p_on});if(r!=='ok')throw{message:TXT[r]||r};};
    try{
      if(w.wort&&alt[alt.length-1]!==w.wort)await tu(w.wort,true);
      for(const x of alt)if(x!==w.wort)await tu(x,false);
      const m=S.data?.me;if(m)m.done=[...(m.done||[]).filter(x=>!/^folge/.test(x)),...w.wort?[w.wort]:[]];w.da=true;
    }catch(e){if(wunsch===w)wunsch=null;w.fehler?.(e);}
  });
}
// Geht die App zu, bevor die Zeit um ist, wird gleich gespeichert
document.addEventListener('visibilitychange',()=>{if(document.hidden&&uhr)sichern();});
