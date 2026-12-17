// Gemeinsame Helfer: Seite zeichnen, Meldungen, Datum, Verbindung zu Supabase
import {createClient} from '@supabase/supabase-js';
export const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],root=$('#app'),byId=i=>document.getElementById(i);
export const T=id=>byId('tpl-'+id).innerHTML;
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export const fill=(h,o)=>h.replace(/%%(\w+)%%/g,(m,k)=>o[k]??'');
export const ready=CONFIG.url&&CONFIG.key,sb=ready&&createClient(CONFIG.url,CONFIG.key);
export const rpc=async(f,a)=>{const {data,error}=await sb.rpc(f,a);if(error)throw error;return data;};

// Was die App gerade weiss. view: 'app' = ein Reiter ist offen, 'form' = ein Formular, sonst Anmeldung.
export const S={session:null,data:null,view:'',page:'start',shown:'',
 open:null,ask:null,many:5,team:null,               // Trainings
 cal:'events',ev:null,eask:null,who:null,kurse:null, // Kalender: offenes Event, Rückfrage, «Wer kommt?», Kurse
 inf:'info',                                        // Info: Verein oder Verband
 folk:null,person:null,drafts:{},bar:'people',q:'',all:false,rm:null,
 arch:null,arMany:10,arOpen:null,arFolk:{},arDraft:{},arAdd:false,arRm:false,             // Archiv
 hold:false,epoch:0};                                // Passwort zurücksetzen: in dieser Zeit lädt die App nichts
const LEER={...S};
export const reset=()=>Object.assign(S,{...LEER,drafts:{},arFolk:{},arDraft:{},session:S.session,view:S.view});

export const TXT={code:'Gib den Code aus der E-Mail ein, ohne Buchstaben.',code_alt:'Der Code stimmt nicht oder ist abgelaufen. Lass dir einen neuen schicken.',gleich:'Nimm ein anderes Passwort als bisher.',mail_aus:'Die App kann im Moment keine E-Mails verschicken. Melde dich bei einem Admin.',mail_falsch:'Prüf deine E-Mail-Adresse.',nur_admin:'Das kann jetzt nur noch ein Admin einstellen.',
 net:'Keine Verbindung. Prüf dein Internet und versuch es nochmals.',login:'E-Mail oder Passwort stimmt nicht.',exists:'Mit dieser E-Mail gibt es schon ein Konto. Melde dich an.',weak:'Das Passwort braucht mindestens 8 Zeichen.',rate:'Zu viele Versuche. Warte kurz und versuch es nochmals.',
 falsch:'Das Vereinspasswort stimmt nicht.',zu_viele:'Zu viele Fehlversuche. Versuch es in einer Stunde nochmals.',name:'Trag deinen Namen ein (2 bis 40 Zeichen).',number:'Die Trikotnummer geht von 0 bis 99.',
 zu_spaet:'Die Anmeldung ist geschlossen. Schreib dem Coach.',abgesagt:'Dieses Training ist abgesagt.',kein_coach:'Das kann nur ein Coach.',vorbei:'Das Training hat schon angefangen.',nicht_gefunden:'Dieses Training gibt es nicht mehr.',
 fehlt:'Füll Datum, Von und Bis aus.',zeit:'Das Ende muss nach dem Beginn liegen.',ort:'Trag einen Ort ein (2 bis 80 Zeichen).',vergangen:'Dieser Zeitpunkt ist schon vorbei.',letztes:'«Wiederholen bis» muss nach dem ersten Datum liegen.',zu_weit:'Das geht höchstens ein Jahr im Voraus.',schon_da:'Um diese Zeit gibt es schon ein Training.',
 kein_admin:'Das kann nur ein Admin.',person_weg:'Dieses Konto gibt es nicht mehr.',globaladmin:'Den Globaladmin kann niemand sonst ändern.',selbst:'Die Rolle Admin kannst du dir nicht selbst wegnehmen.',
 telefon:'Diese Handynummer stimmt nicht. Schreib sie so: 079 555 01 24. Nummern aus dem Ausland beginnen mit +49, +43 und so weiter.',foto:'Dieses Foto lässt sich nicht verwenden. Nimm ein anderes.',
 event_weg:'Das gibt es nicht mehr.',event_abgesagt:'Dieses Event ist abgesagt.',event_recht:'Du kannst nur Events für deine Teams erstellen.',fehlt_event:'Füll Datum und Zeit aus.',titel:'Gib einen Titel ein (2 bis 60 Zeichen).',zu_weit_event:'Das geht höchstens zwei Jahre im Voraus.',
 letzter_tag:'«Letzter Tag» muss nach dem ersten liegen, höchstens 30 Tage später.',schluss_spaet:'«Anmelden bis» darf nicht nach dem Event liegen.',schluss_vorbei:'«Anmelden bis» ist schon vorbei.',text_lang:'Der Text ist zu lang.',link:'Dieser Link stimmt nicht. Kopier ihn am besten aus dem Browser.',
 team_weg:'Dieses Team gibt es nicht mehr.',teamname:'Gib einen Namen ein (2 bis 30 Zeichen).',team_gibt_es:'Ein Team mit diesem Namen gibt es schon.',genug_teams:'Mehr als 12 Teams gehen nicht.',letztes_team:'Das letzte Team kannst du nicht löschen.'};
export const why=e=>{const c=e?.code||'',m=e?.message||'';if(c==='invalid_credentials')return TXT.login;if(c==='user_already_exists'||c==='email_exists')return TXT.exists;if(c==='weak_password')return TXT.weak;if(c==='otp_expired')return TXT.code_alt;if(c==='same_password')return TXT.gleich;if(c==='email_address_not_authorized'||/sending .*email/i.test(m))return TXT.mail_aus;if(c==='email_address_invalid'||c==='validation_failed'&&/email/i.test(m))return TXT.mail_falsch;if(/rate/.test(c)||e?.status===429)return TXT.rate;if(/fetch|network|load failed/i.test(m))return TXT.net;return 'Das hat nicht geklappt: '+(m||'unbekannter Fehler');};
export const say=(t,bad)=>{const m=$('#msg');if(m){m.textContent=t;m.hidden=!t;m.style.background=bad===false?'#CDEFD4':'#FBE1DE';}};
export const toast=t=>{const b=$('#toast');b.textContent=t;b.hidden=false;clearTimeout(b.t);b.t=setTimeout(()=>b.hidden=true,3500);};
export const hush=()=>{$('#toast').hidden=true;};
// Formular abschicken: Knopf sperren, Fehler anzeigen
export const submit=run=>{$('form').onsubmit=async e=>{e.preventDefault();const b=$('form [type=submit]');say('');b.disabled=true;try{await run(Object.fromEntries(new FormData(e.target)));}catch(x){say(why(x));}finally{b.disabled=false;}};};

// Datum, immer Schweizer Zeit. Kalendertage als 2026-12-22.
export const DAY=(d,o)=>new Intl.DateTimeFormat('de-CH',{timeZone:'Europe/Zurich',...o}).format(new Date(d)).replace(/\.$/,''),HM=d=>DAY(d,{hour:'2-digit',minute:'2-digit'});
export const iso=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d));
export const plus=(s,n)=>{const d=new Date(s+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export const weekday=s=>DAY(s+'T12:00Z',{weekday:'long'}),short=s=>{const d=s+'T12:00Z';return `${DAY(d,{weekday:'short'})} ${DAY(d,{day:'numeric'})}. ${DAY(d,{month:'short'})}`;};

// Teams und Rollen
export const ROLE={coach:'Coach',admin:'Admin',globaladmin:'Globaladmin'};
export const JOBS={coach:'Coach',spielervertretung:'Spielervertreter:in',vorstand:'Vorstand',praesidium:'Präsident:in',co_praesidium:'Co-Präsident:in',finanzen:'Finanzen',sport:'Sportchef:in',material:'Materialverantwortlich',hudl:'Hudl-Verantwortlich',js:'J+S',admin:'Admin'};
export const teams=()=>S.data?.teams||[{key:'black',name:'Team Black',look:'black'},{key:'white',name:'Team White',look:'white'}];
export const teamOf=k=>teams().find(t=>t.key===k)||{key:k,name:'Team',look:'verein'},look=a=>a.length?teamOf(a[0]).look:'none';
export const list=a=>a.length<2?a[0]||'':a.slice(0,-1).join(', ')+' und '+a[a.length-1];
export const names=a=>{const n=a.map(k=>teamOf(k).name);return list(n.length>1&&n.every(x=>x.startsWith('Team '))?n.map((x,i)=>i?x.slice(5):x):n);};
export const mine=m=>m.teams||(m.team?[m.team]:[]);
export const boss=d=>!!d?.me?.teams&&(d.me.role==='admin'||d.me.role==='globaladmin');
export const coachy=m=>!!ROLE[m?.role];
export const pickTeam=(legend,keys,on)=>`<fieldset style="border:0;margin:0;padding:0;min-width:0"><legend style="font-size:14.5px;font-weight:700;padding:0 0 6px">${legend}</legend><div class="seg">${keys.map(k=>`<label><input type="radio" name="team" value="${esc(k)}"${k===on?' checked':''}><span>${esc(teamOf(k).name)}</span></label>`).join('')}</div></fieldset>`;
export const group=(title,items)=>fill(T('group'),{TITLE:title,ITEMS:items}),main=(body,gap=28)=>fill(T('main'),{BODY:body,GAP:gap});
export const head=(title,action='',sub='')=>fill(T(coachy(S.data.me)?'head-k':'head-m'),{TITLE:title,ACTION:action,SUB:sub});
export const back=(title,sub='',size=34)=>fill(T(coachy(S.data.me)?'back-k':'back-m'),{TITLE:title,SUB:sub,SIZE:size});

export const num=n=>n??'–',RED='#C2231B',GREEN='#1B7A35',GOLD='#E4B009';

// Auswahl, die von unten über die Seite kommt. Schliesst mit X, Esc, einem Tipp daneben oder nach der Auswahl.
export function sheet(title,body,pick){
  shut();hush();const o=document.createElement('div'),from=document.activeElement?.id;o.id='sheet';o.innerHTML=fill(T('sheet'),{TITLE:title,BODY:body});document.body.append(o);root.inert=$('#nav').inert=true;
  const close=()=>{shut();from&&byId(from)?.focus({preventScroll:true});};
  o.onclick=e=>{const b=e.target.closest('button,a');if(e.target===o||b?.dataset.close)close();else if(b&&pick){close();pick(b);}};
  o.onkeydown=e=>{if(e.key==='Escape')close();};o.querySelector('[data-close]').focus({preventScroll:true});
}
// Datenschutz: liegt über der Seite, damit nichts verloren geht, was schon eingetippt ist
export const privacy=()=>$$('#app [data-ds]').forEach(b=>b.onclick=()=>sheet('Datenschutz',T('ds')));
export const shut=()=>{byId('sheet')?.remove();root.inert=$('#nav').inert=false;};
// Text von Mitgliedern: harmlos machen, Adressen im Internet werden zu Links
export const linked=t=>esc(t).replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g,u=>`<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
