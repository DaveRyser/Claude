// Zwei-Faktor für Admins: einrichten, den Code nach dem Passwort eingeben, und den Code beim neuen Passwort
import {$,T,byId,sb,S,why,say,toast,hush,submit,root,shut} from './hilfe.js';
import {draw,load} from '../app.js';
import {show} from './anmelden.js';

const six=s=>{const c=String(s||'').replace(/\s/g,'');return /^\d{6}$/.test(c)?c:'';};
const ONLY='Gib die 6 Ziffern aus der App ein.';
// die eingerichtete Authenticator-App dieser Person
async function factor(){const {data,error}=await sb.auth.mfa.listFactors();if(error)throw error;return data.totp[0]||null;}
export async function verify(code){const f=await factor();if(!f)throw {message:'Für dieses Konto ist keine Authenticator-App eingerichtet.'};const {error}=await sb.auth.mfa.challengeAndVerify({factorId:f.id,code});if(error)throw error;}

// Schwarzer Bildschirm nach dem Passwort. «Jetzt nicht»: weiter wie ein Mitglied, bis die App das nächste Mal startet.
export function askCode(to){
  show('zf',T('zf-code'));document.body.classList.add('dunkel');byId('zcode').focus();
  submit(async f=>{const c=six(f.zcode);if(!c)return say(ONLY);await verify(c);S.skip=false;if(to)S.page=to;await load();toast('Bestätigt.');});
  $('#zf-later').onclick=()=>{S.skip=true;draw(true);};
}

// Einrichten: Schlüssel in die Authenticator-App, dann einmal einen Code eingeben
const svg=q=>{let s=String(q||'').replace(/^data:image\/svg\+xml;(charset=)?utf-8,/,'');if(!/^\s*</.test(s))try{s=decodeURIComponent(s);}catch(e){}return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);};
export async function setup(to){
  S.view='form';hush();shut();root.innerHTML=T('zf-neu');scrollTo(0,0);
  const back=()=>{if(to)S.page=to;draw(true);},form=$('form');$('#close').onclick=back;form.onsubmit=e=>e.preventDefault();
  let neu;
  try{
    const {data:l,error:e1}=await sb.auth.mfa.listFactors();if(e1)throw e1;
    if(l.totp.length){toast('Zwei-Faktor ist schon eingerichtet.');return load();}
    // angefangene, nie bestätigte Einrichtungen aufräumen, sonst nimmt Supabase keine neue an
    for(const f of l.all.filter(f=>f.status!=='verified'))await sb.auth.mfa.unenroll({factorId:f.id});
    const {data,error}=await sb.auth.mfa.enroll({factorType:'totp',issuer:'Blackbucks',friendlyName:'App '+Date.now().toString(36)});if(error)throw error;neu=data;
  }catch(e){if(byId('zf-wait'))byId('zf-wait').textContent=why(e);return;}
  if(!byId('zf-teile'))return; // inzwischen geschlossen
  byId('zf-wait').hidden=true;byId('zf-teile').hidden=false;byId('zf-app').href=neu.totp.uri;byId('zf-qr').src=svg(neu.totp.qr_code);
  byId('zf-key').textContent=neu.totp.secret.replace(/(.{4})(?=.)/g,'$1 ');
  $('#zf-copy').onclick=async()=>{try{await navigator.clipboard.writeText(neu.totp.secret);toast('Schlüssel kopiert.');}catch(x){const r=document.createRange();r.selectNodeContents(byId('zf-key'));getSelection().removeAllRanges();getSelection().addRange(r);toast('Schlüssel markiert. Jetzt kopieren.');}};
  submit(async f=>{const c=six(f.zcode);if(!c)return say(ONLY);const {error}=await sb.auth.mfa.challengeAndVerify({factorId:neu.id,code:c});if(error)throw error;S.skip=false;if(to)S.page=to;await load();toast('Zwei-Faktor ist eingerichtet.');});
}
