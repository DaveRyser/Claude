// Trainings: Karten, Reiter Training, Formular für Coaches
import {calBtn} from './ics.js';
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,DAY,datum,HM,iso,plus,weekday,short,teams,teamOf,names,mine,boss,coachy,pickTeam,main,head,root,group,halte,v12,v13,v18,v27,trainer,num,RED,GREEN,GOLD,mitZahl} from './hilfe.js';
import {refList} from './ref.js';
import {archive,bindArchive,loadArchive,resetArchive} from './archiv.js';
import {paint} from './fotos.js';
import {late} from './personen.js';
import {draw,load} from '../app.js';
import {punkt} from './neues.js';
import {oeffne} from './plaene.js';
import {SCHMAL} from './sprache.js';

const TITEL=SCHMAL?/*@schmal*/'Training':'Training';
const ST={offen:'open',statt:'on',wartet:'wait',abgesagt:'off'},DONE={zugesagt:/*de*/'Zugesagt. Das Team sieht «findet statt».',abgesagt:/*de*/'Abgesagt. Das Team sieht es in der App.'};
export const tiles=a=>a.map(p=>`<div class="chip"><b data-foto="${p.photo||''}">${p.number??'–'}</b><span>${esc(p.name)}</span></div>`).join('');
const chips=(a,l)=>a.length?`<h3 class="gh">${mitZahl(l,a.length)}</h3><div class="chips">${tiles(a)}</div>`:'';
// nach Monaten geordnet, nur der Name des Monats. Zwei Januare hintereinander bleiben getrennt.
export const months=(l,draw)=>{const m=new Map();for(const x of l){const k=iso(x.starts_at).slice(0,7);if(!m.has(k))m.set(k,[DAY(x.starts_at,{month:'long'}).replace(/^./,c=>c.toUpperCase()),'']);m.get(k)[1]+=draw(x);}return [...m.values()].map(([n,h])=>group(n,h)).join('');};
export const manages=()=>S.data.manages||(coachy(S.data.me)?mine(S.data.me):[]);

// Das nächste eigene Training. Ab Schritt 5 sagt es die Datenbank.
export const naechstes=d=>d.next!==undefined?d.next:d.trainings.find(t=>t.member!==false);
export function card(t){
  // Ab Schritt 12 kann ein Training mehreren Teams gehören. Die Farbe ist die des eigenen Teams, sonst die des ersten.
  const m=S.data.me,yes=t.people.filter(p=>p.coming===true),no=t.people.filter(p=>p.coming===false),wait=t.people.filter(p=>p.coming==null),n=yes.length,coach=coachy(m),ts=t.teams||[t.team||m.team];
  const key=ts.find(k=>k===S.team)||ts.find(k=>mine(m).includes(k))||ts[0];
  const st=ST[t.status]||(t.open?'open':n>=10?'on':'wait'),v=t.member===false?'x':st==='off'?2:t.mine===true?1:t.mine===false?0:2,plant=coach&&('can'in t?t.can:manages().includes(key)),can=plant&&t.before_start,form='total'in S.data;
  // Zugeklappt steht nur das Training da. Ein Tipp darauf klappt auf: wer kommt, und für Coaches ändern und absagen.
  // Mitglieder sehen nur, wer dabei ist. Wer abgesagt oder nicht geantwortet hat, sehen Coaches und Admins (ab Schritt 30 schickt die Datenbank es den anderen gar nicht).
  const mehr=st!=='off'||coach,offen=mehr&&S.tr===t.id,zeigt=S.open===t.id;
  const d={ID:t.id,TR:offen,DOW:DAY(t.starts_at,{weekday:'short'}),DAY:DAY(t.starts_at,{day:'numeric'}),MON:DAY(t.starts_at,{month:'short'}),PLACE:esc(t.place),TIME:`${HM(t.starts_at)} bis ${HM(t.ends_at)}`,TEAM:esc(ts.length>1?names(ts):teamOf(key).name),N:n,EXP:zeigt,WHO:zeigt?`<div class="who">${chips(yes,/*@liste*/'Dabei')}${plant?chips(no,/*@liste*/'Nicht dabei')+chips(wait,'Noch keine Antwort'):n?'':'<p class="fein" style="margin:12px 2px 0">Noch hat niemand zugesagt.</p>'}</div>${t.status!=='abgesagt'&&t.before_start!==false?`<div class="cal" style="margin-top:10px">${calBtn('t'+t.id)}</div>`:''}`:'',PCT:Math.min(100,n*10),MISS:n?n===9?'Es fehlt 1 bis 10.':`Es fehlen ${10-n} bis 10.`:'Noch hat niemand zugesagt.'};
  d.CHEV=T(offen?'ev-up':'ev-down');
  d.TILE=punkt('t'+t.id,fill(T('tile-'+teamOf(key).look),d),true);d.DATE=datum(t.starts_at,'short');
  const early=t.closes_at&&iso(t.closes_at)!==iso(t.starts_at)&&DAY(t.closes_at,{weekday:'short'});
  d.HINT=v==='x'?early?`Anmeldung offen bis ${early}, 12:00`:'Anmeldung offen bis 12:00 am Trainingstag':v===2?early?`Bist du dabei? Antworte bis ${early}, 12:00`:'Bist du dabei?':early?`Ändern bis ${early}, 12:00`:'Ändern bis 12:00 am Trainingstag';
  // unten an der Karte: wer kommt, und für Coaches die Buttons. Was eine Antwort braucht (findet es statt?), ist immer zu sehen.
  const sure=can&&S.ask===t.id&&st!=='off',acts=can&&!sure&&offen?[st==='off'&&'a-undo',form&&'a-edit',(st==='open'||st==='on')&&'a-cancel'].filter(Boolean):[];
  d.ACTS=acts.map(k=>fill(T(k),d)).join('');
  d.FOOT=[sure?'f-sure':can&&st==='wait'?'f-ask':offen?'f-who':'',acts.length?'f-row':''].filter(Boolean).map(k=>fill(T(k),d)).join('');
  // Anmeldeschluss vorbei: Mitglieder schreiben dem Coach
  if(!t.open&&t.before_start&&st!=='off'&&v!=='x'&&!can)d.FOOT+=late(key,`Training am ${d.DATE}`);
  // Zu diesem Training gibt es einen Plan im Ordner: Er hängt unten an der Karte
  if(t.plan&&st!=='off')d.FOOT+=fill(T('tr-plan'),{ID:t.plan.id,TITLE:esc(t.plan.titel)});
  return fill(T(`c${mehr?'':'0'}-${st}-${v}`),d);
}
const find=id=>[...S.data.trainings,S.data.next].find(t=>t?.id===id);
export function bindCards(){
  $$('#app [data-v]').forEach(b=>b.onclick=()=>vote(+b.dataset.id,b.dataset.v==='1'));
  $$('#app [data-tr]').forEach(b=>b.onclick=()=>halte(b,()=>{const id=+b.dataset.tr;S.tr=S.tr===id?null:id;S.open=S.ask=null;draw();}));
  $$('#app [data-trp]').forEach(b=>b.onclick=()=>oeffne(+b.dataset.trp));
  $$('#app [data-who]').forEach(b=>b.onclick=()=>{S.open=S.open===+b.dataset.who?null:+b.dataset.who;draw();});
  $$('#app [data-act]').forEach(b=>b.onclick=()=>{const id=+b.dataset.id,k=b.dataset.act;
    if(k==='fragen'){S.ask=id;draw();byId('z'+id)?.focus();}
    else if(k==='zurueck'){S.ask=null;draw();byId('n'+id)?.focus();}
    else if(k==='aendern')edit(find(id));
    else{b.disabled=true;decide(id,k||null);}});
}
async function vote(id,c){try{const r=await rpc('vote',{training:id,is_coming:c});if(r!=='ok')toast(TXT[r]||r);}catch(e){toast(why(e));}await load(true);}
async function decide(id,what){
  try{const r=await rpc('decide',{training:id,what});toast(r==='ok'?DONE[what]||/*de*/'Absage zurückgenommen.':TXT[r]||r);}catch(e){toast(why(e));}
  if(what==='abgesagt')S.tr=id; // offen lassen: dort steht «Absage zurücknehmen»
  S.ask=null;S.shown='';await load(true);if(!S.shown&&S.view==='app')draw();
}

// ---- Auswertung für Coaches und Admins: Präsenz des eigenen Teams und Archiv ----
const tabs=()=>trainer(S.data)&&v13(),aus=()=>tabs()&&S.trTab==='aus',rfT=()=>tabs()&&v18()&&S.trTab==='ref';
const own=()=>(S.data.manages||[]).filter(k=>teams().some(t=>t.key===k));
// ab Schritt 20: Gamedays in der Präsenz, und Ref-Einsätze planen Coaches nur für ihre eigenen Teams
const v20=()=>(S.data?.me?.db||0)>=20,rfTeams=()=>v20()?own():teams().map(t=>t.key);
// Farbe des Trainingsbalkens, nur hier in der Auswertung: ab 60 % grün, ab 40 % orange, ab 20 % gelb, darunter rot
const ORANGE='#E2700F',AMPEL=pc=>pc>=60?GREEN:pc>=40?ORANGE:pc>=20?GOLD:RED;
const zahl=(n,a,b)=>`${n} ${n===1?a:b}`,und=l=>l.length>1?l.slice(0,-1).join(', ')+' und '+l[l.length-1]:l.join('');
// Ab Schritt 27 beginnt eine Saison, wenn ein Admin sie beginnt. Weiter zurück zählt die Datenbank auch bei «Letzte 4 Wochen» nicht.
const since=()=>S.stSpan!=='saison'?plus(iso(Date.now()),-28):v27()?iso(S.data.me.saison.ab):iso(Date.now()).slice(0,4)+'-01-01';
const schluessel=()=>[S.stTeam,S.stSpan,S.data?.me?.saison?.name].join('|');
export async function loadStats(){
  const k=schluessel();if(!S.stTeam)return;
  try{const d=await rpc('team_stats',{p_team:S.stTeam,p_since:since()});if(k!==schluessel())return;S.stats={key:k,...(d||{checked:0,open:0,people:[]})};}catch(e){if(aus())toast(why(e));return;}
  if(S.view==='app'&&S.page==='training'&&aus())draw();
}
function stats(){
  const o=own();if(!o.includes(S.stTeam))S.stTeam=o.includes(S.team)?S.team:o[0];
  if(!S.stTeam)return '<p style="margin:4px 2px;line-height:1.5">Du leitest noch kein Team.</p>';
  const segT=o.length>1?`<div class="seg" role="group" aria-label="Team">${o.map(k=>`<button type="button" id="st-${esc(k)}" data-st="${esc(k)}" aria-pressed="${k===S.stTeam}">${esc(teamOf(k).name.replace(/^Team /,''))}</button>`).join('')}</div>`:'';
  const segS=`<div class="seg" role="group" aria-label="Zeitraum"><button type="button" id="span-4w" data-span="4w" aria-pressed="${S.stSpan==='4w'}">Letzte 4 Wochen</button><button type="button" id="span-saison" data-span="saison" aria-pressed="${S.stSpan==='saison'}">Saison</button></div>`;
  const st=S.stats,k=schluessel();let body;
  if(!st||st.key!==k){if(!S.stWait){S.stWait=1;setTimeout(()=>{S.stWait=0;loadStats();});}body='<p style="margin:4px 2px">Wird geladen …</p>';}
  else{
    const look=teamOf(S.stTeam).look,g20=v20()&&'game_open'in st,r19=(S.data.me.db||0)>=19;
    // noch nicht bestätigt: Trainings, Gamedays, Ref-Einsätze
    const offen=[[st.open,'Training','Trainings'],[g20?st.game_open:0,'Gameday','Gamedays'],[st.ref_open||0,'Ref-Einsatz','Ref-Einsätze']].filter(([n])=>n).map(([n,a,b])=>zahl(n,a,b));
    // hat die Saison erst in den letzten 4 Wochen begonnen, stehen im Archiv darunter auch Trainings, die hier nicht mehr zählen
    const s=v27()&&S.data.me.saison,jung=s&&plus(iso(s.ab),28)>iso(Date.now());
    const hint=[offen.length?`Noch nicht bestätigt: ${und(offen)}. Bestätigen kannst du unten im Archiv, erst danach zählt es in der Präsenz.`:st.checked?'':'In diesem Zeitraum ist noch kein Training bestätigt.',
      jung?`Die Saison ${esc(s.name)} hat am ${DAY(s.ab,{day:'numeric'})}. ${DAY(s.ab,{month:'long'})} begonnen, gezählt wird erst ab dann.`:''].filter(Boolean).join(' ');
    // pro Person: oben der Balken für die Trainings, unter dem Strich die Gamedays und die Ref-Einsätze
    // Drei Personen, die anderen mit einem Tipp. So ist das Archiv darunter gleich zu sehen.
    const alle=S.stAll||st.people.length<4?st.people:st.people.slice(0,3),rest=st.people.length-alle.length;
    const rows=alle.map(p=>{const pc=p.total?Math.round(p.there*100/p.total):null;
      const mehr=g20||r19?fill(T('st-mehr'),{LINES:(g20?fill(T('st-line'),{L:'Gameday',V:p.games_total?`${p.games} von ${p.games_total}`:'noch keiner bestätigt'}):'')
        +(r19?fill(T('st-line'),{L:'Ref-Einsatz',V:p.refs?`${p.refs}-mal`:'keiner'}):'')}):'';
      return fill(T('st-row'),{NAME:`${esc(p.name)} <span style="font-weight:600;color:#6B6B66">${num(p.number)}</span>`,W:pc??0,COL:pc==null?'#DDDCD6':AMPEL(pc),EDGE:'',PCT:pc==null?'–':pc+' %',LABEL:pc==null?'Noch nichts':pc+' Prozent',
        TXT:fill(T('st-line'),{L:'Training',V:p.total?`${p.there} von ${p.total}`:'noch keins bestätigt'}),MEHR:mehr,PIC:fill(T('sq68-'+look),{NUM:num(p.number),PIC:p.photo||''})});}).join('');
    body=(hint?fill(T('st-hint'),{TEXT:hint}):'')+(rows||'<p style="margin:4px 2px">Im Team ist noch niemand.</p>')+(rest?fill(T('st-alle'),{TEXT:`Alle ${st.people.length} anzeigen`}):S.stAll&&st.people.length>3?fill(T('st-alle'),{TEXT:'Weniger anzeigen'}):'');
  }
  return segT+group('Präsenz',segS+body)+group('Archiv',archive());
}
function openAus(){S.trTab='aus';S.stats=null;S.stAll=false;resetArchive();S.arAfter=()=>{S.stats=null;loadStats();};draw();}

export const training={
  html(){
    const d=S.data,plusB=manages().length&&'total'in d?T('f-plus'):'',none=!mine(d.me).length&&!boss(d);
    const top=tabs()?v18()?fill(T('tr-seg3'),{L:!aus()&&!rfT(),A:aus(),R:rfT()}):fill(T('tr-seg'),{L:!aus(),A:aus()}):'';
    if(aus())return head(TITEL,plusB,'Präsenz und Archiv deiner Teams')+main(top+stats(),24);
    const seg=trainer(d)&&S.team?`<div class="seg" role="group" aria-label="Team">${teams().map(t=>`<button type="button" id="tab-${esc(t.key)}" data-tab="${esc(t.key)}" aria-pressed="${t.key===S.team}">${esc(t.name)}</button>`).join('')}</div>`:'';
    // Ref-Einsätze des Teams, das oben gewählt ist
    if(rfT()){const o=rfTeams(),t=o.includes(S.team)?S.team:o[0];
      const segR=o.length>1?`<div class="seg" role="group" aria-label="Team">${o.map(k=>`<button type="button" id="tab-${esc(k)}" data-tab="${esc(k)}" aria-pressed="${k===t}">${esc(teamOf(k).name)}</button>`).join('')}</div>`:'';
      return head(TITEL,'','Wer von deinem Team pfeift wann?')+main(top+segR+(t?refList(t):'<p style="margin:4px 2px;line-height:1.5">Du leitest noch kein Team.</p>'),24);}
    const cards=d.trainings.length?months(d.trainings,card):`<p style="margin:4px 2px;line-height:1.5">${none?'Du bist noch in keinem Team. Ein Admin teilt dich ein.':`Im Moment ist kein Training geplant.${plusB?' Tippe oben auf das Plus, um eines zu erstellen.':''}`}</p>`;
    return head(TITEL,plusB,'An- und abmelden bis 12:00 am Trainingstag')+main(top+seg+cards+(d.total>d.trainings.length?T('f-more'):''),24);
  },
  bind(){
    if($('#plus'))$('#plus').onclick=()=>edit();
    $$('[data-trtab]').forEach(b=>b.onclick=()=>{const t=b.dataset.trtab;if(t===S.trTab)return;if(t==='aus')openAus();else{S.trTab=t==='ref'?'ref':'list';draw();}byId('seg-'+t)?.focus();});
    if(aus()){
      $$('[data-st]').forEach(b=>b.onclick=()=>{if(b.dataset.st===S.stTeam)return;S.stTeam=b.dataset.st;S.stats=null;S.stAll=false;resetArchive();draw();byId('st-'+S.stTeam)?.focus();});
      if($('#st-alle'))$('#st-alle').onclick=()=>{S.stAll=!S.stAll;draw();if(!S.stAll)byId('st-alle')?.scrollIntoView({block:'center'});};
      $$('[data-span]').forEach(b=>b.onclick=()=>{if(b.dataset.span===S.stSpan)return;S.stSpan=b.dataset.span;draw();byId('span-'+S.stSpan)?.focus();});
      bindArchive();paint();return;
    }
    $$('[data-tab]').forEach(b=>b.onclick=()=>b.dataset.tab!==S.team&&pick(b.dataset.tab));
    if($('#more'))$('#more').onclick=e=>{e.currentTarget.disabled=true;S.many+=10;load(true);};
  }};
// Admins, ab Schritt 13 auch Coaches, wechseln zwischen den Teams
async function pick(k){const old=S.team,was=S.data;S.team=k;S.tr=S.open=S.ask=null;S.many=5;S.shown='';await load(true);if(S.data===was){S.team=old;draw();toast(TXT.net);}}

// Formular: ohne t ein neues Training, mit t ein bestehendes ändern
// Admins kreuzen ab Schritt 12 ein oder mehrere Teams an, auch beim Ändern, ab Schritt 13 auch alle Coaches. Den ganzen Verein gibt es bei Trainings nicht.
export function edit(t){
  const l=S.data.trainings,o=t||l[l.length-1],today=iso(Date.now()),was=t&&iso(t.starts_at),answers=t?t.people.filter(p=>p.coming!=null).length:0,later=t?.later||0,can=manages();
  const multi=v12()&&(boss(S.data)||trainer(S.data)),all=teams().map(x=>x.key),cur=t?(t.teams||[t.team]):null;
  S.view='form';hush();
  root.innerHTML=fill(T('t-edit'),{TITLE:t?'Training ändern':'Training erstellen',TEAM:multi?fill(T('w-box'),{ITEMS:all.map(k=>fill(T('w-check'),{KEY:esc(k),LOOK:teamOf(k).look,NAME:esc(teamOf(k).name.replace(/^Team /,''))})).join(''),HINT:T('w-hint3'),NOTE:t&&answers?T('w-note'):''})
    :t||can.length<2?fill(T('e-lock'),{NAME:esc(teamOf(t?t.team||S.data.me.team:can[0]).name)}):pickTeam('Für welches Team?',can,S.team&&can.includes(S.team)?S.team:can[0]),CTA:t?'Speichern':'Veröffentlichen',SUB:later?T('e-sub'):'',REPEAT:t?'':T('e-rep'),DELETE:t?fill(T('e-del'),{ONE:later?'Nur dieses Training':'Endgültig löschen',ALL:later?fill(T('e-all'),{ALLTXT:later===1?'Dieses und das spätere der Serie':`Dieses und die ${later} späteren der Serie`}):''}):''});scrollTo(0,0);
  if(multi){
    const on=cur||[S.team&&all.includes(S.team)?S.team:all[0]],box=()=>$$('[name=teams]');box().forEach(x=>x.checked=on.includes(x.value));
    box().forEach(x=>x.onchange=()=>{const n=byId('h-teams');if(n){const now=box().filter(y=>y.checked).map(y=>y.value).sort().join(),txt=now===[...on].sort().join()?'':'Andere Teams gewählt: Die Antworten von allen, die nicht mehr eingeladen sind, werden gelöscht.';n.textContent=txt;n.hidden=!txt;}});
  }
  const f=$('form').elements,cta=$('form [type=submit] span'),weeks=()=>f.rep?.checked&&f.last.value>=f.day.value&&f.day.value?Math.floor((new Date(f.last.value)-new Date(f.day.value))/6048e5)+1:1;
  f.day.min=today;f.day.value=was||plus(today,1);f.from.value=o?HM(o.starts_at):'19:30';f.to.value=o?HM(o.ends_at):'21:00';f.place.value=o?o.place:'';
  const set=(i,x)=>{const n=$(i);if(n.textContent!==x)n.textContent=x;n.hidden=!x;};
  const upd=()=>{
    const d=f.day.value,from=f.from.value,rep=!!f.rep?.checked,before=from<'18:00',close=d&&plus(d,before?-1:0),over=d&&from&&`${close} 12:00`<=`${today} ${HM(Date.now())}`,n=weeks();
    set('#h-day',d?`${weekday(d)}${d===today?', heute':d===plus(today,1)?', morgen':''}`:'');
    set('#h-moved',t&&d&&d!==was&&answers?`Neues Datum: ${answers===1?'Die bisherige Antwort wird':`Die ${answers} bisherigen Antworten werden`} gelöscht, das Team muss sich neu an- oder abmelden.`:'');
    if(f.rep){$('#rep-box').hidden=!rep;$('#rep-box').style.display=rep?'flex':'none';f.last.min=d;if(rep&&!f.last.value&&d)return f.last.value=plus(d,63),upd();set('#h-last',rep&&d&&f.last.value>=d?`Jeden ${weekday(d)}, ${n===1?'1 Training':`${n} Trainings`}. Das letzte ist am ${short(plus(d,7*(n-1)))}`:'');cta.textContent=n>1?`${n} Trainings veröffentlichen`:'Veröffentlichen';}
    set('#h-close',!d||!from?'':over?`Achtung: Der Anmeldeschluss am ${short(close)} um 12:00 ist schon vorbei. Das Team kann für diesen Tag nicht mehr antworten.`:n>1?`Das Team kann sich jeweils bis 12:00 am ${before?'Vortag':'Trainingstag'} an- oder abmelden.`:`Das Team kann sich bis ${short(close)}, 12:00 an- oder abmelden.`);
    $('#h-close').style.color=over?'#C2231B':'';
  };
  $('form').oninput=$('form').onchange=upd;upd();
  $('#close').onclick=()=>draw(true);
  submit(async()=>{
    const d=f.day.value,a={p_day:d,p_from:f.from.value,p_to:f.to.value,p_place:f.place.value.trim()},rep=f.rep?.checked,bad=!d||!a.p_from||!a.p_to?'fehlt':a.p_to<=a.p_from?'zeit':a.p_place.length<2?'ort':`${d} ${a.p_from}`<=`${today} ${HM(Date.now())}`?'vergangen':rep&&!(f.last.value>=d)?'letztes':'';
    if(bad)return say(TXT[bad]);
    const sel=multi&&$$('[name=teams]').filter(x=>x.checked).map(x=>x.value);if(multi&&!sel.length)return say(TXT.teams_t);
    const r=t?{r:await rpc(multi?'change_training_for':'change_training',{training:t.id,...multi&&{p_teams:sel},...a})}
      :multi?await rpc('add_trainings_teams',{p_teams:sel,...a,p_last:rep?f.last.value:null})
      :await rpc(S.data.manages?'add_trainings_for':'add_trainings',{...S.data.manages&&{p_team:f.team?f.team.value:can[0]},...a,p_last:rep?f.last.value:null}),n=weeks();
    if(r.r!=='ok')return say(TXT[r.r]||r.r);
    if(S.team&&f.team)S.team=f.team.value;
    if(S.team&&sel&&!sel.includes(S.team))S.team=sel[0];
    if(!t)S.page='training';
    await load();toast(t?'Gespeichert.':r.n===1&&n===1?'Training veröffentlicht.':r.n<n?`${r.n} von ${n} Trainings veröffentlicht. Die anderen gab es schon.`:`${r.n} Trainings veröffentlicht.`);
  });
  if(t){
    const box=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
    $('#del-t').onclick=()=>box(true);$('#del-no').onclick=()=>box(false);
    const kill=all=>async e=>{const b=e.currentTarget;b.disabled=true;say('');try{const r=await rpc('remove_training',{training:t.id,later:all});if(r.r!=='ok')say(TXT[r.r]||r.r);else{await load();toast(r.n===1?'Training gelöscht.':`${r.n} Trainings gelöscht.`);}}catch(x){say(why(x));}b.disabled=false;};
    $('#del-1').onclick=kill(false);if(later)$('#del-n').onclick=kill(true);
  }
}
