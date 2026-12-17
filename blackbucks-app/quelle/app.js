// Blackbucks-App: Anmeldung, Reiter und Laden der Daten. Der Rest steht in teile/.
import {$,$$,T,byId,fill,ready,sb,rpc,S,reset,TXT,why,say,submit,root,shut,teams,mine,boss,coachy,pickTeam} from './teile/hilfe.js';
import {training,bindCards} from './teile/training.js';
import {start,kontakt,info,ordner,bindProfil} from './teile/seiten.js';
import {kalender,bindEvents} from './teile/kalender.js';
import {bindLate} from './teile/personen.js';
import {paint,tidy,forget} from './teile/fotos.js';
import {admin,loadFolk} from './teile/admin.js';

// ---- Reiter: Mitglieder 5, Coaches dazu Ordner, Admins dazu Admin ----------------
const PAGES={start,training,kalender,ordner,info,kontakt,admin},nav=$('#nav');
const tabsOf=d=>['start','training','kalender',coachy(d.me)&&'ordner','info','kontakt',boss(d)&&'admin'].filter(Boolean);
const keep=p=>{try{p?sessionStorage.setItem('bb-reiter',p):sessionStorage.removeItem('bb-reiter');}catch(e){}};
function bar(tabs){
  const on=tabs&&tabs.join();document.body.classList.toggle('tabs',!!tabs);nav.hidden=!tabs;if(!tabs)return nav.dataset.on='';
  if(nav.dataset.on!==on){nav.dataset.on=on;nav.className=tabs.length>6?'eng':'';nav.innerHTML=tabs.map(k=>T('n-'+k)).join('');nav.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));}
  nav.querySelectorAll('[data-go]').forEach(b=>b.dataset.go===S.page?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
}
// den offenen Reiter zeichnen; top: wieder oben anfangen
export function draw(top){
  const tabs=tabsOf(S.data);if(!tabs.includes(S.page))S.page='start';
  const y=S.view==='app'&&!top?scrollY:0,f=document.activeElement?.id;
  S.view='app';S.shown=JSON.stringify(S.data);keep(S.page);
  root.innerHTML=PAGES[S.page].html();bar(tabs);PAGES[S.page].bind();bindCards();bindEvents();bindLate();bindProfil();paint();
  scrollTo(0,y);if(f&&f!=='app')byId(f)?.focus({preventScroll:true});
}
function go(p){S.page=p;S.cal='events';S.open=S.ask=S.rm=S.ev=S.eask=S.who=null;draw(true);load(true);if(p==='admin')loadFolk();}

// ---- Anmelden, Konto erstellen, beitreten -----------------------------------------
const show=(v,h)=>{S.view=v;shut();bar();root.innerHTML=h;scrollTo(0,0);};
const form=(v,run)=>{show(v,T(v));submit(run);};
function login(){form('t-login',async f=>{const {error}=await sb.auth.signInWithPassword({email:f.email.trim(),password:f.pw});if(error)throw error;});$('#to-signup').onclick=signup;}
function signup(){form('t-signup',async f=>{if(f.pw.length<8)return say(TXT.weak);const {data:d,error}=await sb.auth.signUp({email:f.email.trim(),password:f.pw});if(error)throw error;if(!d.session)say(TXT.mail,false);});$('#to-login').onclick=login;}
function join(){
  const keys=teams().map(t=>t.key);show('t-join',fill(T('t-join'),{TEAM:pickTeam('Team',keys,keys[0])}));
  submit(async f=>{const n=f.name.trim(),z=f.number.trim();if(n.length<2||n.length>40)return say(TXT.name);if(z&&!/^\d{1,2}$/.test(z))return say(TXT.number);
    const r=await rpc('join_club',{code:f.code,my_name:n,my_number:z?+z:null,my_team:f.team});if(r!=='ok')return say(TXT[r]||r);await load();});$('#out').onclick=()=>sb.auth.signOut();}

// ---- Daten laden. quiet: im Hintergrund, zeichnet nur neu, wenn sich etwas geändert hat ----
const LIVE=['start','training','kalender','kontakt'];
export async function load(quiet){
  const who=S.session?.user?.id,gone=()=>S.session?.user?.id!==who;
  try{
    const team=()=>rpc('overview_team',{p_team:S.team,how_many:S.many});
    let d=await(S.team?team():S.many>5?rpc('overview_more',{how_many:S.many}):rpc('overview'));if(gone())return;
    if(!boss(d))S.team=null;
    else{
      const keys=(d.teams||teams()).map(t=>t.key),old=S.team;
      if(!keys.includes(S.team))S.team=mine(d.me)[0]||keys[0];
      // die erste Liste enthält alle eigenen Teams, Admins sehen aber immer eines allein
      if(old?old!==S.team:mine(d.me).length!==1){d=await team();if(gone())return;}
    }
    const tabs=S.data?.me&&tabsOf(S.data).join();if(!S.data&&d.me)tidy(d);S.data=d;
    if(!d.me){if(S.view!=='t-join')join();return;}
    if(quiet){
      if(S.view!=='app')return;
      if(LIVE.includes(S.page)?S.shown===JSON.stringify(d):tabs===tabsOf(d).join())return paint();
    }
    draw(!quiet);if(S.page==='admin'&&!S.folk)loadFolk();
  }catch(e){if(!quiet){show('err',T('t-err'));say(why(e));$('#again').onclick=()=>load();$('#out').onclick=()=>sb.auth.signOut({scope:'local'});}}
}

if(!ready)show('setup',T('t-setup'));
else{
  // die Anzeige bleibt aktuell, auch wenn andere etwas antippen
  setInterval(()=>{if(S.session&&S.view==='app'&&!document.hidden)load(true);},8000);
  // Der Browser behält die Seite bis zu 10 Minuten, und auf dem Home-Bildschirm gibt es kein Neuladen. Darum prüft die App
  // beim Öffnen selbst: Zur neuesten Version liegt eine Datei stand-….txt auf dem Server. Fehlt die zu dieser Seite, ist sie alt.
  const fresh=async first=>{
    try{
      const r=await fetch(`stand-${document.documentElement.dataset.stand}.txt`,{method:'HEAD',cache:'no-store'});
      const busy=S.ask!=null||S.rm||Object.keys(S.drafts).length||$$('#app input').some(i=>i.type!=='radio'&&i.value);
      if(r.status!==404||busy||!(S.view==='app'||first))return;
      if(Date.now()-(+sessionStorage.getItem('bb-neu')||0)<6e4)return;
      sessionStorage.setItem('bb-neu',Date.now());await fetch(location.href,{cache:'reload'});location.reload();
    }catch(x){}
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(S.session&&S.view==='app')load(true);fresh();});
  fresh(true);
  try{S.page=sessionStorage.getItem('bb-reiter')||'start';}catch(e){}
  sb.auth.onAuthStateChange((ev,s)=>{const was=S.session?.user?.id;S.session=s;setTimeout(()=>{if(!s){if(was){keep();forget();}const p=was?'start':S.page;reset();S.page=p;login();}else if(was!==s.user.id)load();},0);});
}
