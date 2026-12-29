// Startseite für Coaches: Nach dem Training steht dort «Anwesenheit kontrollieren» statt «Nächstes Training», 24 Stunden lang oder bis jemand bestätigt hat.
// Es ist dasselbe wie ein offenes Training im Archiv (teile/archiv.js): wegnehmen, wer fehlte, hinzufügen, wer spontan da war, und bestätigen.
// Gezeigt werden nur Trainings der Teams, in denen der Coach selbst eingetragen ist. Ohne die Rolle Coach gibt es das nicht, auch nicht für Admins.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,toast,hush,halte,DAY,mine,teamOf,names,group,aufDeutsch} from './hilfe.js';
import {draw,load} from '../app.js';
import {namen,load1,mischen,resetArchive,WEG} from './archiv.js';

// Das Archiv sagt nur, wann ein Training begonnen hat. Ein Training dauert bis zu zwei Stunden, darum 26 Stunden ab Beginn: So sind es ab dem Ende sicher 24.
const bis=x=>new Date(x.starts_at).getTime()+26*36e5;
// Bis wann hier etwas steht. Was vorher eine Antwort braucht oder beginnt, zeigt die Startseite trotzdem (teile/seiten.js).
export const kontrolleBis=()=>Math.max(...S.data.ko.map(bis));
const eigene=({me,manages})=>(me.db||0)>=13&&(me.role==='coach'||me.roles?.includes('coach'))?mine(me).filter(k=>manages?.includes(k)):[];

// Kommt mit den Daten der App (load in app.js). Die lädt sie alle 20 Sekunden, hier fragt sie nur, wenn sich etwas geändert haben kann:
// wenn ein Training zu Ende ist (dann fehlt es in der Liste der nächsten), nach dem Speichern und sonst einmal pro Minute.
const PAUSE=6e4;
export async function kontrolleLaden(d,gone){
  const ts=eigene(d),alt=S.ko,nr=S.koNr,key=[...ts,d.next?.id,...(d.trainings||[]).map(t=>t.id)].join();if(!ts.length)return null;
  if(!alt||S.page==='start'&&(alt.key!==key||Math.abs(Date.now()-alt.at)>PAUSE))try{
    const l=(await Promise.all(ts.map(k=>rpc('archive_team',{p_team:k,how_many:9})))).flatMap(a=>a?.items||[]);
    // Ein Training, das zwei Teams zusammen hatten, steht in beiden Listen
    const offen=l.filter((x,i)=>x.type==='t'&&x.checked===false&&!x.cancelled&&bis(x)>Date.now()&&l.findIndex(y=>y.type==='t'&&y.id===x.id)===i).sort((a,b)=>bis(a)-bis(b));
    const items=await Promise.all(offen.map(async x=>({...x,folk:await load1('t'+x.id)||[]})));
    // In der Zwischenzeit abgemeldet oder schon bestätigt: Dann ist diese Antwort veraltet
    if(!gone()&&nr===S.koNr)S.ko={key,at:Date.now(),
      // Was jemand gerade anpasst, bleibt stehen, auch wenn ein anderer Coach in der Zwischenzeit bestätigt hat. Beim Speichern zählen nur die eigenen Änderungen.
      items:[...items,...(alt?.items||[]).filter(x=>S.koDraft[x.id]&&!items.some(y=>y.id===x.id))]};
  }catch(e){} // ohne Verbindung bleibt stehen, was da war
  return (S.ko?.items||[]).filter(x=>S.koDraft[x.id]||bis(x)>Date.now());
}
// Bestätigt oder gelöscht, hier oder im Archiv
export function erledigt(id){
  const weg=l=>l&&l.filter(x=>x.id!==id);S.koNr++;delete S.koDraft[id];
  if(S.ko)S.ko={...S.ko,at:0,items:weg(S.ko.items)};if(S.data?.ko)S.data.ko=weg(S.data.ko);
}

const war=x=>x.folk.filter(p=>p.there).map(p=>p.id),da=x=>S.koDraft[x.id]||war(x);
function karte(x){
  const m=S.data.me,d=da(x),ja=x.folk.filter(p=>d.includes(p.id)),nein=x.folk.filter(p=>!d.includes(p.id)),auf=S.koAdd===x.id,ts=x.teams||[x.team],pre=`ko${x.id}-`,D=o=>DAY(x.starts_at,o);
  const o={ID:x.id,WAS:'Training',TEXT:WEG,LABEL:auf?'Fertig mit Hinzufügen':'Mitglieder hinzufügen',OPEN:auf},t=k=>fill(T('ko-'+k),o);
  return fill(T('ko-'+teamOf(ts.find(k=>mine(m).includes(k))||ts[0]).look),{DOW:D({weekday:'short'}),DAY:D({day:'numeric'}),MON:D({month:'short'}),TITLE:'Training',INFO:`${esc(names(ts))}, ${ja.length} dabei<br><span style="font-weight:700">Noch nicht bestätigt</span>`,
    BODY:fill(T('ar-body'),{BODY:namen('Dabei',ja,true,pre)+(nein.length?t('add')+(auf?namen('Nicht dabei',nein,false,pre):''):'')+t('ok')+t(S.koRm===x.id?'sure':'del')})});
}
export const kontrolle=()=>S.data.ko?.length?aufDeutsch(()=>group('Anwesenheit kontrollieren',fill(T('st-hint'),{TEXT:'Trage nach, wer da war, und bestätige. Erst dann zählt das Training in der Präsenz.'})+S.data.ko.map(karte).join('')).replace('<section','<section id="kontrolle"')):'';

export function bindKontrolle(){
  for(const x of S.data.ko||[]){
    const el=k=>byId(`ko-${k}-${x.id}`),an=(k,f)=>{const b=el(k);if(b)b.onclick=()=>f(b);};
    $$(`#app [id^="ko${x.id}-"]`).forEach(b=>b.onclick=()=>{
      const id=b.dataset.da,d=da(x),alt=war(x),dazu=!d.includes(id),n=dazu?[...d,id]:d.filter(y=>y!==id);
      const neu=()=>{if(n.length===alt.length&&n.every(y=>alt.includes(y)))delete S.koDraft[x.id];else S.koDraft[x.id]=n;draw();};
      // Beim Hinzufügen wächst die Liste oben. Der Button dazwischen bleibt am gleichen Ort, sonst liegt beim nächsten Tippen eine andere Person unter dem Finger.
      dazu?halte(el('add'),neu):neu();
    });
    an('add',()=>{S.koAdd=S.koAdd===x.id?null:x.id;draw();});
    an('ok',b=>fertig(x,b,async()=>rpc('save_archive',await mischen('t'+x.id,war(x),da(x))),'Bestätigt.'));
    an('del',()=>{S.koRm=x.id;hush();draw();el('no')?.focus();});
    an('no',()=>{S.koRm=null;draw();el('del')?.focus();});
    an('yes',b=>fertig(x,b,()=>rpc('remove_past',{p_type:'t',p_id:x.id}),'Training gelöscht.'));
  }
}
// Danach verschwindet die Karte sofort, und das nächste Training steht wieder da
async function fertig(x,b,tu,txt){
  b.disabled=true;let r;try{r=await tu();}catch(e){toast(why(e));b.disabled=false;return;}
  toast(r==='ok'?txt:TXT[r]||r);
  if(['ok','nicht_gefunden','event_weg'].includes(r)){
    erledigt(x.id);S.koAdd=S.koRm=null;
    // Präsenz und Archiv im Reiter Training sind damit veraltet. Ist dort noch etwas nicht gespeichert, bleibt es stehen.
    S.stats=null;if(!Object.keys(S.arDraft).length)resetArchive();
    // Wieder von oben, ausser das Nächste wäre dort nicht ganz zu sehen
    if(S.view==='app'&&S.page==='start'){draw(true);const n=byId('kontrolle')||byId('naechstes');if(n?.getBoundingClientRect().bottom>$('#nav').getBoundingClientRect().top)n.scrollIntoView({block:n.id==='kontrolle'?'start':'center'});}
  }
  await load(true);
}
