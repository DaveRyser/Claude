import fs from 'node:fs';
const LU=new URL('../node_modules/lucide-static/icons/',import.meta.url);
export const C={k:'#000000',w:'#FFFFFF',g:'#E4B009',block:'#F1F1EE',line:'#D4D4CE',mute:'#5A5A54',green:'#1B7A35',greenT:'#12602A',greenBg:'#CDEFD4',red:'#C2231B',redBg:'#FBE1DE',goldBg:'#FBEFC6',night:'#1C1C1A'};
export const F="Archivo, 'Helvetica Neue', Arial, sans-serif";
export const W=390;
// heavy wide setting = the lettering of the club wordmark
export const H=(size,extra='')=>`font-size:${size}px;font-weight:900;font-stretch:116%;line-height:1.04;letter-spacing:-0.015em;${extra}`;
const cache={};
export function ic(name,size=24,color='currentColor',sw=2.25,extra=''){
  if(!cache[name]){
    const s=fs.readFileSync(new URL(name+'.svg',LU),'utf8');
    cache[name]=s.slice(s.indexOf('>',s.indexOf('<svg'))+1,s.lastIndexOf('</svg>')).replace(/\s*\n\s*/g,'').replace(/<(\w+)([^>]*?)\s*\/>/g,'<$1$2></$1>');
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" style="display:block;flex:none;${extra}">${cache[name]}</svg>`;
}
export const polar=(cx,cy,r,deg)=>{const a=(deg-90)*Math.PI/180;return [cx+r*Math.cos(a),cy+r*Math.sin(a)].map(n=>+n.toFixed(2));};
export function arc(cx,cy,r,a0,a1){const [x0,y0]=polar(cx,cy,r,a0),[x1,y1]=polar(cx,cy,r,a1);return `M${x0} ${y0}A${r} ${r} 0 ${a1-a0>180?1:0} 1 ${x1} ${y1}`;}
