// Reiter Admin: Mitglieder, Teams, Archiv, Saison, alle Saisons, Inhalte und der Bereich des Globaladmins. Änderungen an einer Person gelten erst nach «Speichern».
// Ab Schritt 8 erst nach dem Code aus der Authenticator-App.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,iso,HM,short,boss,JOBS,allJobs,teams,teamOf,names,look,main,head,zf,top,jobName,halte,rechte,v9,v10,v23,v27,v28,v29,v30,v32,pickLook,root} from './hilfe.js';
import {noteAdmin,bindNoteAdmin,loadNotes,live} from './mitteilungen.js';
import {globalPart,subpage,bindGlobal} from './global.js';
import {setup,askCode} from './zweifaktor.js';
import {draw,load} from '../app.js';
import {paint} from './fotos.js';
import {archive,bindArchive,loadArchive,zahl} from './archiv.js';
import {canEdit} from './bausteine.js';
import {inhalte} from './vorstand.js';
import {saisonBox,bindSaison} from './neuesaison.js';
import {saisonTeil,alleTeil,bindSaisons} from './saisons.js';
import {loadJahre} from './jahre.js';
import {halleTeil,bindHalle,loadHalle} from './halle.js';
import {tageTeil,bindTage,loadTage,wieViele} from './aktionstage.js';

const FIRST=10,sorted=d=>JSON.stringify([[...d.teams].sort(),[...d.roles].sort(),!!d.neu]);
const now=p=>S.drafts[p.id]||was(p),was=p=>({teams:p.teams,roles:p.roles,neu:p.new_days!=null});
// Ab Schritt 27 gibt es höchstens zwei Admins und zwei Globaladmins. Die Datenbank prüft es, hier steht es schon beim Ankreuzen.
// Sportverantwortliche haben ab Schritt 30 die gleichen Rechte wie ein Admin, brauchen aber keinen der zwei Plätze. Diese Rolle gibt und nimmt nur ein Globaladmin.
const platz=p=>p.role==='admin'&&(p.roles.includes('admin')||!p.roles.includes('sport')),anzahl=r=>(S.folk||[]).filter(p=>r==='admin'?platz(p):p.role===r).length,voll=p=>v27()&&!platz(p)&&anzahl('admin')>=2;
const locked=(p,k)=>p.role==='globaladmin'&&!p.me?TXT.globaladmin:k==='sport'&&v30()&&!top(S.data)?TXT.sport:p.role==='globaladmin'?k==='admin'?'Der Globaladmin darf immer alles.':'':p.me&&k==='admin'&&platz(p)?TXT.selbst:k==='admin'&&voll(p)&&!now(p).roles.includes('admin')?TXT.admins_voll:'';
// Was die Rollen mit Rechten dürfen, steht klein darunter
const DARF={coach:()=>'Plant Trainings und Gamedays',vorstand:()=>'Mitteilungen, Events und Inhalte',ordner_verwaltung:()=>'Gibt Übungen im Ordner frei',sport:()=>v30()&&'Rechte wie ein Admin, dazu alte Saisons',admin:()=>`Verwaltet alles, ${Math.min(anzahl('admin'),2)} von 2 vergeben`};
export const bar=(key,title,n)=>fill(T('bar-'+(S.bar===key?1:0)),{KEY:key,TITLE:title,N:n});
// Beim Öffnen ist alles zu. Damit nichts vergessen geht, steht am Balken, wenn darin etwas noch nicht gespeichert ist (Archiv: siehe zahl in archiv.js).
const leute=()=>S.bar!=='people'&&Object.keys(S.drafts).length?T('bar-offen'):S.folk?S.folk.length:'';

export const admin={
  html(){
    if(!S.data.teams)return head('Admin')+main(fill(T('a-old'),{NR:6}));
    const z=zf(S.data),me=S.data.me;
    if(z==='code'||z==='einrichten')return head('Admin')+main(fill(T('a-zf'),z==='code'?{TITLE:'Code eingeben',TEXT:'Der Bereich Admin ist erst nach dem Code aus deiner Authenticator-App offen.'}:{TITLE:'Zwei-Faktor einrichten',TEXT:'Mit deiner Rolle siehst du Daten aller Mitglieder. Darum braucht es neben dem Passwort einen Code aus einer App. Das dauert zwei Minuten.'}));
    if(S.ga&&top(S.data))return subpage();
    const count=k=>S.folk?S.folk.filter(p=>p.teams.includes(k)).length:0;
    const rows=S.bar!=='teams'?'':teams().map(t=>fill(T('tm-'+t.look),{KEY:esc(t.key),NAME:esc(t.name),COUNT:S.folk?count(t.key)===1?'1 Mitglied':`${count(t.key)} Mitglieder`:''})+(S.rm===t.key?fill(T('tm-sure'),{NAME:esc(t.name),TEXT:`Alle Trainings und Events dieses Teams werden gelöscht.${count(t.key)?` ${count(t.key)===1?'1 Mitglied ist':`${count(t.key)} Mitglieder sind`} danach nicht mehr in diesem Team.`:''}${v29()?' In den alten Saisons bleibt es stehen.':''} Das lässt sich nicht rückgängig machen.`}):'')).join('');
    return head('Admin')+main((v23()?bar('antraege','Neue Anmeldungen',badge(S.ant?S.ant.length:me.antraege))+(S.bar==='antraege'?T('a-antraege'):''):'')+bar('people','Mitglieder',leute())+(S.bar==='people'?T('a-people'):'')+bar('teams','Teams',teams().length)+(S.bar==='teams'?fill(T('a-teams'),{ROWS:rows,LOOKS:v9()?pickLook('verein'):''}):'')+(v10()?bar('notes','Mitteilungen',live())+(S.bar==='notes'?noteAdmin():''):'')+(v32()?bar('tage','Aktionstage',wieViele())+(S.bar==='tage'?tageTeil():''):'')+bar('archiv','Archiv',zahl())+(S.bar==='archiv'?archive():'')+bar('saison',v28()?'Saison':'Neue Saison',esc(me.saison?.name||''))+(S.bar==='saison'?v28()?saisonTeil(true):saisonBox():'')+(v28()?bar('saisons','Alle Saisons','')+(S.bar==='saisons'?alleTeil():''):'')+(v30()&&top(S.data)?bar('halle','Hall of Fame',S.hl?S.hl.length:'')+(S.bar==='halle'?halleTeil():''):'')+(canEdit()?T('a-inhalte'):'')
      +(top(S.data)?globalPart():me.role==='globaladmin'?'<p style="margin:14px 2px 0;font-size:15px;line-height:1.5;color:#5A5A54">Vereinspasswort, Zwei-Faktor, eigene Rollen und Personen sperren kommen mit dem Text von Schritt 8.</p>':''),10);
  },
  bind(){
    if($('#a-zf'))$('#a-zf').onclick=()=>zf(S.data)==='code'?askCode('admin'):setup('admin');
    bindGlobal();if(S.ga&&top(S.data))return;
    $$('[data-b]').forEach(b=>b.onclick=()=>{halte(b,()=>{S.bar=S.bar===b.dataset.b?null:b.dataset.b;S.rm=S.ssure=S.ja=S.jt=S.jk=S.jx=null;S.jm=false;draw();});byId(b.id)?.focus({preventScroll:true});if(S.bar==='antraege')loadJoin();if(S.bar==='halle')loadHalle();if(S.bar==='tage')loadTage();if(S.bar==='archiv')loadArchive();if(S.bar==='notes')loadNotes();if(['saison','saisons'].includes(S.bar)&&v28())loadJahre();});
    if(S.bar==='antraege')joinList();
    if(S.bar==='archiv')bindArchive();if(S.bar==='notes')bindNoteAdmin();if(S.bar==='saison')v28()?bindSaisons():bindSaison();if(S.bar==='saisons')bindSaisons();if(S.bar==='halle')bindHalle();if(S.bar==='tage')bindTage();
    if($('#inhalte'))$('#inhalte').onclick=()=>inhalte('admin');
    if($('#list')){$('#q').value=S.q;$('#q').oninput=()=>{S.q=$('#q').value;people();};people();}
    $$('[data-rm]').forEach(b=>b.onclick=()=>{if(teams().length<2)return toast(TXT.letztes_team);S.rm=b.dataset.rm;draw();byId('team-no')?.focus();});
    if($('#team-no'))$('#team-no').onclick=()=>{const k=S.rm;S.rm=null;draw();byId('rm-'+k)?.focus();};
    if($('#team-yes'))$('#team-yes').onclick=async e=>{e.currentTarget.disabled=true;const n=teamOf(S.rm).name;try{const r=await rpc('remove_team',{p_key:S.rm});toast(r==='ok'?`${n} gelöscht.`:TXT[r]||r);}catch(x){toast(why(x));}S.rm=null;await fresh();};
    if($('#new-team'))$('#new-team').onsubmit=async e=>{e.preventDefault();const b=$('#new-team [type=submit]'),n=$('#tname').value.trim();say('');if(n.length<2)return say(TXT.teamname);b.disabled=true;
      try{const r=v9()?await rpc('save_team',{p_key:null,p_name:n,p_look:$('#new-team [name=look]:checked')?.value||'verein'}):await rpc('add_team',{p_name:n});if(r==='ok'){toast(`${n} erstellt.`);return fresh();}say(TXT[r]||r);}catch(x){say(why(x));}b.disabled=false;};
    $$('[data-te]').forEach(b=>b.onclick=()=>teamForm(teamOf(b.dataset.te)));
  }};
// alles neu laden, nachdem sich Teams oder Personen geändert haben
// Team umbenennen oder eine andere Farbe geben
function teamForm(t){
  if(!v9())return toast('Die Farbe lässt sich erst nach Schritt 9 der Datenbank ändern.');
  S.view='form';hush();root.innerHTML=fill(T('team-edit'),{LOOKS:pickLook(t.look)});scrollTo(0,0);$('#tname').value=t.name;
  $('#close').onclick=()=>draw(true);
  submit(async f=>{const n=f.tname.trim();if(n.length<2)return say(TXT.teamname);const r=await rpc('save_team',{p_key:t.key,p_name:n,p_look:f.look});if(r!=='ok')return say(TXT[r]||r);toast('Gespeichert.');S.view='app';await fresh();draw(true);});
}
// ---- Neue Anmeldungen (ab Schritt 23): wer das Vereinspasswort eingegeben hat und auf die Freigabe wartet ----
const badge=n=>n?fill(T('j-n'),{N:n}):'0',seit=d=>iso(d)===iso(Date.now())?'heute '+HM(d):short(iso(d));
const WIE={gesperrt:'Achtung: Eine gesperrte Person heisst gleich.',mitglied:'Jemand mit diesem Namen ist schon dabei.'};
export async function loadJoin(){
  if(!v23()||!boss(S.data))return;
  try{S.ant=await rpc('join_requests')||[];}catch(e){if(S.page==='admin')toast(why(e));}
  if(S.view==='app'&&S.page==='admin')joinList();
}
function joinList(){
  const n=byId('n-antraege-count'),box=byId('ant-list'),f=document.activeElement?.id;if(n)n.innerHTML=badge(S.ant?S.ant.length:S.data.me.antraege);
  if(!box)return;
  box.innerHTML=!S.ant?'<p style="margin:6px 2px;color:#5A5A54">Wird geladen …</p>':S.ant.map(p=>{const o={ID:p.id,NAME:esc(p.name)};
    return fill(T('j-row'),{...o,SQ:fill(T('sq-'+teamOf(p.team).look),{NUM:p.number??'–',PIC:''}),MAIL:esc(p.email),INFO:esc(`${p.team?names([p.team]):'Team noch offen'}, seit ${seit(p.at)}`),
      WARN:WIE[p.wie]?fill(T('j-warn'),{TEXT:WIE[p.wie]}):'',ACT:fill(T(S.jsure===p.id?'j-sure':'j-act'),o)});}).join('')||T('j-none');
  if(f)byId(f)?.focus({preventScroll:true});
  $$('#ant-list [data-jy]').forEach(b=>b.onclick=()=>decideJoin(b.dataset.jy,true));
  $$('#ant-list [data-jn]').forEach(b=>b.onclick=()=>{S.jsure=b.dataset.jn;joinList();byId('j-no')?.focus();byId('j-no')?.scrollIntoView({block:'nearest'});});
  if(byId('j-no'))byId('j-no').onclick=()=>{const id=S.jsure;S.jsure=null;joinList();byId('jn-'+id)?.focus();};
  if(byId('j-yes'))byId('j-yes').onclick=()=>decideJoin(S.jsure,false);
}
async function decideJoin(id,yes){
  const p=S.ant.find(x=>x.id===id);$$('#ant-list button').forEach(b=>b.disabled=true);
  try{const r=await rpc(yes?'join_accept':'join_reject',{p_id:id});toast(r==='ok'?`${p.name} ist ${yes?'dabei':'abgelehnt'}.${yes&&!p.team?' Das Team teilst du bei «Mitglieder» zu.':''}`:TXT[r]||r);}catch(e){toast(why(e));}
  S.jsure=null;await loadJoin();load(true);if(yes)loadFolk();
}
async function fresh(){await load(true);await loadFolk();if(S.view==='app'&&S.page==='admin')draw();}
export async function loadFolk(){
  if(!S.data?.teams)return;
  try{const d=await rpc('people');if(!d)return;S.folk=d;for(const id in S.drafts){const p=d.find(p=>p.id===id);if(!p||sorted(was(p))===sorted(S.drafts[id]))delete S.drafts[id];}loadArchive();if(v30()&&top(S.data)&&!S.hl)loadHalle();if(!S.ag)loadTage();}
  catch(e){if(S.page==='admin')toast(why(e));return;}
  if(S.view==='app'&&S.page==='admin'){if(byId('n-people-count'))byId('n-people-count').innerHTML=leute();if($('#list'))people();else if(S.bar==='teams'&&!$('#tname')?.value)draw();}
}
function people(){
  const box=$('#list');if(!S.folk){box.innerHTML='<p style="margin:6px 2px;color:#5A5A54">Wird geladen …</p>';return;}
  const q=S.q.trim().toLowerCase(),hit=S.folk.filter(p=>!q||p.name.toLowerCase().includes(q)||String(p.number??'')===q),f=document.activeElement?.id;
  const a=anzahl('admin'),g=anzahl('globaladmin'),spv=S.folk.filter(p=>p.role!=='globaladmin'&&p.roles.includes('sport')).length,zu=[a>2&&`${a} Admins`,g>2&&`${g} Globaladmins`].filter(Boolean),n=byId('platz');
  if(n){n.hidden=!v27();n.innerHTML=zu.length?`<b style="color:#C2231B">Es sind ${zu.join(' und ')}, vorgesehen sind je 2.</b> Nimm jemandem die Rolle weg.`:`${a} von 2 Admins, ${g} von 2 Globaladmins.${v30()&&spv?` Dazu ${spv} mit der Rolle «Sportverantwortlich».`:''}`;}
  const cut=q||S.all?hit:hit.filter((p,i)=>i<FIRST||p.id===S.person||S.drafts[p.id]);
  box.innerHTML=cut.map(row).join('')+(cut.length<hit.length?fill(T('a-all'),{N:hit.length}):'')||'<p style="margin:8px 2px">Niemand gefunden.</p>';
  if(f)byId(f)?.focus({preventScroll:true});
  if($('#all'))$('#all').onclick=()=>{S.all=true;people();};
  $$('#list [data-p]').forEach(b=>b.onclick=()=>halte(b,()=>{S.person=S.person===b.dataset.p?null:b.dataset.p;people();}));
  paint();const p=S.folk.find(p=>p.id===S.person);if(!p)return;
  $$('#list [data-x]').forEach(b=>b.onclick=()=>tick(p,b.dataset.x));
  if($('#save'))$('#save').onclick=()=>save(p);
  if($('#undo'))$('#undo').onclick=()=>{delete S.drafts[p.id];people();byId('p-'+p.id)?.focus();};
}
function row(p){
  const d=now(p),g=p.role==='globaladmin',jobs=[p.new_days!=null&&'Neu',g&&'Globaladmin',...p.roles.filter(k=>!(g&&k==='admin')).map(jobName)].filter(Boolean),k=look(p.teams);
  const o={ID:p.id,NAME:esc(p.name)+(p.me?' (du)':''),MAIL:esc(p.email)};
  if(S.person!==p.id)return fill(T('p-row'),{...o,SQ:fill(T('sq-'+k),{NUM:p.number??'–',PIC:p.photo||''}),INFO:S.drafts[p.id]?T('p-dirty'):p.teams.length?esc([names(p.teams),...jobs].join(', ')):T('p-none')+(jobs.length?esc(', '+jobs.join(', ')):'')});
  const box=(key,label,on,sub)=>fill(T('x-'+(on?1:0)),{KEY:esc(key),LABEL:esc(label)+(sub?fill(T('x-sub'),{TEXT:sub}):''),LOCK:!!locked(p,key)});
  // Ab Schritt 27 stehen die Rollen mit Rechten zuerst, mit einem Satz, was sie dürfen. Die anderen sind nur für die Kontakte.
  const rolle=([k,l])=>box(k,k==='admin'&&g?'Globaladmin':l,k==='admin'&&g||d.roles.includes(k),v27()&&(k==='admin'&&g?'Dazu Vereinspasswort und Zwei-Faktor':DARF[k]?.())),alle=[...allJobs(),...(S.data.jobs||[]).map(j=>[j.key,j.name])];
  return fill(T('p-open'),{...o,SQ:fill(T('sq68-'+k),{NUM:p.number??'–',PIC:p.photo||''}),
    TEAMS:teams().map(t=>box('team:'+t.key,t.name,d.teams.includes(t.key))).join(''),
    ROLES:v27()?fill(T('p-rollen'),{A:rechte().map(k=>alle.find(x=>x[0]===k)).filter(Boolean).map(rolle).join(''),B:alle.filter(([k])=>!rechte().includes(k)).map(rolle).join('')}):alle.map(rolle).join(''),
    NEU:'new_days'in p?fill(T('neu-'+(d.neu?1:0)),{LOCK:!!locked(p,'neu'),SUB:p.new_days!=null&&d.neu?`Noch ${p.new_days===1?'1 Tag':p.new_days+' Tage'} den Reiter «Neu».`:'Zeigt 60 Tage lang den Reiter «Neu».'}):'',SAVE:S.drafts[p.id]?T('p-save'):''});
}
// ankreuzen merkt sich nur die Änderung, gespeichert wird mit dem Button
function tick(p,x){
  const no=locked(p,x);if(no)return toast(no);
  const old=now(p),d={teams:[...old.teams],roles:[...old.roles],neu:old.neu},flip=(a,k)=>a.includes(k)?a.filter(y=>y!==k):[...a,k];
  if(x==='neu')d.neu=!d.neu;else if(x.startsWith('team:'))d.teams=flip(d.teams,x.slice(5));else d.roles=flip(d.roles,x);
  if(sorted(d)===sorted(was(p)))delete S.drafts[p.id];else S.drafts[p.id]=d;
  people();
}
async function save(p){
  const d=now(p);$('#save').disabled=$('#undo').disabled=true;
  try{const r=await rpc('save_person',{person:p.id,p_teams:d.teams,p_roles:'new_days'in p&&d.neu!==was(p).neu?[...d.roles,d.neu?'neu':'nicht_neu']:d.roles,p_contacts:!!p.contacts});toast(r==='ok'?'Gespeichert.':TXT[r]||r);if(r==='ok'||r==='person_weg')delete S.drafts[p.id];await load(true);await loadFolk();byId('p-'+p.id)?.focus({preventScroll:true});}
  catch(e){toast(why(e));if($('#save'))$('#save').disabled=$('#undo').disabled=false;}
}
