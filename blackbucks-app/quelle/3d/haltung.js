// Haltungen: Aus wenigen Angaben (Hüfte, Oberkörper, Füsse, Hände) werden alle Gelenke gerechnet.
// Die Figur schaut nach +z, links von ihr ist +x, oben ist +y. Masse in Metern, Winkel in Grad.
import { Quaternion as Q, Vector3 as V, Matrix4 as M } from './drei.js'; import { handmass } from './finger.js'; import { GRIFF } from './griffdaten.js';
import { armFrei, beineTief } from './koll.js'; import { weich as nachschwingen } from './leben.js';
export const HAUPT = ['becken', 'bauch', 'brust1', 'brust', 'hals', 'kopf', 'schluessel.L', 'oberarm.L', 'unterarm.L', 'hand.L', 'schluessel.R', 'oberarm.R', 'unterarm.R', 'hand.R', 'schenkel.L', 'wade.L', 'fuss.L', 'zehen.L', 'schenkel.R', 'wade.R', 'fuss.R', 'zehen.R'];
export const VATER = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
const g = Math.PI / 180, v = (x, y, z) => new V(x, y, z), X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1);
// Drehung aus Winkeln: yaw nach links, pitch nach vorne, roll nach links, tw um die eigene Längsachse
export const dreh = (yaw = 0, pitch = 0, roll = 0, tw = 0) => { const q = new Q().setFromAxisAngle(Y, yaw * g).multiply(new Q().setFromAxisAngle(X, pitch * g)).multiply(new Q().setFromAxisAngle(Z, -roll * g)); return tw ? q.multiply(new Q().setFromAxisAngle(Y, tw * g)) : q; };
// Drehung, die das Paar (a, b) auf (A, B) bringt
const rahmen = (a, b) => { const x = a.clone().normalize(), z = x.clone().cross(b).normalize(), y = z.clone().cross(x); return new Q().setFromRotationMatrix(new M().makeBasis(x, y, z)); };
const paar = (a, b, A, B) => rahmen(A, B).multiply(rahmen(a, b).invert());
const KNIE = .052; // so hoch liegt die Mitte vom Knie, wenn es am Boden ist
const wer = {}, HOEHE = .9432; export const masse = wer;
// Masse der beiden Körper aus gelenke.json übernehmen
export function bereit(w, form) {
  const J = Object.fromEntries(Object.entries(form.gelenke).map(([k, a]) => [k, v(...a)])), r = { J };
  r.hueftMitte = J['schenkel.L'].clone().add(J['schenkel.R']).multiplyScalar(.5); r.hoehe = r.hueftMitte.y;
  for (const s of ['L', 'R']) {
    const vz = s === 'L' ? 1 : -1, a = r['arm' + s] = {}; a.u = J['unterarm.' + s].clone().sub(J['oberarm.' + s]); a.f = J['hand.' + s].clone().sub(J['unterarm.' + s]); a.lu = a.u.length(); a.lf = a.f.length(); a.h = a.u.clone().cross(a.f).normalize();
    a.hand = handmass(form, s); a.d = a.hand.d; a.n = a.hand.n; a.t = a.hand.t;
    a.hl = J['f31.' + s].distanceTo(J['hand.' + s]);
    const b = r['bein' + s] = {}; b.o = J['wade.' + s].clone().sub(J['schenkel.' + s]); b.w = J['fuss.' + s].clone().sub(J['wade.' + s]); b.lo = b.o.length(); b.lw = b.w.length(); const D = J['fuss.' + s].clone().sub(J['schenkel.' + s]); b.h = Z.clone().cross(D).normalize();
    b.ballen = J['zehen.' + s].clone(); b.ballen.y = 0; b.knoechel = J['fuss.' + s].clone().sub(b.ballen); b.ferse = v(b.knoechel.x, 0, b.knoechel.z - .055); b.gerade = Math.atan2(J['zehen.' + s].x - J['fuss.' + s].x, J['zehen.' + s].z - J['fuss.' + s].z);
  }
  r.f = r.hoehe / HOEHE; wer[w] = r;
}
// ---- Griffe: eine Zahl (0 flach, .3 locker, .5 wie beim Laufen, 1 Faust), ein Name aus griffe.mjs oder eine Mischung [a, b, u]
const STUFEN = [[0, 'flach'], [.3, 'offen'], [.55, 'lauf'], [.9, 'faust']];
export function griffZahlen(k, w) {
  if (k == null) k = .3; const G = GRIFF[w]; if (typeof k === 'string') return (G[k] || G.offen).z; if (Array.isArray(k)) { if (k[2] <= 0) return griffZahlen(k[0], w); if (k[2] >= 1) return griffZahlen(k[1], w); const a = griffZahlen(k[0], w), b = griffZahlen(k[1], w); return a.map((x, i) => x + (b[i] - x) * k[2]); }
  let i = 0; while (i < STUFEN.length - 2 && STUFEN[i + 1][0] <= k) i++; const a = G[STUFEN[i][1]].z, b = G[STUFEN[i + 1][1]].z, u = Math.max(0, Math.min(1, (k - STUFEN[i][0]) / (STUFEN[i + 1][0] - STUFEN[i][0]))); return a.map((x, j) => x + (b[j] - x) * u);
}
// Wo der Gegenstand in der Hand liegt: { c: Mitte, a: Richtung } in den Richtungen der Hand, oder null
export function griffDing(k, w, art = 'ball') {
  if (typeof k === 'string') { const g = GRIFF[w][k]; return g?.art === art ? g : null; } if (!Array.isArray(k)) return null; const a = griffDing(k[0], w, art), b = griffDing(k[1], w, art); if (!a || !b || a === b) return a || b; const u = k[2], m = (x, y) => x.map((q, i) => q + (y[i] - q) * u); return { art, c: m(a.c, b.c), a: m(a.a, b.a), l: a.l && b.l ? m(a.l, b.l) : a.l || b.l };
}
const mitAnderer = a => !!a && (!!a.mit || !!a.mix && (mitAnderer(a.mix[0]) || mitAnderer(a.mix[1])));
const inHand = (A, a) => new V().addScaledVector(A.d, a[0]).addScaledVector(A.n, a[1]).addScaledVector(A.t, a[2]);
// Ball in der Welt, so wie ihn diese Hand hält
export function ballAnHand(erg, s, w, g) { const A = wer[w]['arm' + s], q = erg.welt['hand.' + s]; return { p: erg.ort['hand.' + s].clone().add(inHand(A, g.c).applyQuaternion(q)), a: inHand(A, g.a).applyQuaternion(q).normalize(), l: inHand(A, g.l || [.6, -.8, 0]).applyQuaternion(q) }; }
const zweiKnochen = (von, nach, l1, l2, pol, warn) => { // Gelenk in der Mitte, wenn Anfang und Ende feststehen
  const D = nach.clone().sub(von); let d = D.length(); const max = (l1 + l2) * .9995; if (d > max) { warn?.(d - max); D.multiplyScalar(max / d); d = max; } const min = Math.abs(l1 - l2) * 1.02; if (d < min) { D.setLength(min); d = min; }
  const e = D.clone().normalize(), p = pol.clone().sub(e.clone().multiplyScalar(pol.dot(e))); if (p.lengthSq() < 1e-8) p.set(0, 0, 1).sub(e.clone().multiplyScalar(e.z)); p.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), mitte = von.clone().add(e.clone().multiplyScalar(a)).add(p.clone().multiplyScalar(h)); return { mitte, ende: von.clone().add(D), achse: p.clone().cross(e).normalize() };
};
// Eine Haltung k mit allen Angaben -> Drehung jedes Hauptgelenks in der Welt und Ort vom Becken
// k: { x, z, y Höhe der Hüftmitte, dreh Blickrichtung, b [yaw, pitch, roll] Becken, o Oberkörper, k Kopf, fl/fr Füsse [x, z, auswärts, Ferse hoch, Höhe], kl/kr Knie nach aussen, al/ar Arm als Winkel oder { ... } als Ziel }
export function loese(k, w = 'mann', warnen) {
  const r = wer[w], f = r.f, G0 = dreh(k.dreh || 0), ur = v((k.x || 0) * f, 0, (k.z || 0) * f), welt = {}, J = r.J, ort = {};
  const W = p => p.clone().applyQuaternion(G0).add(ur), R = q => G0.clone().multiply(q), DQ = a => R(dreh(a[0], a[1], a[2], a[3]));
  const qb = welt.becken = DQ(k.b), qo = welt.brust = DQ(k.o), qk = welt.kopf = DQ(k.k); welt.bauch = qb.clone().slerp(qo, .35); welt.brust1 = qb.clone().slerp(qo, .72); welt.hals = qo.clone().slerp(qk, .45);
  const mitte = W(v((k.hx || 0) * f, k.y * f, (k.hz || 0) * f)); ort.becken = mitte.clone().sub(r.hueftMitte.clone().sub(J.becken).applyQuaternion(qb));
  const kette = (n, e) => { ort[n] = ort[e].clone().add(J[n].clone().sub(J[e]).applyQuaternion(welt[e])); };
  kette('bauch', 'becken'); kette('brust1', 'bauch'); kette('brust', 'brust1'); kette('hals', 'brust'); kette('kopf', 'hals');
  const folge = mitAnderer(k.al) ? ['R', 'L'] : ['L', 'R']; // wer sich nach der anderen Hand richtet, kommt zuletzt
  // Berühren sich die Beine, geht das Knie etwas nach aussen, und ein Fuss in der Luft weicht zur Seite aus
  const aus_ = { L: 0, R: 0 }, seit = { L: 0, R: 0 }, runden = ['L', 'R', 'pruefen', 'L', 'R', 'pruefen', 'L', 'R', 'pruefen', 'L', 'R'];
  let fertig = false; for (const [teil, s] of [...runden.map(s => ['bein', s]), ...folge.map(s => ['arm', s])]) {
    if (teil === 'bein') { if (fertig) continue; if (s === 'pruefen') { const d = k.roh ? 0 : beineTief({ ort }, w)[0] - .004; if (d <= 0) { fertig = true; continue; } const h = q => Math.min(1, Math.max(0, (q[4] || 0) + Math.max(0, q[3] || 0) * .0012 - .02) / .06), hl = h(k.fl), hr = h(k.fr); aus_.L += d * 95; aus_.R += d * 95; seit.L = Math.min(.09, seit.L + d * .6 * hl); seit.R = Math.min(.09, seit.R + d * .6 * hr); continue; } }
    const vz = s === 'L' ? 1 : -1, B = r['bein' + s], fu = s === 'L' ? k.fl : k.fr, huefte = 'schenkel.' + s; if (teil === 'bein') { kette(huefte, 'becken');
    const [fx, fz, aus = 8, ferse = 0, hoch = 0, kipp = 0] = fu, yaw = aus * vz, Fq = R(dreh(yaw, ferse, kipp * vz)), flach = R(dreh(yaw)), B0 = W(v(fx * f, hoch * f, fz * f)).add(v(seit[s] * vz, 0, 0).applyQuaternion(qb).setY(0));
    // Ballen am Boden und Ferse hoch, oder Ferse am Boden und Zehen hoch
    const kn = B.knoechel.clone().applyAxisAngle(Y, -B.gerade), fe = B.ferse.clone().applyAxisAngle(Y, -B.gerade); let knoe;
    if (ferse >= 0) knoe = B0.clone().add(kn.clone().applyQuaternion(Fq)); else { const F0 = B0.clone().add(fe.clone().applyQuaternion(flach)); knoe = F0.add(kn.clone().sub(fe).applyQuaternion(Fq)); }
    const knieAus = ((s === 'L' ? k.kl : k.kr) || 0) + aus_[s], pol = v(0, 0, 1).applyAxisAngle(X, -(k.kh?.[s === 'L' ? 0 : 1] || 0) * g).applyAxisAngle(Y, (Math.max(-40, Math.min(80, aus)) * .7 + knieAus) * vz * g).applyQuaternion(G0);
    let l = zweiKnochen(ort[huefte], knoe, B.lo, B.lw, pol, d => warnen?.(`Bein ${s} um ${(d * 100).toFixed(1)} cm zu kurz`)); if (l.mitte.y < KNIE && ort[huefte].y > .02) { let a = 0, b = 4; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (zweiKnochen(ort[huefte], knoe, B.lo, B.lw, pol.clone().addScaledVector(Y, m)).mitte.y < KNIE) a = m; else b = m; } l = zweiKnochen(ort[huefte], knoe, B.lo, B.lw, pol.clone().addScaledVector(Y, b)); } const o = l.mitte.clone().sub(ort[huefte]).normalize(), u = l.ende.clone().sub(l.mitte).normalize();
    welt[huefte] = paar(B.o, B.h, o, l.achse); welt['wade.' + s] = paar(B.w, B.h, u, l.achse); ort['wade.' + s] = l.mitte; ort['fuss.' + s] = l.ende;
    const gera = new Q().setFromAxisAngle(Y, -B.gerade); welt['fuss.' + s] = Fq.clone().multiply(gera); welt['zehen.' + s] = (ferse > 0 && !(fu[6] > 0) ? R(dreh(yaw, Math.min(ferse, Math.max(0, ferse - 62)) , 0)) : Fq.clone()).multiply(gera.clone());
    ort['zehen.' + s] = ort['fuss.' + s].clone().add(J['zehen.' + s].clone().sub(J['fuss.' + s]).applyQuaternion(welt['fuss.' + s])); continue; }
    // Schlüsselbein: geht mit, wenn der Arm hoch oder nach vorne geht
    const a = s === 'L' ? k.al : k.ar, A = r['arm' + s], sch = 'schluessel.' + s; kette(sch, 'brust'); ort['oberarm.' + s] = ort[sch].clone().add(J['oberarm.' + s].clone().sub(J[sch]).applyQuaternion(qo));
    const arm = a => {
      let t; const lok0 = p => p; if (Array.isArray(a)) { // [nach vorne hoch, seitlich weg, Ellbogen gebeugt, Unterarm nach innen, Handfläche nach unten, Handgelenk]
        const [sw, ab, be, inn = 0, pro = 0, hg = 0] = a, up = v(0, -1, 0).applyAxisAngle(Z, ab * vz * g).applyAxisAngle(X, -sw * g), h = v(-1, 0, 0).applyAxisAngle(Z, ab * vz * g).applyAxisAngle(X, -sw * g); h.applyAxisAngle(up, inn * vz * g); const uo = up.clone().applyQuaternion(qo), H = h.applyQuaternion(qo).normalize(); t = { u: uo, f: uo.clone().applyAxisAngle(H, be * g), H, pro, hg };
      } else if (a.el) { // [Oberarm: 0 unten, 90 waagrecht, 180 oben; 0 zur Seite, 90 nach vorne; Ellbogen gebeugt; Unterarm: 0 nach oben, 90 nach vorne, -60 zurückgelegt; Handfläche; Handgelenk]
        const [el, az, be, ro, pro = 0, hg = 0] = a.el, U = v(vz * Math.sin(el * g) * Math.cos(az * g), -Math.cos(el * g), Math.sin(el * g) * Math.sin(az * g)), O = Y.clone().addScaledVector(U, -U.y).normalize(), N = U.clone().cross(O).multiplyScalar(vz), Fp = O.multiplyScalar(Math.cos(ro * g)).addScaledVector(N, Math.sin(ro * g)), F = U.clone().multiplyScalar(Math.cos(be * g)).addScaledVector(Fp, Math.sin(be * g)), H = U.clone().cross(Fp).normalize(); t = { u: U.applyQuaternion(qo), f: F.applyQuaternion(qo), H: H.applyQuaternion(qo), pro, hg };
      } else if (a.kugel || a.mit) { // Hand am Ball: der Ball gibt vor, wo die Hand ist
        const G_ = GRIFF[w][a.griff], rq = a.an === 'o' ? qo : a.an === 'b' ? qb : G0; let P0, ax; if (a.mit) { const an = a.mit, gr = griffDing(an === 'L' ? k.gl : k.gr, w); if (gr) { const b = ballAnHand({ ort, welt }, an, w, gr); P0 = b.p; ax = b.a; } } if (!P0) { const p = v(...(a.kugel || [0, 1.2, .3])).multiplyScalar(f); P0 = a.an === 'o' ? p.applyQuaternion(qo).add(ort.brust) : a.an === 'b' ? p.applyQuaternion(qb).add(ort.becken) : W(p); ax = v(...(a.ax || [0, 0, 1])).applyQuaternion(rq).normalize(); }
        const hq = paar(inHand(A, G_.a), A.n, ax, v(...a.n).normalize().applyQuaternion(a.mit && !a.an ? qo : rq)), P = P0.clone().sub(inHand(A, G_.c).applyQuaternion(hq)), e = a.e ?? 30, pol = a.pol ? v(...a.pol).applyQuaternion(G0) : v(vz * Math.sin(e * g), -Math.cos(e * g), -.35).applyQuaternion(a.ew ? G0 : qo); t = { P, pol, pro: 0, hg: 0, hq };
      } else {
        const p = v(...a.p).multiplyScalar(f), fr = a.an || 'w', P = fr === 'w' ? W(p) : p.applyQuaternion(fr === 'k' ? qk : fr === 'b' ? qb : qo).add(ort[fr === 'k' ? 'kopf' : fr === 'b' ? 'becken' : 'brust']), rq = a.qan === 'o' ? qo : a.qan === 'b' ? qb : a.qan === 'k' ? qk : G0;
        const hq = a.q ? handQ(A, vz, v(a.q[0], a.q[1], a.q[2]).normalize().applyQuaternion(rq), v(a.q[3], a.q[4], a.q[5]).normalize().applyQuaternion(rq)) : null; if (a.m && hq) P.sub(A.d.clone().multiplyScalar(A.hl * .85).add(A.n.clone().multiplyScalar(.028)).applyQuaternion(hq)); // m: Ziel ist die Mitte der Handfläche statt das Handgelenk
        const e = a.e ?? 20, pol = a.pol ? v(...a.pol).applyQuaternion(G0) : v(vz * Math.sin(e * g), -Math.cos(e * g), -.35).applyQuaternion(a.ew ? G0 : qo); t = { P, pol, pro: a.pro || 0, hg: a.hg || 0, hq };
      }
      const richt = t.u ? t.u.clone() : t.P.clone().sub(ort['oberarm.' + s]).normalize(), lok = richt.applyQuaternion(qo.clone().invert());
      // Das Schulterblatt geht mit, wenn der Arm hoch oder nach vorne geht
      const heb = Math.asin(Math.max(-1, Math.min(1, lok.y))) / g + 90, vorn = Math.atan2(lok.z, Math.max(.15, lok.x * vz)) / g, hh = Math.max(-4, Math.min(34, (heb - 40) * .3)) + (k.schulter || 0), pr = Math.max(-18, Math.min(24, (vorn - 20) * .28 * Math.min(1, heb / 60)));
      const qs = qo.clone().multiply(new Q().setFromAxisAngle(Z, hh * vz * g)).multiply(new Q().setFromAxisAngle(Y, -pr * vz * g)), so = ort[sch].clone().add(J['oberarm.' + s].clone().sub(J[sch]).applyQuaternion(qs));
      if (!t.u) { const l2 = zweiKnochen(so, t.P, A.lu, A.lf, t.pol, d => warnen?.(`Arm ${s} um ${(d * 100).toFixed(1)} cm zu kurz`)); t = { ...t, u: l2.mitte.clone().sub(so).normalize(), f: l2.ende.clone().sub(l2.mitte).normalize(), H: l2.achse }; }
      let hq = t.hq; if (!hq) { const n = t.H.clone().multiplyScalar(vz).applyAxisAngle(t.f, t.pro * vz * g), d = t.f.clone(), q = d.clone().cross(n).normalize(); d.applyAxisAngle(q, t.hg * g); n.applyAxisAngle(q, t.hg * g); hq = handQ(A, vz, d, n); }
      return [qs, paar(A.u, A.h, t.u, t.H), paar(A.f, A.h, t.f, t.H), hq];
    };
    const loes = a => { if (!a?.mix) return arm(a); const l = loes(a.mix[0]), m = loes(a.mix[1]); return l.map((q, i) => q.slerp(m[i], a.mix[2])); }, q4 = loes(a); welt[sch] = q4[0]; welt['oberarm.' + s] = q4[1]; welt['unterarm.' + s] = q4[2]; welt['hand.' + s] = q4[3];
    ort['oberarm.' + s] = ort[sch].clone().add(J['oberarm.' + s].clone().sub(J[sch]).applyQuaternion(q4[0])); ort['unterarm.' + s] = ort['oberarm.' + s].clone().add(A.u.clone().applyQuaternion(q4[1])); ort['hand.' + s] = ort['unterarm.' + s].clone().add(A.f.clone().applyQuaternion(q4[2]));
    // Steckt der Arm im Körper, weicht er aus
    if (!k.roh) { const So = ort['oberarm.' + s], K0 = ort['hand.' + s].clone().add(A.d.clone().multiplyScalar(A.hl * .85).applyQuaternion(q4[3])), n = armFrei({ welt, ort }, s, w, J, So, ort['unterarm.' + s], ort['hand.' + s], K0, A.lu, A.lf, freiheit(a), (P, pol) => zweiKnochen(So, P, A.lu, A.lf, pol));
      if (n) { const u = n.mitte.clone().sub(So).normalize(), f = n.ende.clone().sub(n.mitte).normalize(), alt = welt['unterarm.' + s]; welt['oberarm.' + s] = paar(A.u, A.h, u, n.achse); welt['unterarm.' + s] = paar(A.f, A.h, f, n.achse); ort['unterarm.' + s] = n.mitte; const verschoben = n.ende.distanceTo(ort['hand.' + s]); ort['hand.' + s] = n.ende; if (verschoben > 1e-5 || freiheit(a) > .5) welt['hand.' + s] = welt['unterarm.' + s].clone().multiply(alt.clone().invert()).multiply(q4[3]).slerp(q4[3], 1 - freiheit(a)); } }
handOrte(welt, ort, s, w);
  }
  return { welt, ort };
}
function handOrte(welt, ort, s, w) { const A = wer[w]['arm' + s]; ort['stab.' + s] = ort['hand.' + s].clone().add(inHand(A, GRIFF[w].stange.c).applyQuaternion(welt['hand.' + s])); ort['f31.' + s] = ort['hand.' + s].clone().add(A.d.clone().multiplyScalar(A.hl).applyQuaternion(welt['hand.' + s])); ort['griff.' + s] = ort['hand.' + s].clone().add(A.d.clone().multiplyScalar(A.hl * .85).add(A.n.clone().multiplyScalar(.028)).applyQuaternion(welt['hand.' + s])); }
// Arme weich machen: Mittel aus den Haltungen kurz davor und danach (nah: [[Gewicht, Haltung], …]), k: wie stark. So trägt der Arm sein Gewicht und springt nicht.
export function armWeich(h, nah, s, k, w) {
  const { welt, ort } = h, J = wer[w].J, A = wer[w]['arm' + s], B = welt.brust, N = ['schluessel.', 'oberarm.', 'unterarm.', 'hand.'].map(n => n + s);
  for (const n of N) { const q0 = B.clone().invert().multiply(welt[n]), m = [0, 0, 0, 0]; for (const [g, o] of nah) { const q = o.welt.brust.clone().invert().multiply(o.welt[n]), v = q.dot(q0) < 0 ? -g : g; m[0] += q.x * v; m[1] += q.y * v; m[2] += q.z * v; m[3] += q.w * v; } welt[n] = B.clone().multiply(q0.slerp(new Q(...m).normalize(), k)); }
  const [sc, ob, un, ha] = N; ort[ob] = ort[sc].clone().add(J[ob].clone().sub(J[sc]).applyQuaternion(welt[sc])); ort[un] = ort[ob].clone().add(A.u.clone().applyQuaternion(welt[ob])); ort[ha] = ort[un].clone().add(A.f.clone().applyQuaternion(welt[un])); handOrte(welt, ort, s, w);
}
// Das Knie weich führen: Mittel aus der Richtung, in die es kurz davor und danach zeigt. Hüfte und Fuss bleiben, wo sie sind.
export function knieWeich(h, nah, s, k, w) {
  const { welt, ort } = h, B = wer[w]['bein' + s], hu = 'schenkel.' + s, wa = 'wade.' + s, fu = 'fuss.' + s, r = o => { const e = o.ort[fu].clone().sub(o.ort[hu]).normalize(), m = o.ort[wa].clone().sub(o.ort[hu]); return m.addScaledVector(e, -m.dot(e)).normalize().applyQuaternion(o.welt.becken.clone().invert()); }, p0 = r(h), m = v(0, 0, 0); for (const [g, o] of nah) m.addScaledVector(r(o), g);
  if (m.length() < .3) return; const pol = p0.lerp(m.normalize(), k).applyQuaternion(welt.becken), l = zweiKnochen(ort[hu], ort[fu], B.lo, B.lw, pol); if (l.mitte.y < KNIE - .012) return;
  welt[hu] = paar(B.o, B.h, l.mitte.clone().sub(ort[hu]).normalize(), l.achse); welt[wa] = paar(B.w, B.h, l.ende.clone().sub(l.mitte).normalize(), l.achse); ort[wa] = l.mitte;
}
// Darf die Hand ausweichen? Bei freien Armen ja, an Ball, Stange, Boden und Wand nein
const freiheit = a => a?.mix ? freiheit(a.mix[0]) * (1 - a.mix[2]) + freiheit(a.mix[1]) * a.mix[2] : Array.isArray(a) || a?.el || a?.weicht ? 1 : 0;
const handQ = (A, vz, d, n) => paar(A.d, A.n, d, n);
export const lokal = welt => HAUPT.map((n, i) => VATER[i] < 0 ? welt[n].clone() : welt[HAUPT[VATER[i]]].clone().invert().multiply(welt[n]));
export { Q, V, M };

// ---- Von Haltung zu Haltung: jede Zahl läuft auf einer weichen Kurve ohne Überschwingen ----
const zahl = x => typeof x === 'number';
const kurve = (ts, ys, t, rund, T) => { // monotone kubische Kurve durch die Punkte
  const n = ts.length; if (n === 1) return ys[0]; let i = 0; while (i < n - 1 && ts[i + 1] <= t) i++;
  const X_ = j => rund ? ts[(j % n + n) % n] + Math.floor(j / n) * T : ts[Math.max(0, Math.min(n - 1, j))], Y_ = j => rund ? ys[(j % n + n) % n] : ys[Math.max(0, Math.min(n - 1, j))]; if (!rund && t >= ts[n - 1]) return ys[n - 1]; if (!rund && t <= ts[0]) return ys[0];
  const s = j => { const d = X_(j + 1) - X_(j); return d > 1e-9 ? (Y_(j + 1) - Y_(j)) / d : 0; }, m = j => { const a = s(j - 1), b = s(j); if (a * b <= 0) return 0; if (!rund && (j === 0 || j === n - 1)) return 0; const h0 = X_(j) - X_(j - 1), h1 = X_(j + 1) - X_(j), w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; return (w1 + w2) / (w1 / a + w2 / b); };
  const h = X_(i + 1) - X_(i), u = (t - X_(i)) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * Y_(i) + (u3 - 2 * u2 + u) * h * m(i) + (-2 * u3 + 3 * u2) * Y_(i + 1) + (u3 - u2) * h * m(i + 1);
};
const reihe = (ts, L, t, rund, T) => zahl(L[0]) ? kurve(ts, L, t, rund, T) : (L.sp ||= L[0].map((_, j) => L.map(l => l[j] ?? 0))).map(s => kurve(ts, s, t, rund, T)); // Spalten merken, damit pro Bild wenig zu rechnen ist
const FELDER = { kh: [0, 0], x: 0, z: 0, y: .92, hx: 0, hz: 0, dreh: 0, schulter: 0, kl: 0, kr: 0, b: [0, 0, 0], o: [0, 0, 0], k: [0, 0, 0], fl: [.12, .1, 8, 0, 0, 0], fr: [-.12, .1, 8, 0, 0, 0] };
const auf = (a, n, d = 0) => { const b = a.slice(); while (b.length < n) b.push(d); return b; };
const art = a => a === 'auto' ? 'auto' : a.mix ? 'mix' : Array.isArray(a) ? 'w' : a.el ? 'el' : a.kugel || a.mit ? ['k', a.mit || '', a.an || 'w', a.griff, a.pol ? 'p' : '', a.ew ? 'e' : ''].join() : [a.an || 'w', a.q ? 'q' + (a.qan || 'w') : '', a.pol ? 'p' : '', a.m ? 'm' : '', a.ew ? 'e' : ''].join();
// Jede Haltung übernimmt, was in der vorherigen stand. S: [[Zeit, { … }], …]
export function schluessel(S) { let v0 = { al: [4, 8, 14], ar: [4, 8, 14], gl: .3, gr: .3 }; const vomArm = { al: 0, ar: 0 }; return S.map(([t, k]) => { v0 = { ...v0, ...k };
  // Bringt der Arm einen Griff mit, gilt dieser, ausser es ist einer angegeben
  for (const [f, h] of [['al', 'gl'], ['ar', 'gr']]) if (h in k && !(typeof k[h] === 'number' && v0[f]?.griff)) vomArm[f] = 0; else if (h in k && v0[f]?.griff) { v0[h] = v0[f].griff; vomArm[f] = 1; } else if (f in k) { if (k[f]?.griff) { v0[h] = k[f].griff; vomArm[f] = 1; } else if (vomArm[f]) { v0[h] = k[f] === 'auto' ? .5 : .3; vomArm[f] = 0; } }
  const o = { ...FELDER, ...v0 }; for (const f of ['b', 'o', 'k']) o[f] = auf(o[f], 4); for (const f of ['fl', 'fr']) { if (o[f].length === 2) o[f] = [...o[f], 8]; o[f] = auf(o[f], 6); } for (const f of ['al', 'ar']) if (Array.isArray(o[f])) o[f] = auf(o[f], 6); return [t, o]; }); }
export function zustand(K, t, T, rund, roh) {
  const ts = K.ts ||= K.map(k => k[0]), sp = K.sp ||= Object.fromEntries(Object.keys(FELDER).map(f => [f, K.map(k => k[1][f])])), o = {}; if (rund) t = ((t % T) + T) % T; for (const f in FELDER) o[f] = reihe(ts, sp[f], t, rund, T);
  let i = 0; while (i < K.length - 1 && ts[i + 1] <= t) i++; const j = rund ? (i + 1) % K.length : Math.min(K.length - 1, i + 1), t1 = rund && j === 0 ? ts[0] + T : ts[j], u0 = t1 > ts[i] ? Math.min(1, Math.max(0, (t - ts[i]) / (t1 - ts[i]))) : 0, u = u0 * u0 * (3 - 2 * u0);
  for (const f of ['gl', 'gr']) { const a = K[i][1][f], b = K[j][1][f]; o[f] = a === b || (typeof a === 'number' && typeof b === 'number') ? (typeof a === 'number' ? a + (b - a) * u : a) : u <= 0 ? a : u >= 1 ? b : [a, b, u]; }
  for (const f of ['al', 'ar']) {
    const a = K[i][1][f], b = K[j][1][f]; if (a === 'auto' && b === 'auto') { o[f] = 'auto'; continue; } if (art(a) !== art(b) || a.mix) { o[f] = { mix: [a, b, u] }; continue; }
    // gleiche Art: Nachbarn mit gleicher Art geben der Kurve die Richtung
    let von = i, bis = i; const n = K.length, c = (K.arm ||= {})[f + i + (rund ? 'r' : '')] ||= (() => { while (von > 0 && art(K[von - 1][1][f]) === art(a)) von--; while (bis < n - 1 && art(K[bis + 1][1][f]) === art(a)) bis++; const ganz = rund && von === 0 && bis === n - 1, L = K.slice(von, bis + 1), tt = L.map(k => k[0]); if (rund && j === 0 && !ganz) { L.push(K[0]); tt.push(T + ts[0]); } const s = z => L.map(k => z(k[1][f])); return { ganz, tt, w: Array.isArray(a) ? s(x => x) : 0, el: a.el ? s(x => auf(x.el, 6)) : 0, p: a.p ? s(x => x.p) : 0, e: s(x => x.e ?? 20), pro: s(x => x.pro ?? 0), hg: s(x => x.hg ?? 0), q: a.q ? s(x => x.q) : 0, pol: a.pol ? s(x => x.pol) : 0, kugel: a.kugel ? s(x => x.kugel) : 0, ax: a.ax ? s(x => x.ax || [0, 0, 1]) : 0, n: a.n ? s(x => x.n) : 0 }; })();
    if (c.w) o[f] = reihe(c.tt, c.w, t, c.ganz, T); else if (c.el) o[f] = { el: reihe(c.tt, c.el, t, c.ganz, T) }; else { o[f] = { ...a }; if (c.p) o[f].p = reihe(c.tt, c.p, t, c.ganz, T); for (const z of ['e', 'pro', 'hg']) o[f][z] = kurve(c.tt, c[z], t, c.ganz, T); for (const z of ['q', 'pol', 'kugel', 'ax', 'n']) if (c[z]) o[f][z] = reihe(c.tt, c[z], t, c.ganz, T); }
  }
  if (!roh) nachschwingen(o, t, (f, z) => reihe(ts, sp[f], rund ? ((z % T) + T) % T : z, rund, T), f => { const c = K.arm?.[f + i + (rund ? 'r' : '')]; if (!c?.w || !Array.isArray(o[f])) return null; if (c.ganz) return [-1e9, 1e9, 1, 1, z => reihe(c.tt, c.w, ((z % T) + T) % T, true, T)]; return [c.tt[0], c.tt.at(-1), !rund && c.tt[0] === ts[0], !rund && c.tt.at(-1) === ts.at(-1), z => reihe(c.tt, c.w, z, false, T)]; });
  return o;
}
