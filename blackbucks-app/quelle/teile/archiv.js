// Archiv: vergangene Trainings und Events. Admins sehen alles im Reiter Admin, Coaches die Trainings ihrer Teams im Reiter Training unter «Auswertung».
// Wer da war, zählt in der Statistik auf der Startseite. Ab Schritt 13 zählt ein Training in der Präsenz, sobald es bestätigt ist.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,toast,hush,DAY,iso,num,RED,teamOf,names,boss,trainer,halte,v13,v25} from './hilfe.js';
import {draw,load} from '../app.js';
import {paint} from './fotos.js';
import {resultate,satz} from './spiele.js';
import {erledigt} from './kontrolle.js';

const key=x=>x.type+x.id,item=k=>S.arch?.items.find(x=>key(x)===k),was=k=>k[0]==='t'?'Training':k[0]==='r'?'Ref-Einsatz':item(k)?.kind==='gameday'?'Gameday':'Event';
// ab Schritt 20 stehen bei den Teams auch die Gamedays: wer war da?
const gd=k=>k[0]==='e'&&item(k)?.kind==='gameday';
// ab Schritt 19 stehen bei den Teams auch die Ref-Einsätze: wer hat gepfiffen?
const ref=k=>k[0]==='r';
// Wo das Archiv gerade steht: im Admin oder bei einem Team im Reiter Training
const team=()=>S.page==='training',ctx=()=>team()?'t:'+S.stTeam:'admin';
const here=()=>S.view==='app'&&(S.page==='admin'&&S.bar==='archiv'||team()&&S.trTab==='aus');
const saved=k=>(S.arFolk[k]||[]).filter(p=>p.there).map(p=>p.id),there=k=>S.arDraft[k]||saved(k);
export const load1=k=>rpc('archive_people',{p_type:k[0],p_id:+k.slice(1)});
const chip=(p,on,pre)=>`<button type="button" class="chip" id="${pre+p.id}" data-da="${p.id}" aria-label="${esc(p.name)} ${on?'entfernen':'hinzufügen'}"><b data-foto="${p.photo||''}">${num(p.number)}</b><span>${esc(p.name)}</span>${T(on?'ar-x':'ar-plus')}</button>`;
// Eine Liste mit Namen, zum Wegnehmen (on) oder Hinzufügen. Die Startseite für Coaches braucht sie auch, mit eigenen Kennungen (pre), weil dort mehrere Trainings stehen können.
export const namen=(t,a,on,pre='da-')=>`<div><h3 class="gh" style="margin-top:4px">${t}: ${a.length}</h3><div class="chips">${a.map(p=>chip(p,on,pre)).join('')}</div></div>`;
// Was am Balken im Admin steht: die Anzahl, oder solange er zu ist der Hinweis, dass noch etwas nicht gespeichert ist
export const zahl=()=>S.arCtx!=='admin'||!S.arch?'':S.bar!=='archiv'&&Object.keys(S.arDraft).length?T('bar-offen'):S.arch.total;
export function resetArchive(){S.arch=null;S.arCtx=null;S.arOpen=null;S.arFolk={};S.arDraft={};S.arAdd=S.arRm=false;S.arMany=3;}
export const WEG='Es verschwindet mit allen Antworten und zählt nicht mehr in der Statistik. Das lässt sich nicht rückgängig machen.';
function body(x){
  const k=key(x),folk=S.arFolk[k],d=there(k),w=was(k);if(!folk)return '<p style="margin:0">Wird geladen …</p>';
  const yes=folk.filter(p=>d.includes(p.id)),no=folk.filter(p=>!d.includes(p.id)),list=namen;
  const del=x.rm===false?`<p style="margin:0;font-size:14.5px;line-height:1.45;color:#5A5A54">Dieser Gameday gehört auch anderen Teams. Löschen kann ihn nur ein Admin.</p>`
    :S.arRm?fill(T('ar-sure'),{WAS:w,TEXT:k[0]==='t'?WEG:ref(k)?'Er verschwindet mit allen Spielen und zählt nicht mehr bei den Ref-Einsätzen. Das lässt sich nicht rückgängig machen.':gd(k)?'Er verschwindet mit allen Anmeldungen, Resultaten und Stats und zählt nicht mehr in der Präsenz. Das lässt sich nicht rückgängig machen.':'Es verschwindet mit allen Antworten. Das lässt sich nicht rückgängig machen.'}):fill(T('ar-del'),{WAS:w});
  if(ref(k))return list('Gepfiffen',yes,true)+(no.length?fill(T('ar-add'),{LABEL:S.arAdd?'Fertig mit Hinzufügen':'Mitglieder hinzufügen',OPEN:S.arAdd}):'')+(S.arAdd&&no.length?list('Nicht gepfiffen',no,false):'')+(x.checked===false&&!S.arDraft[k]?T('ar-ok'):'')+del;
  if(x.cancelled)return `<p style="margin:0;font-size:15px;line-height:1.45">${w==='Training'?'Dieses Training':gd(k)?'Dieser Gameday':'Dieses Event'} war abgesagt.${k[0]==='t'?' Es zählt nicht in der Statistik.':gd(k)?' Er zählt nicht in der Präsenz.':''}</p>${del}`;
  return list('Dabei',yes,true)+(no.length?fill(T('ar-add'),{LABEL:S.arAdd?'Fertig mit Hinzufügen':'Mitglieder hinzufügen',OPEN:S.arAdd}):'')+(S.arAdd&&no.length?list('Nicht dabei',no,false):'')+(gd(k)&&v25()?fill(T('ar-res'),{TEXT:x.res?'Resultate ändern':'Resultate eintragen'}):'')+(x.checked===false&&!S.arDraft[k]?T('ar-ok'):'')+del;
}
export function archive(){
  if(!('new_days'in S.data.me))return fill(T('a-old'),{NR:7});
  const intro=team()?(S.data.me.db||0)>=20?'Trage nach, wer da war oder gepfiffen hat, und bestätige jedes Training, jeden Gameday und jeden Ref-Einsatz. Erst dann zählt es in der Präsenz.'+(boss(S.data)?'':' Du siehst nur die Leute deiner Teams.')
    :(S.data.me.db||0)>=19?'Trage nach, wer da war oder gepfiffen hat, und bestätige jedes Training und jeden Ref-Einsatz. Erst dann zählt es in der Präsenz.':'Trage nach, wer da war, und bestätige jedes Training. Erst dann zählt es in der Präsenz.':'Vergangene Trainings und Events. Trage nach, wer da war. Bei Trainings zählt das in der Statistik auf der Startseite.';
  if(!S.arch||S.arCtx!==ctx()){if(S.arCtx!==ctx()&&!S.arWait){S.arWait=1;S.arMany=3;setTimeout(()=>{S.arWait=0;loadArchive();});}return fill(T('a-archiv'),{INTRO:intro,ROWS:'<p style="margin:4px 2px">Wird geladen …</p>'});}
  let month='';const now=iso(Date.now()).slice(0,4);
  const rows=S.arch.items.map(x=>{
    const k=key(x),on=S.arOpen===k,y=iso(x.starts_at).slice(0,4),m=DAY(x.starts_at,{month:'long'})+(y===now?'':' '+y),n=S.arDraft[k]?.length??x.yes;
    const h=m===month?'':`<h3 class="gh" style="margin:8px 2px 0">${month=m}</h3>`,look=team()?teamOf(S.stTeam).look:x.team?teamOf(x.team).look:'verein';
    return h+fill(T(`ar-${look}-${on?1:0}`),{KEY:k,DOW:DAY(x.starts_at,{weekday:'short'}),DAY:DAY(x.starts_at,{day:'numeric'}),MON:DAY(x.starts_at,{month:'short'}),TITLE:esc(x.title),
      INFO:`${x.teams?.length>1?esc(names(x.teams)):x.team?esc(teamOf(x.team).name):'Ganzer Verein'}, ${x.cancelled?`<span style="font-weight:700;color:${RED}">abgesagt</span>`:ref(k)?`${n} ${n===1?'Ref':'Refs'}`:`${n} dabei`}${x.checked===false&&!x.cancelled?`<br><span style="font-weight:700">Noch nicht bestätigt</span>`:''}${x.res&&!x.cancelled&&x.res[0]+x.res[1]+x.res[2]?`<br><span style="font-weight:700;color:#000">${satz(x.res)}</span>`:''}${S.arDraft[k]?`<br>${T('p-dirty')}`:''}`,BODY:on?fill(T('ar-body'),{BODY:body(x)})+(S.arDraft[k]?T('ar-save'):''):''});
  }).join('');
  return fill(T('a-archiv'),{INTRO:intro,ROWS:(rows||`<p style="margin:4px 2px;line-height:1.5">Noch ist nichts im Archiv. Nach dem nächsten Training${team()&&(S.data.me.db||0)>=20?' oder Gameday':''} steht hier der erste Eintrag.</p>`)+(S.arch.total>S.arch.items.length?T('f-more'):'')});
}
export async function loadArchive(){
  const c=ctx();if(S.arCtx!==c)S.arMany=3;
  if(team()?!(trainer(S.data)&&v13()&&S.stTeam):!boss(S.data)||!('new_days'in S.data.me))return;
  try{const a=team()?await rpc('archive_team',{p_team:S.stTeam,how_many:S.arMany}):await rpc('archive',{how_many:S.arMany});if(ctx()!==c)return;if(S.arCtx!==c){S.arOpen=null;S.arFolk={};S.arDraft={};}S.arch=a||{total:0,items:[]};S.arCtx=c;for(const k in S.arDraft)if(!item(k))delete S.arDraft[k];}catch(e){if(here())toast(why(e));return;}
  if(here()||S.view==='app'&&S.page==='admin'&&S.bar!=='people')draw();else if(byId('n-archiv-count'))byId('n-archiv-count').innerHTML=zahl();
}
async function folk(k){
  try{S.arFolk[k]=await load1(k);}catch(e){S.arOpen=null;toast(why(e));}
  if(here())draw();
}
// Was gespeichert wird: nur die eigenen Änderungen (von alt zu d) auf den neuesten Stand angewendet. So überschreiben sich zwei Admins oder Coaches nicht gegenseitig.
export const mischen=async(k,alt,d)=>{const jetzt=(await load1(k)||[]).filter(p=>p.there).map(p=>p.id);
  return {p_type:k[0],p_id:+k.slice(1),p_people:[...new Set([...jetzt,...d.filter(y=>!alt.includes(y))])].filter(y=>d.includes(y)||!alt.includes(y))};};
export function bindArchive(){
  $$('#app [data-ar]').forEach(b=>b.onclick=()=>{const k=b.dataset.ar;halte(b,()=>{S.arOpen=S.arOpen===k?null:k;S.arAdd=S.arRm=false;draw();});if(S.arOpen)folk(k);});
  if($('#more'))$('#more').onclick=e=>{e.currentTarget.disabled=true;S.arMany+=team()?10:20;loadArchive();};
  const k=S.arOpen,x=k&&item(k);if(!x)return;
  $$('#app [data-da]').forEach(b=>b.onclick=()=>{
    const id=b.dataset.da,d=there(k),n=d.includes(id)?d.filter(y=>y!==id):[...d,id],old=saved(k);
    if(n.length===old.length&&n.every(y=>old.includes(y)))delete S.arDraft[k];else S.arDraft[k]=n;draw();
  });
  // Wer Stats hat, steht danach auch bei «Dabei», auch wenn hier noch etwas nicht gespeichert ist
  if($('#ar-res'))$('#ar-res').onclick=e=>resultate(x.id,team()?S.stTeam:null,async neu=>{
    if(neu){const alt=saved(k);await loadArchive();if(item(k))await folk(k);if(S.arDraft[k]){S.arDraft[k]=[...new Set([...S.arDraft[k],...saved(k).filter(y=>!alt.includes(y))])];if(here())draw();}S.arAfter?.();}
    byId('ar-'+k)?.scrollIntoView({block:'start'});
  },e.currentTarget);
  if($('#ar-add'))$('#ar-add').onclick=()=>{S.arAdd=!S.arAdd;draw();};
  if($('#ar-undo'))$('#ar-undo').onclick=()=>{delete S.arDraft[k];S.arAdd=false;draw();byId('ar-'+k)?.focus();};
  if($('#ar-del'))$('#ar-del').onclick=()=>{S.arRm=true;hush();draw();byId('ar-no')?.focus();};
  if($('#ar-no'))$('#ar-no').onclick=()=>{S.arRm=false;draw();byId('ar-del')?.focus();};
  const run=(b,f,a,txt,then)=>async()=>{$(b).disabled=true;try{const r=await rpc(f,await a());toast(r==='ok'?txt:TXT[r]||r);if(r==='ok'||r==='event_weg'||r==='nicht_gefunden'||r==='ref_weg'){then();if(k[0]==='t')erledigt(+k.slice(1));}await loadArchive();if(item(k))await folk(k);S.arAfter?.();await load(true);}catch(e){toast(why(e));if($(b))$(b).disabled=false;}};
  const mix=()=>mischen(k,saved(k),there(k));
  if($('#ar-save'))$('#ar-save').onclick=run('#ar-save','save_archive',mix,'Gespeichert.',()=>{delete S.arDraft[k];S.arAdd=false;});
  if($('#ar-ok'))$('#ar-ok').onclick=run('#ar-ok','save_archive',mix,'Bestätigt.',()=>{S.arAdd=false;});
  if($('#ar-yes'))$('#ar-yes').onclick=run('#ar-yes','remove_past',()=>({p_type:k[0],p_id:+k.slice(1)}),`${was(k)} gelöscht.`,()=>{delete S.arDraft[k];S.arOpen=null;S.arRm=false;});
  paint();
}
