// Formulare des Kalenders: Event, Refkurs, Refquote und die Seite J+S
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,DAY,HM,iso,plus,weekday,short,teams,teamOf,names,leitung,root,v10,v12,v33} from './hilfe.js';
import {draw,load} from '../app.js';
import {allowed,auto,kindOf,label,picOf} from './bilder.js';
import {manages} from './training.js';
import {pic,show,fetchKurse} from './kalender.js';
import {chooser,paint} from './fotos.js';
import {v14} from './push.js';
import {formTeil,bindForm} from './ablauf.js';

// So steht die Seite J+S da, bis ein Admin sie ändert
export const JS={text:'Jugend+Sport (J+S) ist das Sportförderprogramm des Bundes für Kinder und Jugendliche von 5 bis 20 Jahren. Es unterstützt Vereine mit Beiträgen und vergünstigten Kursen.',points:[['Trainings leiten','Wer bei uns Jugendliche trainiert, besucht den J+S-Leiterkurs.'],['Kosten sparen','J+S bezahlt Beiträge an Trainings und Kurse.'],['Dranbleiben','Die Anerkennung gilt nicht ewig. Mit einer Weiterbildung bleibt sie gültig.']]};

const set=(i,x)=>{const n=$(i);if(n.textContent!==x)n.textContent=x;n.hidden=!x;};
const open=(t,o={})=>{S.view='form';hush();root.innerHTML=fill(T(t),o);scrollTo(0,0);$('#close').onclick=()=>draw(true);return $('form').elements;};
// «Löschen» unten im Formular, mit Rückfrage
function removable(id,done,after){
  const box=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
  $('#del-t').onclick=()=>box(true);$('#del-no').onclick=()=>box(false);
  $('#del-1').onclick=async e=>{const b=e.currentTarget;b.disabled=true;say('');try{const r=await rpc('remove_event',{p_id:id});if(r==='ok'){await after();toast(done);}else say(TXT[r]||r);}catch(x){say(why(x));}b.disabled=false;};
}

// Für wen? Ab Schritt 10 kreuzen Admins (ab Schritt 27 auch der Vorstand) den ganzen Verein oder beliebig viele Teams an, auch beim Ändern. Coaches wählen unter ihren Teams.
export function eventForm(e){
  const can=manages(),all=leitung(S.data),now=()=>iso(Date.now()),was=e&&iso(e.starts_at),answers=e?e.yes+e.no:0;
  // Ab Schritt 33 laden Coaches auch andere Teams ein. Ihr eigenes ist immer dabei.
  const frei=v33()&&!all&&teams().length>1,keys=all?['',...teams().map(t=>t.key)]:frei?[...can,...teams().map(t=>t.key).filter(k=>!can.includes(k))]:can;
  const multi=v10(),cur=e?e.teams||(e.team?[e.team]:null):null,pick=multi&&keys.length>1,item=k=>({KEY:esc(k),LOOK:k?teamOf(k).look:'verein',NAME:k?esc(teamOf(k).name.replace(/^Team /,'')):'Verein'});
  const who=pick?fill(T('w-box'),{ITEMS:keys.map(k=>fill(T('w-check'),item(k))).join(''),HINT:all?T('w-hint2'):frei?T('w-hint4'):'',NOTE:e&&answers?T('w-note'):''})
    :e||keys.length<2?fill(T('e-lock'),{NAME:esc(e?cur?names(cur):'Ganzer Verein':teamOf(can[0]).name)}):fill(T('w-box'),{ITEMS:keys.map(k=>fill(T('w-item'),item(k))).join(''),HINT:all?T('w-hint'):'',NOTE:''});
  // Ab Schritt 14: eine Push-Nachricht pro Event. Ist sie verschickt, steht nur noch, wann und was.
  const pu=e?.push,pushPart=!v14()?'':pu?.sent?fill(T('e-pushed'),{WHEN:esc(`${DAY(pu.sent,{weekday:'short',day:'numeric',month:'long'})}, ${HM(pu.sent)}`),TEXT:esc(pu.text||'')}):T('e-push');
  const f=open('t-event',{TITLE:e?'Event ändern':'Event erstellen',WHO:who,CTA:e?'Speichern':'Veröffentlichen',DELETE:e?T('del-event'):'',PUSH:pushPart,ABLAUF:formTeil()}),AB=bindForm(e,f);
  const P=f.pon?{on:f.pon,day:f.pday,time:f.ptime,text:f.ptext,typed:!!pu?.at}:null;
  if(P&&pu?.at){P.on.checked=true;P.day.value=iso(pu.at);P.time.value=HM(pu.at);P.text.value=pu.text||'';}
  if(P)P.text.addEventListener('input',()=>P.typed=true);
  const pushAt=()=>P&&P.day.value&&P.time.value?new Date(`${P.day.value}T${P.time.value}`):null;
  if(f.team)$('[name=team]').checked=true;
  // ganzer Verein oder Teams: das eine schliesst das andere aus
  const boxes=()=>$$('[name=teams]'),chosen=()=>boxes().filter(x=>x.checked).map(x=>x.value),same=()=>JSON.stringify([...chosen()].sort())===JSON.stringify(cur?[...cur].sort():['']);
  if(pick){
    const on=e?cur||['']:[keys[0]];boxes().forEach(x=>x.checked=on.includes(x.value));
    boxes().forEach(x=>x.onchange=()=>{if(x.checked)boxes().forEach(y=>{if((x.value==='')!==(y.value===''))y.checked=false;});if(frei&&!chosen().some(k=>can.includes(k)))boxes().find(y=>y.value===(can.includes(x.value)?x.value:can[0])).checked=true;const n=byId('h-teams');if(n){const t=same()?'':'Andere Teams gewählt: Die Antworten von allen, die nicht mehr eingeladen sind, werden gelöscht.';n.textContent=t;n.hidden=!t;}retarget();});
  }
  // für wen: null heisst ganzer Verein
  const target=()=>{if(pick){const c=chosen();return !c.length||c.includes('')?null:c;}if(f.team)return f.team.value?[f.team.value]:null;return e?cur:can[0]?[can[0]]:null;};
  // Bild: zuerst für wen, dann passen die Bilder dazu. Bis jemand eines wählt, nimmt die App eines, das zum Titel passt. Oder ein eigenes Foto.
  let photo=e?.photo||'',own=false,kind=e?.kind||'event',pk=e?picOf(e):'verein',picked=!!e,touched={sign:!!e,until:!!e};
  const grid=()=>{const ts=target();$('#pics-grid').innerHTML=allowed(ts).map(k=>fill(T('pic-opt'),{KEY:k,LABEL:esc(label(k,ts))})).join('');
    $$('[name=pic]').forEach(r=>{r.checked=!own&&!photo&&r.value===pk;r.onclick=()=>{pk=r.value;kind=kindOf(pk);picked=true;own=false;photo='';cut.clear();face();upd();};});};
  const face=()=>{
    if(!own){$('#tile').innerHTML=pic({pic:pk,kind,photo},88);paint();}
    $('#pic-name').textContent=own||photo?'Eigenes Foto':label(pk,target());$$('[name=pic]').forEach(r=>r.checked=!own&&!photo&&r.value===pk);
  };
  // anderes Ziel: passt das Bild nicht mehr, nimmt die App wieder eines, das passt
  const retarget=()=>{const ts=target();if(!picked||!allowed(ts).includes(pk)){pk=auto(f.title.value,ts);if(!e||picked)kind=kindOf(pk);}grid();face();upd();};
  const cut=chooser(c=>{own=true;const n=$('#tile canvas')||$('#tile').appendChild(Object.assign(document.createElement('canvas'),{width:220,height:220}));if(n.parentNode.children.length>1)$('#tile').replaceChildren(n);n.style.cssText='display:block;width:88px;height:88px;border-radius:12px';n.getContext('2d').drawImage(c,0,0,220,220);face();});
  $('#pics-open').onclick=()=>{const n=$('#pics');n.hidden=!n.hidden;$('#pics-open').setAttribute('aria-expanded',!n.hidden);};
  $$('[name=team]').forEach(r=>r.addEventListener('change',retarget));
  if(e){f.title.value=e.title;f.day.value=was;f.time.value=HM(e.starts_at)==='00:00'?'':HM(e.starts_at);f.place.value=e.place;f.about.value=e.about;f.multi.checked=!!e.last_day;f.last.value=e.last_day||'';f.sign.checked=!!e.signup_until;f.until.value=e.signup_until||'';}
  else f.day.min=now();
  const upd=ev=>{
    const d=f.day.value,today=now(),n=ev?.target?.name;
    if(n==='sign'||n==='until')touched[n]=true;
    if(!picked){const k=auto(f.title.value,target());if(k!==pk){pk=k;kind=kindOf(k);face();}}
    if(!touched.sign)f.sign.checked=kind==='gameday';
    if(!touched.until&&d){const u=plus(d,-2);f.until.value=u<today?(d<today?d:today):u;}
    set('#h-day',d?`${weekday(d)}${d===today?', heute':d===plus(today,1)?', morgen':''}`:'');
    set('#h-time',f.time.value?'':'Ohne Zeit steht im Kalender nur das Datum. Das passt, solange die Zeit noch nicht feststeht.');
    set('#h-moved',e&&d&&d!==was&&answers?`Neues Datum: ${answers===1?'Die bisherige Antwort wird':`Die ${answers} bisherigen Antworten werden`} gelöscht, alle müssen sich neu an- oder abmelden.`:'');
    $('#multi-box').hidden=!f.multi.checked;$('#sign-box').hidden=!f.sign.checked;f.last.min=d&&plus(d,1);if(f.multi.checked&&!f.last.value&&d)f.last.value=plus(d,1);
    const u=f.until.value;f.until.max=d;f.until.min=e?'':today;set('#h-until',f.sign.checked&&u?`${weekday(u)}. ${u===d?'Die Anmeldung ist bis zum Beginn offen.':'Die Anmeldung ist bis zum Ende dieses Tages offen.'}`:'');
    if(P){
      $('#push-box').hidden=!P.on.checked;P.day.min=today;
      if(P.on.checked){
        if(!P.day.value&&d){const v=plus(d,-1);P.day.value=v<today?today:v;}if(!P.time.value)P.time.value='11:00';
        if(!P.typed)P.text.value=`Nicht vergessen: ${f.title.value.trim()||'unser Event'}${d?` am ${short(d)}`:''}.${f.sign.checked?' Melde dich an!':''}`;
        const at=pushAt(),last=f.multi.checked&&f.last.value?f.last.value:d;
        set('#ph-when',!at?'':at<=Date.now()+6e4?'Diese Zeit ist schon vorbei.':last&&P.day.value>last?'Das ist nach dem Event.':`Kommt am ${short(P.day.value)} um ${P.time.value}.`);
      }
    }
  };
  $('form').oninput=$('form').onchange=upd;if(!e)pk=auto('',target());grid();upd();face();
  // Klappt das Event, aber nicht die Push-Nachricht, ändert der nächste Versuch dasselbe Event, statt ein zweites zu erstellen
  let made=null;
  submit(async()=>{
    const d=f.day.value,t=f.time.value||'00:00',id=e?.id??made;if(f.title.value.trim().length<2)return say(TXT.titel);if(!d)return say(TXT.fehlt_datum);if(f.place.value.trim().length<2)return say(TXT.ort);
    if(f.multi.checked&&!(f.last.value>d))return say(TXT.letzter_tag);if(f.sign.checked&&!f.until.value)return say('Fülle «Anmelden bis» aus.');
    const sel=pick&&chosen();if(sel&&!sel.length)return say(TXT.teams_leer);if(frei&&sel&&!sel.some(k=>can.includes(k)))return say(TXT.eigenes_team);
    const ab=AB?.lesen();if(ab?.fehler)return say(ab.fehler);
    const at=P?.on.checked?pushAt():null;
    if(P?.on.checked){const n=P.text.value.trim().length,last=f.multi.checked?f.last.value:d;if(n<2||n>160)return say(TXT.push_text);if(!at||at<=Date.now()+6e4)return say(TXT.push_zeit);if(P.day.value>last||at>Date.now()+400*864e5)return say(TXT.push_spaet);}
    const rest={p_title:f.title.value,p_place:f.place.value,p_day:d,p_time:t,p_last:f.multi.checked?f.last.value:null,p_until:f.sign.checked?f.until.value:null,p_about:f.about.value,p_photo:own?cut.data():photo?null:e?'':null};
    const r=multi?await rpc(v12()?'save_event_pic':'save_event_for',{p_id:id,p_kind:kind,p_teams:sel?sel.includes('')?null:sel:e?cur:[can[0]],...rest,...v12()&&{p_pic:pk}})
      :await rpc('save_event',{p_id:id,p_kind:kind,p_team:e?e.team:(f.team?f.team.value:can[0])||null,...rest});
    if(r.r!=='ok')return say(TXT[r.r]||r.r);
    if(!e)made=r.id??made;
    if(P&&(P.on.checked||pu?.at)){const x=await rpc('save_event_push',{p_id:r.id??id,p_on:P.on.checked,p_at:at?at.toISOString():null,p_text:P.on.checked?P.text.value:null});if(x!=='ok')return say(TXT[x]||x);}
    if(AB){const x=await AB.speichern(r.id??id);if(x!=='ok')return say(TXT[x]||x);}
    S.page='kalender';S.cal='events';S.who=S.eask=null;S.ev=e?e.id:null;await load();show(r.id??id);toast(e?'Gespeichert.':'Event veröffentlicht.');
  });
  if(e)removable(e.id,'Event gelöscht.',()=>{S.ev=null;return load();});
}

export function courseForm(c){
  const f=open('t-kurs',{TITLE:c?'Refkurs ändern':'Refkurs erstellen',CTA:c?'Speichern':'Veröffentlichen',DELETE:c?T('del-kurs'):''}),after=async()=>{S.page='kalender';S.cal='ref';await load();await fetchKurse();};
  if(c){f.title.value=c.title;f.day.value=iso(c.starts_at);f.time.value=HM(c.starts_at);f.place.value=c.place;f.link.value=c.link;}else f.day.min=iso(Date.now());
  submit(async()=>{
    if(f.title.value.trim().length<2)return say(TXT.titel);if(!f.day.value||!f.time.value)return say(TXT.fehlt_event);if(f.place.value.trim().length<2)return say(TXT.ort);
    const l=f.link.value.trim(),r=await rpc('save_course',{p_id:c?.id??null,p_title:f.title.value,p_place:f.place.value,p_day:f.day.value,p_time:f.time.value,p_link:/^https?:\/\//i.test(l)||!l?l.replace(/^https?/i,x=>x.toLowerCase()):'https://'+l});
    if(r!=='ok')return say(TXT[r]||r);await after();toast(c?'Gespeichert.':'Kurs veröffentlicht.');
  });
  if(c)removable(c.id,'Kurs gelöscht.',after);
}

export function pageForm(k,p){
  const ref=k==='ref',f=open('t-'+k,{TEAMS:ref?teams().map(t=>fill(T('t-have'),{KEY:esc(t.key),NAME:esc(t.name)})).join(''):''}),n=(s,max)=>/^\d{1,2}$/.test(s.trim())&&+s<=max?+s:null;
  if(ref){f.rule.value=p.rule||'';f.need.value=p.need||'';teams().forEach(t=>f['have-'+t.key].value=p.have?.[t.key]??'');}
  else [1,2,3].forEach(i=>{f.text.value=p.text||'';f['a'+i].value=p.points?.[i-1]?.[0]||'';f['b'+i].value=p.points?.[i-1]?.[1]||'';});
  submit(async()=>{
    const d=ref?{...S.kurse?.pages?.ref}:{text:f.text.value.trim()};
    if(ref){
      d.rule=f.rule.value.trim();d.need=n(f.need.value,99);d.have={};if(!d.need)return say('Gib ein, wie viele Refs jedes Team braucht.');
      for(const t of teams()){const v=f['have-'+t.key].value,x=n(v,99);if(v.trim()&&x===null)return say(`Bei ${t.name} steht keine Zahl.`);if(x!==null)d.have[t.key]=x;}
    }else d.points=[1,2,3].map(i=>[f['a'+i].value.trim(),f['b'+i].value.trim()]);
    const r=await rpc('save_page',{p_key:k,p_data:d});if(r!=='ok')return say(TXT[r]||r);await load();await fetchKurse();toast('Gespeichert.');
  });
}
