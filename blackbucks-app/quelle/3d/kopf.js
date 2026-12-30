// Kopf: Haare aus einzelnen Strähnen, Augen mit Iris, Brauen, Wimpern und Lippen. Alles hängt fest am Kopf-Knochen.
import * as D from './drei.js';
const V = (...a) => new D.Vector3(...a), rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const FRISUR = {
  surfer: { basis: '#A67A36', toene: ['#E3BC66', '#D8AB55', '#EFD48C', '#CFA04E', '#E9CA7C'], braue: '#A77B3C', iris: '#4E8FB8' },
  kurz: { basis: '#1D1510', toene: ['#2B1E16', '#1C1410', '#3A291D'], braue: '#1D1510', iris: '#5A3A22' },
  zopf: { basis: '#4A2C1A', toene: ['#6B4226', '#56331D', '#83532F', '#4A2C1A'], braue: '#3A2316', iris: '#6B4A2B' },
};
const punkte = (g, teil, namen) => { const i = namen.indexOf(teil), { start, count } = g.groups[i], P = g.attributes.position, N = g.attributes.normal, s = new Set(); for (let j = start; j < start + count; j++) s.add(g.index.getX(j)); return [...s].map(k => ({ i: k, p: V(P.getX(k), P.getY(k), P.getZ(k)), n: V(N.getX(k), N.getY(k), N.getZ(k)).normalize() })); };
// Gleichmässig verteilte Punkte auf einem Teil
const streue = (g, teil, namen, n) => { const { start, count } = g.groups[namen.indexOf(teil)], P = g.attributes.position, N = g.attributes.normal, r = rng(3), T = []; let s = 0; const v = (A, k) => V(A.getX(k), A.getY(k), A.getZ(k)); for (let j = start; j < start + count; j += 3) { const I = [0, 1, 2].map(k => g.index.getX(j + k)), p = I.map(k => v(P, k)); s += p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).length(); T.push([s, I, p]); } return Array.from({ length: n }, () => { const z = r() * s; let a = 0, b = T.length - 1; while (a < b) { const m = a + b >> 1; if (T[m][0] < z) a = m + 1; else b = m; } let u = r(), w = r(); if (u + w > 1) { u = 1 - u; w = 1 - w; } const [, I, p] = T[a], q = I.map(k => v(N, k)); return { p: p[0].clone().multiplyScalar(1 - u - w).addScaledVector(p[1], u).addScaledVector(p[2], w), n: q[0].multiplyScalar(1 - u - w).addScaledVector(q[1], u).addScaledVector(q[2], w).normalize() }; }); };
// Eine Strähne: flaches Band mit rautenförmigem Querschnitt, das spitz ausläuft
function straehne(L, bahn, breit, dick, aus, f0, f1) {
  const n = bahn.length, b0 = L.p.length / 3; for (let i = 0; i < n; i++) {
    const u = i / (n - 1), t = bahn[Math.min(n - 1, i + 1)].clone().sub(bahn[Math.max(0, i - 1)]).normalize(), o = aus(bahn[i]).addScaledVector(t, 0); o.addScaledVector(t, -o.dot(t)).normalize(); const q = t.clone().cross(o), k = i === n - 1 ? .06 : Math.min(1, .72 + u * 1.2) * Math.min(1, ((1 - u) / .55) ** .75), c = f0.clone().lerp(f1, Math.min(1, u * 1.7));
    for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -.6]]) { const w = bahn[i].clone().addScaledVector(q, a * breit * k).addScaledVector(o, b * dick * k), m = q.clone().multiplyScalar(a * .75).addScaledVector(o, b + .45).normalize(); L.p.push(w.x, w.y, w.z); L.n.push(m.x, m.y, m.z); L.c.push(c.r, c.g, c.b); }
    if (i) for (let j = 0; j < 4; j++) { const x = b0 + (i - 1) * 4 + j, y = b0 + (i - 1) * 4 + (j + 1) % 4; L.i.push(x, x + 4, y, y, x + 4, y + 4); }
  }
}
function haare(art, haut, auge, wer) {
  const S = FRISUR[art], r = rng(art === 'surfer' ? 11 : 5), L = { p: [], n: [], c: [], i: [] }, ton = S.toene.map(f => new D.Color(f)), basis = new D.Color(S.basis), F = wer === 'frau' ? .955 : 1;
  const kappe = haut; const oben = Math.max(...kappe.map(q => q.p.y)), hinten = Math.min(...kappe.map(q => q.p.z)), breit = Math.max(...kappe.map(q => q.p.x));
  const M = V(0, oben - .083 * F, auge.z - .083 * F), R = V(breit + .001, .084 * F, Math.max(.1, M.z - hinten + .001)), aus = p => p.clone().sub(M).divide(R).divide(R).normalize(), hoehe = p => p.clone().sub(M).divide(R).length();
  const raus = (p, h) => { const k = hoehe(p); if (k < h) p.sub(M).multiplyScalar(h / k).add(M); return p; };
  const misch = kappe.map(q => [r(), q]).sort((a, b) => a[0] - b[0]).map(x => x[1]), wahl = []; const abstand = { surfer: .0088, kurz: .0070, zopf: .0100 }[art] * F; for (const q of misch) if (wahl.every(w => w.p.distanceTo(q.p) > abstand)) wahl.push(q);
  const band = art === 'zopf' ? V(0, oben - .040, hinten - .004) : null;
  for (const q of wahl) {
    const o = aus(q.p), u = (q.p.y - auge.y) / (oben - auge.y), vorne = (q.p.z - M.z) / R.z, seite = Math.sign(q.p.x + .012) || 1, f1 = ton[Math.floor(r() * ton.length)], f0 = basis.clone().lerp(f1, .35); let bahn = [], n = 6, d, lang, w = .0085, dick = .0042;
    if (art === 'surfer') { // Scheitel leicht links, oben lang und zerzaust, vorne zur Seite, hinten über den Nacken
      const deck = Math.max(0, Math.min(1, u * 1.15)); lang = (.037 + .031 * deck + .020 * r()) * (vorne > .5 ? .95 : 1) * (vorne < -.4 && u < .3 ? .72 : 1); n = 9;
      d = o.clone().multiplyScalar(.55 + .55 * deck).add(V(seite * (.55 + .5 * Math.max(0, vorne)), -.25, vorne > .1 ? .30 : -.55)).add(V(r() - .5, r() * .6, r() - .5).multiplyScalar(.85)).normalize(); const ph = r() * 6.28, st = .16 + .16 * r(); let p = q.p.clone().addScaledVector(o, -.004); bahn.push(p.clone()); const lift = 1.03 + .080 * deck + .05 * r(), tief = r();
      for (let i = 1; i < n; i++) { const oo = aus(p), quer = V().crossVectors(oo, d).normalize(); d.add(V(0, -.22, 0)).addScaledVector(oo, -.13).addScaledVector(quer, Math.sin(ph + i * 1.25) * st).normalize(); p = p.clone().addScaledVector(d, lang / (n - 1)); raus(p, i > 3 ? lift - .012 * (i - 3) : 1.03 + (lift - 1.03) * i / 3); if (p.z > M.z + .045 && p.y < auge.y + .030 + .016 * tief && i > 2) break; bahn.push(p.clone()); } w = .0066 + .003 * r(); dick = .0040;
    } else if (art === 'kurz') { lang = .012 + .010 * Math.max(0, u); n = 4; d = o.clone().add(V((r() - .5) * .9, -.35 + r() * .5, (r() - .5) * .9 - .2)).normalize(); let p = q.p.clone().addScaledVector(o, -.003); bahn.push(p.clone()); for (let i = 1; i < n; i++) { d.addScaledVector(aus(p), -.55).add(V((r() - .5) * .7, 0, (r() - .5) * .7)).normalize(); p = p.clone().addScaledVector(d, lang / 3); raus(p, 1.02); bahn.push(p.clone()); } w = .0062; dick = .0042; }
    else { n = 7; let p = q.p.clone().addScaledVector(o, -.003); const weit = p.distanceTo(band); if (weit < .02) continue; for (let i = 0; i < n; i++) { const z = q.p.clone().lerp(band, i / (n - 1) * Math.min(1, .055 / weit + .25)); raus(z, 1.015 + .03 * Math.sin(i / (n - 1) * Math.PI)); bahn.push(z); } w = .0085; dick = .0032; }
    straehne(L, bahn, w * F, dick * F, aus, f0, f1);
  }
  const ohne = L.i.length; if (band) for (let k = 0; k < 34; k++) { // Pferdeschwanz
    const a = r() * 6.28, z = Math.sqrt(r()), f1 = ton[Math.floor(r() * ton.length)], b = [], end = .8 + .25 * r(), q0 = [[0, .002, .010, .012], [0, .006, -.016, .012], [0, -.010, -.040, .020], [0, -.050, -.054, .023], [0, -.100, -.052, .018], [0, -.148, -.040, .007]]; q0.forEach(([, y, zz, rr], i) => b.push(band.clone().add(V(Math.cos(a) * z * rr, (y + Math.sin(a) * z * rr * .4) * (i > 2 ? end : 1), zz + Math.sin(a) * z * rr)))); straehne(L, b, .0085, .0045, p => V(p.x * 3, .2, p.z - band.z + .03).normalize().multiplyScalar(1), basis.clone().lerp(f1, .5), f1);
  }
  const g = new D.BufferGeometry(); g.setAttribute('position', new D.BufferAttribute(new Float32Array(L.p), 3)); g.setAttribute('normal', new D.BufferAttribute(new Float32Array(L.n), 3)); g.setAttribute('color', new D.BufferAttribute(new Float32Array(L.c), 3)); g.setIndex(L.i.slice(0, ohne)); let schwanz = null; if (band) { schwanz = new D.BufferGeometry(); for (const n in g.attributes) schwanz.setAttribute(n, g.attributes[n]); schwanz.setIndex(L.i.slice(ohne)); } return { g, band, schwanz };
}
const speicher = {};
// Vorbereiten: einmal pro Körper. g ist das Netz, namen die Namen der Teile
function vorbereiten(wer, g, namen) {
  if (speicher[wer]) return speicher[wer]; const A = punkte(g, 'auge', namen).filter(q => q.p.x > 0).map(q => q.p), mi = V(1, 1, 1).multiplyScalar(9), ma = mi.clone().negate(); A.forEach(p => { mi.min(p); ma.max(p); }); const auge = mi.clone().add(ma).multiplyScalar(.5), R = (ma.x - mi.x) / 2, K = punkte(g, 'kopf', namen), f = R / .0149, my = auge.y - (wer === 'frau' ? .0735 : .0775) * f;
  // Lippen und etwas Röte auf der Haut
  const c = new Float32Array(g.attributes.position.count * 3).fill(1); for (const { i, p } of K) { const l = Math.max(0, Math.min(1, 2.6 * (1 - Math.hypot(p.x / (.0265 * f), (p.y - my + .001) / ((p.y > my ? .0088 : .0105) * f))))) * (p.z > auge.z + .004 ? 1 : 0), w = .5 * Math.exp(-(((Math.abs(p.x) - .038 * f) / .016) ** 2 + ((p.y - auge.y + .042 * f) / .017) ** 2)) + .35 * Math.exp(-((p.x / .012) ** 2 + ((p.y - auge.y + .046 * f) / .012) ** 2)) + (Math.abs(p.x) > .073 * f ? .35 : 0); c[i * 3] = 1 - .10 * l; c[i * 3 + 1] = (1 - .20 * w) * (1 - .38 * l); c[i * 3 + 2] = (1 - .22 * w) * (1 - .36 * l); } g.setAttribute('color', new D.BufferAttribute(c, 3));
  const vorn = (x, y) => { let z = -9, b = null; const G = g.groups[namen.indexOf('kopf')], P = g.attributes.position, I = g.index; for (let j = G.start; j < G.start + G.count; j += 3) { const [a, q, w] = [0, 1, 2].map(k => { const n = I.getX(j + k); return [P.getX(n), P.getY(n), P.getZ(n)]; }); const e = (q[0] - a[0]) * (w[1] - a[1]) - (w[0] - a[0]) * (q[1] - a[1]); if (Math.abs(e) < 1e-12) continue; const u = ((x - a[0]) * (w[1] - a[1]) - (w[0] - a[0]) * (y - a[1])) / e, v = ((q[0] - a[0]) * (y - a[1]) - (x - a[0]) * (q[1] - a[1])) / e; if (u < -.001 || v < -.001 || u + v > 1.001) continue; z = Math.max(z, a[2] + u * (q[2] - a[2]) + v * (w[2] - a[2])); } return z; };
  // Lidkante: tiefster Punkt der Haut über dem Auge, je nach Seite
  const kante = []; for (let k = -4; k <= 4; k++) { const x = auge.x + k * .0026 * f; let y = auge.y + .0095 * f; for (let s = 0; s < 60; s++) { const yy = auge.y + .012 * f - s * .0003 * f, z = vorn(x, yy), kug = R * R - (x - auge.x) ** 2 - (yy - auge.y) ** 2; if (kug > 0 && z < auge.z + Math.sqrt(kug)) { y = yy; break; } } const kg = Math.max(0, R * R - (x - auge.x) ** 2 - (y - auge.y) ** 2); kante.push(V(x, y + .0003, auge.z + Math.sqrt(kg) + .0010 * f)); }
  const braue = [[-.0175, .0170], [-.006, .0205], [.006, .0225], [.015, .0205], [.0225, .0160]].map(([x, y]) => { const X = auge.x + x * f, Y = auge.y + y * f; return V(X, Y, vorn(X, Y) + .0006); });
  return speicher[wer] = { auge, R, f, my, mz: vorn(.004, my + .004 * f), haut: streue(g, 'haar', namen, 5000), kante, braue, haar: {} };
}
const matt = (o, r = .8) => new D.MeshStandardMaterial({ roughness: r, metalness: 0, ...o });
export function kopfteile(wer, g, namen, art, J, haut) {
  const S = vorbereiten(wer, g, namen), F = FRISUR[art], K = new D.Group(), dazu = (geo, m, schatten = false) => { const x = new D.Mesh(geo, m); x.castShadow = schatten; x.receiveShadow = schatten; x.position.set(-J[0], -J[1], -J[2]); K.add(x); return x; };
  const H = S.haar[art] ||= haare(art, S.haut, S.auge, wer); dazu(H.g, matt({ vertexColors: true, side: D.DoubleSide }, .62), true);
  if (H.band) { const a = new D.Group(), s = new D.Mesh(H.schwanz, matt({ vertexColors: true, side: D.DoubleSide }, .62)); s.castShadow = true; a.position.copy(H.band).sub(V(...J)); s.position.copy(H.band).negate(); a.add(s); K.add(a); K.userData.schwanz = a; }
  K.userData.lid = [];
  if (H.band) { const b = dazu(new D.TorusGeometry(.0135, .0045, 8, 16), matt({ color: '#E4B009' })); b.position.add(H.band).add(V(0, .004, -.010)); b.rotation.x = .25; }
  for (const s of [1, -1]) {
    const c = V(S.auge.x * s, S.auge.y, S.auge.z), kap = (w, k, farbe, r) => { const m = dazu(new D.SphereGeometry(S.R * k, 24, 8, 0, Math.PI * 2, 0, w), matt({ color: farbe }, r)); m.position.add(c); m.rotation.x = Math.PI / 2 - .03; m.rotation.z = s * .05; }; kap(Math.PI / 2, 1, '#F4EFE8', .45); kap(.44, 1.008, '#1B2A33', .4); kap(.39, 1.013, F.iris, .35); kap(.20, 1.018, '#0C0A09', .25);
    { const m = dazu(new D.SphereGeometry(S.R * 1.045, 20, 8, 0, Math.PI * 2, 0, 1.35), matt({ color: haut }, .85)); m.position.add(c); m.rotation.x = Math.PI / 2; m.visible = false; K.userData.lid.push(m); }
    const l = dazu(new D.SphereGeometry(.0011 * S.f, 8, 6), new D.MeshBasicMaterial({ color: '#fff' })); l.position.add(c).add(V(.0024 * S.f, .0030 * S.f, S.R * 1.0));
    const sp = l => l.map(p => V(p.x * s, p.y, p.z)); dazu(new D.TubeGeometry(new D.CatmullRomCurve3(sp(S.kante)), 16, .00095 * S.f, 5), matt({ color: '#17100C' }));
    const L = { p: [], n: [], c: [], i: [] }, f = new D.Color(F.braue); straehne(L, new D.CatmullRomCurve3(sp(S.braue)).getPoints(9), (wer === 'frau' ? .0021 : .0031) * S.f, .0014 * S.f, () => V(0, 0, 1), f, f); const bg = new D.BufferGeometry(); bg.setAttribute('position', new D.BufferAttribute(new Float32Array(L.p), 3)); bg.setAttribute('normal', new D.BufferAttribute(new Float32Array(L.n), 3)); bg.setIndex(L.i); dazu(bg, matt({ color: F.braue, side: D.DoubleSide }));
  }
  const m = dazu(new D.SphereGeometry(1, 14, 8), matt({ color: '#6E3630' })); m.scale.set(.026 * S.f, .0022 * S.f, .010 * S.f); m.position.add(V(0, S.my, S.mz - .0155 * S.f)); return K;
}
