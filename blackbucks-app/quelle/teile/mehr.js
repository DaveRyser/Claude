// «Mehr»: Unten haben höchstens sechs Reiter Platz. Sind es mehr, ist der letzte «Mehr», und die übrigen fahren daraus nach oben aus.
// Welche unten stehen und in welcher Reihenfolge, sagt teile/reiter.js. Das Aussehen steht in stil.css unter «Mehr».
import {T,byId,fill,S,root,hush,coachy} from './hilfe.js';

const nav=byId('nav'),knopf=()=>byId('n-mehr'),ruhig=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
export const offen=()=>knopf()?.getAttribute('aria-expanded')==='true';

// zu: gleich heisst ohne Bewegung, zum Beispiel weil sich die Leiste ändert. fokus: zurück auf «Mehr»
export function mehrZu({gleich,fokus}={}){
  const o=byId('mehr'),b=knopf();if(!o)return;
  if(offen()){b.setAttribute('aria-expanded','false');root.inert=false;}
  delete nav.dataset.mehr;
  if(gleich||ruhig())o.remove();else{o.classList.remove('an');o.inert=true;setTimeout(()=>o.remove(),260);}
  if(fokus)b?.focus({preventScroll:true});
}
// l: die übrigen Reiter. go: einen davon öffnen (app.js). Die Seite dahinter bleibt zu sehen, lässt sich so lange aber nicht bedienen.
export function mehrAuf(l,go){
  byId('mehr')?.remove();hush();
  const o=document.createElement('div'),dunkel=coachy(S.data.me);o.id='mehr';o.className=dunkel?'k':'';
  o.innerHTML=fill(T('mehr'),{ITEMS:l.map(k=>T('mr-'+k)).join('')});o.querySelector('#mr-'+S.page)?.setAttribute('aria-current','page');
  nav.before(o);root.inert=true;nav.dataset.mehr=dunkel?'k':'m';knopf()?.setAttribute('aria-expanded','true');
  // Passt alles hinein, gibt es nichts zu scrollen. Sonst scrollt das iPhone statt dem Feld die Seite dahinter.
  const f=o.querySelector('.mr-l');if(f.scrollHeight<=f.clientHeight+1)f.style.touchAction='none';
  o.classList.add('an');o.querySelector('[data-go]').focus({preventScroll:true});
  o.onclick=e=>{const b=e.target.closest('[data-go]');if(!b&&e.target.closest('.mr-l'))return;mehrZu({fokus:true});if(b)go(b.dataset.go);};
}
addEventListener('keydown',e=>{if(e.key==='Escape'&&offen())mehrZu({fokus:true});});
