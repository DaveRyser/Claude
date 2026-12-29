// Reiter ausblenden: Im Profil lassen sich Ref-App, Trainingsordner, «Lernen» und «Neu» unten in der Leiste aus- und einblenden.
// Gemerkt wird das bei der Person in der Datenbank, in der gleichen Liste wie die abgehakten ersten Schritte (tick_step, seit Schritt 7).
// So gilt es auf jedem Handy, und es braucht keinen neuen Schritt.
import {S,rpc,iso,TXT} from './hilfe.js';

// «Meine Stats» auf der eigenen Seite (teile/saison.js) und die Aktionstage (teile/aktionstage.js) lassen sich genauso ausblenden.
const AUS={ref:'ausref',ordner:'ausordner',lernen:'auslernen',neu:'ausneu',stats:'ausstats',tage:'austage'};
export const ausgeblendet=(d,k)=>!!AUS[k]&&!!d.me.done?.includes(AUS[k]);

// «Ref-App öffnen» bei einem Ref-Einsatz holt den ausgeblendeten Reiter zurück, bis der Tag vorbei ist. Das weiss nur dieses Handy.
const TAG='bb-ref-heute';let mem='';
const heute=()=>iso(Date.now())+' '+(S.session?.user?.id||''),gemerkt=()=>{try{return localStorage.getItem(TAG)??mem;}catch(e){return mem;}};
const merke=v=>{mem=v;try{v?localStorage.setItem(TAG,v):localStorage.removeItem(TAG);}catch(e){}};
export const refHeute=()=>merke(heute());

// Steht der Reiter unten? Die offene Seite behält ihren Reiter immer, sonst verschwände sie einem unter den Fingern.
// «Lernen» ist rund um eine Filmstudy immer da, 4 Tage vorher bis 4 Tage nachher. Das sagt die Datenbank (me.film).
// Mit «Einfache Sprache» bleiben nur die wichtigsten Reiter (teile/einfach.js)
const EINFACH=['start','training','kalender','kontakt','admin','vorstand'];
export const sichtbar=(d,k)=>d.me.done?.includes('einfach')?EINFACH.includes(k)||k==='ordner'&&!!d.me.ordner&&!!d.manages?.length||k===S.page:!ausgeblendet(d,k)||k==='lernen'&&!!d.me.film||k===S.page||k==='ref'&&gemerkt()===heute();

// Ein- oder ausblenden: zuerst in der App, damit man es sofort sieht, dann in der Datenbank. Geht das nicht, gilt wieder, was vorher war.
export async function zeige(k,on){
  const set=an=>{const m=S.data?.me;if(!m)return;const l=(m.done||[]).filter(x=>x!==AUS[k]);m.done=an?l:[...l,AUS[k]];};
  if(k==='ref'&&!on)merke('');
  set(on);
  try{const r=await rpc('tick_step',{p_key:AUS[k],p_on:!on});if(r!=='ok')throw{message:TXT[r]||r};set(on);}catch(e){set(!on);throw e;}
}
