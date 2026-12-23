// Admin, Balken «Neue Saison» (ab Schritt 27): Alles, was zählt, beginnt wieder bei null. Gelöscht wird nichts, und in den ersten 7 Tagen geht es zurück.
import {$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,halte,DAY,HM,iso,v27} from './hilfe.js';
import {draw,load} from '../app.js';

const tag=d=>`${DAY(d,{day:'numeric'})}. ${DAY(d,{month:'long',year:'numeric'})}`;
// 2026 → 2027, 2026/27 → 2027/28, sonst schreibt der Admin den Namen selbst
const naechste=n=>{const a=/^(\d{4})$/.exec(n),b=/^(\d{4})\/(\d{2})$/.exec(n);return a?String(+a[1]+1):b?`${+b[1]+1}/${String((+b[2]+1)%100).padStart(2,'0')}`:'';};
export function saisonBox(){
  if(!v27())return fill(T('a-old'),{NR:27});
  const s=S.data.me.saison,heute=iso(s.ab)===iso(Date.now());
  return fill(T('a-saison'),{NAME:esc(s.name),SEIT:heute?`Seit heute, ${HM(s.ab)}`:`Seit ${tag(s.ab)}`,WEG:s.weg?fill(T('a-saison-weg'),{BIS:`${tag(s.weg)}, ${HM(s.weg)}`,NAME:esc(s.name)}):'',
    FORM:S.ssure?.weg?fill(T('a-saison-zur'),{NAME:esc(s.name)}):S.ssure?fill(T('a-saison-sure'),{NAME:esc(S.ssure.neu)}):s.weg?'':T('a-saison-form')}); // solange sie sich zurücknehmen lässt, beginnt keine weitere
}
export function bindSaison(){
  if(!v27())return;
  const s=S.data.me.saison,zurueck=id=>{S.ssure=null;hush();draw();byId(id)?.focus({preventScroll:true});};
  if($('#new-saison')){
    byId('sname').value=naechste(s.name);
    $('#new-saison').onsubmit=e=>{e.preventDefault();const n=byId('sname').value.trim().replace(/\s+/g,' ').replace(/^saison /i,'');say('');if(n.length<2||n.length>20)return say(TXT.saison_name);if(n.toLowerCase()===s.name.toLowerCase())return say('Diese Saison läuft schon. Gib der neuen einen anderen Namen.');
      S.ssure={neu:n};draw();byId('s-no')?.focus({preventScroll:true});byId('s-sure')?.scrollIntoView({block:'center'});};
  }
  if($('#s-weg'))$('#s-weg').onclick=()=>{S.ssure={weg:true};draw();byId('s-no')?.focus({preventScroll:true});byId('s-sure')?.scrollIntoView({block:'center'});};
  if($('#s-no'))$('#s-no').onclick=()=>zurueck(S.ssure.weg?'s-weg':'sname');
  if($('#s-yes'))$('#s-yes').onclick=async()=>{
    const {neu:n,weg}=S.ssure;$('#s-yes').disabled=$('#s-no').disabled=true;
    try{const r=weg?await rpc('undo_season',{p_name:s.name}):await rpc('start_season',{p_name:n});S.ssure=S.sai=S.stats=S.zahlen=null;await load(true);if(S.view==='app'&&S.page==='admin'&&byId('b-saison'))halte(byId('b-saison'),()=>draw());
      toast(r!=='ok'?TXT[r]||r:weg?`Zurückgenommen. Es läuft wieder die Saison ${S.data.me.saison.name}.`:`Die Saison ${n} hat begonnen. Alle stehen wieder auf 0.`);}
    catch(x){toast(why(x));if($('#s-yes'))$('#s-yes').disabled=$('#s-no').disabled=false;}
  };
}
