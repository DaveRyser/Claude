// Reiter Start, Info, Kontakt und Neu, das eigene Profil, und der Trainingsordner, der noch leer ist
import {$,$$,T,byId,esc,fill,rpc,sb,S,TXT,why,say,toast,hush,submit,DAY,iso,num,ROLE,JOBS,names,mine,coachy,list,group,main,head,root,zf,top,jobName} from './hilfe.js';
import {setup} from './zweifaktor.js';
import {codeForm} from './global.js';
import {codeBox,bindCode} from './ordner.js';
import {draw,load} from '../app.js';
import {card} from './training.js';
import {card as event,bigCard} from './kalender.js';
import {person,tel} from './personen.js';
import {chooser,paint} from './fotos.js';
import {page,blocks,canEdit} from './bausteine.js';
import {tutorial} from './tutorial.js';

const first=m=>m.first_name||m.name.split(' ')[0];
// Bogen des Tachos, wie in design/lib.mjs
const arc=(r,a0,a1)=>{const p=a=>[195+r*Math.cos((a-90)*Math.PI/180),296+r*Math.sin((a-90)*Math.PI/180)].map(n=>+n.toFixed(2)),[x0,y0]=p(a0),[x1,y1]=p(a1);return `M${x0} ${y0}A${r} ${r} 0 ${a1-a0>180?1:0} 1 ${x1} ${y1}`;};
const hero=()=>{
  const m=S.data.me,s=S.data.stats||{total:0,mine:0},pct=s.total?Math.round(s.mine/s.total*100):0,d=r=>pct?arc(r,-135,-135+270*pct/100):'M0 0',count=s.total?`${s.mine} von ${s.total} ${s.total===1?'Training':'Trainings'}`:'Noch kein Training vorbei';
  return fill(T(coachy(m)?'hero-k':'hero-m'),{NAME:esc(first(m)),NUM:num(m.number),PIC:m.photo||'',ROLE:ROLE[m.role],A:d(94),B:d(95),C:d(101),PCT:s.total?pct+'%':'–',PSIZE:s.total&&pct>=100?40:48,COUNT:count,LABEL:s.total?`Dabei: ${pct} Prozent, ${count}`:count,TEAM:esc(names(mine(m)))});
};
// Coach, Team Black: das Team steht dabei, wenn es sich nicht von selbst versteht
const job=(p,keys,team)=>list(keys.filter(k=>p.roles.includes(k)).map(jobName).filter(Boolean))+(team.length?`, ${names(team)}`:'');
// Hinweise ganz oben: Zwei-Faktor fehlt noch, Vereinspasswort ist alt
const hints=()=>{const d=S.data,n=d.me.code_age;return (zf(d)==='einrichten'?fill(T('h-zf'),{TITLE:'Zwei-Faktor einrichten',TEXT:'Ohne geht im Admin nichts mehr. Dauert zwei Minuten.'}):'')+(top(d)&&n>=60?fill(T('h-code'),{TITLE:'Neues Vereinspasswort',TEXT:`Das jetzige gilt seit ${n} Tagen. Zeit für ein neues.`}):'');};
const today=d=>iso(d)===iso(Date.now());
export const start={
  html(){
    const d=S.data,t=d.next!==undefined?d.next:d.trainings.find(t=>t.member!==false),my=mine(d.me),ev=(d.events||[]).filter(e=>e.member),g=ev.find(e=>e.kind==='gameday'&&!e.cancelled);
    // Kommt ein Gameday vor dem nächsten Training, steht er gross zuoberst
    const big=g&&(!t||new Date(g.starts_at)<new Date(t.starts_at))?g:null,more=ev.filter(e=>e!==big).slice(0,3);
    const body=big?group(today(big.starts_at)?'Heute':'Als Nächstes',bigCard(big)):t?group(today(t.starts_at)?'Heute':'Nächstes Training',card(t)):`<p style="margin:0;line-height:1.5">${my.length?'Im Moment ist kein Training geplant.':'Du bist noch in keinem Team. Ein Admin teilt dich ein.'}</p>`;
    const coaches=(d.coaches||[]).map(p=>person(p,job(p,['coach','spielervertretung'],my.length>1?p.teams.filter(k=>my.includes(k)):[]))).join('');
    return hero()+main(hints()+body+(more.length?group('Nächste Events',more.map(event).join('')):'')+(coaches?group('Deine Coaches',coaches):''));
  },
  bind(){$('#me').onclick=profil;if($('#h-zf'))$('#h-zf').onclick=()=>setup('start');if($('#h-code'))$('#h-code').onclick=()=>codeForm('start');}};

// Kontakte kommen von selbst aus den Rollen. Wer mehrere hat, steht in jeder Gruppe mit der passenden.
// Vorstand und Verantwortliche. Coaches stehen bei ihrem Team auf der Startseite. Eigene Rollen zählen zu den Verantwortlichen.
const GROUPS=[['Vorstand',['praesidium','co_praesidium','finanzen','sport','vorstand']],['Verantwortliche',['material','hudl','js','spielervertretung','admin']]];
const groups=()=>[GROUPS[0],['Verantwortliche',[...GROUPS[1][1],...(S.data.jobs||[]).filter(j=>j.contact).map(j=>j.key)]]];
const part=([title,keys])=>{
  const own=p=>keys.filter(k=>p.roles.includes(k)),of=p=>own(p).length>1?own(p).filter(k=>k!=='vorstand'):own(p),l=(S.data.contacts||[]).filter(p=>own(p).length).sort((a,b)=>keys.indexOf(own(a)[0])-keys.indexOf(own(b)[0]));
  return l.length?group(title,l.map(p=>person(p,job(p,of(p),title==='Coaches'?p.teams||[]:[]))).join('')):'';
};
export const kontakt={
  html(){
    const d=S.data,m=d.me,info=[names(mine(m))||'Noch kein Team',ROLE[m.role]].filter(Boolean).join(', '),parts=d.contacts?groups().map(part).join(''):'';
    return head('Kontakt')+main(fill(T('k-me'),{NAME:esc(m.name),INFO:esc(info),NUM:num(m.number),PIC:m.photo||'',EDIT:d.teams?T('k-edit'):''})+(d.contacts&&!parts?`<p style="margin:0;font-size:15.5px;line-height:1.5;color:#5A5A54">Vorstand und Verantwortliche erscheinen hier, sobald ein Admin ihnen eine Rolle gibt.</p>`:'')+parts+codeBox()+T('k-konto'));
  },
  bind(){
    if($('#profil'))$('#profil').onclick=profil;bindCode();
    $('#tut').onclick=()=>tutorial('kontakt');$('#out').onclick=()=>sb.auth.signOut({scope:'local'});
  }};

export function profil(){
  const m=S.data.me,neu=!!S.data.events,f1=first(m),job=m.roles?.some(r=>r!=='admin'||m.role!=='globaladmin');if(!S.data.teams)return toast('Dafür braucht die Datenbank noch den Text von Schritt 6.');
  S.view='form';hush();root.innerHTML=fill(T('t-profil'),{NUM:num(m.number),PIC:m.photo||'',SHOW:job?'Aus: Die Nummer steht nicht in der App. WhatsApp geht weiterhin, dort sieht man sie.':'Deine Nummer sieht im Moment niemand. Erst mit einer Rolle, zum Beispiel als Coach, stehst du bei den Kontakten.'});scrollTo(0,0);
  const f=$('form').elements;f.pfirst.value=f1;f.plast.value=m.name.slice(f1.length).trim();f.pnumber.value=m.number??'';f.pphone.value=m.phone?tel(m.phone):'';f.pshow.checked=m.phone?m.show_phone:true;
  if(!neu){$('#foto-teil').hidden=$('#tel-teil').hidden=$('#show-teil').hidden=true;$('#alt').hidden=false;}
  // Foto: own = neu gewählt, gone = entfernt
  let own=false,gone=false;const has=()=>own||m.photo&&!gone;
  const face=()=>{$('#foto-text').textContent=has()?'Dein Foto sehen alle Mitglieder statt der Nummer.':'Ohne Foto erscheint deine Trikotnummer.';$('#own span').textContent=has()?'Anderes Foto':'Foto wählen';$('#foto-weg').hidden=!has();};
  const box=$('#tile [data-foto]'),cut=chooser(c=>{own=true;const n=box.querySelector('canvas')||box.appendChild(Object.assign(document.createElement('canvas'),{width:348,height:348,className:'foto'}));n.getContext('2d').drawImage(c,0,0,348,348);face();});
  $('#no-foto').onclick=()=>{own=false;gone=true;box.dataset.foto='';box.querySelectorAll('.foto').forEach(n=>n.remove());cut.clear();face();$('#own').focus();};
  face();paint();
  $('#close').onclick=()=>draw(true);
  submit(async()=>{
    const a=f.pfirst.value.trim().replace(/\s+/g,' '),b=f.plast.value.trim().replace(/\s+/g,' '),n=(a+' '+b).trim(),z=f.pnumber.value.trim();if(!a||n.length<2||n.length>40)return say(TXT.name);if(z&&!/^\d{1,2}$/.test(z))return say(TXT.number);
    const r=neu?await rpc('save_me',{p_first:a,p_last:b,p_number:z?+z:null,p_phone:f.pphone.value,p_show:f.pshow.checked,p_photo:own?cut.data():gone?'':null}):await rpc('update_me',{my_name:n,my_number:z?+z:null});
    if(r!=='ok')return say(TXT[r]||r);await load();toast('Gespeichert.');
  });
  const ask=v=>{$('#sure').hidden=!v;$('#del-teil').hidden=$('form [type=submit]').hidden=v;$(v?'#no-del':'#del').focus();};
  $('#del').onclick=()=>ask(true);$('#no-del').onclick=()=>ask(false);
  $('#yes-del').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await rpc('delete_me');await sb.auth.signOut({scope:'local'});toast('Konto gelöscht');}catch(x){say(why(x));b.disabled=false;}};
}
export const bindProfil=()=>$$('#app [data-profil]').forEach(b=>b.onclick=profil);
// Seiten aus Bausteinen. Der Stift ist nur für Admins da.
const pen=k=>canEdit()?T('stift').replace('<button ',`<button data-k="${k}" `):'';
const stand=k=>{const d=S.kurse?.updated?.[k];return d?fill(T('stand'),{TEXT:`Stand ${DAY(d,{day:'numeric'})}. ${DAY(d,{month:'long',year:'numeric'})}`}):'';};
export const info={
  html(){
    const k=S.inf,b=page(k).blocks.length;
    return head('Info',pen(k))+main(fill(T('i-seg'),{A:k==='info',B:k==='verband'})+(b?blocks(k)+stand(k):S.kurse?fill(T('soon-info'),{TEXT:canEdit()?'Tipp oben auf den Stift und schreib das Wichtigste auf.':'Hier steht bald alles Wichtige vom Verein.'}):'<p style="margin:0">Wird geladen …</p>'));
  },
  bind(){$$('#app [data-inf]').forEach(b=>b.onclick=()=>{S.inf=b.dataset.inf;draw(true);byId('seg-'+S.inf)?.focus({preventScroll:true});});}};
// Neumitglieder haben diesen Reiter 60 Tage lang
export const neu={
  html(){
    const n=S.data.me.new_days;
    return head('Neu im Team',pen('neu'),'Alles für deine ersten 60 Tage')+main(fill(T('neu-tage'),{N:n||'Heute',TEXT:n===0?'ist dieser Reiter zum letzten Mal da':n===1?'Tag bleibt dieser Reiter noch da':'Tage bleibt dieser Reiter noch da',PCT:Math.max(8,Math.min(100,(60-n)/60*100))})+blocks('neu'));
  },
  bind(){}};
export const ordner={html:()=>head('Trainingsordner')+main(T('soon-ordner')),bind(){}};
