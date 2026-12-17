// Fotos: kleine Bilder aus der Datenbank. Sie liegen über der Nummer, sobald sie geladen sind, und bleiben bis zum Abmelden auf dem Gerät.
import {$$,byId,S,TXT,rpc,say} from './hilfe.js';
const BOX='bb-fotos',PRE='data:image/jpeg;base64,',have=new Map(),asked=new Set(),key=i=>'/bb-foto/'+i,box=()=>caches.open(BOX).catch(()=>null);

// jedes Feld mit data-foto füllen. Was fehlt, kommt vom Gerät oder aus der Datenbank.
export async function paint(){
  const todo=$$('[data-foto]').filter(e=>e.dataset.foto&&!e.querySelector(':scope>.foto')),miss=new Set();
  for(const e of todo){const i=e.dataset.foto,d=have.get(i);if(d){const p=new Image();p.className='foto';p.alt='';p.decoding='sync';p.src=PRE+d;e.append(p);}else if(!asked.has(i))miss.add(i);}
  if(!miss.size)return;
  const who=S.session?.user?.id,gone=()=>S.session?.user?.id!==who;miss.forEach(i=>asked.add(i));
  try{
    const c='caches'in window?await box():null,rest=[];
    for(const i of miss){const r=await c?.match(key(i)),d=r&&await r.text();if(d)have.set(i,d);else rest.push(i);}
    if(gone())return;if(rest.length<miss.size)paint();
    for(let n=0;n<rest.length;n+=20){
      const l=await rpc('photos',{p_ids:rest.slice(n,n+20)});if(gone())return;
      for(const x of l){have.set(x.id,x.data);c?.put(key(x.id),new Response(x.data)).catch(()=>{});}
      if(l.length)paint();
    }
  }catch(e){miss.forEach(i=>have.has(i)||asked.delete(i));} // ohne Netz: beim nächsten Mal wieder versuchen
}
// Beim Start aufräumen: Fotos, die in den Daten nicht mehr vorkommen, verschwinden auch vom Gerät
export async function tidy(...data){
  if(!('caches'in window))return;const ids=new Set([...JSON.stringify(data).matchAll(/"photo":"([\w-]+)"/g)].map(m=>m[1])),c=await box();
  for(const r of await c?.keys()||[])if(!ids.has(r.url.split('/').pop()))await c.delete(r);
}
export const forget=()=>{have.clear();asked.clear();if('caches'in window)caches.delete(BOX).catch(()=>{});};

// Bilddatei öffnen und verkleinern. Dabei fällt alles weg, was Handys in Fotos mitspeichern, zum Beispiel der Ort.
async function open(file,max){
  const i=new Image();await new Promise((ok,no)=>{i.onload=ok;i.onerror=no;i.src=URL.createObjectURL(file);});
  const k=Math.min(1,max/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas'),q=c.getContext('2d');
  c.width=Math.max(1,Math.round(i.naturalWidth*k));c.height=Math.max(1,Math.round(i.naturalHeight*k));q.fillStyle='#fff';q.fillRect(0,0,c.width,c.height);q.imageSmoothingQuality='high';q.drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(i.src);return c;
}
// als JPEG, notfalls mit weniger Qualität, damit es klein genug bleibt
const jpeg=(c,limit)=>{let q=.86,d;do{d=c.toDataURL('image/jpeg',q);q-=.08;}while(d.length>limit&&q>.2);return d;};
// Ganzes Bild für eine Seite, ohne Ausschnitt
export async function shrink(file,max,limit){let c=await open(file,max),src=jpeg(c,limit);while(src.length>limit&&max>400)c=await open(file,max*=.75),src=jpeg(c,limit);return {src,data:src.slice(PRE.length),w:c.width,h:c.height};}
// Foto vom Handy wählen und den Ausschnitt verschieben. Heraus kommt ein neues kleines Bild.
export function chooser(show){
  const file=byId('file'),cut=byId('cut'),zoom=byId('zoom'),g=cut.getContext('2d'),w=cut.width,h=cut.height,pts=new Map();let img,x,y;
  const size=()=>Math.max(w/img.width,h/img.height)*zoom.value;
  const draw=()=>{const s=size(),fit=(v,a,b)=>Math.min(Math.max(v,a/2/s),b-a/2/s);x=fit(x,w,img.width);y=fit(y,h,img.height);g.drawImage(img,w/2-x*s,h/2-y*s,img.width*s,img.height*s);show(cut);};
  byId('own').onclick=()=>file.click();
  file.onchange=async()=>{
    const f=file.files[0];if(!f)return;say('');let c;
    try{c=await open(f,1400);}catch(e){return say(TXT.foto);}finally{file.value='';}
    img=c;x=c.width/2;y=c.height*(c.height>c.width?.42:.5);zoom.value=1;g.imageSmoothingQuality='high';byId('crop').hidden=false;draw();
  };
  cut.onpointerdown=e=>{cut.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);};
  cut.onpointermove=e=>{
    const p=pts.get(e.pointerId),q=[e.clientX,e.clientY];if(!p||!img)return;
    if(pts.size===2){const o=[...pts].find(a=>a[0]!==e.pointerId)[1],d=a=>Math.hypot(a[0]-o[0],a[1]-o[1])||1;zoom.value=zoom.value*d(q)/d(p);}
    const k=w/cut.clientWidth/size()/pts.size;x-=(q[0]-p[0])*k;y-=(q[1]-p[1])*k;pts.set(e.pointerId,q);draw();
  };
  cut.onpointerup=cut.onpointercancel=e=>pts.delete(e.pointerId);
  cut.onkeydown=e=>{const d={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(!d||!img)return;e.preventDefault();x+=d[0]*12/size();y+=d[1]*12/size();draw();};
  zoom.oninput=()=>img&&draw();
  return{
    get on(){return !!img;},
    clear(){img=null;byId('crop').hidden=true;},
    data:()=>jpeg(cut,110000).slice(PRE.length)
  };
}
