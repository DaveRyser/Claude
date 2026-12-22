// «Bist du ein Mensch?» mit Cloudflare Turnstile. Aktiv nur, wenn in config.json unter «captcha» der öffentliche Schlüssel (Sitekey) steht.
// Ist CAPTCHA in Supabase eingeschaltet, verlangt Supabase den Nachweis beim Anmelden, beim Konto erstellen, bei «Passwort vergessen» und bei
// «Code nochmals schicken». Darum zuerst die App mit dem Schlüssel online stellen, erst danach in Supabase einschalten.
const KEY=CONFIG.captcha||'',SRC='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let lib;
const script=()=>lib??=new Promise((ok,no)=>{const s=document.createElement('script');s.src=SRC;s.async=true;s.onload=ok;s.onerror=()=>{lib=null;s.remove();no({code:'captcha_failed'});};document.head.append(s);});
// Holt einen Nachweis für genau eine Anfrage. Meistens sieht man nichts davon, sonst erscheint die Prüfung vor dem Button.
export async function human(before){
  if(!KEY)return undefined;
  await script();
  const box=document.createElement('div');box.className='mensch';before?.before(box);
  let id;const weg=()=>{try{window.turnstile.remove(id);}catch(e){}box.remove();};
  try{
    return await new Promise((ok,no)=>{
      const fail=()=>{no({code:'captcha_failed'});return true;};
      id=window.turnstile.render(box,{sitekey:KEY,language:'de',theme:'light',size:'flexible',appearance:'interaction-only',callback:ok,'error-callback':fail,'timeout-callback':fail,'unsupported-callback':fail});
      if(id==null)fail();
    });
  }finally{weg();}
}
