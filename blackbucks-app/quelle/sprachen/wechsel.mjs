// Damit die Sprache ohne Neustart wechselt: Einige Texte rechnet das Programm schon beim Öffnen aus, zum Beispiel die Tabelle der Meldungen (TXT).
// Hinter jede solche Zeile kommt beim Bauen ein _neu(()=>{TXT=…}). Beim Wechsel laufen alle davon nochmals, in der gleichen Reihenfolge wie beim Öffnen (teile/sprache.js).
import * as acorn from 'acorn';import {ancestor} from 'acorn-walk';
const FEST=['SP','FR','SCHMAL'],istF=n=>/Function/.test(n.type);
// Läuft diese Stelle schon beim Öffnen? In einer Funktion nicht, ausser sie wird gleich gebraucht, wie bei .map(…)
const sofort=e=>e.every((n,i)=>!istF(n)||e[i-1]?.type==='CallExpression'&&(e[i-1].arguments.includes(n)||e[i-1].callee===n));
export function wechsel(code,aussen=new Set()){
  const ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module'}),namen=new Set(FEST),neu=[],betroffen=[];
  for(const n of ast.body)if(n.type==='ImportDeclaration')for(const s of n.specifiers)if(/kursdaten\.js$/.test(n.source.value)||aussen.has(s.imported?.name))namen.add(s.local.name);
  for(const n of ast.body){
    const v=n.type==='ExportNamedDeclaration'&&n.declaration||n;if(v.type!=='VariableDeclaration')continue;let da=false;
    for(const d of v.declarations){if(!d.init||istF(d.init))continue;let t=false;
      const sieh=(x,_,e)=>{if((x.name==='_t'||x.name==='_l'||namen.has(x.name))&&sofort(e))t=true;};ancestor(d.init,{Identifier:sieh});if(!t)continue;
      if(d.id.type!=='Identifier')throw new Error('Diese Zeile kann die Sprache nicht wechseln: '+code.slice(d.start,d.start+80));
      da=true;namen.add(d.id.name);betroffen.push(d.id.name);neu.push([v.end,v.end,`\n_neu(()=>{${d.id.name}=${code.slice(d.init.start,d.init.end)};});`]);}
    if(da&&v.kind==='const')neu.push([v.start,v.start+5,'let']);
  }
  if(!neu.length)return {code,betroffen};
  let o=code;for(const [a,b,t] of neu.map((x,i)=>[...x,i]).sort((x,y)=>y[0]-x[0]||y[3]-x[3]))o=o.slice(0,a)+t+o.slice(b);
  return {code:o,betroffen};
}
