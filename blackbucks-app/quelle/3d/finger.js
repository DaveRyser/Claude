// Finger: aus Winkeln werden die Drehungen von 15 Fingergelenken. Alles gilt für links und rechts gleich, weil nur mit den Richtungen der Hand gerechnet wird:
// d = vom Handgelenk zu den Fingern, n = aus der Handfläche heraus, t = zur Seite vom Daumen.
import { Quaternion as Q, Vector3 as V } from './drei.js';
const g = Math.PI / 180, v = a => new V(...a);
export const FINGERNAMEN = ['daumen1', 'daumen2', 'daumen3', ...[2, 3, 4, 5].flatMap(i => [1, 2, 3].map(j => `f${i}${j}`))];
export function handmass(form, s) {
  const J = n => v(form.gelenke[`${n}.${s}`]), S = n => v(form.spitzen[`${n}.${s}`]), h = J('hand'), d = J('f31').sub(h).normalize(), quer = J('f21').sub(J('f51')), t = quer.clone().addScaledVector(d, -quer.dot(d)).normalize(), n = d.clone().cross(t).normalize(), k0 = J('f32').sub(J('f31')).normalize(); if (n.dot(k0) < 0) n.negate();
  const r = { s, d, n, t, h, laenge: J('f31').distanceTo(h), finger: {}, seit: d.clone().cross(t).normalize() }, wi = (a, b, k) => Math.atan2(a.clone().cross(b).dot(k), a.dot(b)) / g;
  for (const i of [2, 3, 4, 5]) {
    const P = [J(`f${i}1`), J(`f${i}2`), J(`f${i}3`), S(`f${i}`)], q = [0, 1, 2].map(j => P[j + 1].clone().sub(P[j])), k = d.clone().cross(n).normalize(), e = q.map(x => x.clone().normalize());
    // Ruhewinkel: seitlich und Beugung, damit 0 überall «gerade» heisst
    const flach = e[0].clone().addScaledVector(n, -e[0].dot(n)).normalize(), seit = wi(d, flach, r.seit), k1 = k.clone().applyAxisAngle(r.seit, seit * g);
    r.finger[i] = { P, q, k: k1, seit, r: [wi(flach, e[0], k1), wi(e[0], e[1], k1), wi(e[1], e[2], k1)], vz: i === 2 ? 1 : i === 3 ? .3 : -1 };
  }
  const D = [J('daumen1'), J('daumen2'), J('daumen3'), S('daumen')], q = [0, 1, 2].map(j => D[j + 1].clone().sub(D[j])), k = q[0].clone().cross(q[1]).normalize().add(q[1].clone().cross(q[2]).normalize()).normalize();
  r.daumen = { P: D, q, k, opp: t.clone().cross(n).normalize(), r: [wi(q[0], q[1], k), wi(q[1], q[2], k)] }; return r;
}
// w: { f2: [spreizen, Grundgelenk, Mitte, Spitze], f3, f4, f5, d: [vor die Handfläche, weg vom Zeigefinger, Grundgelenk, Spitze] }
export const alsZahlen = w => [...w.d, ...w.f2, ...w.f3, ...w.f4, ...w.f5];
const A = new Q(), B = new Q();
export function fingerDrehen(m, z, aus) { // z: 20 Zahlen, aus: 15 Quaternionen
  const D = m.daumen; aus[0].setFromAxisAngle(D.opp, z[0] * g).multiply(A.setFromAxisAngle(m.seit, z[1] * g)); aus[1].setFromAxisAngle(D.k, (z[2] - D.r[0]) * g); aus[2].setFromAxisAngle(D.k, (z[3] - D.r[1]) * g);
  for (let i = 2; i <= 5; i++) { const f = m.finger[i], b = 4 + (i - 2) * 4, o = 3 + (i - 2) * 3; aus[o].setFromAxisAngle(m.seit, (z[b] * f.vz - f.seit * (z[b] >= -90 ? .55 : 0)) * g).multiply(A.setFromAxisAngle(f.k, (z[b + 1] - f.r[0]) * g)); aus[o + 1].setFromAxisAngle(f.k, (z[b + 2] - f.r[1]) * g); aus[o + 2].setFromAxisAngle(f.k, (z[b + 3] - f.r[2]) * g); }
  return aus;
}
export const neu15 = () => Array.from({ length: 15 }, () => new Q());
// Orte der Gelenke in der Hand (Handgelenk = 0), für die Berührung
export function fingerOrte(m, z) {
  const q = fingerDrehen(m, z, neu15()), kette = (P, o, l) => { const r = [P[0].clone().sub(m.h)], w = new Q(); for (let j = 0; j < 3; j++) { w.multiply(q[o + j]); r.push(r[j].clone().add(l[j].clone().applyQuaternion(w))); } return r; };
  return { d: kette(m.daumen.P, 0, m.daumen.q), ...Object.fromEntries([2, 3, 4, 5].map(i => ['f' + i, kette(m.finger[i].P, 3 + (i - 2) * 3, m.finger[i].q)])) };
}
