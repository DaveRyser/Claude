// Kalender, «Be a Fan» (ab Schritt 33): die letzten vier Resultate und die nächsten Gamedays von allen Teams im Verein, zum Zuschauen.
// Hier trägt niemand etwas ein: Es stehen alle Events da, die Gameday, Playoffs oder Bowl im Titel haben, und nur die. Resultate kommen von den Spielen.
import {$,$$,T,esc,fill,rpc,S,TXT,why,toast,DAY,iso,HM,teamOf,names,group} from './hilfe.js';
import {draw} from '../app.js';
import {when} from './kalender.js';

// Gleich wie private.ist_gameday in der Datenbank. Eine Datenbank mit dem ersten Text von Schritt 33 schickt noch mehr mit, zum Beispiel Filmstudys.
const ZUSCHAUEN=/game[ -]?day|play[ -]?off|bowl(?!ing|en)/i,passt=e=>ZUSCHAUEN.test(e.title)&&!/film/i.test(e.title);

export async function loadFan(){
  try{const d=await rpc('fan_seite');if(!d)return;d.naechste=d.naechste.filter(passt);const neu=JSON.stringify(d);if(JSON.stringify(S.fan)===neu)return;S.fan=d;if(S.view==='app'&&S.page==='kalender'&&S.cal==='fan'&&!S.who)draw();}catch(e){S.fan??={letzte:[],naechste:[]};toast(why(e));}
}
const kurz=k=>teamOf(k).name.replace(/^Team /,'');
function karte(e){
  const d=e.starts_at,t=e.teams,look=t?.length===1?teamOf(t[0]).look:'verein';
  return fill(T('fan-karte'),{TILE:fill(T('fan-tile-'+look),{DOW:DAY(d,{weekday:'short'}),DAY:DAY(d,{day:'numeric'}),MON:DAY(d,{month:'short'}).replace('.','')}),TITLE:esc(e.title),TEAM:esc(t?names(t):'Ganzer Verein'),PLACE:esc(e.place),
    TIME:e.last_day?when(e):HM(d)==='00:00'?'':'ab '+HM(d),FUSS:e.dabei?T('fan-dabei'):fill(T('fan-knopf'),{ID:e.id,ON:e.fan,TEXT:!e.fans?'Noch kommt niemand':e.fans===1?'1 Person kommt zuschauen':`${e.fans} kommen zuschauen`})});
}
export function fan(){
  const d=S.fan;if(!d)return '<p style="margin:0">Wird geladen …</p>';
  const l=S.fanAlle?d.naechste:d.naechste.slice(0,3),rest=d.naechste.length-3;
  return (d.letzte.length?group('Letzte Resultate',fill(T('fan-res'),{ROWS:d.letzte.map(x=>fill(T('fan-row'),{LOOK:teamOf(x.team).look,TEAM:esc(kurz(x.team)),A:x.us,B:x.them,VS:esc(x.vs)})).join('')})+T('fan-mehr')):'')
    +group('Nächste Gamedays',(l.map(karte).join('')||'<p style="margin:0;line-height:1.5">Im Moment ist kein Gameday geplant.</p>')+(rest>0?fill(T('fan-alle'),{EXP:!!S.fanAlle,TEXT:S.fanAlle?'Weniger anzeigen':`${rest} weitere${rest===1?'r Gameday':' Gamedays'}`}):''));
}
export function bindFan(){
  loadFan();
  if($('#fan-alle'))$('#fan-alle').onclick=()=>{S.fanAlle=!S.fanAlle;draw();$('#fan-alle')?.focus({preventScroll:true});};
  // die Liste aller Teams mit Resultaten und Stats steht hinter dem Tacho auf der Startseite
  if($('#fan-mehr'))$('#fan-mehr').onclick=()=>{S.page='start';S.sa='teams';draw(true);};
  $$('#app [data-fan]').forEach(b=>b.onclick=async()=>{
    const e=S.fan.naechste.find(x=>x.id===+b.dataset.fan),on=!e.fan;b.disabled=true;
    try{const r=await rpc('fan',{p_event:e.id,p_on:on});if(r!=='ok')toast(TXT[r]||r);else{e.fan=on;e.fans+=on?1:-1;}}catch(x){toast(why(x));}
    draw();$(`#fan${e.id}`)?.focus({preventScroll:true});
  });
}
