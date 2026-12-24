// Das Ref-Shirt: weiss mit schwarzen Streifen, schwarzer Kragen und dunkler Rand. Für die Münze und das Symbol der Ref-App für alle.
const HALS=Array.from({length:9},(_,i)=>{const t=i/8,u=1-t;return [u*u*u*67+3*u*u*t*62+3*u*t*t*38+t*t*t*33,u*u*u*6+3*u*u*t*13+3*u*t*t*13+t*t*t*6];}); // der Ausschnitt als Kurve
const FORM=[[33,6],[8,20],[1,45],[19,51],[25,42],[25,96],[75,96],[75,42],[81,51],[99,45],[92,20],...HALS];
const pfad=p=>'M'+p.map(q=>q.map(n=>+n.toFixed(2)).join(' ')).join('L')+'z';
// Jeder Streifen ist schon zugeschnitten. So braucht das Bild keine Kennung und darf mehrmals auf einer Seite stehen.
const schnitt=(p,x,links)=>p.flatMap((a,i)=>{const b=p[(i+1)%p.length],in_=q=>links?q[0]>=x:q[0]<=x,m=()=>[x,a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])];return in_(a)?in_(b)?[a]:[a,m()]:in_(b)?[m()]:[];});
const STREIFEN=Array.from({length:9},(_,i)=>-5.25+13*i).map(x=>schnitt(schnitt(FORM,x,true),x+6.5,false)).filter(p=>p.length>2).map(pfad).join('');
export const hemd=(w,ex='')=>`<svg width="${w}" height="${w}" viewBox="-3 1 106 100" aria-hidden="true" style="display:block;flex:none;${ex}"><path d="${pfad(FORM)}" fill="#fff"></path><path d="${STREIFEN}" fill="#000"></path><path d="M33 6C38 13 62 13 67 6l5 3C66 22 34 22 28 9z" fill="#000"></path><path d="${pfad(FORM)}" fill="none" stroke="#000" stroke-width="4" stroke-linejoin="round"></path></svg>`;
