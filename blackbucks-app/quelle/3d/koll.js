// Steckt ein Arm oder ein Bein im Körper? Der Rumpf ist ein Stapel von Ovalen aus dem Modell, Arme und Beine sind Röhren, der Kopf eine Kugel.
import { Quaternion as Q, Vector3 as V } from './drei.js'; import { RUMPF } from './rumpf.js';
const KETTE = ['becken', 'bauch', 'brust1', 'brust'], E = 2.3;
const DICK = { mann: { unterarm: .036, hand: .030, oberarm: .046, schenkel: [.088, .064], wade: [.054, .040], kopf: .092 }, frau: { unterarm: .028, hand: .025, oberarm: .036, schenkel: [.084, .060], wade: [.047, .037], kopf: .086 } };
const profil = (w, y) => { const R = RUMPF[w], u = (y - R[0][0]) / .03; if (u < -.6 || u > R.length - 1 + .4) return null; const i = Math.max(0, Math.min(R.length - 2, Math.floor(u))), f = Math.max(0, Math.min(1, u - i)); return [1, 2, 3].map(k => R[i][k] + (R[i + 1][k] - R[i][k]) * f); };
const p = new V(), q = new Q();
// Wie tief liegt der Punkt P (Mitte einer Röhre mit Radius r) im Rumpf? Negativ: so viel Luft. raus: Richtung nach aussen in der Welt
export function imRumpf(P, r, welt, ort, J, w, raus) {
  let tief = -.2; for (let i = 0; i < 4; i++) { const n = KETTE[i], y0 = i ? J[n].y : -9, y1 = i < 3 ? J[KETTE[i + 1]].y : 9; q.copy(welt[n]).invert(); p.copy(P).sub(ort[n]).applyQuaternion(q).add(J[n]); if (p.y < y0 - .02 || p.y > y1 + .02) continue; const o = profil(w, p.y); if (!o) continue; const mz = (o[1] + o[2]) / 2, b = (o[1] - o[2]) / 2, dz = p.z - mz, l = Math.hypot(p.x, dz) || 1e-4, k = Math.pow(Math.pow(Math.abs(p.x) / o[0], E) + Math.pow(Math.abs(dz) / b, E), 1 / E) || 1e-4, d = l / k - l + r; if (d > tief) { tief = d; raus?.set(p.x / l, 0, dz / l).applyQuaternion(welt[n]); } }
  return tief;
}
const ab = new V(), ap = new V(); const naechster = (P, A, B) => { ab.copy(B).sub(A); ap.copy(P).sub(A); return Math.max(0, Math.min(1, ap.dot(ab) / ab.lengthSq())); };
const strecke = (a, b, u) => a.clone().lerp(b, u), h1 = new V();
// Kürzester Abstand zweier Röhren, grob abgetastet
const roehren = (A, B, C, D, ra, rb, von = 0, bis = 1, c0 = 0, c1 = 1) => { let t = -.2; for (let i = 0; i <= 6; i++) { const u = von + (bis - von) * i / 6, P = h1.copy(A).lerp(B, u), v = Math.max(c0, Math.min(c1, naechster(P, C, D))), d = ra(u) + rb(v) - P.distanceTo(strecke(C, D, v)); t = Math.max(t, d); } return t; };
export const kopfMitte = (welt, ort, w) => new V(0, w === 'frau' ? .072 : .078, w === 'frau' ? .012 : .014).applyQuaternion(welt.kopf).add(ort.kopf);
// Tiefe für einen Arm: Unterarm und Hand gegen Rumpf, Kopf und Oberschenkel. Der Oberarm erst ab der Mitte.
export function armTief({ welt, ort }, s, w, J, { ell, hand, knoch, beine = true }) {
  const D = DICK[w], sch = ort['oberarm.' + s]; let t = -.2, wo = ''; const nimm = (d, n) => { if (d > t) { t = d; wo = n; } };
  for (const u of [.62, .8]) nimm(imRumpf(strecke(sch, ell, u), D.oberarm * .8, welt, ort, J, w), 'oberarm'); for (let i = 0; i <= 5; i++) nimm(imRumpf(strecke(ell, hand, i / 5), D.unterarm - .008 * i / 5, welt, ort, J, w), 'unterarm'); nimm(imRumpf(knoch, D.hand, welt, ort, J, w), 'hand');
  const K = kopfMitte(welt, ort, w); for (let i = 0; i <= 4; i++) nimm(D.kopf + D.unterarm * .8 - strecke(ell, hand, i / 4).distanceTo(K), 'kopf'); nimm(D.kopf + .02 - knoch.distanceTo(K), 'kopf');
  if (beine) for (const b of ['L', 'R']) { const h = ort['schenkel.' + b], k = ort['wade.' + b], r = v => D.schenkel[0] + (D.schenkel[1] - D.schenkel[0]) * v; nimm(roehren(ell, hand, h, k, () => D.unterarm, r, .1, 1, .2, 1), 'bein'); nimm(roehren(hand, knoch, h, k, () => D.hand, r, .5, 1, .2, 1), 'bein'); }
  return [t, wo];
}
// Beine gegeneinander: Knie und Unterschenkel
export function beineTief({ ort }, w) { const D = DICK[w], ws = v => D.wade[0] + (D.wade[1] - D.wade[0]) * v, os = v => D.schenkel[0] + (D.schenkel[1] - D.schenkel[0]) * v, L = n => ort[n + '.L'], R = n => ort[n + '.R']; const a = [roehren(L('wade'), L('fuss'), R('wade'), R('fuss'), ws, ws), roehren(L('wade'), L('fuss'), R('schenkel'), R('wade'), ws, os, 0, 1, .4, 1), roehren(R('wade'), R('fuss'), L('schenkel'), L('wade'), ws, os, 0, 1, .4, 1), roehren(L('schenkel'), L('wade'), R('schenkel'), R('wade'), os, os, .55, 1, .55, 1)]; const m = Math.max(...a); return [m, ['wade-wade', 'wadeL-knieR', 'wadeR-knieL', 'knie-knie'][a.indexOf(m)]]; }
// Oberschenkel im Bauch
export function beinRumpf({ welt, ort }, s, w, J) { let t = -.2; for (const u of [.55, .7, .85, 1]) t = Math.max(t, imRumpf(strecke(ort['schenkel.' + s], ort['wade.' + s], u), DICK[w].schenkel[1] * .8, welt, ort, J, w)); return t; }
// ---- Den Arm aus dem Körper schieben. E: Ellbogen, P: Handgelenk, K: Knöchel. frei: 1 = die Hand darf ausweichen, 0 = sie hält etwas an einem festen Ort, dann weicht nur der Ellbogen aus
const n_ = new V(), LUFT = .006;
export function armFrei({ welt, ort }, s, w, J, So, El, Ha, Kn, lu, lf, frei, loeseArm) {
  const D = DICK[w]; let E = El, P = Ha, K = Kn, neu = null;
  const KO = kopfMitte(welt, ort, w), beinr = v => D.schenkel[0] + (D.schenkel[1] - D.schenkel[0]) * v;
  for (let z = 0; z < 14; z++) {
    let t = -LUFT, u = 0; const n = new V(), nimm = (d, uu) => { if (d > t) { t = d; u = uu; n.copy(n_); } };
    for (const v of [-.45, -.25, 0, .2, .4, .6, .8, 1, 1.3]) { const Q_ = v < 0 ? strecke(E, So, -v) : v > 1 ? K : strecke(E, P, v), r = v < 0 ? D.oberarm * .8 : v > 1 ? D.hand : D.unterarm - .008 * v; nimm(imRumpf(Q_, r, welt, ort, J, w, n_), v);
      const l = n_.copy(Q_).sub(KO).length(), d = D.kopf + r * .85 - l; if (d > t) { n_.divideScalar(l || 1); nimm(d, v); }
      if (v >= 0) for (const b of ['L', 'R']) { const h = ort['schenkel.' + b], k = ort['wade.' + b]; if (!k) continue; const x = Math.max(.15, naechster(Q_, h, k)), C = strecke(h, k, x), l2 = n_.copy(Q_).sub(C).length(), d2 = beinr(x) + r - l2; if (d2 > t) { n_.divideScalar(l2 || 1); if (b === s) n_.addScaledVector(OBEN_(welt, s), .5).normalize(); nimm(d2, v); } } }
    if (t <= -LUFT + 1e-4) break; const weg = (t + LUFT) * .75, hand = Math.max(0, Math.min(1, u)) * frei; const P2 = P.clone().addScaledVector(n, weg * hand * 1.1), E2 = E.clone().addScaledVector(n, weg * (u < 0 ? 1.7 : frei ? 1.2 - .7 * hand : 1.8));
    const r = loeseArm(P2, E2.sub(So)); K = r.ende.clone().add(K.clone().sub(P)); E = r.mitte; P = r.ende; neu = r;
  }
  return neu;
}
const OBEN_ = (welt, s) => new V(s === 'L' ? 1 : -1, 0, 0).applyQuaternion(welt.becken);
