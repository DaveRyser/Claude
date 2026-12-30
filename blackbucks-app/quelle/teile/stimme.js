// Zu- und Absagen: Die App zeigt die Antwort sofort und speichert sie im Hintergrund. Klappt das nicht, springt sie zurück und sagt, warum.
// S.wart merkt sich, was noch unterwegs ist: 't12' für ein Training, 'e7' für ein Event. Kommen in der Zwischenzeit ältere Daten vom Server, gilt trotzdem, was jemand eben getippt hat.
import {S,TXT,why,toast,rpc} from './hilfe.js';
import {draw,load} from '../app.js';

const suche=(d,k)=>{const id=+k.slice(1);return k[0]==='t'?[...(d?.trainings||[]),d?.next].filter(t=>t?.id===id):(d?.events||[]).filter(e=>e.id===id);};
// ja: true dabei, false nicht dabei, null keine Antwort. Darf auch zweimal hintereinander laufen.
function training(t,ja,d){
  const m=d.me,ich=p=>p.name===m.name&&p.number===m.number,da=t.people?.find(ich);t.mine=ja;if(!t.people)return;
  // Mitglieder bekommen nur, wer dabei ist. Coaches und Admins sehen alle.
  if(!ja&&!t.can)t.people=t.people.filter(p=>!ich(p));
  else if(da)da.coming=ja;
  else if(ja)t.people=[...t.people,{name:m.name,number:m.number,photo:m.photo,coming:true}].sort((a,b)=>a.name.localeCompare(b.name,'de'));
}
function event(e,ja){
  const topf=v=>v==null?'wait':v?'yes':'no',a=topf(e.mine),b=topf(ja);e.mine=ja;
  if(a!==b){if(typeof e[a]==='number')e[a]--;if(typeof e[b]==='number')e[b]++;}
}
const setz=(d,k,ja)=>suche(d,k).forEach(x=>k[0]==='t'?training(x,ja,d):event(x,ja));

// load() in app.js fragt vor dem Laden, was schon gespeichert ist: Das steht dann in den neuen Daten. Alles andere kommt danach nochmals darüber.
export const gespeichert=()=>Object.keys(S.wart).filter(k=>S.wart[k].fertig).map(k=>[k,S.wart[k]]);
export function nachtragen(d,schon){for(const [k,w] of schon)if(S.wart[k]===w&&w.fertig)delete S.wart[k];if(d?.me)for(const k in S.wart)setz(d,k,S.wart[k].ja);}
// wartet, bis die Antwort beim Server ist, zum Beispiel bevor jemand über die Frage zum Event abstimmt
export const angekommen=k=>S.wart[k]?.weg;

export function stimme(k,ja){
  const x=suche(S.data,k)[0];if(!x)return;
  let w=S.wart[k];const zeig=()=>{setz(S.data,k,w.ja);if(S.view==='app')draw();};
  // Noch unterwegs: Es zählt, was jemand zuletzt getippt hat. Es geht erst weg, wenn die Antwort davor angekommen ist.
  if(w&&!w.fertig){w.ja=ja;zeig();return w.weg;}
  w=S.wart[k]={ja,war:x.mine??null};zeig();
  return w.weg=(async()=>{
    let neu,fehler;
    do{neu=w.ja;fehler=null;try{const id=+k.slice(1),r=k[0]==='t'?await rpc('vote',{training:id,is_coming:neu}):await rpc('vote_event',{p_event:id,is_coming:neu});if(r!=='ok')fehler=TXT[r]||r;else w.war=neu;}catch(e){fehler=why(e);}}while(w.ja!==neu);
    if(S.wart[k]!==w)return false; // inzwischen abgemeldet
    w.fertig=true;if(fehler){w.ja=w.war;zeig();toast(fehler);}
    await load(true);return !fehler;
  })();
}
