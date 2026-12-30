// Die Menschen in 3D: lädt die Körper, spielt eine Bewegung ab und lässt sie drehen.
// Körper: MakeHuman (CC0). Zeichnen: three.js (MIT). Die Bewegungen sind eigene Arbeit.
import { lade, buehne, D } from './mensch.js'; import { Szene, haltungBei, bereite } from './szene.js'; import { CLIPS } from './clips-faul.js';
let B = null, leinwand = null, an = null;
export function bereit() { return an ||= (async () => { leinwand = document.createElement('canvas'); leinwand.setAttribute('aria-hidden', 'true'); B = buehne(leinwand, { breite: 320, hoehe: 240, dpr: 1, behalten: false }); leinwand.addEventListener('webglcontextlost', e => { e.preventDefault(); fort = true; weg?.(); }); leinwand.addEventListener('webglcontextrestored', () => { fort = false; wieder(); }); })(); }
// Handys stellen die Grafik manchmal ab, zum Beispiel wenn die App lange im Hintergrund war, und geben sie danach wieder frei. weg: das Bild, das gerade läuft. wieder: was danach geschieht.
let weg = null, fort = false, wieder = () => {}; export const beiRueckkehr = f => { wieder = f; };
const speicher = {}, clip = n => { if (!speicher[n]) { const c = CLIPS[n]; if (!c) throw Error('Kein Film: ' + n); speicher[n] = bereite(c); } return speicher[n]; };
const gleich = c => c.rund || c.leute.every(l => { const a = haltungBei(l, 0), b = haltungBei(l, c.T); return ['becken', 'griff.L', 'griff.R', 'zehen.L', 'zehen.R'].every(n => a.ort[n].distanceTo(b.ort[n]) < .06); });
// Wer am Schluss noch rennt, bleibt nicht mitten im Schritt stehen: Das Bild blendet im Laufen aus
const nochSchnell = c => { const T = c.bis ?? c.T; return c.leute.some(l => { const a = haltungBei(l, T - .06), b = haltungBei(l, T); return ['becken', 'fuss.L', 'fuss.R'].some(n => a.ort[n].distanceTo(b.ort[n]) > .025); }); };
export class Film {
  constructor(platz, { beiVerlust } = {}) { if (fort) throw Object.assign(Error('Die Grafik ist gerade abgestellt'), { fort }); this.platz = platz; weg = beiVerlust; this.dreh = 0; this.kipp = 0; this.t = 0; this.langsam = 0; this.n = 0; this.dpr = Math.min(2, devicePixelRatio || 1); platz.append(leinwand); this.mass(); }
  mass() { const b = this.platz.clientWidth || 320, h = this.platz.clientHeight || 240; if (b === this.b && h === this.h && this.dpr === this.d) return; this.b = b; this.h = h; this.d = this.dpr; B.r.setPixelRatio(this.dpr); B.r.setSize(b, h, false); B.k.aspect = b / h; B.k.updateProjectionMatrix(); }
  async zeig(name) { const ruf = this.ruf = {}, c = clip(name); await lade(new URL('./', import.meta.url).href, [...new Set(c.leute.map(l => l.wer))]); if (this.ruf !== ruf || this.zu) return false; this.szene?.weg(); this.szene = new Szene(c, B.s, { name }); this.L = this.szene.tE ? this.szene.lehre : null; this.tau = 0; this.letzt = -1; this.name = name; this.c = c; this.T = c.bis ?? c.T; this.halt = c.rund || nochSchnell(c) ? 0 : .7; this.weich = !this.L && !gleich(c); this.t0 = c.ab || 0; this.t = this.t0 + (this.weich ? .2 : 0); return true; }
  // dt Sekunden weiter. Am Ende kurz stehen bleiben, dann von vorne.
  // Im Gym läuft die Bewegung im richtigen Tempo: hin, kurz halten, zurück, kurz halten
  weiter(dt) { dt = this.glatt = dt > .1 ? dt : (this.glatt || dt) + (dt - (this.glatt || dt)) * .25; if (this.L) { const { s1, s2 } = this.L, { tE, tR } = this.szene, h = .7; if (this.t !== this.letzt) this.tau = this.t <= tE ? this.t / tE * s1 : s1 + h + Math.min(1, (this.t - tE) / (tR - tE)) * s2; this.tau = (this.tau + dt) % (s1 + s2 + 2 * h); const u = this.tau; this.t = this.letzt = u < s1 ? u / s1 * tE : u < s1 + h ? tE : u < s1 + h + s2 ? tE + (u - s1 - h) / s2 * (tR - tE) : tR; return; }
    this.t += dt; if (!this.c.rund && this.t > this.T + this.halt) this.t = this.t0; else if (this.c.rund && this.t > this.T * 400) this.t -= this.T * 400; }
  // Was gerade zu tun ist: [Wort, Sekunden]. null: die Bewegung hält kurz an.
  wort() { if (!this.L) return ['', 0]; const { hin, s1, rueck, s2 } = this.L, u = this.tau; return u < s1 ? [hin, s1] : u < s1 + .7 ? [null, 0] : [rueck, s2]; }
  zeit() { return this.c.rund ? this.t % this.T : Math.min(this.t, this.T); }
  male(dt = 0, stand = false) {
    if (!this.szene || fort) return; const t0 = performance.now(); this.mass(); this.szene.setze(this.c.rund ? this.t : Math.min(this.t, this.T), dt);
    const { mitte: m } = this.szene.kamera(B.k, this.zeit(), (this.c.von ?? 40) + this.dreh, Math.max(2, Math.min(70, (this.c.hoehe ?? 11) + this.kipp))); B.licht.position.set(m.x + 2.5, 6 + m.y, m.z + 4); B.licht.target.position.copy(m); B.licht.target.updateMatrixWorld(); B.boden.visible = !this.c.neigung; B.male();
    leinwand.style.opacity = this.weich && !stand && !this.c.rund ? Math.max(0, Math.min(1, (this.t - this.t0) / .2, (this.T + this.halt - this.t) / .22)).toFixed(3) : 1;
    if (dt && this.n < 90) { this.langsam += Math.max(performance.now() - t0, 0) + (dt > .034 ? (dt - .034) * 1000 : 0); if (++this.n === 45 && this.langsam / 45 > 15) { this.dpr = Math.min(1.25, this.dpr); this.langsam = 0; } else if (this.n === 90 && this.langsam / 45 > 18 && this.dpr <= 1.25) { this.dpr = 1; B.r.shadowMap.enabled = false; B.boden.visible = false; B.s.traverse(o => { if (o.material) [].concat(o.material).forEach(q => { q.needsUpdate = true; }); }); } } // schwache Geräte: gröber zeichnen
  }
  ende() { this.zu = true; this.szene?.weg(); this.szene = null; if (leinwand.parentNode === this.platz) leinwand.remove(); }
}
