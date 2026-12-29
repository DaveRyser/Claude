// Das Spielfeld im Grundkurs, von oben gezeichnet: Feld, Grundaufstellung, Routen, Spielzüge, Coverages und Zonen in Bewegung. Die Daten dazu stehen in teile/kursdaten.js.
// 1 Yard sind 10 Einheiten. x zählt ab der linken Seitenlinie, y ab der Line of Scrimmage nach vorne. Dahinter ist y negativ.
import {$$,byId} from './basis.js';

const GOLD='#E4B009',BLAU='#6EC6FF',GRAU='#C9C9C2',LINIE='#3D3D38',MITTE='text-anchor="middle"',TEXT=MITTE+' fill="#000"';
const X=x=>+(x*10).toFixed(1),Y=y=>+(170-y*10).toFixed(1),nach=(x,y)=>`translate(${X(x)} ${Y(y)})`;
const wort=(x,y,t,{a='start',f=GRAU,s=10}={})=>`<text x="${x}" y="${y}" text-anchor="${a}" fill="${f}" font-size="${s}">${t}</text>`;
// Linien alle 5 Yards, rechts steht die Distanz ab der Line of Scrimmage. ziel: so viele Yards sind es bis zur Endzone.
const rasen=ziel=>(ziel?`<path d="M0 ${Y(ziel+10)}H250V${Y(ziel)}H0z" fill="${GOLD}" opacity=".3"/>`:'')+`<path d="M0 20H250M0 70H250M0 120H250M0 220H250" stroke="${LINIE}"/>`+[5,10,15].map(y=>wort(247,Y(y)-3,y,{a:'end',f:'#A3A39A',s:9})).join('')
  +(ziel?`<path d="M0 ${Y(ziel)}H250" stroke="${GOLD}" stroke-width="3"/>`+wort(5,Y(ziel+10)+14,'Endzone',{f:'#FFE08A'}):'')+`<path d="M0 170H250" stroke="#fff" stroke-width="2"/>`;
// Angeschrieben ist sie dort, wo sie neu ist: im ersten Spielzug (los) und in der Grundaufstellung
const LOS=wort(4,203,'Line of Scrimmage');
// Gold und rund ist die Offense, weiss und dreieckig die Defense
const figur=(art,name)=>art==='o'?`<circle r="10" fill="${GOLD}"/><text y="4" ${TEXT} font-size="${name.length>1?10:12}">${name}</text>`:`<path d="M0 11L-12 -9H12Z" fill="#fff"/><text ${TEXT} font-size="9">${name}</text>`;
const svg=(b,h,label,innen,extra='')=>`<svg viewBox="0 0 ${b} ${h}" fill="none" role="img" aria-label="${label}"${extra}>${innen}</svg>`,rahmen=h=>`<div class="ku-brett">${h}</div>`;
// «5-Yard-Linie», «No-Run-Zone», «7 Yards» und «Cover 2» bleiben auf einer Zeile. Gilt für Texte und für Listen mit Texten.
export const fest=x=>Array.isArray(x)?x.map(fest):typeof x==='string'?x.replace(/\d+-Yard-Linie|No-Run-Zone|\d+-yard line|no-run zone/gi,'<span class="ku-fest">$&</span>').replace(/(\d|Cover) (?=Yards|yards|Sekunden|seconds|Minuten|minutes|cm|\d)/g,'$1\u00a0'):x;
export const ruhig=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
// Nach der Wahl läuft es gleich los. Dafür rückt das Feld ganz ins Bild, die Auswahl darüber bleibt wenn möglich zu sehen.
const insBild=el=>el.querySelector('.ku-brett:not(.ku-zk)').scrollIntoView({block:'nearest',behavior:ruhig()?'auto':'smooth'});
let raf=0;const halt=()=>{cancelAnimationFrame(raf);raf=0;};

// ---- Bilder, die stillstehen ----
export const feld=()=>{
  const hoch=(x,t,f)=>`<text transform="translate(${x} 125) rotate(-90)" ${MITTE} font-size="27" fill="${f}">${t}</text>`,w=(x,y,t,o={})=>wort(x,y,t,{a:'middle',f:'#fff',s:28,...o});
  return rahmen(svg(700,250,'Das Spielfeld: 50 Yards lang und 25 Yards breit, dazu zwei Endzonen von je 10 Yards. Start an der eigenen 5-Yard-Linie, neue Versuche ab der Mittellinie, No-Run-Zone 5 Yards vor der Endzone',
    `<path d="M0 0H100V250H0zM600 0H700V250H600z" fill="${GOLD}"/><path d="M100 0H150V250H100zM550 0H600V250H550z" fill="#35352F"/><path d="M100 0V250M600 0V250" stroke="#fff" stroke-width="4"/><path d="M350 0V250" stroke="${GOLD}" stroke-width="5"/><path d="M150 0V250M550 0V250" stroke="#fff" stroke-width="2" stroke-dasharray="7 6"/>`
    +hoch(60,'Endzone','#000')+hoch(660,'Endzone','#000')+hoch(134,'No-Run-Zone','#fff')+hoch(584,'No-Run-Zone','#fff')
    +`<path d="M168 125H312M372 125H526" stroke="${GOLD}" stroke-width="5"/><path d="M326 125l-18 -11v22zM540 125l-18 -11v22z" fill="${GOLD}"/>`
    +w(250,92,'4 Versuche')+w(450,92,'4 Versuche')+w(164,178,/*@feld*/'Start',{a:'start'})+w(364,232,'Mittellinie',{a:'start',f:GOLD})));
};
export const aufstellung=()=>rahmen(svg(250,250,'Grundaufstellung: unten die Offense in Gold mit QB, Center und drei Receivern, oben die Defense in Weiss. Der Blitzer steht mehr als 7 Yards von der Line of Scrimmage entfernt',
  rasen()+[[12.5,-1.2,'C'],[12.5,-6,'QB'],[3,-1.2,'WR'],[18,-1.2,'WR'],[22.3,-1.2,'WR']].map(([x,y,n])=>`<g transform="${nach(x,y)}">${figur('o',n)}</g>`).join('')
  +[[15.2,8.3,'B'],[3,6,'CB'],[22.3,6,'CB'],[10,5,'LB'],[10,13,'S']].map(([x,y,n])=>`<g transform="${nach(x,y)}">${figur('d',n)}</g>`).join('')
  +`<path d="M152 104V166M147 104h10M147 166h10" stroke="${BLAU}" stroke-width="2"/>`+wort(160,132,'mehr als',{f:BLAU})+wort(160,145,'7 Yards',{f:BLAU})+LOS));

// ---- Auswahl als kleine Buttons ----
const wahl=(namen,jetzt,k,label,klasse='')=>`<div class="ku-wahl${klasse}" role="group" aria-label="${label}">${namen.map(([key,name])=>`<button type="button" id="${k}-${key}" data-${k}="${key}" aria-pressed="${String(key)===String(jetzt)}">${name}</button>`).join('')}</div>`;
const kopf=(titel,text)=>`<div class="ku-kopf"><h2>${fest(titel)}</h2><p>${fest(text)}</p></div>`,druck=(q,da)=>$$(q).forEach(b=>b.setAttribute('aria-pressed',da(b)));

// ---- Routen: alle neun als Baum, die gewählte in Gold, ein Punkt läuft sie ab. st: n gewählte Route, t von 0 bis 1 ----
export function routen(el,L,st){
  halt();const ry=y=>245-y*11,P=r=>r[3].map(([x,y])=>[x*10,ry(y)]),pfad=r=>P(r).map((p,i)=>(i?'L':'M')+p[0]+' '+p[1]).join(''),r=L[st.n],p=P(r),l=p.slice(1).map((b,i)=>Math.hypot(b[0]-p[i][0],b[1]-p[i][1])),ganz=l.reduce((a,b)=>a+b);
  el.innerHTML=wahl(L.map((x,i)=>[i,x[0]]),st.n,'kw','Route wählen')+kopf(r[0],r[1])+rahmen(svg(250,270,`${r[0]}: ${r[1]} Die anderen acht Routen sind grau.`,
    [5,10,15,20].map(y=>`<path d="M0 ${ry(y)}H250" stroke="${LINIE}"/>`+wort(244,ry(y)-3,`${y} Yards`,{a:'end'})).join('')+`<path d="M0 245H250" stroke="#fff" stroke-width="2"/>`+wort(6,260,'aussen')+wort(244,260,'innen',{a:'end'})
    +`<g stroke="#6B6B63" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${L.filter(x=>x!==r).map(x=>`<path d="${pfad(x)}"/>`).join('')}</g><path d="${pfad(r)}" stroke="${GOLD}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><circle r="8" fill="#fff"/>`))
    +`<div class="ku-st ku-eins"><button type="button" id="ku-play">Route zeigen</button></div><section class="ku-karte"><h3>Wann sie passt</h3><p>${fest(r[2])}</p></section>`;
  const punkt=el.querySelector('circle'),mal=()=>{let w=st.t*ganz,i=0;while(i<l.length-1&&w>l[i])w-=l[i++];const u=Math.min(1,w/l[i]);punkt.setAttribute('transform',`translate(${(p[i][0]+(p[i+1][0]-p[i][0])*u).toFixed(1)} ${(p[i][1]+(p[i+1][1]-p[i][1])*u).toFixed(1)})`);};
  const los=()=>{halt();st.lauf=true;let v=0;const f=z=>{if(!punkt.isConnected)return st.lauf=false;if(v)st.t=Math.min(1,st.t+Math.min(.1,(z-v)/1000)*125/ganz);v=z;mal();if(st.t<1)raf=requestAnimationFrame(f);else st.lauf=false;};raf=requestAnimationFrame(f);};
  mal();if(st.lauf)los();
  byId('ku-play').onclick=()=>{st.t=0;los();};
  $$('#app [data-kw]').forEach(b=>b.onclick=()=>{st.n=+b.dataset.kw;st.lauf=!ruhig();st.t=st.lauf?0:1;routen(el,L,st);byId(b.id)?.focus({preventScroll:true});insBild(el);});
}

// ---- Spielzüge und Coverages in Bewegung ----
// Wo ist eine Figur zur Sekunde t? Dazwischen läuft sie geradeaus.
export const ort=(weg,t)=>{let i=weg.findIndex(p=>p[0]>t);if(i<0)i=weg.length-1;const a=weg[i-1],b=weg[i],u=Math.min(1,(t-a[0])/(b[0]-a[0]));return [a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];};
// Der Ball liegt bis zum Snap (1.5) auf der Line of Scrimmage, ist dann beim QB, fliegt beim Pass und bleibt danach bei der Person, die ihn hat
const HAND=1.3; // so weit neben der Mitte, dass der Ball den Namen nicht verdeckt
export const haende=p=>!p.hand?[]:Array.isArray(p.hand[0])?p.hand:[p.hand]; // Übergaben: eine, oder eine Liste
export const ziel=p=>haende(p).slice(-1)[0]?.[1]||p.wurf[2]; // bei wem der Ball am Schluss ist
export function ball(p,t){
  const bei=n=>{const [x,y]=ort(p.f[n][2],t);return [x+HAND,y];},qb=bei('QB');
  if(t<1.5)return [12.5,-.1];if(t<1.9){const u=(t-1.5)/.4;return [12.5+(qb[0]-12.5)*u,-.1+(qb[1]+.1)*u];}
  if(p.hand){const h=haende(p).filter(e=>e[0]<=t).pop();return h?bei(h[1]):qb;}
  const [los,da,wer]=p.wurf;if(t<los)return qb;if(t>=da)return bei(wer);
  const u=(t-los)/(da-los),von=ort(p.f.QB[2],los),zu=ort(p.f[wer][2],da);return [von[0]+HAND+(zu[0]-von[0])*u,von[1]+(zu[1]-von[1])*u];
}
const jetzt=(l,t)=>(l.filter(e=>e[0]<=t+.001).pop()||l[0])[1];
export const schaut=(p,ro,t)=>jetzt(p.blick[ro],t);
// Die Räume bei Cover 1, 2 und 3, und als 5 bei Cover 2 ohne Blitz: [x, y, Breite, Tiefe] in Yards
export const RAEUME={1:[[0,11,25,5.7]],2:[[0,9,12.5,7.7],[12.5,9,12.5,7.7],[0,.5,12.5,8.5],[12.5,.5,12.5,8.5]],3:[[0,8,8.33,8.7],[8.33,8,8.33,8.7],[16.67,8,8.33,8.7],[5,.5,15,7.5]],5:[[0,9,12.5,7.7],[12.5,9,12.5,7.7],[0,.5,8.33,8.5],[8.33,.5,8.33,8.5],[16.67,.5,8.33,8.5]]};
// Welche Zone kommt wo vor? Vier kleine Felder, die Nummern sind die Nummern in der Auswahl darunter. Die gewählte ist hell.
const COVER=[['Cover 1','sonst Man',1,[4]],['Cover 2','mit Blitz',2,[2,2,0,0]],['Cover 2','ohne Blitz',5,[2,2,0,1,0]],['Cover 3','mit Blitz',3,[3,4,3,1]]];
const zonenkarte=(L,n)=>rahmen(svg(352,112,`Vier Felder mit Zonen. ${COVER.map(([a,b,r,l])=>`${a} ${b}: ${[...new Set(l)].map(i=>L[i].n).join(', ')}`).join('. ')}`,COVER.map(([a,b,r,l],j)=>`<g transform="translate(${8+j*86} 0)">`
  +RAEUME[r].map(([x,y,w,h],i)=>{const an=l[i]===n,f=v=>+(v*3.12).toFixed(1);return `<g data-kw="${l[i]}" class="ku-tipp"><rect x="${f(x)+1}" y="${(64-f(y+h)).toFixed(1)}" width="${(f(w)-2).toFixed(1)}" height="${(f(h)-2).toFixed(1)}" rx="3" fill="${GOLD}"${an?'':' opacity=".28"'}/><text x="${f(x+w/2)}" y="${(64-f(y+h/2)+4.5).toFixed(1)}" ${MITTE} font-size="15" fill="${an?'#000':'#fff'}">${l[i]+1}</text></g>`;}).join('')
  +`<path d="M0 66H78" stroke="#fff" stroke-width="2"/>${wort(39,85,a,{a:'middle',f:'#fff',s:13})}${wort(39,100,b,{a:'middle',s:11.5})}</g>`).join(''))).replace('ku-brett','ku-brett ku-zk');
// Die fünf Blicke in der Zone heissen überall gleich
export const BLICKE=['Vor dem Snap','Beim Snap','In deiner Zone','Vor dem Wurf','Ball in der Luft'];
// Steht der gleiche Name zweimal auf dem Feld, sagt der Button, wer gemeint ist
const SEITE={X:'links',K:'links',S:'Slot',Z:'rechts',D:'rechts',N:'Slot',L:'Center',F:'links',G:'rechts'};
export const kurz=(p,k)=>{const n=p.f[k][1];const wo=p.seite?.[k]||SEITE[k];return n+(wo&&Object.keys(p.rolle).filter(x=>p.f[x][1]===n).length>1?' '+wo:'');};

// Kleines Bild für die Liste der Spielzüge: alle Wege mit Pfeil, der Weg zum Ball in Gold
export const mini=p=>{
  const da=ziel(p),l=Object.entries(p.f).filter(([,f])=>f[0]==='o'),weg=([k,f])=>{const w=f[2].map(q=>[X(q[1]),Y(q[2])]).filter((q,i,a)=>!i||q.join()!==a[i-1].join()),[a,b]=w.slice(-2),gold=k===da,c=gold?GOLD:'#85857C';
    return `<path d="${w.map((q,i)=>(i?'L':'M')+q.join(' ')).join('')}" stroke="${c}" stroke-width="${gold?9:6}" stroke-linejoin="round"/><path d="M6 0L-16 -12V12z" fill="${c}" transform="translate(${b.join(' ')}) rotate(${Math.round(Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI)})"/>`;};
  return `<span class="ku-mini"><svg viewBox="0 0 250 232" fill="none" aria-hidden="true">${p.ziel?`<path d="M0 ${Y(p.ziel+10)}H250V${Y(p.ziel)}H0z" fill="${GOLD}" opacity=".35"/>`:''}<path d="M0 170H250" stroke="#fff" stroke-width="4"/>${l.filter(([k])=>k!=='QB'&&k!==da).map(weg).join('')}${weg([da,p.f[da]])}${l.map(([k,f])=>`<circle cx="${X(f[2][0][1])}" cy="${Y(f[2][0][2])}" r="11" fill="${k===da?GOLD:'#fff'}"/>`).join('')}</svg></span>`;
};

const teile=l=>l.map(([a,b])=>`<div><b>${a}</b><p>${fest(b)}</p></div>`).join('');
// st: n gewählter Spielzug, ro gewählte Position, t Sekunde, lauf läuft gerade, lang Zeitlupe. Zeichnet die App die Seite neu, geht es damit am gleichen Ort weiter.
// Vier Arten: der erste Spielzug ohne Positionen, Spielzüge und Coverages mit fünf Positionen zur Wahl (rolle), die Zonen aus der Sicht einer Position (karte), und beim Film der gleiche Spielzug mehrmals, jedes Mal mit anderem Blick (fokus).
// Dort ist ihr Raum heller, ein Kegel zeigt, was sie sieht, weisse Punkte zeigen den Blick vom QB, und darunter steht zu jedem Schritt, wo und wie man hinschaut.
export function spielzug(el,L,st,label,ohneTitel){
  halt();const p=L[st.n],rollen=!!p.rolle,plan=!!p.karte,film=p.fokus,blass=k=>film&&!film.includes('ball')&&!film.includes(k)?' opacity=".28"':'',sicht=rollen||plan,still=p.still??p.ph[1][1];st.ro??=p.start;st.t??=still;
  const spur=w=>w.map((q,i)=>(i?'L':'M')+X(q[1])+' '+Y(q[2])).join(''),haupt=rollen&&p.f[p.start][0]==='o'?ziel(p):'';
  el.innerHTML=(plan?zonenkarte(L,st.n):'')+(L.length>1?wahl(L.map((q,i)=>[i,(plan||film?`<i>${i+1}</i>`:'')+q.n]),st.n,'kw',`${label} wählen`):'')+(ohneTitel?'':kopf(p.u?`${p.n}: ${p.u}`:p.n,p.d||''))
    +`<div class="ku-brett">${svg(250,250,`${p.n}, Animation von oben. ${p.ph.map(e=>e[2]).join(' ')}`,rasen(p.ziel)+(p.los?LOS:'')
      +(RAEUME[p.zonen]||[]).map(([x,y,b,h],i)=>`<rect x="${X(x)+2}" y="${Y(y+h)+2}" width="${+(b*10-4).toFixed(1)}" height="${+(h*10-4).toFixed(1)}" fill="${GOLD}" opacity="${!plan?.24:i===p.zone?.42:.13}"/>${plan&&i===p.zone?wort(X(x)+8,p.unten?Y(y)-13:Y(y+h)+15,'Deine Zone',{f:'#FFE08A'}):''}`).join('')
      +Object.entries(p.f).filter(([,f])=>!film&&f[0]==='o'&&f[1]!=='QB').map(([k,f])=>`<path d="${spur(f[2])}" stroke="${GOLD}" stroke-width="${k===haupt?3:2}" stroke-dasharray="${k===haupt?'7 4':'4 4'}" opacity="${k===haupt?.95:.5}"/>`).join('')
      +(sicht?`<path class="ku-kegel" fill="${BLAU}" opacity=".22"/>${plan?'<path class="ku-qb" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="0 6"/>':''}<path class="ku-linie" stroke="${BLAU}" stroke-width="2.5" stroke-dasharray="6 4"/>`:'')
      +Object.entries(p.f).map(([k,f])=>`<g data-kf="${k}"${blass(k)}${rollen&&p.rolle[k]?' class="ku-tipp"':''}>${rollen&&p.rolle[k]?'<circle r="15" fill="transparent"/>':''}${figur(f[0],f[1])}</g>`).join('')
      +(sicht||film?.length===1?`<circle class="ku-ring" r="${film?.[0]==='ball'?10:14.5}" stroke="${BLAU}" stroke-width="3" pointer-events="none"/>`:'')
      +`<ellipse class="ku-ball"${blass('ball')} rx="6" ry="4" fill="#B5541C" stroke="#fff" stroke-width="1.5" pointer-events="none"/><path class="ku-flagge" d="M0 0l16 -9l3 6l-16 9z" fill="#E23B30" pointer-events="none"/>`)}
    <div class="ku-unter">${plan?'<p class="ku-blick"></p>':''}<p class="ku-satz" aria-live="polite"></p><div class="ku-ph" style="grid-template-columns:repeat(${p.ph.length},minmax(0,1fr))">${p.ph.map((e,i)=>`<button type="button" id="kp-${i}" data-kp="${i}">${e[0]}</button>`).join('')}</div><div class="ku-st"><button type="button" id="ku-play"></button><button type="button" id="ku-lang" aria-pressed="${!!st.lang}">Langsam</button></div></div></div>`
    +(rollen?`<section class="ku-rolle"><h2>Deine Position</h2>${wahl(Object.keys(p.rolle).map(k=>[k,kurz(p,k)]),st.ro,'kr','Position wählen',' ku-blau')}<p class="fein">Tippe auf eine Position, hier oder auf dem Feld. Die blaue Linie zeigt, wohin sie schaut.</p></section><section class="ku-karte" id="ku-karte" aria-live="polite"></section>`:'')
    +(plan?`<p class="fein">Die blaue Linie ist dein Blick. Die weissen Punkte zeigen, wohin der QB schaut.</p><section class="ku-rolle"><h2>Wo, wann und wie</h2><div class="ku-plan">${p.ph.map((e,i)=>`<button type="button" id="kz-${i}" data-kp="${i}"><b>${BLICKE[i]}</b><em>${e[3]}</em><span>${fest(e[4])}</span></button>`).join('')}</div></section><section class="ku-karte">${teile(p.karte)}</section>`:'');
  const q=s=>el.querySelector(s),los=byId('ku-play'),fig=Object.fromEntries(Object.keys(p.f).map(k=>[k,q(`[data-kf="${k}"]`)]));let ph=-1;
  const mal=()=>{
    const t=st.t,b=ball(p,t),wo=k=>k==='ball'?b:ort(p.f[k][2],t);
    for(const k in fig)fig[k].setAttribute('transform',nach(...wo(k)));
    q('.ku-ball').setAttribute('transform',nach(...b)+' rotate(-50)');
    if(sicht){
      // Beim Abspielen dreht sich der Kopf in einer Viertelsekunde zum nächsten Ziel, im Standbild schaut er genau hin
      const punkt=k=>{const [x,y]=wo(k);return [X(x),Y(y)];},hin=l=>{const a=punkt(jetzt(l,t)),n=l.find(e=>e[0]>t+.001);if(!st.lauf||!n||n[0]-t>.25)return a;const z=punkt(n[1]),u=1-(n[0]-t)/.25;return a.map((v,i)=>+(v+(z[i]-v)*u).toFixed(1));};
      const [ax,ay]=punkt(st.ro),[zx,zy]=hin(p.blick[st.ro]),l=Math.hypot(zx-ax,zy-ay)||1,nx=(zy-ay)/l*9,ny=(zx-ax)/l*9;
      if(plan){
        const w=Math.atan2(zy-ay,zx-ax),rand=d=>`${(ax+95*Math.cos(w+d)).toFixed(1)} ${(ay+95*Math.sin(w+d)).toFixed(1)}`,[qx,qy]=punkt('QB'),[sx,sy]=hin(p.qb),weit=t<p.wurf[1];
        q('.ku-kegel').setAttribute('d',l>25?`M${ax} ${ay}L${rand(-.55)}A95 95 0 0 1 ${rand(.55)}Z`:'');q('.ku-qb').setAttribute('d',weit?`M${qx} ${qy}L${sx} ${sy}`:'');
      }else q('.ku-kegel').setAttribute('d',`M${ax} ${ay}L${(zx-nx).toFixed(1)} ${(zy+ny).toFixed(1)}L${(zx+nx).toFixed(1)} ${(zy-ny).toFixed(1)}Z`);
      q('.ku-linie').setAttribute('d',`M${ax} ${ay}L${zx} ${zy}`);q('.ku-ring').setAttribute('transform',`translate(${ax} ${ay})`);
    }
    if(film?.length===1)q('.ku-ring').setAttribute('transform',nach(...wo(film[0])));
    const zu=p.pull&&t>=p.pull[0]-.01,fl=q('.ku-flagge');fl.style.display=zu?'':'none';if(zu){const [x,y]=wo(p.pull[1]);fl.setAttribute('transform',`translate(${X(x)+3} ${Y(y)-10})`);}
    let i=0;p.ph.forEach((e,j)=>{if(t>=e[1]-.02)i=j;});if(i!==ph){ph=i;q('.ku-satz').textContent=p.ph[i][2];if(plan)q('.ku-blick').textContent=`Blick: ${p.ph[i][3]}`;druck('#app [data-kp]',b=>+b.dataset.kp===i);}
  };
  const stop=()=>{halt();st.lauf=false;los.textContent=st.t>=p.ende?'Nochmals abspielen':'Abspielen';};
  const spiel=()=>{
    halt();st.lauf=true;los.textContent='Anhalten';let v=0;
    const f=z=>{if(!los.isConnected)return st.lauf=false;if(v)st.t=Math.min(p.ende,st.t+Math.min(.1,(z-v)/1000)*(st.lang?.3:.65));v=z;mal();if(st.t<p.ende)raf=requestAnimationFrame(f);else stop();};raf=requestAnimationFrame(f);
  };
  const rolle=k=>{
    st.ro=k;const r=p.rolle[k];druck('#app [data-kr]',b=>b.dataset.kr===k);
    byId('ku-karte').innerHTML=`<h3>${r[0]}</h3>${teile([['Wo hinschauen',r[1]],['Darauf achten',r[2]],['Typischer Fehler',r[3]]])}`;mal();
  };
  rollen?rolle(st.ro):mal();if(st.lauf)spiel();else stop();
  los.onclick=()=>{if(st.lauf)return stop();if(st.t>=p.ende)st.t=0;spiel();};
  byId('ku-lang').onclick=e=>{st.lang=!st.lang;e.currentTarget.setAttribute('aria-pressed',st.lang);};
  $$('#app [data-kp]').forEach(b=>b.onclick=()=>{st.t=p.ph[+b.dataset.kp][1];stop();mal();if(b.id.startsWith('kz-'))insBild(el);}); // im Plan darunter angetippt: das Feld kommt ins Bild
  $$('#app [data-kr]').forEach(b=>b.onclick=()=>rolle(b.dataset.kr));
  if(rollen)for(const k in p.rolle)fig[k].onclick=()=>rolle(k);
  // Ein neuer Spielzug läuft gleich los. Wer auf dem Handy weniger Bewegung eingestellt hat, sieht zuerst das Standbild.
  $$('#app [data-kw]').forEach(b=>b.onclick=()=>{st.n=+b.dataset.kw;st.ro=null;st.lauf=!ruhig();st.t=st.lauf?0:null;spielzug(el,L,st,label,ohneTitel);byId('kw-'+st.n)?.focus({preventScroll:true});insBild(el);});
}
