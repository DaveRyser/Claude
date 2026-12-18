// Admin, Archiv: vergangene Trainings und Events. Admins tragen nach, wer da war. Das zählt in der Statistik auf der Startseite.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,toast,hush,DAY,iso,num,RED,teamOf,names,boss} from './hilfe.js';
import {draw,load} from '../app.js';
import {paint} from './fotos.js';

const key=x=>x.type+x.id,item=k=>S.arch?.items.find(x=>key(x)===k),was=k=>k[0]==='t'?'Training':'Event';
const saved=k=>(S.arFolk[k]||[]).filter(p=>p.there).map(p=>p.id),there=k=>S.arDraft[k]||saved(k),load1=k=>rpc('archive_people',{p_type:k[0],p_id:+k.slice(1)});
const chip=(p,on)=>`<button type="button" class="chip" id="da-${p.id}" data-da="${p.id}" aria-label="${esc(p.name)} ${on?'entfernen':'hinzufügen'}"><b data-foto="${p.photo||''}">${num(p.number)}</b><span>${esc(p.name)}</span>${T(on?'ar-x':'ar-plus')}</button>`;
function body(x){
  const k=key(x),folk=S.arFolk[k],d=there(k),w=was(k);if(!folk)return '<p style="margin:0">Wird geladen …</p>';
  const yes=folk.filter(p=>d.includes(p.id)),no=folk.filter(p=>!d.includes(p.id)),list=(t,a,on)=>`<div><h3 class="gh" style="margin-top:4px">${t}: ${a.length}</h3><div class="chips">${a.map(p=>chip(p,on)).join('')}</div></div>`;
  const del=S.arRm?fill(T('ar-sure'),{WAS:w,TEXT:k[0]==='t'?'Es verschwindet mit allen Antworten und zählt nicht mehr in der Statistik. Das lässt sich nicht rückgängig machen.':'Es verschwindet mit allen Antworten. Das lässt sich nicht rückgängig machen.'}):fill(T('ar-del'),{WAS:w});
  if(x.cancelled)return `<p style="margin:0;font-size:15px;line-height:1.45">${w==='Training'?'Dieses Training':'Dieses Event'} war abgesagt.${k[0]==='t'?' Es zählt nicht in der Statistik.':''}</p>${del}`;
  return list('Dabei',yes,true)+(no.length?fill(T('ar-add'),{LABEL:S.arAdd?'Fertig mit Hinzufügen':'Mitglieder hinzufügen',OPEN:S.arAdd}):'')+(S.arAdd&&no.length?list('Nicht dabei',no,false):'')+del;
}
export function archive(){
  if(!('new_days'in S.data.me))return fill(T('a-old'),{NR:7});
  if(!S.arch)return fill(T('a-archiv'),{ROWS:'<p style="margin:4px 2px">Wird geladen …</p>'});
  let month='';const now=iso(Date.now()).slice(0,4);
  const rows=S.arch.items.map(x=>{
    const k=key(x),on=S.arOpen===k,y=iso(x.starts_at).slice(0,4),m=DAY(x.starts_at,{month:'long'})+(y===now?'':' '+y),n=S.arDraft[k]?.length??x.yes;
    const h=m===month?'':`<h3 class="gh" style="margin:8px 2px 0">${month=m}</h3>`;
    return h+fill(T(`ar-${x.team?teamOf(x.team).look:'verein'}-${on?1:0}`),{KEY:k,DOW:DAY(x.starts_at,{weekday:'short'}),DAY:DAY(x.starts_at,{day:'numeric'}),MON:DAY(x.starts_at,{month:'short'}),TITLE:esc(x.title),
      INFO:`${x.teams?.length>1?esc(names(x.teams)):x.team?esc(teamOf(x.team).name):'Ganzer Verein'}, ${x.cancelled?`<span style="font-weight:700;color:${RED}">abgesagt</span>`:`${n} dabei`}${S.arDraft[k]?`<br>${T('p-dirty')}`:''}`,BODY:on?fill(T('ar-body'),{BODY:body(x)})+(S.arDraft[k]?T('ar-save'):''):''});
  }).join('');
  return fill(T('a-archiv'),{ROWS:(rows||'<p style="margin:4px 2px;line-height:1.5">Noch ist nichts vorbei. Nach dem nächsten Training steht es hier.</p>')+(S.arch.total>S.arch.items.length?T('f-more'):'')});
}
export async function loadArchive(){
  if(!boss(S.data)||!('new_days'in S.data.me))return;
  try{S.arch=await rpc('archive',{how_many:S.arMany});for(const k in S.arDraft)if(!item(k))delete S.arDraft[k];}catch(e){if(S.bar==='archiv')toast(why(e));return;}
  if(S.view==='app'&&S.page==='admin'&&S.bar!=='people')draw();else if(byId('n-archiv-count'))byId('n-archiv-count').textContent=S.arch.total;
}
async function folk(k){
  try{S.arFolk[k]=await load1(k);}catch(e){S.arOpen=null;toast(why(e));}
  if(S.view==='app'&&S.page==='admin'&&S.bar==='archiv')draw();
}
export function bindArchive(){
  $$('#app [data-ar]').forEach(b=>b.onclick=()=>{const k=b.dataset.ar;S.arOpen=S.arOpen===k?null:k;S.arAdd=S.arRm=false;draw();if(S.arOpen)folk(k);});
  if($('#more'))$('#more').onclick=e=>{e.currentTarget.disabled=true;S.arMany+=20;loadArchive();};
  const k=S.arOpen,x=k&&item(k);if(!x)return;
  $$('#app [data-da]').forEach(b=>b.onclick=()=>{
    const id=b.dataset.da,d=there(k),n=d.includes(id)?d.filter(y=>y!==id):[...d,id],old=saved(k);
    if(n.length===old.length&&n.every(y=>old.includes(y)))delete S.arDraft[k];else S.arDraft[k]=n;draw();
  });
  if($('#ar-add'))$('#ar-add').onclick=()=>{S.arAdd=!S.arAdd;draw();};
  if($('#ar-undo'))$('#ar-undo').onclick=()=>{delete S.arDraft[k];S.arAdd=false;draw();byId('ar-'+k)?.focus();};
  if($('#ar-del'))$('#ar-del').onclick=()=>{S.arRm=true;hush();draw();byId('ar-no')?.focus();};
  if($('#ar-no'))$('#ar-no').onclick=()=>{S.arRm=false;draw();byId('ar-del')?.focus();};
  const run=(b,f,a,txt,then)=>async()=>{$(b).disabled=true;try{const r=await rpc(f,await a());toast(r==='ok'?txt:TXT[r]||r);if(r==='ok'||r==='event_weg'||r==='nicht_gefunden')then();await loadArchive();if(item(k))await folk(k);await load(true);}catch(e){toast(why(e));if($(b))$(b).disabled=false;}};
  if($('#ar-save'))$('#ar-save').onclick=run('#ar-save','save_archive',async()=>{
    // Nur die eigenen Änderungen auf den neuesten Stand anwenden. So überschreiben sich zwei Admins nicht gegenseitig.
    const alt=saved(k),d=there(k),jetzt=(await load1(k)||[]).filter(p=>p.there).map(p=>p.id);
    return {p_type:k[0],p_id:+k.slice(1),p_people:[...new Set([...jetzt,...d.filter(y=>!alt.includes(y))])].filter(y=>d.includes(y)||!alt.includes(y))};
  },'Gespeichert.',()=>{delete S.arDraft[k];S.arAdd=false;});
  if($('#ar-yes'))$('#ar-yes').onclick=run('#ar-yes','remove_past',()=>({p_type:k[0],p_id:+k.slice(1)}),`${was(k)} gelöscht.`,()=>{delete S.arDraft[k];S.arOpen=null;S.arRm=false;});
  paint();
}
