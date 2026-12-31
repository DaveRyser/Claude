// Oberflächen: Haut aus Fotos (MakeHuman, CC0), Stoff mit Falten und Nähten, Haare aus feinen Strähnen
import * as D from './drei.js';
const bilder = {}, laden = {};
export const ladeBilder = (pfad, namen) => Promise.all(namen.map(n => laden[n] ||= new Promise((gut, weh) => { const i = new Image(); i.onload = () => { const t = new D.CanvasTexture(i); t.colorSpace = D.SRGBColorSpace; t.anisotropy = 4; bilder[n] = t; gut(); }; i.onerror = () => { delete laden[n]; weh(Error('Bild fehlt: ' + n)); }; i.src = pfad + 'haut/' + n + '.webp'; })));
export const bild = n => bilder[n];
const zufall = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
let falten = null, haarbild = null;
// Falten als Höhenbild, das nahtlos weitergeht: R grosse Falten, G feines Gewebe
export function faltenbild() {
  if (falten) return falten; const n = 256, r = zufall(4), g = {}, w = (x, y, m, o) => { const k = o + m, G = g[k] ||= Array.from({ length: m * m }, r), i = Math.floor(x), j = Math.floor(y), s = t => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), q = (u, v) => G[((v % m + m) % m) * m + (u % m + m) % m]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i / n, v = j / n, k = w(u * 3, v * 3, 3, 9) * .9, a = 1 - (2 * w(u * 5 + k, v * 5 + k, 5, 1) - 1) ** 2, b = 1 - (2 * w(u * 9 + k * 2, v * 9, 9, 2) - 1) ** 2, z = w(u * 4, v * 4, 4, 3), h = (a * a * .62 + b * b * .30) * (.35 + .65 * z) + .1 * z, p = (j * n + i) * 4; d.data[p] = 255 * Math.min(1, h); d.data[p + 1] = 128 + 60 * Math.sin(i / n * Math.PI * 2 * 64) * Math.sin(j / n * Math.PI * 2 * 64); d.data[p + 3] = 255; }
  x.putImageData(d, 0, 0); falten = new D.CanvasTexture(c); falten.wrapS = falten.wrapT = D.RepeatWrapping; return falten;
}
// Vier Büschel nebeneinander, Wurzel oben, Spitze unten
export function haarTextur() {
  if (haarbild) return haarbild; const c = document.createElement('canvas'), B = 512, H = 256; c.width = B; c.height = H; const x = c.getContext('2d'), r = zufall(8); x.lineCap = 'round';
  for (let q = 0; q < 4; q++) for (let i = 0; i < 90; i++) { const m = 128 * q + 64, a = (r() * 2 - 1), x0 = m + a * 50, x1 = m + a * (18 + 34 * r()) + (r() - .5) * 26, e = H * (.62 + .37 * r() * (1 - .35 * Math.abs(a))), h = Math.floor(165 + 90 * r()), kr = (r() - .5) * 26; x.strokeStyle = `rgb(${h},${h},${h})`; let vx = x0, vy = 0; for (let k = 1; k <= 14; k++) { const t = k / 14, y = e * t, xx = Math.max(m - 61, Math.min(m + 61, x0 + (x1 - x0) * t * t + kr * Math.sin(t * 3.1))); x.lineWidth = 2.9 * (1 - t * .7); x.beginPath(); x.moveTo(vx, vy); x.lineTo(xx, y); x.stroke(); vx = xx; vy = y; } }
  { const g = x.createLinearGradient(0, 0, 0, 30); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = g; x.fillRect(0, 0, B, 30); for (let i = 0; i < 150; i++) { x.fillStyle = 'rgba(0,0,0,.9)'; x.fillRect(r() * B, 0, 1.6, 8 + 26 * r()); } }
  haarbild = new D.CanvasTexture(c); haarbild.colorSpace = D.SRGBColorSpace; haarbild.anisotropy = 4; return haarbild;
}
// Setzt eigene Zeilen in den Zeichner von three.js ein
const einbau = (m, art, f) => { m.onBeforeCompile = f; m.customProgramCacheKey = () => art; return m; };
// Muskeln werden dick, wenn sie arbeiten, und lockerer Stoff hängt und schwingt nach. KRAFT kommt aus szene.js, für jede Person eigene Werte
const KRAFT = `attribute vec4 dicke; uniform vec4 kraftL, kraftR; uniform vec3 wehL, wehR;\n`, SPANN = (stoffe, w) => `\n transformed += normal * dot(dicke, position.x > 0. ? kraftL : kraftR);` + (stoffe ? `\n { float lose = ${w}; transformed += (position.x > 0. ? wehL : wehR) * lose; }` : '');
export const krafte = () => ({ kraftL: { value: new D.Quaternion(0, 0, 0, 0) }, kraftR: { value: new D.Quaternion(0, 0, 0, 0) }, wehL: { value: new D.Vector3() }, wehR: { value: new D.Vector3() }, armL: { value: new D.Vector3() }, armR: { value: new D.Vector3() } });
const LICHT = '#include <lights_fragment_end>', VOR = 'attribute vec2 extra; varying vec2 vExtra; varying vec3 vRuhe, vRn;\n', SETZ = '#include <begin_vertex>\n vExtra = extra; vRuhe = position; vRn = normal;', FR = 'varying vec2 vExtra; varying vec3 vRuhe, vRn;\n';
// Der arbeitende Muskel leuchtet rot, siehe lehre.js
const MUSK = [`\n#ifdef MUSK\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .035, .02), smoothstep(.12, .85, vMusk) * .85);\n#endif\n`];
const muskel = s => { s.vertexShader = '#ifdef MUSK\nattribute float musk; varying float vMusk;\n#endif\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef MUSK\n vMusk = musk;\n#endif'); s.fragmentShader = '#ifdef MUSK\nvarying float vMusk;\n#endif\n' + s.fragmentShader; };
export function haut(wer, ton, K) {
  const t = bilder['haut-' + wer], m = new D.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.6, color: ton, roughness: .56, metalness: 0 });
  return einbau(m, 'haut', s => { Object.assign(s.uniforms, K); s.vertexShader = VOR + KRAFT + s.vertexShader.replace('#include <begin_vertex>', SETZ + SPANN()); s.fragmentShader = FR + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float grau = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = mix(vec3(grau), diffuseColor.rgb, .76) * vec3(1.20, 1.235, 1.27);' + MUSK[0]).replace(LICHT, LICHT + `
    { float ao = mix(.22, 1., vExtra.x); vec3 weich = pow(vec3(ao), vec3(.85, 1.08, 1.18)); reflectedLight.indirectDiffuse *= weich; reflectedLight.directDiffuse *= mix(vec3(1.), weich, .2); reflectedLight.directSpecular *= ao;
      #if NUM_DIR_LIGHTS > 0
      float nl = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.13, .035, .018) * smoothstep(-.45, .12, nl) * (1. - smoothstep(.0, .55, nl)) * weich;
      #endif
      float rand = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.2); reflectedLight.indirectDiffuse += diffuseColor.rgb * rand * vec3(.42, .30, .26) * ao; }`); muskel(s); });
}
// Stoff: breite Falten, Gewebe, Naht am Saum und auf der Brust das Tier vom Club
export function stoff(farbe, { r = .9, falte = 1, naht = 1, logo = null, seite = D.DoubleSide, K = null, lose = '', arm = false } = {}) {
  const m = new D.MeshStandardMaterial({ color: farbe, roughness: r, metalness: 0, side: seite }), art = `stoff${falte}${naht}${logo ? 1 : 0}${lose}`;
  return einbau(m, art, s => { if (K) Object.assign(s.uniforms, K, arm ? { wehL: K.armL, wehR: K.armR } : {}); s.uniforms.falten = { value: faltenbild() }; if (logo) { s.uniforms.tier = { value: bilder.logo }; s.uniforms.tierFarbe = { value: new D.Color(logo.farbe) }; s.uniforms.tierOrt = { value: new D.Vector3(logo.y, logo.b, logo.z || 0) }; }
    s.vertexShader = VOR + (K ? KRAFT : '') + s.vertexShader.replace('#include <begin_vertex>', SETZ + (K ? SPANN(lose, lose) : ''));
    s.fragmentShader = FR + `uniform sampler2D falten;${logo ? 'uniform sampler2D tier; uniform vec3 tierFarbe, tierOrt;' : ''}
      vec3 beule(vec3 p, vec3 n, vec2 d, float f){ vec3 x = dFdx(p), y = dFdy(p), a = cross(y, n), b = cross(n, x); float e = dot(x, a) * f; vec3 g = sign(e) * (d.x * a + d.y * b); return normalize(abs(e) * n - g); }
      float hoch(vec2 u){ return texture2D(falten, u).r; }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${naht ? 'float saum = vExtra.y * .05; diffuseColor.rgb *= 1. - .42 * smoothstep(.0016, .0006, abs(saum - .016));' : ''}
      ${logo ? 'vec2 tu = vec2(vRuhe.x, vRuhe.y - tierOrt.x) / tierOrt.y + .5; if (vRn.z > .15 && tu.x > 0. && tu.x < 1. && tu.y > 0. && tu.y < 1.) diffuseColor.rgb = mix(diffuseColor.rgb, tierFarbe, texture2D(tier, tu).a * .94);' : ''}` + MUSK[0]).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 u = vec2(vRuhe.x + vRuhe.z * .8 + vRuhe.y * .35, vRuhe.y * .55 + vRuhe.x * .22) * 1.9; vec2 dx = dFdx(u), dy = dFdy(u); float h = hoch(u); vec2 d = vec2(hoch(u + dx) - h, hoch(u + dy) - h) * ${(.026 * falte).toFixed(4)};
        normal = beule(-vViewPosition, normal, d, faceDirection); float nah = smoothstep(.0016, .0004, length(dx) / 1.9); vec2 w = u * 5.; float g = texture2D(falten, w).g; normal = beule(-vViewPosition, normal, vec2(texture2D(falten, w + dx * 5.).g - g, texture2D(falten, w + dy * 5.).g - g) * .0009 * nah, faceDirection); }`).replace(LICHT, LICHT + `
      { float ao = mix(.25, 1., vExtra.x); reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1., ao, .3); float rand = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.6); reflectedLight.indirectDiffuse += (diffuseColor.rgb * .6 + .06) * rand * ao; }`); muskel(s); });
}
// Haar glänzt entlang der Strähne
export function haar(W = { value: new D.Vector3() }) {
  const m = new D.MeshStandardMaterial({ map: haarTextur(), vertexColors: true, side: D.DoubleSide, roughness: 1, metalness: 0, alphaTest: .34 });
  return einbau(m, 'haar', s => { s.uniforms.weht = W; s.vertexShader = 'attribute vec3 zug; varying vec3 vZug; uniform vec3 weht;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vZug = normalMatrix * zug; float spitz = 1. - uv.y; transformed += weht * spitz * spitz;'); s.fragmentShader = 'varying vec3 vZug;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace(LICHT, LICHT + `
    #if NUM_DIR_LIGHTS > 0
    { vec3 T = normalize(vZug + normal * (sampledDiffuseColor.r - .6) * .35), V = normalize(vViewPosition), L = directionalLights[0].direction, H = normalize(L + V); float th = dot(T, H), si = sqrt(max(0., 1. - th * th)), an = smoothstep(-.2, .5, dot(normal, L)); reflectedLight.directSpecular += (diffuseColor.rgb * pow(si, 90.) * .55 + vec3(.012) * pow(si, 60.) + diffuseColor.rgb * pow(si, 18.) * .28) * an; }
    #endif`); });
}
