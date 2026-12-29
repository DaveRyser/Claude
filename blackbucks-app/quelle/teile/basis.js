// Was beide Apps brauchen, die Vereins-App und die Ref-App für alle (refapp/): Seite zeichnen, Hinweis, Fenster von unten, Datum. Ohne Datenbank.
export const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],root=$('#app'),byId=i=>document.getElementById(i);
// Eine Teamfarbe, die erst eine spätere Version kennt, erscheint wie der Verein, statt dass die Seite hängen bleibt.
export const T=id=>(byId('tpl-'+id)||byId('tpl-'+id.replace(/^(tm|sq|pr|person|tile|ar|ko)-[a-z]+/,'$1-verein'))).innerHTML;
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export const fill=(h,o)=>h.replace(/%%(\w+)%%/g,(m,k)=>o[k]??'');
// Ein Platzhalter steht immer in Anführungszeichen, sonst macht der Browser ihn beim Lesen der Seite klein. Darum wird data-aus erst hier zu «disabled».
export const aus=(h,ja)=>h.replace(/ data-aus="[^"]*"/,ja?' disabled':'');

// Mit «Einfache Sprache» ersetzt teile/einfach.js hier schwierige Texte
export const sprache={wort:t=>t};
export const toast=t=>{const b=$('#toast');b.textContent=sprache.wort(t);b.hidden=false;clearTimeout(b.t);b.t=setTimeout(()=>b.hidden=true,3500);};
export const hush=()=>{$('#toast').hidden=true;};
// Klappt etwas auf, geht oft etwas anderes darüber zu. Das Angetippte bleibt trotzdem am gleichen Ort auf dem Bildschirm.
export const halte=(b,tu)=>{const y=()=>byId(b.id)?.getBoundingClientRect().top,war=y();tu();const ist=y();if(war!=null&&ist!=null)scrollBy(0,ist-war);};

// Datum, immer Schweizer Zeit. Kalendertage als 2026-12-22.
export const DAY=(d,o)=>new Intl.DateTimeFormat('de-CH',{timeZone:'Europe/Zurich',...o}).format(new Date(d)).replace(/\.$/,''),HM=d=>DAY(d,{hour:'2-digit',minute:'2-digit'});

// Auswahl, die von unten über die Seite kommt. Schliesst mit X, Esc, einem Tipp daneben oder nach der Auswahl.
export function sheet(title,body,pick){
  shut();hush();const o=document.createElement('div'),from=document.activeElement?.id;o.id='sheet';o.innerHTML=fill(T('sheet'),{TITLE:title,BODY:body});document.body.append(o);ruhe(true);
  const close=()=>{shut();from&&byId(from)?.focus({preventScroll:true});};
  o.onclick=e=>{const b=e.target.closest('button,a');if(e.target===o||b?.dataset.close)close();else if(b&&pick){close();pick(b);}};
  o.onkeydown=e=>{if(e.key==='Escape')close();};o.querySelector('[data-close]').focus({preventScroll:true});
}
const ruhe=an=>{root.inert=an;const n=$('#nav');if(n)n.inert=an;}; // die Ref-App für alle hat unten keine Reiter
export const shut=()=>{byId('sheet')?.remove();ruhe(false);};
