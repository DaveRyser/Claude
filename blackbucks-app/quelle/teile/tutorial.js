// Tutorial: kommt einmal, gleich nach dem Vereinspasswort. Später unter Kontakt nochmals zu sehen.
import {$,T,esc,fill,rpc,S,TXT,why,toast,hush,root} from './hilfe.js';
import {bar,load,tabsOf} from '../app.js';

const KEY='bb-tutorial';
// Wurde die App mitten im Tutorial geschlossen, beginnt es beim nächsten Öffnen nochmals
export const due=()=>{try{return localStorage.getItem(KEY)===S.session?.user?.id;}catch(e){return false;}};
let back='start';
export function tutorial(from){
  back=from||'start';const m=S.data.me;let neu=m.new_days!=null;
  S.view='tut';hush();document.body.classList.add('dunkel');
  const first=()=>{
    const can='fresh'in m&&(m.fresh||m.new_days!=null); // sich selbst als neu eintragen geht in der ersten Woche
    page(0,fill(T('tut-0'),{NAME:esc(m.first_name||m.name.split(' ')[0]),NEU:can?T('tut-neu-'+(neu?1:0)):''}),'start');
    if($('#bin-neu'))$('#bin-neu').onclick=()=>{neu=!neu;first();$('#bin-neu').focus();};
    $('#tut-go').onclick=()=>step(1);$('#tut-weg').onclick=done;
  };
  const step=n=>{const h=T('tut-'+n);page(n,h,h.match(/data-tab="(\w+)"/)[1]);$('#tut-go').onclick=n<5?()=>step(n+1):done;$('#tut-weg').onclick=done;$('#tut-go').focus({preventScroll:true});};
  const page=(n,h,tab)=>{root.innerHTML=h;S.page=tab;bar(tabsOf(S.data));$('#nav').inert=true;scrollTo(0,0);};
  const done=async()=>{
    const was=m.new_days!=null;$('#tut-go').disabled=$('#tut-weg').disabled=true;
    if(neu!==was)try{const r=await rpc('be_new',{p_on:neu});if(r!=='ok')toast(TXT[r]||r);}catch(e){toast(why(e));}
    end();S.page=neu&&!was?'neu':back;await load();
  };
  first();
}
export function end(){document.body.classList.remove('dunkel');$('#nav').inert=false;try{localStorage.removeItem(KEY);}catch(e){}}
