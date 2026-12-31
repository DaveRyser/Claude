// Was im Gym hilft: welcher Muskel arbeitet, wohin die Bewegung geht und in welchem Tempo
import * as D from './drei.js'; import { koerper, plan } from './mensch.js'; import { LEHRE, MUSKELN } from './lehredaten.js'; export { LEHRE, MUSKELN };
const V = (...a) => new D.Vector3(...a);
const st = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, in_ = (a, b, x, w = .03) => st(a - w, a + w, x) * (1 - st(b - w, b + w, x)), speicher = {};
// Für jeden Punkt am Körper: wie stark gehört er zu diesen Muskeln?
export function muskeln(wer, M) {
  const k = wer + M.join(); if (speicher[k]) return speicher[k]; const g = koerper[wer], J = Object.fromEntries(Object.entries(plan[wer].gelenke).map(([n, a]) => [n, V(...a)])), P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight, n = P.count, aus = new Float32Array(n), na = plan.namen, arm = na.map(x => /^(oberarm|unterarm|ellbogen|hand)/.test(x)), bein = na.map(x => /^(schenkel|wade|knie|fuss|leiste)/.test(x)), kopf = na.map(x => /^kopf/.test(x)), sy = J['oberarm.L'].y, hy = J['schenkel.L'].y, f = wer === 'frau' ? .92 : 1;
  const p = V(), m = V(); for (let i = 0; i < n; i++) {
    let a = 0, b = 0, h = 0; for (let j = 0; j < 4; j++) { const w = W.getComponent(i, j), q = I.getComponent(i, j); if (arm[q]) a += w; if (bein[q]) b += w; if (kopf[q]) h += w; } if (h > .5) continue; p.fromBufferAttribute(P, i); m.fromBufferAttribute(N, i).normalize(); const x = Math.abs(p.x), s = p.x < 0 ? 'R' : 'L', y = (p.y - sy) / f, u = (p.y - hy) / f, rumpf = (1 - a) * (1 - st(.6, .95, b)), vorn = st(.0, .45, m.z), hint = st(.0, .45, -m.z);
    const laengs = (o, z) => { const d = J[z + '.' + s].clone().sub(J[o + '.' + s]), l = d.length(); d.divideScalar(l); const q = p.clone().sub(J[o + '.' + s]), t = q.dot(d); return [t / l, q.addScaledVector(d, -t).normalize()]; }, [ta, ra] = laengs('oberarm', 'unterarm'), [tb, rb] = laengs('schenkel', 'wade'), [tw, rw] = laengs('wade', 'fuss'), rv = st(-.05, .45, ra.z), rh = st(-.05, .45, -ra.z), sch = Math.max(a * (1 - st(.32, .46, ta)), rumpf * st(.135, .165, x / f) * in_(-.05, .09, y));
    const R = { brust: () => rumpf * vorn * in_(-.155, .0, y) * (1 - st(.15, .185, x)), obrust: () => rumpf * vorn * in_(-.075, .03, y) * (1 - st(.15, .185, x)), ubrust: () => rumpf * vorn * in_(-.18, -.07, y) * (1 - st(.15, .185, x)), lat: () => rumpf * hint * in_(-.27, -.06, y) * st(.02, .06, x), oruecken: () => rumpf * hint * in_(-.15, .06, y), uruecken: () => rumpf * hint * in_(.05, .27, u) * (1 - st(.06, .10, x)), bauch: () => rumpf * vorn * in_(.02, .30, u) * (1 - st(.08, .12, x)), seite: () => rumpf * st(.35, .75, Math.abs(m.x)) * in_(.05, .28, u),
      schulter: () => sch, vschulter: () => sch * st(-.1, .35, m.z), hschulter: () => sch * st(-.1, .35, -m.z), bizeps: () => a * in_(.36, .88, ta, .07) * rv, trizeps: () => a * in_(.26, .88, ta, .07) * rh, po: () => Math.max(rumpf, b) * hint * in_(-.10, .10, u), quad: () => b * in_(.14, .88, tb, .06) * st(-.05, .4, rb.z), hams: () => b * in_(.2, .9, tb, .06) * st(-.05, .4, -rb.z), add: () => b * in_(.05, .62, tb, .06) * st(.1, .6, -rb.x * Math.sign(p.x)), wade: () => (tw > 0 ? 1 : 0) * b * in_(.08, .56, tw, .06) * st(-.05, .4, -rw.z) };
    M.forEach((q, j) => { aus[i] = Math.max(aus[i], R[q]() * (j ? .62 : 1)); });
  } return speicher[k] = aus;
}
export function faerbe(m, w) {
  const a = m.geometry, g = new D.BufferGeometry(); for (const n in a.attributes) g.setAttribute(n, a.attributes[n]); g.setIndex(a.index); a.groups.forEach(q => g.addGroup(q.start, q.count, q.materialIndex)); g.setAttribute('musk', new D.BufferAttribute(w, 1)); m.geometry = g;
  for (const n of ['arme', 'beine', 'eng', 'hose']) { const t = m.teil(n), k = t.customProgramCacheKey(); t.defines = { ...t.defines, MUSK: '' }; t.customProgramCacheKey = () => k + 'musk'; t.needsUpdate = true; }
}
const PUNKTE = ['stab.L', 'stab.R', 'becken', 'kopf', 'wade.L', 'wade.R', 'fuss.L', 'fuss.R'];
// Der Zeitpunkt, an dem die Bewegung umkehrt: am weitesten weg vom Anfang
export function umkehr(s, bei) { const l = s.L[0].l, a = bei(l, 0), T = s.c.T; let b = 0, bt = T / 2; for (let i = 1; i < 60; i++) { const h = bei(l, T * i / 60), d = PUNKTE.reduce((x, n) => x + h.ort[n].distanceTo(a.ort[n]), 0); if (d > b * 1.004) { b = d; bt = T * i / 60; } }
  s.tR = T; for (let i = Math.ceil(bt / T * 60) + 1; i < 60; i++) { const h = bei(l, T * i / 60); if (PUNKTE.reduce((x, n) => x + h.ort[n].distanceTo(a.ort[n]), 0) < b * .03) { s.tR = T * i / 60; break; } } return bt; }
// Der goldene Weg mit Pfeil, einmal hin und einmal zurück
export function spur(s, bei) {
  const l = s.L[0].l, n = 26, H = Array.from({ length: n }, (_, i) => bei(l, s.tE * i / (n - 1))), G = new D.Group(), hin = new D.Group(), her = new D.Group(); G.add(hin, her); let P = s.lehre.spur ? [s.lehre.spur] : ['stab.L', 'stab.R']; const weit = k => Math.max(...H.map(h => h.ort[k].distanceTo(H[0].ort[k]))); if (!s.lehre.spur && Math.max(...P.map(weit)) < .12) P = ['fuss.L', 'fuss.R', 'becken'].sort((a, b) => weit(b) - weit(a)).slice(0, 1); P = P.filter(k => weit(k) > .06);
  const m = new D.MeshBasicMaterial({ color: '#E4B009', depthTest: false, transparent: true }), r = new D.MeshBasicMaterial({ color: '#1A1400', depthTest: false, transparent: true });
  for (const k of P) { const w = []; for (const h of H) { const q = h.ort[k].clone(); if (k === 'kopf') q.y += .1; if (!w.length || w.at(-1).distanceTo(q) > .018) w.push(q); } if (w.length < 3) continue;
    for (const [g, b] of [[hin, w], [her, [...w].reverse()]]) { const c = new D.CatmullRomCurve3(b), L = c.getLength(), sp = Math.min(.075, L * .4), u = 1 - sp / L, kurz = new D.CatmullRomCurve3(Array.from({ length: 20 }, (_, i) => c.getPointAt(u * i / 19))), a = c.getPointAt(u), z = c.getPointAt(1);
      for (const [d, mat, o] of [[.0045, r, 20], [0, m, 21]]) { const t = new D.Mesh(new D.TubeGeometry(kurz, 24, .0085 + d, 8), mat); t.renderOrder = o; const y = new D.Mesh(new D.ConeGeometry(.026 + d * 1.6, sp + d * 3, 14), mat); y.position.copy(a).lerp(z, .5); y.quaternion.setFromUnitVectors(V(0, 1, 0), z.clone().sub(a).normalize()); y.renderOrder = o; g.add(t, y); } } }
  G.userData.zeig = zu => { hin.visible = !!zu; her.visible = !zu; }; return G;
}
