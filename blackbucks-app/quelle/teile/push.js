// Push-Nachrichten auf diesem Handy: ein- und ausschalten, beim Start auffrischen, beim Abmelden entfernen.
// Verschickt werden sie von der Funktion «push» bei Supabase. Auf dem iPhone geht das nur aus der App auf dem Home-Bildschirm (ab iOS 16.4).
import {rpc,S} from './hilfe.js';

const PREF='bb-push',LATER='bb-push-spaeter';
const get=k=>{try{return localStorage.getItem(k);}catch(e){return null;}},put=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v);}catch(e){}};
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),c=>c.charCodeAt(0));
export const v14=()=>(S.data?.me?.db||0)>=14;
const ios=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
const home=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
export const supported=()=>window.isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
let reg=null;
export function register(){if('serviceWorker'in navigator&&window.isSecureContext)navigator.serviceWorker.register('sw.js').then(r=>{reg=r;}).catch(()=>{});}
const ready=()=>reg?Promise.resolve(reg):navigator.serviceWorker.ready;
async function current(){if(!supported())return null;try{return await (await ready()).pushManager.getSubscription();}catch(e){return null;}}
const same=(sub,key)=>{const k=sub?.options?.applicationServerKey;if(!k)return true;const a=new Uint8Array(k),b=bytes(key);return a.length===b.length&&a.every((v,i)=>v===b[i]);};
const look=async sub=>{try{return await rpc('push_state',{p_endpoint:sub?.endpoint||''});}catch(e){return null;}};

// Für die Anzeige: an, aus, blockiert, ios (nur vom Home-Bildschirm), nicht (geht hier nicht), warte (noch nicht eingerichtet), alt (Datenbank ohne Schritt 14)
export async function state(){
  if(!v14())return 'alt';
  if(!supported())return ios()&&!home()?'ios':'nicht';
  if(Notification.permission==='denied')return 'blockiert';
  const sub=await current(),st=await look(sub);
  if(!st?.key)return 'warte';
  return sub&&st.here&&same(sub,st.key)&&Notification.permission==='granted'?'an':'aus';
}
// Einschalten: fragt das Handy um Erlaubnis. Das geht nur nach einem Tippen.
export async function on(){
  const p=await Notification.requestPermission();
  if(p!=='granted')return p==='denied'?'blockiert':'abgelehnt';
  const st=await look(null);if(!st?.key)return 'warte';
  const r=await ready();let sub=await r.pushManager.getSubscription();
  // Ein Abo mit einem anderen Schlüssel zuerst aufheben, zum Beispiel nachdem Push neu eingerichtet wurde
  if(sub&&!same(sub,st.key)){await sub.unsubscribe().catch(()=>{});sub=null;}
  if(!sub)sub=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(st.key)});
  const j=sub.toJSON(),x=await rpc('save_push',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});
  if(x!=='ok')return x;
  put(PREF,'an');return 'ok';
}
export async function off(){
  const sub=await current();
  if(sub){try{await rpc('delete_push',{p_endpoint:sub.endpoint});}catch(e){}await sub.unsubscribe().catch(()=>{});}
  put(PREF,'aus');return 'ok';
}
// Beim Start: Ist Push erlaubt und gewünscht, das Abo bei der Datenbank auffrischen, oder nach dem Abmelden neu anlegen
export async function sync(){
  if(!v14()||!supported()||Notification.permission!=='granted'||get(PREF)!=='an')return;
  try{const sub=await current(),st=await look(sub);if(!st?.key)return;if(sub&&st.here&&same(sub,st.key))return;await on();}catch(e){}
}
// Abmelden: keine Nachrichten mehr für dieses Konto auf diesem Handy. Nach dem nächsten Anmelden geht es von selbst wieder.
export async function leave(){
  const sub=await current();if(!sub)return;
  await Promise.race([rpc('delete_push',{p_endpoint:sub.endpoint}).catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);
  await sub.unsubscribe().catch(()=>{});
}
export const test=()=>rpc('push_test');
// Hinweis auf der Startseite: nur wenn es hier geht, noch nie gefragt wurde und niemand «Später» gesagt hat (dann 14 Tage Ruhe)
export async function ask(){
  if(!v14()||!supported()||Notification.permission!=='default'||get(PREF)!=null)return false;
  const t=+get(LATER)||0;if(Date.now()-t<14*864e5)return false;
  return !!(await look(null))?.key;
}
export const later=()=>put(LATER,String(Date.now()));
