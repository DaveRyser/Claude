// Ref-App für alle: nur die Ref-App aus teile/refapp.js, ohne Konto und ohne Datenbank. QR-Code scannen, öffnen, pfeifen, Spielbericht über WhatsApp teilen.
import {byId,root,S} from './hilfe.js';
import {refapp,refBis} from '../teile/refapp.js';
import {neuHier,refTutorial} from './tutorial.js';

export function draw(oben){
  const y=S.view==='app'&&!oben?scrollY:0,f=document.activeElement?.id;
  S.view='app';root.innerHTML=refapp.html();refapp.bind();scrollTo(0,y);if(f&&f!=='app')byId(f)?.focus({preventScroll:true});
}
// Wer die App schon kennt oder mitten in einem Spiel ist, sieht das Startbild nicht mehr
if(neuHier()&&refBis()<Date.now())refTutorial(true);else draw(true);
// Danach geht sie auch ohne Internet. Eine neue Version holt sie im Hintergrund, sie gilt ab dem nächsten Öffnen.
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
