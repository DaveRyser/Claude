// Personen als Karten mit Foto und WhatsApp. Der Button erscheint, sobald jemand eine Handynummer eingetragen hat.
import {$$,T,esc,fill,S,num,look,sheet} from './hilfe.js';
import {paint} from './fotos.js';

export const tel=t=>t.replace(/^\+41(\d\d)(\d{3})(\d\d)(\d\d)$/,'0$1 $2 $3 $4');
export const person=(p,role)=>fill(T('person-'+(p.look||look(p.teams||[]).replace('none','verein'))),{NAME:esc(p.name),ROLE:esc(role),NUM:num(p.number),PIC:p.photo||'',
 WA:p.wa?fill(T('p-wa'),{WA:esc(p.wa),NAME:esc(p.name)}):'',TEL:p.tel?fill(T('p-tel'),{TEL:esc(p.tel),SHOW:esc(tel(p.tel))}):p.me&&!p.wa&&!S.data?.me?.phone?T('p-ohne'):''});

// Nach dem Anmeldeschluss: «Doch anders? Schreib dem Coach». key ist das Team, what steht schon in der Nachricht.
const coaches=key=>(S.data.coaches||[]).filter(p=>p.wa&&!p.me&&p.roles.includes('coach')&&(!key||p.teams.includes(key)));
const text=w=>encodeURIComponent(w+': ');
export const late=(key,what)=>{const l=coaches(key);return !l.length?'':l.length===1?fill(T('late-a'),{WA:esc(l[0].wa),TEXT:text(what)}):fill(T('late-b'),{KEY:esc(key||''),WHAT:esc(what)});};
export function bindLate(){
  $$('#app [data-late]').forEach(b=>b.onclick=()=>{
    sheet('Wem schreibst du?',coaches(b.dataset.late).map(p=>fill(T('late-row'),{WA:esc(p.wa),TEXT:text(b.dataset.what),NAME:esc(p.name),SQ:fill(T('sq-'+p.look),{NUM:num(p.number),PIC:p.photo||''})})).join(''));paint();
  });
}
