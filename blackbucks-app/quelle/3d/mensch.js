// Zeichnet Menschen mit richtigem Körper. Das Körpermodell stammt von MakeHuman (CC0), die Haltungen rechnet haltung.js.
import * as D from './drei.js'; import { bereit as masseBereit, griffZahlen, masse } from './haltung.js'; import { muskeln } from './lehre.js'; import { kopfteile, FRISUR } from './kopf.js'; import { krafte, ladeBilder, haut as hautArt, stoff as stoffArt } from './flaeche.js'; import { fingerDrehen, neu15, FINGERNAMEN } from './finger.js';
const plan = {}, koerper = {}, laedt = {};
const FARBEN = { haut: ['#FFF1E6', '#D8B094', '#9C7560'], haar: ['#2B1D14', '#5A3A22', '#111111'] };
// Lädt die Körper «mann» und «frau», jeden nur einmal
export function lade(pfad = '', wer = ['mann', 'frau']) {
  return Promise.all(wer.map(w => laedt[w] ||= (async () => {
    const [r] = await Promise.all([fetch(pfad + `koerper-${w}.json?v=2`), ladeBilder(pfad, ['haut-' + w, w === 'frau' ? 'auge-braun' : 'auge-blau', 'auge-braun', 'braue', 'logo'])]); if (!r.ok) throw Error('Körper fehlt'); const p = await r.json(), f0 = p.form, b = Uint8Array.from(atob(p.daten), c => c.charCodeAt(0)).buffer, n = f0.punkte, g = new D.BufferGeometry(); let o = 0;
    const P = new Int16Array(b, o, n * 3); o += n * 6; const N = new Int8Array(b, o, n * 3); o += n * 3; const J = new Uint8Array(b, o, n * 4); o += n * 4; const W = new Uint8Array(b, o, n * 4); o += n * 4; o += o % 2; const U = new Uint16Array(b, o, n * 2); o += n * 4; const X = new Uint8Array(b, o, n * 2); o += n * 2; const I = new Uint16Array(b, o, f0.dreiecke * 3);
    const f = new Float32Array(n * 3); for (let i = 0; i < f.length; i++) f[i] = P[i] * f0.k;
    g.setAttribute('position', new D.BufferAttribute(f, 3)); g.setAttribute('normal', new D.BufferAttribute(N, 3, true)); g.setAttribute('skinIndex', new D.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new D.BufferAttribute(W, 4, true)); g.setAttribute('uv', new D.BufferAttribute(U, 2, true)); g.setAttribute('extra', new D.BufferAttribute(X, 2, true)); g.setIndex(new D.BufferAttribute(I, 1));
    f0.teile.forEach(([, a, c], i) => g.addGroup(a, c, i)); plan.namen = p.namen; plan.eltern = p.eltern; plan[w] = f0; masseBereit(w, f0); koerper[w] = g;
  })().catch(e => { delete laedt[w]; throw e; }))).then(() => plan);
}
const stoff = (farbe, r = .85) => new D.MeshStandardMaterial({ color: farbe, roughness: r, metalness: 0 });
// Wie dick wird jeder Punkt, wenn der Muskel arbeitet: Bizeps, Trizeps, vorderer Oberschenkel, Wade (in Metern)
const dicken = wer => { const g = koerper[wer]; if (g.attributes.dicke) return; const n = g.attributes.position.count, a = new Float32Array(n * 4); [['bizeps', .0085], ['trizeps', .0055], ['quad', .0065], ['wade', .0065]].forEach(([q, d], j) => { const w = muskeln(wer, [q]); for (let i = 0; i < n; i++) a[i * 4 + j] = w[i] * w[i] * d; }); g.setAttribute('dicke', new D.BufferAttribute(a, 4)); };
// Eine Person: { wer: 'mann' | 'frau', trikot, hose, haut: 0–2, haar: 0–2 }
export function person({ wer = 'mann', trikot = '#E4B009', hose = '#1F1F21', haut = 0, haar = null, frisur = wer === 'frau' ? 'zopf' : 'surfer', schuh = '#CFEA10', socke = '#F4F4F0', halle = 0 } = {}) {
  const kt = kopfteile(wer, koerper[wer], plan[wer].teile.map(t => t[0]), frisur, plan[wer].gelenke.kopf, FARBEN.haut[haut]);
  const farbe = { kopf: FARBEN.haut[haut], arme: FARBEN.haut[haut], beine: FARBEN.haut[haut], auge: '#F6F2EC', haar: FRISUR[frisur].basis, trikot, eng: trikot, hose, socke, schuh, sohle: '#A9C400', stollen: '#F3F6DC', baendel: '#FBFFE4', gurt: '#161616' }, brust = plan[wer].gelenke.brust, dunkel = new D.Color(trikot).getHSL({}).l < .3;
  const K = krafte(); const hosenY = plan[wer].gelenke['schenkel.L'][1]; dicken(wer);
  const mach = n => /^(kopf|arme|beine)$/.test(n) ? hautArt(wer, FARBEN.haut[haut], K) : n === 'trikot' || n === 'eng' ? stoffArt(farbe[n], { K, arm: true, lose: n === 'trikot' ? 'smoothstep(.16, .26, abs(position.x)) * (1. - extra.y * .6)' : '', falte: n === 'eng' ? .55 : 1, logo: { farbe: dunkel ? '#E4B009' : '#161616', y: brust[1] + (wer === 'frau' ? -.005 : .0), b: wer === 'frau' ? .125 : .15 } }) : n === 'hose' ? stoffArt(farbe[n], { K, falte: 1.1, lose: `smoothstep(${(hosenY - .02).toFixed(3)}, ${(hosenY - .26).toFixed(3)}, position.y)` }) : n === 'socke' ? stoffArt(farbe[n], { falte: .25, naht: 0, seite: D.FrontSide }) : stoff(farbe[n], n === 'auge' ? .3 : n === 'haar' ? .8 : .7);
  const m = new D.SkinnedMesh(koerper[wer], plan[wer].teile.map(([n]) => mach(n))), G = plan[wer].gelenke, knochen = plan.namen.map(() => new D.Bone());
  plan.namen.forEach((n, i) => { const e = plan.eltern[i], a = G[n], b = e == null ? [0, 0, 0] : G[plan.namen[e]]; knochen[i].position.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (e != null) knochen[e].add(knochen[i]); });
  m.add(knochen[0]); m.updateMatrixWorld(true); m.bind(new D.Skeleton(knochen)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.knochen = knochen; m.wer = wer; m.material.at(-1).visible = false; knochen[plan.namen.indexOf('kopf')]  .add(kt); m.kraft = K; m.haarweht = kt.userData.weht; m.schwanz = kt.userData.schwanz; m.lid = kt.userData.lid; const teil = n => m.material[plan[wer].teile.findIndex(t => t[0] === n)]; m.teil = teil; teil(halle ? 'trikot' : 'eng').visible = teil('auge').visible = false; if (halle) m.material[plan[wer].teile.findIndex(([n]) => n === 'stollen')].visible = false; return m;
}
// Die 22 Hauptgelenke. Drehungen um die eigene Achse verteilen sich auf zwei Knochen, damit Arme und Beine nicht eingeschnürt aussehen.
export const HAUPT = ['becken', 'bauch', 'brust1', 'brust', 'hals', 'kopf', 'schluessel.L', 'oberarm.L', 'unterarm.L', 'hand.L', 'schluessel.R', 'oberarm.R', 'unterarm.R', 'hand.R', 'schenkel.L', 'wade.L', 'fuss.L', 'zehen.L', 'schenkel.R', 'wade.R', 'fuss.R', 'zehen.R'];
const q1 = new D.Quaternion(), q2 = new D.Quaternion(), achse = new D.Vector3(), v1 = new D.Vector3();
const winkel = (q, a) => 2 * Math.atan2(q.x * a.x + q.y * a.y + q.z * a.z, q.w), eng = w => { while (w > Math.PI) w -= 2 * Math.PI; while (w < -Math.PI) w += 2 * Math.PI; return w; };
const EINS = new D.Quaternion(), F15 = neu15(), v2 = new D.Vector3();
// q: 22 Drehungen hintereinander (x y z w), ort: Becken in Metern, griff: [links, rechts], siehe griffZahlen in haltung.js
export function setze(m, q, ort, griff = [.3, .3]) {
  const I = m.idx ||= Object.fromEntries(plan.namen.map((n, i) => [n, i])), K = m.knochen, G = plan[m.wer].gelenke;
  K[0].position.fromArray(ort); HAUPT.forEach((n, i) => K[I[n]].quaternion.fromArray(q, i * 4));
  for (const s of ['L', 'R']) {
    // Gelenke, die nur halb mitdrehen: Knie, Ellbogen und Leiste bleiben so beim Beugen rund
    K[I['leiste.' + s]].quaternion.copy(EINS).slerp(K[I['schenkel.' + s]].quaternion, .5); K[I['knie.' + s]].quaternion.copy(EINS).slerp(K[I['wade.' + s]].quaternion, .5); K[I['ellbogen.' + s]].quaternion.copy(EINS).slerp(K[I['unterarm.' + s]].quaternion, .5);
    const kn = K[I['knie.' + s]], ob = plan.namen[plan.eltern[I['knie.' + s]]], bz = Math.abs(K[I['wade.' + s]].quaternion.w), raus = .020 * (1 - bz); kn.position.set(G['knie.' + s][0] - G[ob][0], G['knie.' + s][1] - G[ob][1], G['knie.' + s][2] - G[ob][2]).add(v2.set(0, 0, 1).applyQuaternion(kn.quaternion).multiplyScalar(raus)); // die Kniescheibe kommt nach vorne
    const teil = (oben, unten, bis, anteil) => { achse.set(G[bis][0] - G[oben][0], G[bis][1] - G[oben][1], G[bis][2] - G[oben][2]).normalize(); const k = K[I[oben]], w = eng(winkel(k.quaternion, achse)); q1.setFromAxisAngle(achse, -w * anteil); k.quaternion.multiply(q1); K[I[unten]].quaternion.setFromAxisAngle(achse, w * anteil); };
    teil('oberarm.' + s, 'oberarm2.' + s, 'unterarm.' + s, .62); teil('schenkel.' + s, 'schenkel2.' + s, 'wade.' + s, .6);
    // Handgelenk: die Drehung vom Unterarm (Handfläche auf oder ab) geschieht über die ganze Länge
    const h = K[I['hand.' + s]]; achse.set(...G['hand.' + s]).sub(v1.set(...G['unterarm.' + s])).normalize(); const w = eng(winkel(h.quaternion, achse)); q1.setFromAxisAngle(achse, w * .72); K[I['unterarm2.' + s]].quaternion.copy(q1); h.quaternion.premultiply(q1.invert());
    fingerDrehen(masse[m.wer]['arm' + s].hand, griffZahlen(griff[s === 'L' ? 0 : 1], m.wer), F15); FINGERNAMEN.forEach((n, i) => K[I[`${n}.${s}`]].quaternion.copy(F15[i]));
  }
}
export function buehne(leinwand, { breite = 480, hoehe = 320, dpr = 1, grund = '#F1F1EE', behalten = true } = {}) {
  const r = new D.WebGLRenderer({ canvas: leinwand, antialias: true, preserveDrawingBuffer: behalten }); r.setPixelRatio(dpr); r.setSize(breite, hoehe, false); r.shadowMap.enabled = true; r.shadowMap.type = D.PCFShadowMap;
  const s = new D.Scene(); s.background = new D.Color(grund); const k = new D.PerspectiveCamera(28, breite / hoehe, .1, 60);
  r.toneMapping = D.NoToneMapping;
  s.add(new D.HemisphereLight('#F3F6FF', '#CDBFA8', 1.75)); const l = new D.DirectionalLight('#FFF3E2', 2.35); l.position.set(2.5, 6, 4); const gegen = new D.DirectionalLight('#DCE8FF', 1.2); gegen.position.set(-3.5, 3.2, -4); s.add(gegen); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.radius = 5; Object.assign(l.shadow.camera, { left: -2.6, right: 2.6, top: 2.8, bottom: -2.2, near: 1, far: 14 }); l.shadow.normalBias = .02; s.add(l, l.target);
  const b = new D.Mesh(new D.PlaneGeometry(60, 60), new D.ShadowMaterial({ opacity: .22 })); b.rotation.x = -Math.PI / 2; b.receiveShadow = true; s.add(b);
  return { r, s, k, licht: l, boden: b, male: () => r.render(s, k) };
}
export { D, koerper, plan };
