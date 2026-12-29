// Mitteilungen: Admins und Vorstand schreiben eine Nachricht, alle sehen sie zuoberst auf der Startseite, bis sie sie wegklicken.
// Weggeklickt wird in der Datenbank gespeichert, damit sie auch auf einem anderen Handy nicht wieder erscheint.
import {$$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,DAY,iso,linked} from './hilfe.js';
import {draw,load} from '../app.js';
import {istNeu,vorText} from './neues.js';

const when=d=>`${DAY(d,{day:'numeric'})}. ${DAY(d,{month:'long'})}`,day=s=>when(s+'T12:00Z');

// ---- Startseite ----
const card=n=>fill(T('m-card'),{ID:n.id,NEU:istNeu('m'+n.id)?fill(T('rp'),{K:'m'+n.id}):'',TITLE:esc(n.title),WHEN:when(n.at),TEXT:n.text?fill(T('m-text'),{TEXT:linked(n.text)}):''});
// Ab zwei Mitteilungen ein Stapel: die neueste ganz, die anderen schauen unten hervor. Antippen zeigt alle, «Weniger anzeigen» stapelt wieder.
export const notes=()=>{const l=S.data.notices||[],n=l.length-1;if(n<1)return l.map(card).join('');
  return S.noteOpen?fill(T('m-all'),{CARDS:l.map(card).join('')}):fill(T('m-stack'),{TOP:card(l[0]),N:l.length,DEEP:n>1?T('m-peek'):'',MORE:`${vorText(...l.slice(1).map(x=>'m'+x.id))}${n} weitere ${n===1?'Mitteilung':'Mitteilungen'}`});};
export function bindNotes(){
  if(byId('m-alle'))byId('m-alle').onclick=()=>{S.noteOpen=true;draw();byId('m-weniger')?.focus({preventScroll:true});};
  if(byId('m-weniger'))byId('m-weniger').onclick=()=>{S.noteOpen=false;draw();byId('m-alle')?.focus({preventScroll:true});};
  $$('#app [data-note]').forEach(b=>b.onclick=async()=>{
    const id=+b.dataset.note,l=S.data.notices||[],i=l.findIndex(n=>n.id===id);
    S.data.notices=l.filter(n=>n.id!==id);draw();
    // danach steht der Fokus auf der nächsten Mitteilung, sonst auf dem Profil oben
    (byId('mx-'+l[i+1]?.id)||byId('mx-'+l[i-1]?.id)||byId('me'))?.focus({preventScroll:true});
    try{const r=await rpc('dismiss_notice',{p_id:id});if(r!=='ok'&&r!=='mitteilung_weg')toast(TXT[r]||r);}catch(x){toast(why(x));}
    load(true);
  });
}

// ---- Admin und Vorstand ----
const info=(n,all)=>[n.live?`Seit ${when(n.at)}`:`Vom ${when(n.at)}`,n.until?n.live?`sichtbar bis ${day(n.until)}`:`abgelaufen am ${day(n.until)}`:'sichtbar, bis du sie löschst',
  n.live?`${n.seen} von ${all} haben sie weggeklickt`:''].filter(Boolean).join(', ')+'.';
const rows=()=>!S.notes?'<p style="margin:6px 2px;color:#5A5A54">Wird geladen …</p>':S.notes.items.length?S.notes.items.map(n=>fill(T('m-row'),{ID:n.id,TITLE:esc(n.title),INFO:esc(info(n,S.notes.people))})).join(''):T('m-none');
export const live=()=>S.notes?S.notes.items.filter(n=>n.live).length:'';
export const noteAdmin=()=>fill(T('a-notes'),{ROWS:rows()});
export async function loadNotes(){
  try{S.notes=await rpc('notices_admin')||{items:[],people:0};}catch(e){toast(why(e));S.notes??={items:[],people:0};}
  if(S.view!=='app'||!['admin','vorstand'].includes(S.page)||S.bar!=='notes')return;
  // nur die Liste neu, damit ein angefangener Text im Formular bleibt
  const box=byId('n-list');if(!box)return draw();box.innerHTML=rows();const n=byId('n-notes-count');if(n)n.textContent=live();bindRows();
}
function bindRows(){
  const sure=(id,v)=>{byId('ns-'+id).hidden=!v;(v?byId('ns-'+id).querySelector('[data-nn]'):byId('nd-'+id)).focus();};
  $$('#n-list [data-nd]').forEach(b=>b.onclick=()=>sure(b.dataset.nd,true));
  $$('#n-list [data-nn]').forEach(b=>b.onclick=()=>sure(b.dataset.nn,false));
  $$('#n-list [data-ny]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const r=await rpc('remove_notice',{p_id:+b.dataset.ny});toast(r==='ok'?'Mitteilung gelöscht.':TXT[r]||r);}catch(x){toast(why(x));b.disabled=false;return;}await loadNotes();load(true);});
}
export function bindNoteAdmin(){
  const f=byId('new-note');if(!f)return;bindRows();
  f.onsubmit=async e=>{
    e.preventDefault();const b=f.querySelector('[type=submit]'),t=byId('ntitel').value.trim(),bis=byId('nbis').value||null;say('');
    if(t.length<2)return say('Gib einen Titel ein (2 bis 60 Zeichen).');if(bis&&bis<iso(Date.now()))return say(TXT.bis_vorbei);
    b.disabled=true;
    try{
      const r=await rpc('save_notice',{p_title:t,p_text:byId('ntext').value,p_until:bis});
      if(r.r!=='ok')say(r.r==='zu_viele'?'Es sind schon 10 Mitteilungen sichtbar. Lösche zuerst eine.':r.r==='zu_weit'?'Höchstens ein Jahr im Voraus.':r.r==='titel'?'Gib einen Titel ein (2 bis 60 Zeichen).':TXT[r.r]||r.r);
      else{f.reset();toast('Gesendet. Alle sehen die Mitteilung auf der Startseite.');await loadNotes();load(true);}
    }catch(x){say(why(x));}
    b.disabled=false;
  };
}
