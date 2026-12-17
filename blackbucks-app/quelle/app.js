import {createClient} from '@supabase/supabase-js';
const $=s=>document.querySelector(s),root=$('#app'),T=id=>document.getElementById(id).innerHTML;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fill=(h,o)=>h.replace(/%%(\w+)%%/g,(m,k)=>o[k]??'');
const ready=CONFIG.url&&CONFIG.key,sb=ready&&createClient(CONFIG.url,CONFIG.key);
let session=null,data=null,view='',open=null,ask=null,shown='',timer;
const TXT={net:'Keine Verbindung. Prüf dein Internet und versuch es nochmals.',login:'E-Mail oder Passwort stimmt nicht.',exists:'Mit dieser E-Mail gibt es schon ein Konto. Melde dich an.',weak:'Das Passwort braucht mindestens 8 Zeichen.',mail:'Schau in dein Postfach und bestätige zuerst deine E-Mail.',rate:'Zu viele Versuche. Warte kurz und versuch es nochmals.',falsch:'Das Vereinspasswort stimmt nicht.',zu_viele:'Zu viele Fehlversuche. Versuch es in einer Stunde nochmals.',zu_spaet:'Nach 12:00 geht das nicht mehr. Schreib dem Coach.',abgesagt:'Dieses Training ist abgesagt.',kein_coach:'Das kann nur ein Coach.',vorbei:'Das Training hat schon angefangen.',nicht_gefunden:'Dieses Training gibt es nicht mehr.',name:'Trag deinen Namen ein (2 bis 40 Zeichen).',number:'Die Trikotnummer geht von 0 bis 99.'};
const why=e=>{const c=e?.code||'',m=e?.message||'';if(c==='invalid_credentials')return TXT.login;if(c==='user_already_exists'||c==='email_exists')return TXT.exists;if(c==='weak_password')return TXT.weak;if(c==='email_not_confirmed')return TXT.mail;if(/rate/.test(c)||e?.status===429)return TXT.rate;if(/fetch|network|load failed/i.test(m))return TXT.net;return 'Das hat nicht geklappt: '+(m||'unbekannter Fehler');};
const say=(t,bad)=>{const m=$('#msg');if(m){m.textContent=t;m.hidden=!t;m.style.background=bad===false?'#CDEFD4':'#FBE1DE';}};
const toast=t=>{const b=$('#toast');b.textContent=t;b.hidden=false;clearTimeout(b.t);b.t=setTimeout(()=>b.hidden=true,3500);};
const show=(v,h)=>{view=v;root.innerHTML=h;scrollTo(0,0);};
const rpc=async(f,a)=>{const {data,error}=await sb.rpc(f,a);if(error)throw error;return data;};
const form=(v,run)=>{show(v,T(v));$('form').onsubmit=async e=>{e.preventDefault();const b=$('form [type=submit]');say('');b.disabled=true;try{await run(Object.fromEntries(new FormData(e.target)));}catch(x){say(why(x));}finally{b.disabled=false;}};};
const DAY=(d,o)=>new Intl.DateTimeFormat('de-CH',{timeZone:'Europe/Zurich',...o}).format(new Date(d)),HM=d=>DAY(d,{hour:'2-digit',minute:'2-digit'});

function login(){form('t-login',async f=>{const {error}=await sb.auth.signInWithPassword({email:f.email.trim(),password:f.pw});if(error)throw error;});$('#to-signup').onclick=signup;}
function signup(){form('t-signup',async f=>{if(f.pw.length<8)return say(TXT.weak);const {data:d,error}=await sb.auth.signUp({email:f.email.trim(),password:f.pw});if(error)throw error;if(!d.session)say(TXT.mail,false);});$('#to-login').onclick=login;}
function join(){form('t-join',async f=>{const n=f.name.trim(),z=f.number.trim();if(n.length<2||n.length>40)return say(TXT.name);if(z&&!/^\d{1,2}$/.test(z))return say(TXT.number);
  const r=await rpc('join_club',{code:f.code,my_name:n,my_number:z?+z:null,my_team:f.team});if(r!=='ok')return say(TXT[r]||r);await load();});$('#out').onclick=()=>sb.auth.signOut();}

const chips=(a,l)=>a.length?`<h3 class="gh">${l}: ${a.length}</h3><div class="chips">${a.map(p=>`<div class="chip"><b>${p.number??'–'}</b><span>${esc(p.name)}</span></div>`).join('')}</div>`:'';
const ST={offen:'open',statt:'on',wartet:'wait',abgesagt:'off'},ROLE={coach:'Coach',admin:'Admin',globaladmin:'Globaladmin'},DONE={zugesagt:'Zugesagt. Dein Team sieht «findet statt».',abgesagt:'Abgesagt. Dein Team sieht es in der App.'};
function home(){
  const m=data.me,coach=!!ROLE[m.role],team=m.team==='white'?'Team White':'Team Black',cards=data.trainings.map(t=>{
    const yes=t.people.filter(p=>p.coming===true),no=t.people.filter(p=>p.coming===false),wait=t.people.filter(p=>p.coming==null),n=yes.length;
    const st=ST[t.status]||(t.open?'open':n>=10?'on':'wait'),v=st==='off'?2:t.mine===true?1:t.mine===false?0:2,can=coach&&t.before_start;
    const d={ID:t.id,DOW:DAY(t.starts_at,{weekday:'short'}).replace('.',''),DAY:DAY(t.starts_at,{day:'numeric'}).replace('.',''),MON:DAY(t.starts_at,{month:'short'}).replace('.',''),PLACE:esc(t.place),TIME:`${HM(t.starts_at)} bis ${HM(t.ends_at)}`,TEAM:team,N:n,EXP:open===t.id,WHO:open===t.id?`<div class="who">${chips(yes,'Dabei')}${chips(no,'Nicht dabei')}${chips(wait,'Noch keine Antwort')}</div>`:'',PCT:Math.min(100,n*10),MISS:n?n===9?'Es fehlt 1 bis 10.':`Es fehlen ${10-n} bis 10.`:'Noch hat niemand zugesagt.'};
    d.DATE=`${d.DOW} ${d.DAY}. ${d.MON}`;
    // unten an der Karte: wer kommt, und für Coaches die Knöpfe
    const part=can&&ask===t.id&&st!=='off'?['f-sure']:can&&st==='wait'?['f-ask']:st==='off'?coach?['f-who',can&&'f-undo']:[]:['f-who',can&&'f-cancel'];
    d.FOOT=part.filter(Boolean).map(k=>fill(T(k),d)).join('');
    return fill(T(`c-${st}-${v}`),d);}).join('');
  const y=scrollY,same=view==='home',f=document.activeElement?.id;view='home';shown=JSON.stringify(data);
  root.innerHTML=fill(T('t-home'),{HEAD:fill(T(coach?'h-coach':'h-member'),{NAME:esc(m.name.split(' ')[0]),NUM:m.number??'–',ROLE:`${ROLE[m.role]}, ${team}`}),CARDS:cards||'<p>Im Moment ist kein Training geplant.</p>'});scrollTo(0,same?y:0);if(f)document.getElementById(f)?.focus();
  root.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>vote(+b.dataset.id,b.dataset.v==='1'));
  root.querySelectorAll('[data-who]').forEach(b=>b.onclick=()=>{open=open===+b.dataset.who?null:+b.dataset.who;home();});
  root.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{const id=+b.dataset.id,k=b.dataset.act;
    if(k==='fragen'){ask=id;home();document.getElementById('z'+id)?.focus();}
    else if(k==='zurueck'){ask=null;home();document.getElementById('n'+id)?.focus();}
    else{b.disabled=true;decide(id,k||null);}});
  $('#out').onclick=()=>sb.auth.signOut();
  $('#del').onclick=()=>{$('#del').hidden=true;$('#sure').hidden=false;$('#yes-del').focus();};
  $('#no-del').onclick=()=>{$('#del').hidden=false;$('#sure').hidden=true;};
  $('#yes-del').onclick=async()=>{try{await rpc('delete_me');await sb.auth.signOut({scope:'local'});toast('Konto gelöscht');}catch(e){toast(why(e));}};
}
async function decide(id,what){
  try{const r=await rpc('decide',{training:id,what});toast(r==='ok'?DONE[what]||'Absage zurückgenommen.':TXT[r]||r);}catch(e){toast(why(e));}
  ask=null;shown='';await load(true);if(!shown&&view==='home')home();
}
async function vote(id,c){try{const r=await rpc('vote',{training:id,is_coming:c});if(r!=='ok')toast(TXT[r]||r);}catch(e){toast(why(e));}await load(true);}
async function load(quiet){
  const who=session?.user?.id;
  try{const d=await rpc('overview');if(session?.user?.id!==who)return;data=d;if(!d.me){if(view!=='t-join')join();}else if(!(quiet&&view==='home'&&(!$('#sure')?.hidden||shown===JSON.stringify(d))))home();}
  catch(e){if(!quiet){show('err',T('t-err'));say(why(e));$('#again').onclick=()=>load();$('#out').onclick=()=>sb.auth.signOut({scope:'local'});}}
}
if(!ready)show('setup',T('t-setup'));
else{
  // die Liste bleibt aktuell, auch wenn andere etwas antippen
  timer=setInterval(()=>{if(session&&view==='home'&&!document.hidden)load(true);},8000);
  document.addEventListener('visibilitychange',()=>{if(session&&view==='home'&&!document.hidden)load(true);});
  sb.auth.onAuthStateChange((ev,s)=>{const was=session?.user?.id;session=s;setTimeout(()=>{if(!s){data=null;open=ask=null;shown='';login();}else if(was!==s.user.id)load();},0);});
}
