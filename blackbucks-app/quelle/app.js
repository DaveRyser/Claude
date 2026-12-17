import {createClient} from '@supabase/supabase-js';
const $=s=>document.querySelector(s),root=$('#app'),T=id=>document.getElementById(id).innerHTML;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fill=(h,o)=>h.replace(/%%(\w+)%%/g,(m,k)=>o[k]??'');
const ready=CONFIG.url&&CONFIG.key,sb=ready&&createClient(CONFIG.url,CONFIG.key);
let session=null,data=null,view='',open=null,ask=null,shown='',many=5,tab=null,folk=null,person=null,timer;
const TXT={net:'Keine Verbindung. Prüf dein Internet und versuch es nochmals.',login:'E-Mail oder Passwort stimmt nicht.',exists:'Mit dieser E-Mail gibt es schon ein Konto. Melde dich an.',weak:'Das Passwort braucht mindestens 8 Zeichen.',mail:'Schau in dein Postfach und bestätige zuerst deine E-Mail.',rate:'Zu viele Versuche. Warte kurz und versuch es nochmals.',falsch:'Das Vereinspasswort stimmt nicht.',zu_viele:'Zu viele Fehlversuche. Versuch es in einer Stunde nochmals.',zu_spaet:'Die Anmeldung ist geschlossen. Schreib dem Coach.',abgesagt:'Dieses Training ist abgesagt.',kein_coach:'Das kann nur ein Coach.',vorbei:'Das Training hat schon angefangen.',nicht_gefunden:'Dieses Training gibt es nicht mehr.',fehlt:'Füll Datum, Von und Bis aus.',zeit:'Das Ende muss nach dem Beginn liegen.',ort:'Trag einen Ort ein (2 bis 80 Zeichen).',vergangen:'Dieser Zeitpunkt ist schon vorbei.',letztes:'«Wiederholen bis» muss nach dem ersten Datum liegen.',zu_weit:'Das geht höchstens ein Jahr im Voraus.',schon_da:'Um diese Zeit gibt es schon ein Training.',kein_admin:'Das kann nur ein Admin.',person_weg:'Dieses Konto gibt es nicht mehr.',ohne_team:'Mindestens ein Team muss angekreuzt sein.',globaladmin:'Den Globaladmin kann niemand sonst ändern.',selbst:'Die Rolle Admin kannst du dir nicht selbst wegnehmen.',name:'Trag deinen Namen ein (2 bis 40 Zeichen).',number:'Die Trikotnummer geht von 0 bis 99.'};
const why=e=>{const c=e?.code||'',m=e?.message||'';if(c==='invalid_credentials')return TXT.login;if(c==='user_already_exists'||c==='email_exists')return TXT.exists;if(c==='weak_password')return TXT.weak;if(c==='email_not_confirmed')return TXT.mail;if(/rate/.test(c)||e?.status===429)return TXT.rate;if(/fetch|network|load failed/i.test(m))return TXT.net;return 'Das hat nicht geklappt: '+(m||'unbekannter Fehler');};
const say=(t,bad)=>{const m=$('#msg');if(m){m.textContent=t;m.hidden=!t;m.style.background=bad===false?'#CDEFD4':'#FBE1DE';}};
const toast=t=>{const b=$('#toast');b.textContent=t;b.hidden=false;clearTimeout(b.t);b.t=setTimeout(()=>b.hidden=true,3500);};
const show=(v,h)=>{view=v;root.innerHTML=h;scrollTo(0,0);};
const rpc=async(f,a)=>{const {data,error}=await sb.rpc(f,a);if(error)throw error;return data;};
const form=(v,run)=>{show(v,T(v));submit(run);};
const submit=run=>{$('form').onsubmit=async e=>{e.preventDefault();const b=$('form [type=submit]');say('');b.disabled=true;try{await run(Object.fromEntries(new FormData(e.target)));}catch(x){say(why(x));}finally{b.disabled=false;}};};
const DAY=(d,o)=>new Intl.DateTimeFormat('de-CH',{timeZone:'Europe/Zurich',...o}).format(new Date(d)),HM=d=>DAY(d,{hour:'2-digit',minute:'2-digit'});
// Kalendertage als 2026-12-22, immer Schweizer Zeit
const iso=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d)),plus=(s,n)=>{const d=new Date(s+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);},weekday=s=>DAY(s+'T12:00Z',{weekday:'long'}),short=s=>`${DAY(s+'T12:00Z',{weekday:'short'}).replace('.','')} ${DAY(s+'T12:00Z',{day:'numeric'}).replace('.','')}. ${DAY(s+'T12:00Z',{month:'short'}).replace('.','')}`;

function login(){form('t-login',async f=>{const {error}=await sb.auth.signInWithPassword({email:f.email.trim(),password:f.pw});if(error)throw error;});$('#to-signup').onclick=signup;}
function signup(){form('t-signup',async f=>{if(f.pw.length<8)return say(TXT.weak);const {data:d,error}=await sb.auth.signUp({email:f.email.trim(),password:f.pw});if(error)throw error;if(!d.session)say(TXT.mail,false);});$('#to-login').onclick=login;}
function join(){form('t-join',async f=>{const n=f.name.trim(),z=f.number.trim();if(n.length<2||n.length>40)return say(TXT.name);if(z&&!/^\d{1,2}$/.test(z))return say(TXT.number);
  const r=await rpc('join_club',{code:f.code,my_name:n,my_number:z?+z:null,my_team:f.team});if(r!=='ok')return say(TXT[r]||r);await load();});$('#out').onclick=()=>sb.auth.signOut();}

const chips=(a,l)=>a.length?`<h3 class="gh">${l}: ${a.length}</h3><div class="chips">${a.map(p=>`<div class="chip"><b>${p.number??'–'}</b><span>${esc(p.name)}</span></div>`).join('')}</div>`:'';
const ST={offen:'open',statt:'on',wartet:'wait',abgesagt:'off'},ROLE={coach:'Coach',admin:'Admin',globaladmin:'Globaladmin'},DONE={zugesagt:'Zugesagt. Das Team sieht «findet statt».',abgesagt:'Abgesagt. Das Team sieht es in der App.'},TEAM={black:'Team Black',white:'Team White'},teamsOf=a=>a.length>1?'Team Black und White':TEAM[a[0]];
// Admins sehen und verwalten beide Teams (ab Schritt 4 der Datenbank)
const boss=d=>!!d?.me?.teams&&(d.me.role==='admin'||d.me.role==='globaladmin');
function home(){
  const m=data.me,coach=!!ROLE[m.role],manage=coach&&'total'in data,admin=boss(data),cards=data.trainings.map(t=>{
    const yes=t.people.filter(p=>p.coming===true),no=t.people.filter(p=>p.coming===false),wait=t.people.filter(p=>p.coming==null),n=yes.length;
    const st=ST[t.status]||(t.open?'open':n>=10?'on':'wait'),team=t.team||m.team,v=t.member===false?'x':st==='off'?2:t.mine===true?1:t.mine===false?0:2,can=coach&&t.before_start&&(!data.manages||data.manages.includes(team));
    const d={ID:t.id,DOW:DAY(t.starts_at,{weekday:'short'}).replace('.',''),DAY:DAY(t.starts_at,{day:'numeric'}).replace('.',''),MON:DAY(t.starts_at,{month:'short'}).replace('.',''),PLACE:esc(t.place),TIME:`${HM(t.starts_at)} bis ${HM(t.ends_at)}`,TEAM:TEAM[team],N:n,EXP:open===t.id,WHO:open===t.id?`<div class="who">${chips(yes,'Dabei')}${chips(no,'Nicht dabei')}${chips(wait,'Noch keine Antwort')}</div>`:'',PCT:Math.min(100,n*10),MISS:n?n===9?'Es fehlt 1 bis 10.':`Es fehlen ${10-n} bis 10.`:'Noch hat niemand zugesagt.'};
    d.TILE=fill(T('tile-'+team),d);d.DATE=`${d.DOW} ${d.DAY}. ${d.MON}`;
    const early=t.closes_at&&iso(t.closes_at)!==iso(t.starts_at)&&DAY(t.closes_at,{weekday:'short'}).replace('.','');
    d.HINT=v==='x'?`Anmeldung offen bis ${early?early+', 12:00':'12:00 am Trainingstag'}`:v===2?early?`Bist du dabei? Antworte bis ${early}, 12:00`:'Bist du dabei?':early?`Ändern bis ${early}, 12:00`:'Ändern bis 12:00 am Trainingstag';
    // unten an der Karte: wer kommt, und für Coaches die Knöpfe
    const sure=can&&ask===t.id&&st!=='off',acts=can&&!sure?[st==='off'&&'a-undo',manage&&'a-edit',(st==='open'||st==='on')&&'a-cancel'].filter(Boolean):[];
    d.ACTS=acts.map(k=>fill(T(k),d)).join('');
    const part=[sure?'f-sure':can&&st==='wait'?'f-ask':st!=='off'||coach?'f-who':'',acts.length?'f-row':''];
    d.FOOT=part.filter(Boolean).map(k=>fill(T(k),d)).join('');
    return fill(T(`c-${st}-${v}`),d);}).join('');
  const y=scrollY,same=view==='home',f=document.activeElement?.id;view='home';shown=JSON.stringify(data);
  root.innerHTML=fill(T('t-home'),{HEAD:fill(T(coach?'h-coach':'h-member'),{NAME:esc(m.name.split(' ')[0]),NUM:m.number??'–',ROLE:`${ROLE[m.role]}, ${teamsOf(m.teams||[m.team])}`}),SEG:admin&&tab?T('seg-'+tab):'',ADMIN:admin?T('f-admin'):'',PLUS:manage?T('f-plus'):'',MORE:data.total>data.trainings.length?T('f-more'):'',CARDS:cards||`<p style="margin:0;line-height:1.5">Im Moment ist kein Training geplant.${manage?' Tippe auf das Plus, um eines zu erstellen.':''}</p>`});scrollTo(0,same?y:0);if(f)document.getElementById(f)?.focus();
  root.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>vote(+b.dataset.id,b.dataset.v==='1'));
  root.querySelectorAll('[data-who]').forEach(b=>b.onclick=()=>{open=open===+b.dataset.who?null:+b.dataset.who;home();});
  root.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{const id=+b.dataset.id,k=b.dataset.act;
    if(k==='fragen'){ask=id;home();document.getElementById('z'+id)?.focus();}
    else if(k==='aendern')edit(data.trainings.find(t=>t.id===id));
    else if(k==='zurueck'){ask=null;home();document.getElementById('n'+id)?.focus();}
    else{b.disabled=true;decide(id,k||null);}});
  if($('#plus'))$('#plus').onclick=()=>edit();
  if($('#people'))$('#people').onclick=people;
  root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>b.dataset.tab!==tab&&pick(b.dataset.tab));
  if($('#more'))$('#more').onclick=e=>{e.currentTarget.disabled=true;many+=10;load(true);};
  $('#out').onclick=()=>sb.auth.signOut();
  $('#del').onclick=()=>{$('#del').hidden=true;$('#sure').hidden=false;$('#yes-del').focus();};
  $('#no-del').onclick=()=>{$('#del').hidden=false;$('#sure').hidden=true;};
  $('#yes-del').onclick=async()=>{try{await rpc('delete_me');await sb.auth.signOut({scope:'local'});toast('Konto gelöscht');}catch(e){toast(why(e));}};
}
// Admins wechseln zwischen den Teams
async function pick(x){const old=tab,was=data;tab=x;open=ask=null;many=5;shown='';await load(true);if(data===was){tab=old;home();toast(TXT.net);}}
// Seite Mitglieder, nur für Admins
async function people(){
  person=null;show('people',T('t-people'));$('#toast').hidden=true;$('#back').onclick=()=>{home();load(true);};$('#q').oninput=list;
  try{const d=await rpc('people');if(view!=='people')return;if(!d){home();return toast(TXT.kein_admin);}folk=d;list();}
  catch(e){if(view==='people')$('#sum').textContent=why(e);}
}
const locked=(p,k)=>p.role==='globaladmin'?!p.me?TXT.globaladmin:k==='admin'?'Der Globaladmin darf immer alles.':'':p.me&&k==='admin'?TXT.selbst:'';
function list(){
  const q=$('#q').value.trim().toLowerCase(),hit=folk.filter(p=>!q||p.name.toLowerCase().includes(q)||String(p.number??'')===q),f=document.activeElement?.id;
  $('#sum').textContent=folk.length===1?'1 Person':`${folk.length} Personen`;$('#find').hidden=folk.length<8;
  $('#list').innerHTML=hit.map(p=>{
    const g=p.role==='globaladmin',box=(k,label,on,sub='')=>fill(T('k-'+(on?1:0)),{KEY:k,LABEL:label,SUB:sub,LOCK:!!locked(p,k)});
    return fill(T(person===p.id?'p-open':'p-row'),{ID:p.id,SQ:fill(T('sq-'+p.teams[0]),{NUM:p.number??'–'}),NAME:esc(p.name)+(p.me?' (du)':''),INFO:[teamsOf(p.teams),g?'Globaladmin':p.roles.includes('admin')&&'Admin',p.roles.includes('coach')&&'Coach'].filter(Boolean).join(', '),
      TEAMS:box('black','Team Black',p.teams.includes('black'))+box('white','Team White',p.teams.includes('white')),
      ROLES:box('coach','Coach',p.roles.includes('coach'),'Erstellt Trainings im eigenen Team, sagt sie zu oder ab.')+box('admin',g?'Globaladmin':'Admin',g||p.roles.includes('admin'),'Darf alles in beiden Teams und vergibt Rollen.')});
  }).join('')||'<p style="margin:8px 2px">Niemand gefunden.</p>';
  if(f)document.getElementById(f)?.focus();
  $('#list').querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{person=person===b.dataset.p?null:b.dataset.p;list();});
  $('#list').querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>mark(folk.find(p=>p.id===person),b.dataset.k));
}
async function mark(p,k){
  const no=locked(p,k),f=TEAM[k]?'teams':'roles',a=p[f].includes(k)?p[f].filter(x=>x!==k):[...p[f],k];
  if(no)return toast(no);if(f==='teams'&&!a.length)return toast(TXT.ohne_team);
  $('#list').querySelectorAll('[data-k]').forEach(b=>b.disabled=true);
  try{const r=await rpc('set_person',{person:p.id,p_teams:p.teams,p_roles:p.roles,['p_'+f]:a});toast(r==='ok'?'Gespeichert.':TXT[r]||r);const d=await rpc('people');if(!d&&view==='people')return home();folk=d||folk;}
  catch(e){toast(why(e));}
  if(view==='people')list();
}
// Formular für Coaches: ohne t ein neues Training, mit t ein bestehendes ändern
function edit(t){
  const list=data.trainings,o=t||list[list.length-1],today=iso(Date.now()),was=t&&iso(t.starts_at),answers=t?t.people.filter(p=>p.coming!=null).length:0,later=t?.later||0,mine=data.manages||[data.me.team];
  show('edit',fill(T('t-edit'),{TITLE:t?'Training ändern':'Training erstellen',TEAM:t||mine.length<2?fill(T('e-lock'),{NAME:TEAM[t?t.team||data.me.team:mine[0]]}):T('e-team'),CTA:t?'Speichern':'Veröffentlichen',SUB:later?T('e-sub'):'',REPEAT:t?'':T('e-rep'),DELETE:t?fill(T('e-del'),{ONE:later?'Nur dieses Training':'Endgültig löschen',ALL:later?fill(T('e-all'),{ALLTXT:later===1?'Dieses und das spätere der Serie':`Dieses und die ${later} späteren der Serie`}):''}):''}));
  $('#toast').hidden=true;
  const f=$('form').elements,cta=$('form [type=submit] span'),weeks=()=>f.rep?.checked&&f.last.value>=f.day.value&&f.day.value?Math.floor((new Date(f.last.value)-new Date(f.day.value))/6048e5)+1:1;
  f.day.min=today;f.day.value=was||plus(today,1);f.from.value=o?HM(o.starts_at):'19:30';f.to.value=o?HM(o.ends_at):'21:00';f.place.value=o?o.place:'';
  if(f.team)f.team.value=tab||data.me.team;
  const set=(i,x)=>{const n=$(i);if(n.textContent!==x)n.textContent=x;n.hidden=!x;};
  const upd=()=>{
    const d=f.day.value,from=f.from.value,rep=!!f.rep?.checked,before=from<'18:00',close=d&&plus(d,before?-1:0),over=d&&from&&`${close} 12:00`<=`${today} ${HM(Date.now())}`,n=weeks();
    set('#h-day',d?`${weekday(d)}${d===today?', heute':d===plus(today,1)?', morgen':''}`:'');
    set('#h-moved',t&&d&&d!==was&&answers?`Neues Datum: ${answers===1?'Die bisherige Antwort wird':`Die ${answers} bisherigen Antworten werden`} gelöscht, das Team muss sich neu an- oder abmelden.`:'');
    if(f.rep){$('#rep-box').hidden=!rep;$('#rep-box').style.display=rep?'flex':'none';f.last.min=d;if(rep&&!f.last.value&&d)return f.last.value=plus(d,63),upd();set('#h-last',rep&&d&&f.last.value>=d?`Jeden ${weekday(d)}, ${n===1?'1 Training':`${n} Trainings`}. Das letzte ist am ${short(plus(d,7*(n-1)))}`:'');cta.textContent=n>1?`${n} Trainings veröffentlichen`:'Veröffentlichen';}
    set('#h-close',!d||!from?'':over?`Achtung: Der Anmeldeschluss am ${short(close)} um 12:00 ist schon vorbei. Das Team kann für diesen Tag nicht mehr antworten.`:n>1?`Das Team kann sich jeweils bis 12:00 am ${before?'Vortag':'Trainingstag'} an- oder abmelden.`:`Das Team kann sich bis ${short(close)}, 12:00 an- oder abmelden.`);
    $('#h-close').style.color=over?'#C2231B':'';
  };
  $('form').oninput=$('form').onchange=upd;upd();
  $('#close').onclick=home;
  submit(async()=>{
    const d=f.day.value,a={p_day:d,p_from:f.from.value,p_to:f.to.value,p_place:f.place.value.trim()},rep=f.rep?.checked,bad=!d||!a.p_from||!a.p_to?'fehlt':a.p_to<=a.p_from?'zeit':a.p_place.length<2?'ort':`${d} ${a.p_from}`<=`${today} ${HM(Date.now())}`?'vergangen':rep&&!(f.last.value>=d)?'letztes':'';
    if(bad)return say(TXT[bad]);
    const r=t?{r:await rpc('change_training',{training:t.id,...a})}:await rpc(data.manages?'add_trainings_for':'add_trainings',{...data.manages&&{p_team:f.team?f.team.value:mine[0]},...a,p_last:rep?f.last.value:null}),n=weeks();
    if(r.r!=='ok')return say(TXT[r.r]||r.r);
    if(tab&&f.team)tab=f.team.value;
    await load();toast(t?'Gespeichert.':r.n===1&&n===1?'Training veröffentlicht.':r.n<n?`${r.n} von ${n} Trainings veröffentlicht. Die anderen gab es schon.`:`${r.n} Trainings veröffentlicht.`);
  });
  if(t){
    const box=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
    $('#del-t').onclick=()=>box(true);$('#del-no').onclick=()=>box(false);
    const kill=all=>async e=>{const b=e.currentTarget;b.disabled=true;say('');try{const r=await rpc('remove_training',{training:t.id,later:all});if(r.r!=='ok')say(TXT[r.r]||r.r);else{await load();toast(r.n===1?'Training gelöscht.':`${r.n} Trainings gelöscht.`);}}catch(x){say(why(x));}b.disabled=false;};
    $('#del-1').onclick=kill(false);if(later)$('#del-n').onclick=kill(true);
  }
}
async function decide(id,what){
  try{const r=await rpc('decide',{training:id,what});toast(r==='ok'?DONE[what]||'Absage zurückgenommen.':TXT[r]||r);}catch(e){toast(why(e));}
  ask=null;shown='';await load(true);if(!shown&&view==='home')home();
}
async function vote(id,c){try{const r=await rpc('vote',{training:id,is_coming:c});if(r!=='ok')toast(TXT[r]||r);}catch(e){toast(why(e));}await load(true);}
async function load(quiet){
  const who=session?.user?.id;
  try{const get=()=>boss(data)&&tab?rpc('overview_team',{p_team:tab,how_many:many}):many>5?rpc('overview_more',{how_many:many}):rpc('overview');let d=await get();if(session?.user?.id!==who)return;
    if(!boss(d))tab=null;else if(!tab){tab=d.me.team;if(d.me.teams.length>1){data=d;d=await get();if(session?.user?.id!==who)return;}}
    data=d;if(!d.me){if(view!=='t-join')join();}else if(quiet&&view!=='home')return;else if(!(quiet&&view==='home'&&(!$('#sure')?.hidden||shown===JSON.stringify(d))))home();}
  catch(e){if(!quiet){show('err',T('t-err'));say(why(e));$('#again').onclick=()=>load();$('#out').onclick=()=>sb.auth.signOut({scope:'local'});}}
}
if(!ready)show('setup',T('t-setup'));
else{
  // die Liste bleibt aktuell, auch wenn andere etwas antippen
  timer=setInterval(()=>{if(session&&view==='home'&&!document.hidden)load(true);},8000);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(session&&view==='home')load(true);fresh();});
  // Der Browser behält die Seite bis zu 10 Minuten, und auf dem Home-Bildschirm gibt es kein Neuladen. Darum prüft die App
  // beim Öffnen selbst: Zur neuesten Version liegt eine Datei stand-….txt auf dem Server. Fehlt die zu dieser Seite, ist sie alt.
  const fresh=async first=>{
    try{
      const r=await fetch(`stand-${document.documentElement.dataset.stand}.txt`,{method:'HEAD',cache:'no-store'});
      if(r.status!==404||ask!=null||!(view==='home'||first&&![...root.querySelectorAll('input')].some(i=>i.type!=='radio'&&i.value)))return;
      if(Date.now()-(+sessionStorage.getItem('bb-neu')||0)<6e4)return;
      sessionStorage.setItem('bb-neu',Date.now());await fetch(location.href,{cache:'reload'});location.reload();
    }catch(x){}
  };
  fresh(true);
  sb.auth.onAuthStateChange((ev,s)=>{const was=session?.user?.id;session=s;setTimeout(()=>{if(!s){data=null;open=ask=null;shown='';many=5;tab=folk=null;login();}else if(was!==s.user.id)load();},0);});
}
