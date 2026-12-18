// Bilder für Events: welche es gibt, welche zum Verein oder zu einem Team passen, und welches ein Event ohne eigenes Foto zeigt.
// Die Bilder liegen in bilder/ neben der App. Für jedes Team gibt es Event und Gameday in seiner Farbe, dazu vier für alle.
import {T,fill,teamOf} from './hilfe.js';

export const NORM=['film','home','playoffs','training'],CLUB=['verein','hv','bowls','weekend'];
const NAME={verein:'Event',hv:'HV',bowls:'Bowls',weekend:'Weekend',film:'Film Study',home:'Home Game',playoffs:'Playoffs',training:'Training'};
const LOOKS=['black','white','verein','grau','gruen'];
export const ok=k=>typeof k==='string'&&(k in NAME||new RegExp(`^(event|gameday)-(${LOOKS.join('|')})$`).test(k));
const lookOf=k=>{const l=teamOf(k)?.look;return LOOKS.includes(l)?l:'verein';};
// Welche Bilder es gibt: ohne Teams für den ganzen Verein, sonst Event und Gameday in der Farbe jedes Teams
export const allowed=ts=>ts?.length?[...new Set(ts.map(lookOf))].flatMap(l=>[`event-${l}`,`gameday-${l}`]).concat(NORM):CLUB.concat(NORM);
// Name unter dem Bild. Bei Teams in verschiedenen Farben steht das Team dabei.
export const label=(k,ts)=>{
  const m=/^(event|gameday)-(\w+)$/.exec(k||'');if(!m)return NAME[k]||'Bild';
  const base=m[1]==='event'?'Event':'Gameday',looks=new Set((ts||[]).map(lookOf));if(looks.size<2)return base;
  const t=(ts||[]).find(x=>lookOf(x)===m[2]);return t?`${base} ${teamOf(t).name.replace(/^Team /,'')}`:base;
};
// Die Art des Events folgt dem Bild: Gamedays stehen gross auf der Startseite und haben gleich eine Anmeldung
export const kindOf=k=>/^gameday-|^(home|playoffs|bowls)$/.test(k)?'gameday':k==='weekend'?'weekend':k==='hv'?'hv':'event';
const guess=t=>/bowl/i.test(t)?'bowls':/play-?offs?/i.test(t)?'playoffs':/home ?game|heimspiel/i.test(t)?'home':/film|video/i.test(t)?'film'
  :/weekend|wochenende|lager|camp/i.test(t)?'weekend':/versammlung|\bhv\b|\bgv\b|sitzung/i.test(t)?'hv'
  :/game ?day|\bspiel(e|tag)?\b|auswärtsspiel|turnier|saison/i.test(t)?'gameday':/training/i.test(t)?'training':'event';
// Aus dem Titel das passende Bild, solange niemand selbst eines wählt
export const auto=(title,ts)=>{
  const g=guess(title||''),l=ts?.length?lookOf(ts[0]):null;
  if(allowed(ts).includes(g))return g;
  return g==='gameday'?(l?`gameday-${l}`:'verein'):l?`event-${l}`:'verein';
};
// Welches Bild ein Event zeigt: das gewählte, sonst eines passend zu Art und erstem Team
export const picOf=e=>{
  if(ok(e.pic))return e.pic;
  const ts=e.teams||(e.team?[e.team]:null),l=ts?.length?lookOf(ts[0]):null;
  return e.kind==='gameday'?(l?`gameday-${l}`:'verein'):e.kind==='hv'?'hv':e.kind==='weekend'?'weekend':l?`event-${l}`:'verein';
};
export const pic=(e,w)=>fill(T('pic-img'),{W:w,PIC:e.photo||'',SRC:picOf(e)});
