// Kopf: Haare aus einzelnen Strähnen, Augen mit Iris, Brauen, Wimpern und Lippen. Alles hängt fest am Kopf-Knochen.
import * as D from './drei.js'; import { bild, haar as haarArt } from './flaeche.js';
const V = (...a) => new D.Vector3(...a), st = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const FRISUR = {
  surfer: { basis: '#8A6238', toene: ['#E6BE78', '#D3A55E', '#F2D59A', '#C4924E', '#EBC98A'], braue: '#6A4A28', auge: 'auge-blau', iris: '#4E8FB8' },
  kurz: { basis: '#1D1510', toene: ['#33241A', '#2A1D15', '#3D2C20'], braue: '#1D1510', iris: '#5A3A22', auge: 'auge-braun' },
  zopf: { basis: '#4A2C1A', toene: ['#6B4226', '#56331D', '#83532F', '#4A2C1A'], braue: '#3A2316', iris: '#6B4A2B', auge: 'auge-braun' },
};
const punkte = (g, teil, namen) => { const i = namen.indexOf(teil), { start, count } = g.groups[i], P = g.attributes.position, N = g.attributes.normal, s = new Set(); for (let j = start; j < start + count; j++) s.add(g.index.getX(j)); return [...s].map(k => ({ i: k, p: V(P.getX(k), P.getY(k), P.getZ(k)), n: V(N.getX(k), N.getY(k), N.getZ(k)).normalize() })); };
// Gleichmässig verteilte Punkte auf einem Teil
const streue = (g, teil, namen, n) => { const { start, count } = g.groups[namen.indexOf(teil)], P = g.attributes.position, N = g.attributes.normal, r = rng(3), T = []; let s = 0; const v = (A, k) => V(A.getX(k), A.getY(k), A.getZ(k)); for (let j = start; j < start + count; j += 3) { const I = [0, 1, 2].map(k => g.index.getX(j + k)), p = I.map(k => v(P, k)); s += p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).length(); T.push([s, I, p]); } return Array.from({ length: n }, () => { const z = r() * s; let a = 0, b = T.length - 1; while (a < b) { const m = a + b >> 1; if (T[m][0] < z) a = m + 1; else b = m; } let u = r(), w = r(); if (u + w > 1) { u = 1 - u; w = 1 - w; } const [, I, p] = T[a], q = I.map(k => v(N, k)); return { p: p[0].clone().multiplyScalar(1 - u - w).addScaledVector(p[1], u).addScaledVector(p[2], w), n: q[0].multiplyScalar(1 - u - w).addScaledVector(q[1], u).addScaledVector(q[2], w).normalize() }; }); };
// Eine Strähne: leicht gewölbtes Band, darauf ein Büschel feiner Haare (haarTextur). q: welches der vier Büschel
function straehne(L, bahn, breit, dick, aus, f0, f1, q = 0, dunkel = 1) {
  const n = bahn.length, b0 = L.p.length / 3; for (let i = 0; i < n; i++) {
    const u = i / (n - 1), t = bahn[Math.min(n - 1, i + 1)].clone().sub(bahn[Math.max(0, i - 1)]).normalize(), oo = aus(bahn[i]), o = oo.clone(); o.addScaledVector(t, -o.dot(t)).normalize(); const s = t.clone().cross(o), c = f0.clone().lerp(f1, Math.min(1, .12 + u * 1.5)).multiplyScalar(dunkel * (.62 + .38 * Math.min(1, u * 2.4)));
    for (const a of [1, 0, -1]) { const w = bahn[i].clone().addScaledVector(s, a * breit).addScaledVector(o, a ? -dick : 0), m = o.clone().multiplyScalar(.7).addScaledVector(oo, .5).addScaledVector(s, a * .45).normalize(); L.p.push(w.x, w.y, w.z); L.n.push(m.x, m.y, m.z); L.c.push(c.r, c.g, c.b); L.u.push((q + .5 + a * .48) / 4, 1 - u); L.z.push(t.x, t.y, t.z); }
    if (i) for (let j = 0; j < 2; j++) { const x = b0 + (i - 1) * 3 + j, y = x + 1; L.i.push(x, x + 3, y, y, x + 3, y + 3); }
  }
}
function haare(art, haut, auge, wer) {
  const S = FRISUR[art], r = rng(art === 'surfer' ? 11 : 5), L = { p: [], n: [], c: [], u: [], z: [], i: [] }, ton = S.toene.map(f => new D.Color(f)), basis = new D.Color(S.basis), F = wer === 'frau' ? .955 : 1;
  const kappe = haut; const oben = Math.max(...kappe.map(q => q.p.y)), hinten = Math.min(...kappe.map(q => q.p.z)), breit = Math.max(...kappe.map(q => q.p.x));
  const M = V(0, oben - .083 * F, auge.z - .083 * F), R = V(breit + .001, .084 * F, Math.max(.1, M.z - hinten + .001)), aus = p => p.clone().sub(M).divide(R).divide(R).normalize(), hoehe = p => p.clone().sub(M).divide(R).length();
  const raus = (p, h) => { const k = hoehe(p); if (k < h) p.sub(M).multiplyScalar(h / k).add(M); return p; };
  const misch = kappe.map(q => [r(), q]).sort((a, b) => a[0] - b[0]).map(x => x[1]), wahl = []; const abstand = { surfer: .0062, kurz: .0052, zopf: .0085 }[art] * F; for (const q of misch) if (wahl.every(w => w.p.distanceTo(q.p) > abstand)) wahl.push(q);
  const band = art === 'zopf' ? V(0, oben - .040, hinten - .004) : null;
  for (const q of wahl) {
    const o = aus(q.p), u = (q.p.y - auge.y) / (oben - auge.y), vorne = (q.p.z - M.z) / R.z, seite = Math.sign(q.p.x + .012) || 1, f1 = ton[Math.floor(r() * ton.length)], f0 = basis.clone().lerp(f1, .35); let bahn = [], n = 6, d, lang, w = .0085, dick = .0042;
    if (art === 'surfer') { // Oben lang, nach hinten und zur Seite gestrichen, seitlich kurz, im Nacken auslaufend
      const oben_ = st(.30, .62, o.y), front = st(.35, .8, o.z) * oben_, welle = Math.sin(q.p.x * 61 + q.p.z * 37) * .5 + Math.sin(q.p.z * 83 - q.p.x * 29 + 1.7) * .5, lose = r() < .10;
      lang = (.024 + .010 * r()) * (1 - oben_) + (.058 + .024 * r()) * oben_; lang *= .42 + .58 * st(-.55, .10, o.y); const vorhang = front > .55 && r() < .16; if (vorhang) lang *= 1.05; n = 9;
      d = V(seite * .06, -.75, -.62).multiplyScalar(1 - oben_).add(V(.62 + .30 * welle - .25 * front, .10 + .75 * front, -.62 + .25 * welle + .25 * front).multiplyScalar(oben_)); d.add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(lose ? .9 : .30)).normalize(); if (vorhang) d.set(.55 + .5 * r(), .35, .55).normalize();
      const ph = welle * 2.2 + r() * .9, sw = .10 + .10 * r(), lift = 1.020 + .035 * r() + oben_ * (.070 + .060 * r()) + front * .055; let p = q.p.clone().addScaledVector(o, -.004); bahn.push(p.clone());
      for (let i = 1; i < n; i++) { const u1 = i / (n - 1), oo = aus(p), quer = V().crossVectors(oo, d).normalize(); d.add(V(0, -.10 - .16 * u1, vorhang ? 0 : front * -.10)).addScaledVector(oo, -.10 - .10 * u1).addScaledVector(quer, Math.sin(ph + i * .95) * sw).normalize(); p = p.clone().addScaledVector(d, lang / (n - 1)); raus(p, 1.012 + (lift - 1.012) * Math.sin(Math.min(1, u1 * 1.35) * Math.PI / 2) * (1 - .30 * u1 * u1)); bahn.push(p.clone()); }
      w = (.0075 + .0035 * r()) * (1 - oben_) + (.0095 + .0050 * r()) * oben_; if (lose) w *= .45; dick = .0018;
    } else if (art === 'kurz') { lang = .013 + .007 * Math.max(0, u); n = 4; d = o.clone().add(V((r() - .5) * .9, -.35 + r() * .5, (r() - .5) * .9 - .2)).normalize(); let p = q.p.clone().addScaledVector(o, -.003); bahn.push(p.clone()); for (let i = 1; i < n; i++) { d.addScaledVector(aus(p), -.55).add(V((r() - .5) * .7, 0, (r() - .5) * .7)).normalize(); p = p.clone().addScaledVector(d, lang / 3); raus(p, 1.012 + .012 * r()); bahn.push(p.clone()); } w = .0052; dick = .0010; }
    else { n = 7; const h0 = hoehe(q.p); let p = q.p.clone().addScaledVector(o, -.003); const weit = p.distanceTo(band); if (weit < .02) continue; for (let i = 0; i < n; i++) { const z = q.p.clone().lerp(band, i / (n - 1) * Math.min(1, .055 / weit + .25)); raus(z, Math.max(1.02 + .03 * Math.sin(i / (n - 1) * Math.PI), h0 * (1.022 - .012 * i / (n - 1)))); bahn.push(z); } w = .0110; dick = .0018; }
    straehne(L, bahn, w * F, dick * F, aus, f0, f1, Math.floor(r() * 4), .82 + .26 * r());
  }
  const ohne = L.i.length; if (band) for (let k = 0; k < 34; k++) { // Pferdeschwanz
    const a = r() * 6.28, z = Math.sqrt(r()), f1 = ton[Math.floor(r() * ton.length)], b = [], end = .8 + .25 * r(), q0 = [[0, .002, .010, .012], [0, .006, -.016, .012], [0, -.010, -.040, .020], [0, -.050, -.054, .023], [0, -.100, -.052, .018], [0, -.148, -.040, .007]]; q0.forEach(([, y, zz, rr], i) => b.push(band.clone().add(V(Math.cos(a) * z * rr, (y + Math.sin(a) * z * rr * .4) * (i > 2 ? end : 1), zz + Math.sin(a) * z * rr)))); straehne(L, b, .0085, .0045, p => V(p.x * 3, .2, p.z - band.z + .03).normalize().multiplyScalar(1), basis.clone().lerp(f1, .5), f1, k % 4);
  }
  const g = new D.BufferGeometry(); g.setAttribute('position', new D.BufferAttribute(new Float32Array(L.p), 3)); g.setAttribute('normal', new D.BufferAttribute(new Float32Array(L.n), 3)); g.setAttribute('color', new D.BufferAttribute(new Float32Array(L.c), 3)); g.setAttribute('uv', new D.BufferAttribute(new Float32Array(L.u), 2)); g.setAttribute('zug', new D.BufferAttribute(new Float32Array(L.z), 3)); g.setIndex(L.i.slice(0, ohne)); let schwanz = null; if (band) { schwanz = new D.BufferGeometry(); for (const n in g.attributes) schwanz.setAttribute(n, g.attributes[n]); schwanz.setIndex(L.i.slice(ohne)); } return { g, band, schwanz };
}
const speicher = {};
// Vorbereiten: einmal pro Körper. g ist das Netz, namen die Namen der Teile
function vorbereiten(wer, g, namen) {
  if (speicher[wer]) return speicher[wer]; const A = punkte(g, 'auge', namen).filter(q => q.p.x > 0).map(q => q.p), mi = V(1, 1, 1).multiplyScalar(9), ma = mi.clone().negate(); A.forEach(p => { mi.min(p); ma.max(p); }); const auge = mi.clone().add(ma).multiplyScalar(.5), R = (ma.x - mi.x) / 2, K = punkte(g, 'kopf', namen), f = R / .0149, my = auge.y - (wer === 'frau' ? .0735 : .0775) * f;
  const vorn = (x, y) => { let z = -9, b = null; const G = g.groups[namen.indexOf('kopf')], P = g.attributes.position, I = g.index; for (let j = G.start; j < G.start + G.count; j += 3) { const [a, q, w] = [0, 1, 2].map(k => { const n = I.getX(j + k); return [P.getX(n), P.getY(n), P.getZ(n)]; }); const e = (q[0] - a[0]) * (w[1] - a[1]) - (w[0] - a[0]) * (q[1] - a[1]); if (Math.abs(e) < 1e-12) continue; const u = ((x - a[0]) * (w[1] - a[1]) - (w[0] - a[0]) * (y - a[1])) / e, v = ((q[0] - a[0]) * (y - a[1]) - (x - a[0]) * (q[1] - a[1])) / e; if (u < -.001 || v < -.001 || u + v > 1.001) continue; z = Math.max(z, a[2] + u * (q[2] - a[2]) + v * (w[2] - a[2])); } return z; };
  // Lidkante: tiefster Punkt der Haut über dem Auge, je nach Seite
  const kante = []; for (let k = -4; k <= 4; k++) { const x = auge.x + k * .0026 * f; let y = auge.y + .0095 * f; for (let s = 0; s < 60; s++) { const yy = auge.y + .012 * f - s * .0003 * f, z = vorn(x, yy), kug = R * R - (x - auge.x) ** 2 - (yy - auge.y) ** 2; if (kug > 0 && z < auge.z + Math.sqrt(kug)) { y = yy; break; } } const kg = Math.max(0, R * R - (x - auge.x) ** 2 - (y - auge.y) ** 2); kante.push(V(x, y + .0003, auge.z + Math.sqrt(kg) + .0010 * f)); }
  // Brauen: ein Netz, das auf der Stirn liegt
  const brauen = {}; for (const s of [1, -1]) { const nx = 12, ny = 4, p = [], u = [], ix = [], br = (wer === 'frau' ? .0400 : .0435) * f, ho = (wer === 'frau' ? .0090 : .0108) * f; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = i / nx, b = j / ny, X = auge.x - .0205 * f + a * br, Y = auge.y + ((wer === 'frau' ? .0158 : .0150) + .0015 * Math.sin(Math.min(1, a * 1.25) * Math.PI * .6)) * f + (b - .5) * ho; p.push(X * s, Y, vorn(X, Y) + .0007); u.push(a, b); if (i && j) { const k = j * (nx + 1) + i; ix.push(k, k - 1, k - nx - 1, k - 1, k - nx - 2, k - nx - 1); } } const g2 = new D.BufferGeometry(); g2.setAttribute('position', new D.BufferAttribute(new Float32Array(p), 3)); g2.setAttribute('uv', new D.BufferAttribute(new Float32Array(u), 2)); g2.setIndex(ix); g2.computeVertexNormals(); if (s > 0) { const N = g2.attributes.normal; if (N.getZ(20) < 0) for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); } brauen[s] = g2; }
  return speicher[wer] = { auge, R, f, my, mz: vorn(.004, my + .004 * f), haut: streue(g, 'haar', namen, 5000), kante, brauen, haar: {} };
}
// Augapfel: vordere Hälfte, das Foto von vorne darauf, die Hornhaut leicht gewölbt
let ball = {}; const augapfel = R => ball[R] ||= (() => { const g = new D.SphereGeometry(R, 28, 16, 0, Math.PI * 2, 0, Math.PI * .55), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), w = Math.acos(Math.max(-1, Math.min(1, y / R))), h = Math.hypot(x, z) || 1, k = Math.min(.98, w * .86) / 2, wo = 1 + .035 * Math.max(0, 1 - (w / .5) ** 2); U.setXY(i, .5 + x / h * k, .5 - z / h * k); P.setXYZ(i, x * wo, -z * wo, y * wo); } g.computeVertexNormals(); return g; })();
const matt = (o, r = .8) => new D.MeshStandardMaterial({ roughness: r, metalness: 0, ...o });
export function kopfteile(wer, g, namen, art, J, haut) {
  const S = vorbereiten(wer, g, namen), F = FRISUR[art], K = new D.Group(), dazu = (geo, m, schatten = false) => { const x = new D.Mesh(geo, m); x.castShadow = schatten; x.receiveShadow = schatten; x.position.set(-J[0], -J[1], -J[2]); K.add(x); return x; };
  const H = S.haar[art] ||= haare(art, S.haut, S.auge, wer); dazu(H.g, haarArt(K.userData.weht = { value: V() }));
  if (H.band) { const a = new D.Group(), s = new D.Mesh(H.schwanz, haarArt()); s.castShadow = true; a.position.copy(H.band).sub(V(...J)); s.position.copy(H.band).negate(); a.add(s); K.add(a); K.userData.schwanz = a; }
  K.userData.lid = [];
  if (H.band) { const b = dazu(new D.TorusGeometry(.0135, .0045, 8, 16), matt({ color: '#E4B009' })); b.position.add(H.band).add(V(0, .004, -.010)); b.rotation.x = .25; }
  for (const s of [1, -1]) {
    const c = V(S.auge.x * s, S.auge.y, S.auge.z); { const e = dazu(augapfel(S.R), new D.MeshStandardMaterial({ map: bild(F.auge), color: '#fff', roughness: .16, metalness: 0 })); e.position.add(c); e.rotation.y = s * .035; e.rotation.x = .02; }
    { const m = dazu(new D.SphereGeometry(S.R * 1.045, 20, 8, 0, Math.PI * 2, 0, 1.35), matt({ color: haut }, .85)); m.position.add(c); m.rotation.x = Math.PI / 2; m.visible = false; K.userData.lid.push(m); }
    const l = dazu(new D.SphereGeometry(.0011 * S.f, 8, 6), new D.MeshBasicMaterial({ color: '#fff' })); l.position.add(c).add(V(.0024 * S.f, .0030 * S.f, S.R * 1.0));
    const sp = l => l.map(p => V(p.x * s, p.y, p.z)); dazu(new D.TubeGeometry(new D.CatmullRomCurve3(sp(S.kante)), 16, .00095 * S.f, 5), matt({ color: '#17100C' }));
    dazu(S.brauen[s], matt({ color: F.braue, map: bild('braue'), transparent: true, depthWrite: false, side: D.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  }
  const m = dazu(new D.SphereGeometry(1, 14, 8), matt({ color: '#6E3630' })); m.scale.set(.026 * S.f, .0022 * S.f, .010 * S.f); m.position.add(V(0, S.my, S.mz - .0155 * S.f)); return K;
}
