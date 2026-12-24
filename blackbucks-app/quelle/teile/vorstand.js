// Reiter Vorstand (ab Schritt 27): Zahlen zum Verein, Mitteilungen schreiben, Events planen, Inhalte bearbeiten, ab Schritt 28 auch die Saisons anschauen.
// Mitglieder, Teams und das Archiv verwalten nur die Admins. Sie haben statt diesem den Reiter Admin.
import {$,$$,T,byId,esc,fill,rpc,S,why,toast,teamOf,main,head,halte,sheet,v28} from './hilfe.js';
import {draw} from '../app.js';
import {bar} from './admin.js';
import {noteAdmin,bindNoteAdmin,loadNotes,live} from './mitteilungen.js';
import {canEdit,editPage} from './bausteine.js';
import {eventForm,pageForm,JS} from './formulare.js';
import {saisonTeil,alleTeil,bindSaisons} from './saisons.js';
import {loadJahre} from './jahre.js';

// ---- Zahlen: vier Kacheln, wie Flaggen an einem Gurt, und die Teams als Balken in ihrer Farbe ----
const geplant=n=>n?`${n} geplant`:'keine geplant';
function bild(neu){
  const z=S.zahlen,k=(i,N,L,SUB)=>fill(T('v-t-'+i),{N:z?N:'–',KL:N>99?'d3':'',L,SUB:z?SUB:'&nbsp;'}),max=Math.max(1,...(z?.teams||[]).map(t=>t.n));
  return fill(T('v-zahlen'),{NEU:neu?'v-neu':'',SAISON:esc(S.data.me.saison?.name||''),KACHELN:k('people',z?.people,z?.people===1?'Mitglied':'Mitglieder',z?.coaches===1?'davon 1 Coach':`davon ${z?.coaches} Coaches`)+k('teams',z?.teams.length,z?.teams.length===1?'Team':'Teams','im Verein')
    +k('trainings',z?.trainings,z?.trainings===1?'Training':'Trainings',geplant(z?.trainings_next))+k('gamedays',z?.gamedays,z?.gamedays===1?'Gameday':'Gamedays',geplant(z?.gamedays_next)),
    TEAMS:(z?.teams||[]).map(t=>fill(T('v-team'),{NAME:esc(teamOf(t.key).name),LOOK:esc(teamOf(t.key).look),N:t.n,W:t.n?Math.max(4,Math.round(t.n/max*100)):0})).join('')});
}
export const zahlen=()=>`<div id="v-zahlen">${bild()}</div>`;
export async function loadZahlen(){
  const erst=!S.zahlen;
  try{const d=await rpc('club_numbers');if(d)S.zahlen=d;}catch(e){if(S.page==='vorstand')toast(why(e));return;}
  // nur die Zahlen neu, damit ein angefangener Text darunter bleibt. Beim ersten Mal fallen die Flaggen herunter und die Balken wachsen.
  if(S.view==='app'&&byId('v-zahlen'))byId('v-zahlen').innerHTML=bild(erst);
}
// Welche Seite? Danach geht es dorthin zurück, wo man herkam: Admin oder Vorstand
export const inhalte=von=>sheet('Was möchtest du ändern?',T('a-seiten'),b=>{const k=b.dataset.seite;k==='js'?pageForm('js',{...JS,...S.kurse?.pages?.js}):editPage(k,von);});

export const vorstand={
  html:()=>head('Vorstand')+main(zahlen()+T('v-event')+bar('notes','Mitteilungen',live())+(S.bar==='notes'?noteAdmin():'')+(v28()?bar('saison','Saison',esc(S.data.me.saison?.name||''))+(S.bar==='saison'?saisonTeil(false):'')+bar('saisons','Alle Saisons','')+(S.bar==='saisons'?alleTeil():''):'')+(canEdit()?T('a-inhalte'):''),10),
  bind(){
    $('#v-event').onclick=()=>eventForm();
    $$('[data-b]').forEach(b=>b.onclick=()=>{halte(b,()=>{S.bar=S.bar===b.dataset.b?null:b.dataset.b;S.ja=S.jt=S.jk=S.jx=null;S.jm=false;draw();});byId(b.id)?.focus({preventScroll:true});if(S.bar==='notes')loadNotes();if(['saison','saisons'].includes(S.bar))loadJahre();});
    if(S.bar==='notes')bindNoteAdmin();if(['saison','saisons'].includes(S.bar))bindSaisons();
    if($('#inhalte'))$('#inhalte').onclick=()=>inhalte('vorstand');
  }};
