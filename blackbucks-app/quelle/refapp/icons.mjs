// Zeichnet die Icons der Ref-App für alle neu: node refapp/icons.mjs (braucht rsvg-convert). Nur nötig, wenn sich design/hemd.mjs ändert.
import {execFileSync} from 'node:child_process';
import {symbol} from '../design/hemd.mjs';
for(const [name,px,rund] of [['icon-180',180],['icon-192',192],['icon-512',512],['icon-maskable-512',512,true]])
  execFileSync('rsvg-convert',['-o',`${import.meta.dirname}/${name}.png`],{input:symbol(px,rund)});
