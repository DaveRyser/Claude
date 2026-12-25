// Ref-App für alle: Startbild beim ersten Öffnen und das Tutorial. Die Folien sind die gleichen wie in der Vereins-App (tutr- in vorlagen.mjs).
import {$,T,fill,hush,root,S} from './hilfe.js';
import {draw} from './app.js';

const GESEHEN='ref-app-gesehen',FOLIEN=['muenze','uhr','punkte','fouls','stats','setup'];
export const neuHier=()=>{try{return !localStorage.getItem(GESEHEN);}catch(e){return false;}};
const leiste=n=>`<div role="img" aria-label="Schritt ${n} von ${FOLIEN.length}" class="schritte" style="grid-template-columns:repeat(${FOLIEN.length},minmax(0,1fr))">${FOLIEN.map((_,i)=>`<i${i<n?' class="an"':''}></i>`).join('')}</div>`;
// Aus dem Setup beginnt es gleich mit der ersten Folie, beim ersten Öffnen mit dem Startbild
export function refTutorial(ersteMal){
  S.view='tut';hush();document.body.classList.add('dunkel');
  const fertig=()=>{try{localStorage.setItem(GESEHEN,'1');}catch(e){}draw(true);$('.ra-tabs [aria-pressed=true]')?.focus({preventScroll:true});};
  const zeig=h=>{root.innerHTML=h;scrollTo(0,0);$('#tut-weg').onclick=fertig;};
  const folie=n=>{zeig(fill(T('tutr-'+FOLIEN[n-1]),{SCHRITT:leiste(n),WEITER:n<FOLIEN.length?'Weiter':'Los geht’s'}));$('#tut-go').onclick=n<FOLIEN.length?()=>folie(n+1):fertig;$('#tut-go').focus({preventScroll:true});};
  if(ersteMal!==true)return folie(1);
  zeig(fill(T('tutr-0'),{N:'sechs'}));$('#tut-go').onclick=()=>folie(1);
}
