// Tutorial: kommt einmal, gleich nach dem Vereinspasswort. Später im Profil nochmals zu sehen.
// Dazu das Tutorial für Coaches: einmal über eine Karte auf der Startseite, danach ebenfalls im Profil.
import {$,T,esc,fill,rpc,S,TXT,why,toast,hush,root,pushUhr} from './hilfe.js';
import {bar,draw,load,tabsOf} from '../app.js';
import {ausgeblendet,zeige} from './reiter.js';

const KEY='bb-tutorial';
// Wurde die App mitten im Tutorial geschlossen, beginnt es beim nächsten Öffnen nochmals
export const due=()=>{try{return localStorage.getItem(KEY)===S.session?.user?.id;}catch(e){return false;}};
let back='start';
// eine Folie zeigen; tab ist der Reiter, um den es geht (unten hervorgehoben, aber nicht antippbar)
const show=(h,tab)=>{root.innerHTML=h;S.page=tab;bar(tabsOf(S.data));$('#nav').inert=true;scrollTo(0,0);};
export function tutorial(from){
  back=from||'start';const m=S.data.me;let neu=m.new_days!=null;
  S.view='tut';hush();document.body.classList.add('dunkel');
  const first=()=>{
    const can='fresh'in m&&(m.fresh||m.new_days!=null); // sich selbst als neu eintragen geht in der ersten Woche
    show(fill(T('tut-0'),{NAME:esc(m.first_name||m.name.split(' ')[0]),NEU:can?T('tut-neu-'+(neu?1:0)):''}),'start');
    if($('#bin-neu'))$('#bin-neu').onclick=()=>{neu=!neu;first();$('#bin-neu').focus();};
    $('#tut-go').onclick=()=>step(1);$('#tut-weg').onclick=done;
  };
  const step=n=>{const h=T('tut-'+n);show(h,h.match(/data-tab="(\w+)"/)[1]);$('#tut-go').onclick=n<5?()=>step(n+1):done;$('#tut-weg').onclick=done;$('#tut-go').focus({preventScroll:true});};
  const done=async()=>{
    const was=m.new_days!=null;$('#tut-go').disabled=$('#tut-weg').disabled=true;
    if(neu!==was)try{const r=await rpc('be_new',{p_on:neu});if(r!=='ok')toast(TXT[r]||r);else if(neu&&ausgeblendet(S.data,'neu'))await zeige('neu',true);}catch(e){toast(why(e));}
    end();S.page=neu&&!was?'neu':back;await load();
  };
  first();
}
export function end(){document.body.classList.remove('dunkel');$('#nav').inert=false;try{localStorage.removeItem(KEY);}catch(e){}}

// ---- Tutorial für Coaches ----
const SEEN='tutcoach',coach=m=>m?.role==='coach'||(m?.roles||[]).includes('coach');
// Karte auf der Startseite: für Coaches, bis sie das Tutorial angesehen, übersprungen oder die Karte geschlossen haben. Gemerkt in der Datenbank, also auf jedem Handy.
export const coachNew=()=>{const m=S.data?.me;return !!m&&(m.db||0)>=13&&Array.isArray(m.done)&&!m.done.includes(SEEN)&&coach(m);};
export async function coachSeen(){const m=S.data.me;if(m.done?.includes(SEEN))return;m.done=[...(m.done||[]),SEEN];await rpc('tick_step',{p_key:SEEN,p_on:true}).catch(()=>{});}
export function coachTutorial(from){
  back=from||'start';S.view='tut';hush();document.body.classList.add('dunkel');
  const N=6,push=(S.data.me.db||0)>=14,txt={PUSH1:push?` Wer Push-Nachrichten eingeschaltet hat, bekommt um ${pushUhr()} eine Erinnerung.`:'',
    PUSH6:push?' Mit einer Push-Nachricht erinnerst du alle zu der Zeit, die du wählst.':'',PUSHBILD:push?T('tutc-push'):''};
  const step=n=>{const h=fill(T('tutc-'+n),txt);show(h,h.match(/data-tab="(\w+)"/)[1]);$('#tut-go').onclick=n<N?()=>step(n+1):done;$('#tut-weg').onclick=done;$('#tut-go').focus({preventScroll:true});};
  const done=async()=>{$('#tut-go').disabled=$('#tut-weg').disabled=true;await coachSeen();end();S.page=back;await load();}; // zuerst merken, dann laden: sonst stünde die Karte nochmals da
  show(T('tutc-0'),'start');$('#tut-go').onclick=()=>step(1);$('#tut-weg').onclick=done;$('#tut-go').focus({preventScroll:true});
}

// ---- Tutorial für die Ref-App: einmal, wenn jemand den Reiter Ref zum ersten Mal öffnet. Danach ganz unten im Setup der Ref-App. Gemerkt auf diesem Handy. ----
const REFT='bb-reftut';
export const refNeu=()=>{try{return localStorage.getItem(REFT)!=='1';}catch(e){return false;}};
export function refTutorial(){
  try{localStorage.setItem(REFT,'1');}catch(e){}
  S.view='tut';hush();document.body.classList.add('dunkel');
  const N=6,done=()=>{$('#nav').inert=false;S.page='ref';draw(true);$('.ra-tabs [aria-pressed=true]')?.focus({preventScroll:true});};
  const step=n=>{show(T('tutr-'+n),'ref');$('#tut-go').onclick=n<N?()=>step(n+1):done;$('#tut-weg').onclick=done;$('#tut-go').focus({preventScroll:true});};
  show(T('tutr-0'),'ref');$('#tut-go').onclick=()=>step(1);$('#tut-weg').onclick=done;$('#tut-go').focus({preventScroll:true});
}
