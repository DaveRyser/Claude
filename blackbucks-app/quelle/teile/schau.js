// Bild und Video einer Übung zum Wischen, im Trainingsordner, bei «Lernen» und auf dem Feld: Zuerst kommt das Bild, einmal weitergewischt das Video.
// Die Punkte im Bild zeigen, wo man ist. Das Video läuft von selbst los, ohne Ton und immer wieder von vorn. Ein Tipp hält es an.
import {$,T,esc,fill,sb,toast} from './hilfe.js';

const ruhig=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
// Wird gerade gewischt? Dann darf sich auf der Seite nichts ändern, sonst springt das Bild zurück. Hält jemand den Finger nur drauf, gilt das drei Sekunden.
let finger=false,zuletzt=0;
export const wischt=()=>Date.now()-zuletzt<(finger?3000:300);
// u: die Übung mit bild und video. Ein Video ist eine Datei im Speicher «ordner» oder ein Link. dunkel: für die schwarze Seite auf dem Feld
export function medien(u,dunkel){
  const v=u?.video,teile=[u?.bild?fill(T('schau-bild'),{PIC:u.bild}):'',!v?'':/^https:\/\//.test(v)?fill(T('schau-link'),{HREF:esc(v)}):T('schau-video')].filter(Boolean);
  return teile.length?fill(T('schau'),{K:dunkel?' k':'',WAS:teile.length>1?'Bild und Video':u.bild?'Bild':'Video',TEILE:teile.join(''),PUNKTE:teile.length>1?T('schau-punkte'):''}):'';
}
export function bindSchau(u){
  const s=$('.schau');if(!s)return;
  const b=s.querySelector('.schau-b'),feld=s.querySelector('.schau-v'),knopf=s.querySelector('button#o-play'),punkte=[...s.querySelectorAll('[data-sp]')],zwei=b.children.length>1;
  // Wie bei Instagram gibt das Bild die Form vor, höchstens quadratisch und höchstens 16 zu 9. So füllt es den Rahmen, und das Video passt sich ein.
  // Die Höhe steht als Anteil der Breite im Rahmen (stil.css). Mit aspect-ratio rechnet Safari in dieser Spalte den Rand mit und macht ihn zu hoch.
  s.addEventListener('load',e=>{const p=e.target;if(p.classList?.contains('foto')&&p.naturalHeight)s.style.setProperty('--h',100/Math.min(16/9,Math.max(1,p.naturalWidth/p.naturalHeight))+'%');},true);
  let i=0,v=null,url=null,laedt=false,halt=false; // halt: Jemand hat das Video selbst angehalten
  const geh=n=>b.scrollTo({left:n*b.clientWidth,behavior:ruhig()?'auto':'smooth'});
  // Der Link zur Datei gilt eine Stunde. Er kommt schon beim Berühren, dann läuft das Video nach dem Wischen gleich los.
  const hole=()=>url||(url=sb.storage.from('ordner').createSignedUrl(u.video,3600).then(({data,error})=>{if(error||!data?.signedUrl)throw error||{};return data.signedUrl;}));
  const stand=()=>{feld.dataset.z=v&&!v.paused?'an':laedt?'laedt':'aus';knopf.setAttribute('aria-label',v&&!v.paused?'Video anhalten':'Video abspielen');if(v)s.querySelector('#o-ton').setAttribute('aria-pressed',!v.muted);};
  const los=()=>v.play().catch(stand); // im Stromsparmodus darf das Handy das erst nach einem Tipp
  async function start(){
    if(v)return los();if(laedt)return;laedt=true;stand();
    try{
      const l=await hole();if(!s.isConnected)return;
      v=Object.assign(document.createElement('video'),{id:'o-vid',muted:true,loop:true,playsInline:true,preload:'auto',src:l});for(const a of ['muted','playsinline'])v.setAttribute(a,'');
      v.onplay=v.onpause=v.onvolumechange=stand;v.onerror=()=>{v.remove();v=url=null;stand();toast('Das Video lässt sich gerade nicht laden. Versuche es nochmals.');};
      feld.prepend(v);feld.classList.add('da');
    }catch(e){url=null;toast('Das Video lässt sich gerade nicht laden. Versuche es nochmals.');}
    laedt=false;stand();if(v&&(i===1||!zwei))los();
  }
  // Die Punkte wechseln, sobald mehr als die Hälfte zu sehen ist. Das Video beginnt oder hält an, wenn der Finger weg ist und nichts mehr rutscht.
  let uhr=0;const zeig=n=>{i=n;punkte.forEach((p,j)=>p.setAttribute('aria-pressed',j===n));s.dataset.i=n;},wach=()=>{zuletzt=Date.now();clearTimeout(uhr);uhr=setTimeout(ruhe,140);};
  const ruhe=()=>{if(!s.isConnected)return;if(finger)return uhr=setTimeout(ruhe,140);if(!knopf)return;if(i===1){if(!halt&&(!v||v.paused))start();}else{halt=false;v?.pause();}};
  if(zwei){
    b.addEventListener('scroll',()=>{const n=Math.round(b.scrollLeft/b.clientWidth);if(n!==i)zeig(n);wach();},{passive:true});
    finger=false;for(const [e,an] of [['touchstart',true],['touchend',false],['touchcancel',false]])b.addEventListener(e,()=>{finger=an;zuletzt=Date.now();},{passive:true});
    if(knopf)b.addEventListener('pointerdown',()=>hole().catch(()=>{url=null;}),{once:true,passive:true});
    punkte.forEach((p,j)=>p.onclick=()=>geh(j));s.querySelectorAll('[data-sg]').forEach(p=>p.onclick=()=>geh(+p.dataset.sg));
    b.firstElementChild.onclick=()=>geh(1); // wer aufs Bild tippt, will das Video sehen
    b.onkeydown=e=>{if(e.target===b&&/^Arrow(Left|Right)$/.test(e.key)){e.preventDefault();geh(e.key==='ArrowRight'?1:0);}};
  }
  if(!knopf)return;
  knopf.onclick=()=>{halt=!!v&&!v.paused;halt?v.pause():start();};
  s.querySelector('#o-ton').onclick=()=>{if(v)v.muted=!v.muted;};
  // Gross: Auf dem iPhone öffnet das die Ansicht von iOS, sonst das Vollbild vom Browser. Dort gibt es auch die Zeitleiste.
  s.querySelector('#o-gross').onclick=()=>{if(!v)return;if(v.requestFullscreen)v.requestFullscreen().then(()=>{v.controls=true;v.onfullscreenchange=()=>{if(document.fullscreenElement!==v)v.controls=false;};}).catch(()=>{});else try{v.webkitEnterFullscreen?.();}catch(e){}};
}
