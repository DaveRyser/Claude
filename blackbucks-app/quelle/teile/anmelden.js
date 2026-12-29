// Anmelden, Konto erstellen, Passwort vergessen, beitreten. Codes kommen per E-Mail und werden hier eingetippt.
import {$,$$,T,byId,esc,fill,sb,rpc,S,TXT,why,say,toast,submit,root,shut,teams,names,pickTeam,privacy,erklaerung,sheet} from './hilfe.js';
import {bar,load,seen,draw} from '../app.js';
import {verify} from './zweifaktor.js';
import {bindSprache} from './sprache.js';
export const DS_STAND='29. Dezember 2026';

export const show=(v,h)=>{S.view=v;shut();bar();document.body.classList.remove('dunkel');root.innerHTML=h;scrollTo(0,0);privacy();bindSprache();};
const form=(v,o,run)=>{show(v,fill(T(v),o));submit(run);};
const mail=f=>f.email.trim(),digits=f=>f.code.replace(/\s/g,''),isCode=c=>/^\d{6,10}$/.test(c),must=({error})=>{if(error)throw error;};
// «Code nochmals schicken»: höchstens einmal pro Minute
const again=run=>{$('#nochmals').onclick=async e=>{const b=e.currentTarget;b.disabled=true;say('');try{await run();say('Ein neuer Code ist unterwegs.',false);}catch(x){say(why(x));}setTimeout(()=>b.disabled=false,5000);};};

// note: abgemeldet, weil die App 10 Minuten nicht benutzt wurde
export function login(m='',note=false){
  form('t-login',{},async f=>{seen();const {error}=await sb.auth.signInWithPassword({email:mail(f),password:f.pw});if(error?.code==='email_not_confirmed')return confirm(mail(f));if(error)throw error;});
  if(typeof m==='string')byId('email').value=m;
  if(note===true)say('Zur Sicherheit abgemeldet: Du hast die App 10 Minuten nicht benutzt. Melde dich wieder an.',false);
  $('#to-signup').onclick=signup;$('#to-forgot').onclick=()=>forgot(byId('email').value.trim());
  $('#anmelde-info').onclick=()=>sheet('So funktioniert die Anmeldung',T('anmelde-info'));
}
function signup(){
  // Wer ein Konto erstellt, liest den Datenschutz. Ist er ganz unten angekommen, setzt die App den Haken. Supabase speichert dazu, welche Fassung es war.
  form('t-signup',{},async f=>{if(f.pw.length<8)return say(TXT.weak);if(!f.ds){lesen();return;}seen();const {data:d,error}=await sb.auth.signUp({email:mail(f),password:f.pw,options:{data:{datenschutz:DS_STAND}}});if(error)throw error;if(d.user?.identities?.length===0)return say(TXT.exists);if(!d.session)confirm(mail(f));});
  const box=byId('ds-ok');let gelesen=false;
  function lesen(){
    byId('ds-ok').focus({preventScroll:true}); // beim Schliessen geht es hier weiter
    sheet(/*@titel*/'Datenschutz\u00aderklärung',T('ds-oben')+erklaerung()+T('ds-ende'));const s=$('.sheet');
    const unten=()=>{if(gelesen||s.scrollHeight-s.scrollTop-s.clientHeight>40)return;gelesen=box.checked=true;byId('ds-hin').hidden=true;say('');};
    s.addEventListener('scroll',unten,{passive:true});requestAnimationFrame(unten); // passt alles auf den Bildschirm, gibt es nichts zu scrollen
  }
  byId('ds-lesen').onclick=lesen;
  // Den Haken von Hand setzen geht erst, wenn der Text gelesen ist. Vorher öffnet er ihn.
  box.onclick=e=>{if(box.checked&&!gelesen){e.preventDefault();lesen();}};
  $('#to-login').onclick=()=>login();
}
// Das neue Konto bestätigen. Das braucht es erst, wenn «Confirm email» in Supabase eingeschaltet ist.
function confirm(m){
  form('t-bestaetigen',{TEXT:`Wir haben dir einen Code an ${esc(m)} geschickt. Schau auch im Spam nach. Das braucht es nur einmal, danach meldest du dich mit E-Mail und Passwort an.`},async f=>{const c=digits(f);if(!isCode(c))return say(TXT.code);seen();must(await sb.auth.verifyOtp({email:m,token:c,type:'email'}));});
  again(async()=>must(await sb.auth.resend({type:'signup',email:m})));$('#to-login').onclick=()=>login(m);
}
function forgot(m){
  const send=async x=>must(await sb.auth.resetPasswordForEmail(x));
  form('t-vergessen',{},async f=>{const x=mail(f);if(!/.+@.+\..+/.test(x))return say('Gib deine E-Mail-Adresse ein.');await send(x);newPw(x,()=>send(x));});
  byId('email').value=m;$('#to-login').onclick=()=>login(byId('email').value.trim());
}
// Code und neues Passwort. Ohne m ist der Code schon geprüft, weil jemand auf den Link in einer E-Mail getippt hat.
// Mit zurueck: aus dem Profil, angemeldet. «Zurück» führt dann in die App.
export function newPw(m,send,zurueck){
  let ok=!m;
  form('t-neupw',{TEXT:zurueck?`Wir haben dir einen Code an ${esc(m)} geschickt. Schau auch im Spam nach.`:m?`Gibt es ein Konto mit ${esc(m)}, ist der Code unterwegs. Schau auch im Spam nach.`:'Wähle ein neues Passwort für dein Konto.'},async f=>{
    const c=ok?'':digits(f);if(!ok&&!isCode(c))return say(TXT.code);if(f.pw.length<8)return say(TXT.weak);
    S.hold=true;
    try{
      if(!ok){seen();must(await sb.auth.verifyOtp({email:m,token:c,type:'recovery'}));ok=true;$('#code-teil').hidden=$('#nochmals').hidden=true;}
      // Wer Zwei-Faktor eingerichtet hat, braucht zuerst den Code aus der Authenticator-App
      if(!$('#zf-teil').hidden){const z=String(f.zcode||'').replace(/\s/g,'');if(!/^\d{6}$/.test(z))return say('Gib die 6 Ziffern aus der Authenticator-App ein.');await verify(z);$('#zf-teil').hidden=true;}
      const r=await sb.auth.updateUser({password:f.pw});
      if(r.error?.code==='insufficient_aal'){$('#zf-teil').hidden=false;byId('zcode').focus();return say('Du hast Zwei-Faktor eingerichtet. Gib zuerst den Code aus deiner Authenticator-App ein.');}
      must(r);await sb.auth.signOut({scope:'others'}).catch(()=>{});
    }finally{S.hold=false;}
    await load();toast('Neues Passwort gespeichert.');
  });
  byId('konto').value=m||S.session?.user?.email||'';$('#code-teil').hidden=$('#nochmals').hidden=ok;if(send)again(send);
  $('#to-login').onclick=()=>ok?sb.auth.signOut({scope:'local'}):login(m); // nach dem Abmelden zeigt app.js das Anmelden
  if(zurueck){$('#to-login').textContent='Zurück';$('#to-login').onclick=zurueck;}
}
// Im Profil: ein Code an die eigene E-Mail-Adresse, dann ein neues Passwort
export async function pwReset(b){
  const m=S.session?.user?.email;if(!m)return;
  const send=async()=>must(await sb.auth.resetPasswordForEmail(m));
  b.disabled=true;
  try{await send();}catch(e){b.disabled=false;return toast(why(e));}
  newPw(m,send,()=>draw(true));
}
export function join(){
  // Ab Schritt 30 geht es auch ohne Team. Dann ist nichts vorgewählt, sonst landet jemand aus Versehen im ersten.
  const keys=teams().map(t=>t.key),offen=!!S.data?.offen;
  form('t-join',{TEAM:pickTeam('Team',keys,offen?null:keys[0],offen),OFFEN:offen?T('team-offen'):''},async f=>{const n=f.name.trim(),z=f.number.trim();if(n.length<2||n.length>40)return say(TXT.name);if(z&&!/^\d{1,2}$/.test(z))return say(TXT.number);
    if(f.team==null)return say('Wähle dein Team oder «Noch offen».');
    const r=await rpc('join_club',{code:f.code,my_name:n,my_number:z?+z:null,my_team:f.team||null});
    if(r==='konto_weg')return removed();
    // «wartet»: ab Schritt 23 gibt zuerst ein Admin die Person frei. Das Tutorial kommt danach.
    if(r!=='ok'&&r!=='wartet')return say(TXT[r]||r);
    try{localStorage.setItem('bb-tutorial',S.session.user.id);}catch(e){}await load();});
  $('#out').onclick=()=>sb.auth.signOut({scope:'local'});
}
// Wartet auf die Freigabe: nur dieser Bildschirm. Die App schaut alle 20 Sekunden nach, später jede Minute, und geht nach der Freigabe von selbst weiter.
export function wait(){
  const a=S.data.antrag;
  show('wartet',fill(T('wartet'),{NAME:esc(a.name),INFO:esc([a.number!=null&&'Nummer '+a.number,a.team?names([a.team]):'Team noch offen'].filter(Boolean).join(', '))}));
  document.body.classList.add('dunkel');
  $('#out').onclick=()=>sb.auth.signOut({scope:'local'});
  const ask=v=>{$('#w-sure').hidden=!v;$('#w-links').hidden=v;$(v?'#w-no':'#w-weg').focus();if(v)$('#w-sure').scrollIntoView({block:'nearest'});};
  $('#w-weg').onclick=()=>ask(true);$('#w-no').onclick=()=>ask(false);
  $('#w-yes').onclick=async e=>{const b=e.currentTarget;b.disabled=true;
    try{const r=await rpc('delete_me');if(r&&r!=='ok'){await load();return;}try{localStorage.removeItem('bb-tutorial');}catch(x){}await sb.auth.signOut({scope:'local'});toast('Anmeldung zurückgezogen, Konto gelöscht.');}
    catch(x){toast(why(x));b.disabled=false;}};
}
// Das Konto gibt es nicht mehr: abgelehnt oder ganz gelöscht. Zurück zum Anmelden, mit einem Hinweis.
export function removed(){S.weg=true;try{localStorage.removeItem('bb-tutorial');}catch(e){}return sb.auth.signOut({scope:'local'});}
