// Was beide Apps brauchen, die Vereins-App und die Ref-App für alle (refapp/): Seite zeichnen, Hinweis, Fenster von unten, Datum. Ohne Datenbank.
// Was eine andere Sprache oder «Einfache Sprache» an Texten ändert, hängt sich hier ein (teile/sprache.js, teile/einfach.js). Die Ref-App für alle ist nur deutsch.
//  wort: schwierige Texte · vorlage: eine Vorlage übersetzen · fehlt: was für einen Platzhalter ohne Wert kommt · loc: Sprache der Daten · deutsch, englisch: Diese Seite gibt es nur so
export const sprache={wort:t=>t,vorlage:(id,h)=>h,fehlt:()=>'',loc:()=>'de-CH',deutsch:()=>true,englisch:()=>false};
export const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],root=$('#app'),byId=i=>document.getElementById(i);
// Eine Teamfarbe, die erst eine spätere Version kennt, erscheint wie der Verein, statt dass die Seite hängen bleibt.
export const T=id=>sprache.vorlage(id,(byId('tpl-'+id)||byId('tpl-'+id.replace(/^(tm|sq|pr|person|tile|ar|ko)-[a-z]+/,'$1-verein'))).innerHTML);
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export const fill=(h,o)=>h.replace(/%%(\w+)%%/g,(m,k)=>o[k]??sprache.fehlt(k,o));
// Ein Platzhalter steht immer in Anführungszeichen, sonst macht der Browser ihn beim Lesen der Seite klein. Darum wird data-aus erst hier zu «disabled».
export const aus=(h,ja)=>h.replace(/ data-aus="[^"]*"/,ja?' disabled':'');

export const toast=t=>{const b=$('#toast');b.textContent=sprache.wort(t);b.hidden=false;clearTimeout(b.t);b.t=setTimeout(()=>b.hidden=true,3500);};
export const hush=()=>{$('#toast').hidden=true;};
// Klappt etwas auf, geht oft etwas anderes darüber zu. Das Angetippte bleibt trotzdem am gleichen Ort auf dem Bildschirm.
export const halte=(b,tu)=>{const y=()=>byId(b.id)?.getBoundingClientRect().top,war=y();tu();const ist=y();if(war!=null&&ist!=null)scrollBy(0,ist-war);};

// Datum, immer Schweizer Zeit. Kalendertage als 2026-12-22.
export const DAY=(d,o)=>{const l=sprache.loc(),s=new Intl.DateTimeFormat(l,{timeZone:'Europe/Zurich',...o}).format(new Date(d));return l==='fr-CH'?s:s.replace(/\.$/,'');},HM=d=>DAY(d,{hour:'2-digit',minute:'2-digit'});
// Der Tag im Text: «29.», auf Englisch «29», auf Französisch «29» und «1er»
export const TAG=d=>{const n=DAY(d,{day:'numeric'}),l=sprache.loc();return l==='de-CH'?n+'.':l==='fr-CH'&&n==='1'?'1er':n;};
// «Di 29. Dezember». monat: 'short' für «Dez». wt: 'long' für «Dienstag, 29. Dezember», '' ohne Wochentag. In anderen Sprachen «Tue 29 December» und «mar. 29 décembre», nie mit Komma.
export const datum=(d,monat='long',wt='short')=>[wt&&DAY(d,{weekday:wt})+(wt==='long'&&sprache.loc()==='de-CH'?',':''),TAG(d),DAY(d,{month:monat})].filter(Boolean).join(' ');

// Auswahl, die von unten über die Seite kommt. Schliesst mit X, Esc, einem Tipp daneben oder nach der Auswahl.
export function sheet(title,body,pick){
  shut();hush();const o=document.createElement('div'),from=document.activeElement?.id;o.id='sheet';o.innerHTML=fill(T('sheet'),{TITLE:title,BODY:body});document.body.append(o);ruhe(true);
  const close=()=>{shut();from&&byId(from)?.focus({preventScroll:true});};
  o.onclick=e=>{const b=e.target.closest('button,a');if(e.target===o||b?.dataset.close)close();else if(b&&pick){close();pick(b);}};
  o.onkeydown=e=>{if(e.key==='Escape')close();};o.querySelector('[data-close]').focus({preventScroll:true});
}
const ruhe=an=>{root.inert=an;const n=$('#nav');if(n)n.inert=an;}; // die Ref-App für alle hat unten keine Reiter
export const shut=()=>{byId('sheet')?.remove();ruhe(false);};
