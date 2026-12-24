// QR-Code als kleines Bild (SVG), auf dem Handy gerechnet. So stimmt er immer, auch wenn die App einmal unter einer anderen Adresse steht.
import {encode} from 'uqr';
import {esc} from './basis.js';

export function qr(text){
  const {data,size}=encode(text,{ecc:'M',border:4});let d='';
  // zusammenhängende Felder einer Zeile als ein Strich, das hält das Bild klein
  data.forEach((z,y)=>{for(let x=0;x<size;x++)if(z[x]){let n=1;while(z[x+n])n++;d+=`M${x} ${y}h${n}v1h-${n}z`;x+=n;}});
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR-Code: ${esc(text)}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"></path><path d="${d}"></path></svg>`;
}
// Link weitergeben: zuerst über das Menü des Handys, sonst in die Zwischenablage
export async function teilen(titel,url,sagen){
  if(navigator.share)try{return await navigator.share({title:titel,url});}catch(e){if(e?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(url);sagen('Link kopiert.');}catch(e){sagen(url);}
}
// Die Ref-App für alle liegt neben der Vereins-App. Die Adresse rechnet sich aus der eigenen, so stimmt sie auch nach einem Umzug.
export const refLink=()=>new URL('../ref-app/',location.href.split(/[?#]/)[0]).href;
