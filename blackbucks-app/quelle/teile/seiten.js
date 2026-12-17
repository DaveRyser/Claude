// Reiter Start und Kontakt, Profil, und die Seiten, die noch leer sind
import {$,T,esc,fill,rpc,sb,S,TXT,why,say,toast,hush,submit,iso,ROLE,JOBS,teamOf,names,look,mine,coachy,list,group,main,head,root} from './hilfe.js';
import {draw,load} from '../app.js';
import {card} from './training.js';

const first=s=>s.split(' ')[0],num=n=>n??'–';
// Bogen des Tachos, wie in design/lib.mjs
const arc=(r,a0,a1)=>{const p=a=>[195+r*Math.cos((a-90)*Math.PI/180),296+r*Math.sin((a-90)*Math.PI/180)].map(n=>+n.toFixed(2)),[x0,y0]=p(a0),[x1,y1]=p(a1);return `M${x0} ${y0}A${r} ${r} 0 ${a1-a0>180?1:0} 1 ${x1} ${y1}`;};
const person=(p,role)=>fill(T('person-'+(p.look||look(p.teams||[]).replace('none','verein'))),{NAME:esc(p.name),ROLE:esc(role),NUM:num(p.number)});
const hero=()=>{
  const m=S.data.me,s=S.data.stats||{total:0,mine:0},pct=s.total?Math.round(s.mine/s.total*100):0,d=r=>pct?arc(r,-135,-135+270*pct/100):'M0 0',count=s.total?`${s.mine} von ${s.total} ${s.total===1?'Training':'Trainings'}`:'Noch kein Training vorbei';
  return fill(T(coachy(m)?'hero-k':'hero-m'),{NAME:esc(first(m.name)),NUM:num(m.number),ROLE:ROLE[m.role],A:d(94),B:d(95),C:d(101),PCT:s.total?pct+'%':'–',COUNT:count,LABEL:s.total?`Dabei: ${pct} Prozent, ${count}`:count,TEAM:esc(names(mine(m)))});
};
export const start={
  html(){
    const d=S.data,t=d.next!==undefined?d.next:d.trainings.find(t=>t.member!==false),body=t?group(iso(t.starts_at)===iso(Date.now())?'Heute':'Nächstes Training',card(t)):`<p style="margin:0;line-height:1.5">${mine(d.me).length?'Im Moment ist kein Training geplant.':'Du bist noch in keinem Team. Ein Admin teilt dich ein.'}</p>`;
    const coaches=(d.coaches||[]).map(p=>person(p,list(['coach','spielervertretung'].filter(k=>p.roles.includes(k)).map(k=>JOBS[k]))+(mine(d.me).length>1?`, ${names(p.teams.filter(k=>mine(d.me).includes(k)))}`:''))).join('');
    return hero()+main(body+(coaches?group('Deine Coaches',coaches):''));
  },
  bind(){$('#me').onclick=profil;}};

const BOARD=['praesidium','co_praesidium','finanzen','sport','vorstand'],DUTY=['material','hudl','js'];
export const kontakt={
  html(){
    const d=S.data,m=d.me,info=[names(mine(m))||'Noch kein Team',ROLE[m.role]].filter(Boolean).join(', '),of=(p,a)=>a.filter(k=>p.roles.includes(k)&&(k!=='vorstand'||!BOARD.slice(0,4).some(x=>p.roles.includes(x)))).map(k=>JOBS[k]);
    const all=d.contacts||[],board=all.filter(p=>of(p,BOARD).length),rest=all.filter(p=>!board.includes(p)),sort=a=>[...a].sort((x,y)=>BOARD.findIndex(k=>x.roles.includes(k))-BOARD.findIndex(k=>y.roles.includes(k)));
    const part=(title,a)=>a.length?group(title,a.map(p=>person(p,list([...of(p,BOARD),...of(p,DUTY)])||'Kontaktperson')).join('')):'';
    return head('Kontakt')+main(fill(T('k-me'),{NAME:esc(m.name),INFO:esc(info),NUM:num(m.number),EDIT:d.teams?T('k-edit'):''})+(d.contacts&&!all.length?`<p style="margin:0;font-size:15.5px;line-height:1.5;color:#5A5A54">Vorstand und Verantwortliche erscheinen hier, sobald ein Admin sie einträgt.</p>`:'')+part('Vorstand',sort(board))+part('Verantwortliche',rest)+T('k-konto'));
  },
  bind(){
    if($('#profil'))$('#profil').onclick=profil;
    $('#out').onclick=()=>sb.auth.signOut();
    $('#del').onclick=()=>{$('#del').hidden=true;$('#sure').hidden=false;$('#sure').scrollIntoView({block:'center'});$('#no-del').focus();};
    $('#no-del').onclick=()=>{$('#del').hidden=false;$('#sure').hidden=true;};
    $('#yes-del').onclick=async()=>{try{await rpc('delete_me');await sb.auth.signOut({scope:'local'});toast('Konto gelöscht');}catch(e){toast(why(e));}};
  }};
function profil(){
  if(!S.data.teams)return;
  S.view='form';hush();root.innerHTML=T('t-profil');scrollTo(0,0);const m=S.data.me,f=$('form').elements;f.pname.value=m.name;f.pnumber.value=m.number??'';
  $('#close').onclick=()=>draw(true);
  submit(async()=>{const n=f.pname.value.trim().replace(/\s+/g,' '),z=f.pnumber.value.trim();if(n.length<2||n.length>40)return say(TXT.name);if(z&&!/^\d{1,2}$/.test(z))return say(TXT.number);
    const r=await rpc('update_me',{my_name:n,my_number:z?+z:null});if(r!=='ok')return say(TXT[r]||r);S.page='kontakt';await load();toast('Gespeichert.');});
}
const soon=(k,title)=>({html:()=>head(title)+main(T('soon-'+k)),bind(){}});
export const kalender=soon('kalender','Kalender'),info=soon('info','Info'),ordner=soon('ordner','Trainingsordner');
