// Fantasie dei vestiti (righe, tartan, mimetico, fiori, stampe…) disegnate nello shader a partire dalla posizione del
// punto sul corpo nella posa di riposo (braccia aperte a T): lo stesso guscio serve per tanti capi diversi.
// Le stampe sul petto e i motivi ripetuti con figure vengono da un piccolo canvas, fatto la prima volta che servono.
import * as THREE from 'three';

export const PATTERNS = ['', 'righe', 'gessato', 'strisce', 'tartan', 'quadretti', 'mimetico', 'fiori', 'pois', 'bicolore', 'meta', 'fascia', 'maniche', 'tiedye', 'leopardo', 'rombi', 'tracolla', 'stampa', 'slavato', 'strappato', 'nordico', 'sfumato', 'catarifrangente', 'scheletro', 'trapunta', 'banda', 'lustrini', 'figure', 'losanghe', 'costine', 'fulmine', 'ragnatela', 'mercenario', 'mutande', 'armatura', 'pancia'] as const;
export type Pattern = (typeof PATTERNS)[number];
/** aspetto di un capo oltre al colore scelto: fantasia, secondo e terzo colore, davanti aperto con camicia e cravatta, guanti */
export interface Skin {
  p?: Pattern; /** misura del motivo in metri (o quota, per bicolore, fascia e sfumato) */ s?: number; c2?: string; c3?: string;
  /** davanti aperto: quota dove si chiude, mezza larghezza in alto e in basso, colore di sotto; tie: colore della cravatta */
  open?: { y: number; w: number; b?: number; c: string; tie?: string };
  /** colore di mani e polsi (tute intere); oneGlove: solo la destra */ gloves?: string; oneGlove?: boolean;
  /** stampa: testo o figura da `prints`; back: sulla schiena */ art?: string; back?: boolean;
}

const HEAD = `
uniform int uPat; uniform float uS; uniform vec3 uC2; uniform vec3 uC3; uniform vec4 uOpen; uniform vec3 uSh; uniform vec4 uTie; uniform vec4 uGl; uniform sampler2D uArt; uniform float uBack;
varying vec3 vRest; varying vec3 vNr;
float pHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pHash(i), pHash(i + vec2(1, 0)), f.x), mix(pHash(i + vec2(0, 1)), pHash(i + vec2(1, 1)), f.x), f.y); }
float pBand(float x, float w) { float f = min(fwidth(x), 0.5) * 1.5; float t = abs(fract(x) - 0.5) * 2.0; return 1.0 - smoothstep(w - f, w + f, t); }
`;
const BODY = `
  {
    vec3 P = vRest, Nr = normalize(vNr);
    float ax = abs(P.x), arm = step(0.2, ax) * step(1.3, P.y), leg = step(P.y, 0.93), body = step(0.9985, vDcol.r) * step(vDcol.w, 0.5);
    float along = arm > 0.5 ? 1.455 - (ax - 0.19) : P.y;
    float sideways = step(0.62, abs(arm > 0.5 ? Nr.y : Nr.x));
    float across = mix(arm > 0.5 ? P.y - 1.455 : P.x, P.z, sideways), front = step(0.15, Nr.z);
    if (vDcol.w < 0.5) {
    vec3 c1 = diffuseColor.rgb, base = c1; float lum = sampledDiffuseColor.r;
    vec3 c2 = uC2 * lum, c3 = uC3 * lum; vec2 q = vec2(across, along) / uS;
    if (uPat == 1) c1 = mix(c1, c2, pBand(q.y, 0.5));
    else if (uPat == 2) c1 = mix(c1, c2, pBand(q.x, 0.09) * 0.75);
    else if (uPat == 3) c1 = mix(c1, c2, pBand(q.x + 0.25, 0.5));
    else if (uPat == 4) { float a = pBand(q.x, 0.45), b = pBand(q.y, 0.45); c1 = mix(c1, c2, (a + b) * 0.5); c1 = mix(c1, c3, max(pBand(q.x + 0.5, 0.07), pBand(q.y + 0.5, 0.07)) * 0.8); }
    else if (uPat == 5) c1 = mix(c1, c2, (pBand(q.x, 0.5) + pBand(q.y, 0.5)) * 0.5);
    else if (uPat == 6) { float a = pNoise(q) * 0.65 + pNoise(q * 2.3 + 7.0) * 0.35, b = pNoise(q * 1.1 + 31.0) * 0.65 + pNoise(q * 2.6 + 3.0) * 0.35; c1 = mix(c1, c2, smoothstep(0.53, 0.55, a)); c1 = mix(c1, c3, smoothstep(0.6, 0.62, b)); }
    else if (uPat == 7) {
      for (int k = 0; k < 2; k++) { vec2 g = q * (k == 0 ? 1.0 : 1.7) + float(k) * 5.3, i = floor(g), f = fract(g) - 0.5 + (vec2(pHash(i), pHash(i + 9.0)) - 0.5) * 0.35; float r = length(f), t = atan(f.y, f.x) + pHash(i) * 6.0;
        if (k == 0) { float pet = 0.27 + 0.1 * cos(t * 5.0); c1 = mix(c1, c2, smoothstep(pet, pet - 0.03, r)); c1 = mix(c1, c3, smoothstep(0.1, 0.08, r)); }
        else { float lf = 0.24 + 0.2 * cos(t * 3.0); if (c1 == base) c1 = mix(c1, c3, smoothstep(lf, lf - 0.04, r) * 0.55); } } }
    else if (uPat == 8) { vec2 g = q; g.x += 0.5 * mod(floor(g.y), 2.0); float r = length(fract(g) - 0.5); c1 = mix(c1, c2, smoothstep(0.27, 0.24, r)); }
    else if (uPat == 9) c1 = mix(c1, c2, smoothstep(uS - 0.001, uS + 0.001, along));
    else if (uPat == 10) c1 = P.x > 0.0 ? c1 : c2;
    else if (uPat == 11) { float d = abs(along - uS); if (arm < 0.5 || ax < 0.42) { c1 = mix(c1, c3, step(d, 0.05)); c1 = mix(c1, c2, step(d, 0.04)); } }
    else if (uPat == 12) c1 = mix(c1, c2, smoothstep(0.196, 0.2, ax) * step(1.3, P.y));
    else if (uPat == 13) { vec2 d = vec2(P.x, P.y - 1.22); float r = length(d), t = atan(d.y, d.x) / 6.2832 + r * 5.0 + pNoise(q * 3.0) * 0.12, k = fract(t * 3.0) * 3.0; vec3 w = k < 1.0 ? mix(c1, c2, smoothstep(0.55, 1.0, k)) : k < 2.0 ? mix(c2, c3, smoothstep(1.55, 2.0, k)) : mix(c3, c1, smoothstep(2.55, 3.0, k)); c1 = mix(w, vec3(0.95), 0.25 * pNoise(q * 6.0)); }
    else if (uPat == 14) { vec2 i = floor(q), f = fract(q); float m = 9.0; vec2 id = i; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 o = vec2(a, b), h = vec2(pHash(i + o), pHash(i + o + 17.0)); float d = length(o + h * 0.8 - f); if (d < m) { m = d; id = i + o; } } float ring = smoothstep(0.42, 0.38, m) * smoothstep(0.2, 0.24, m) * step(0.25, pNoise(q * 5.0)); c1 = mix(mix(c1, c3, smoothstep(0.24, 0.2, m)), c2, ring); }
    else if (uPat == 15) { vec2 g = vec2(q.x, q.y * 0.62), a = abs(fract(g) - 0.5); float d = a.x + a.y; c1 = mix(c1, mod(floor(g.x) + floor(g.y), 2.0) < 0.5 ? c2 : c3, smoothstep(0.5, 0.48, d)); vec2 l = fract(vec2(g.x + g.y, g.x - g.y)); if (min(abs(l.x - 0.5), abs(l.y - 0.5)) < 0.018) c1 = base * 1.5; }
    else if (uPat == 16) c1 = mix(c1, c2, step(abs(P.x * 0.85 + along - 1.25), uS) * (1.0 - arm));
    else if (uPat == 17) { float w = uS; vec2 t = vec2(0.5 + P.x * (uBack > 0.5 ? -1.0 : 1.0) / w, 0.5 + (P.y - 1.3) / w); if (arm < 0.5 && (uBack > 0.5 ? Nr.z < -0.1 : Nr.z > 0.1) && t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) { vec4 a = texture2D(uArt, t); c1 = mix(c1, a.rgb * lum, a.a); } }
    else if (uPat == 18) { float k = exp(-pow((P.y - 0.72) * 5.0, 2.0)) + 0.8 * exp(-pow((P.y - 0.47) * 9.0, 2.0)); c1 = mix(c1, c2, clamp(k * (Nr.z > 0.0 ? 0.85 : 0.5) + pNoise(q * 20.0) * 0.25 - 0.1, 0.0, 1.0)); }
    else if (uPat == 19) { float x = (ax - 0.114) * 14.0, y = P.y > 0.6 ? (P.y - 0.72) * 20.0 : (P.y - 0.55) * 16.0; float hole = step(length(vec2(x, y)) + pNoise(P.xy * 90.0) * 0.5, 0.95) * front * leg * (P.y > 0.6 ? step(0.0, P.x) : 1.0); vec3 skin = vec3(0.55, 0.32, 0.2); c1 = mix(c1, mix(skin, vec3(0.85), pBand(P.y / 0.012, 0.28)), hole); }
    else if (uPat == 20) { float v = along - 1.22; if (abs(v) < 0.1) { float r = v / 0.2 + 0.5; float zig = abs(fract(across / 0.05) - 0.5) * 2.0; c1 = c2; if (abs(r - 0.5) < 0.16) { vec2 f = vec2(fract(across / 0.075) - 0.5, (r - 0.5) * 2.7); float t = atan(f.y, f.x); c1 = length(f) < 0.2 + 0.2 * abs(cos(t * 3.0)) ? c3 : c2; } else if (abs(abs(r - 0.5) - 0.26 - zig * 0.06) < 0.045) c1 = c3; else if (abs(r - 0.5) > 0.44) c1 = c3; } }
    else if (uPat == 21) c1 = mix(c2, c1, smoothstep(uS - 0.22, uS + 0.18, along + (pNoise(q * 8.0) - 0.5) * 0.05));
    else if (uPat == 22) { float d = min(abs(along - 1.0), min(abs(along - 1.18), min(abs(along - 0.42), abs(along - 0.3)))); if (arm > 0.5) d = min(abs(ax - 0.42), abs(ax - 0.58)); if (arm < 0.5 && leg < 0.5 && P.y > 1.18) d = min(d, abs(ax - 0.095)); c1 = mix(c1, c3, step(d, 0.034)); c1 = mix(c1, c2 * 1.25, step(d, 0.022)); }
    else if (uPat == 23) {
      float b = 0.0; float z = arm > 0.5 ? P.z + 0.065 : ax - 0.114; float knee = arm > 0.5 ? min(abs(ax - 0.463), abs(ax - 0.706)) : min(abs(P.y - 0.542), abs(P.y - 0.09)); float facing = arm > 0.5 ? step(0.3, Nr.y) : front;
      if (arm > 0.5 && ax > 0.72) b = pBand(P.z / 0.022, 0.55) * step(0.3, Nr.y); else if (arm > 0.5 || leg > 0.5) b = step(abs(z), 0.014 + 0.012 * exp(-pow(knee * 28.0, 2.0))) * step(0.018, knee) * facing;
      else { float rib = P.y + ax * 0.28; if (P.y > 1.14 && P.y < 1.46) b = pBand(rib / 0.047, 0.5) * step(ax, 0.135 - 0.25 * max(0.0, P.y - 1.4)) * step(0.02, ax); b = max(b, step(ax, 0.013) * step(0.94, P.y) * (P.y < 1.2 ? pBand(P.y / 0.03, 0.72) : 1.0)); float pv = length(vec2(ax - 0.06, (P.y - 0.985) * 1.3)); b = max(b, step(pv, 0.052) * step(0.026, pv)); }
      c1 = mix(c1, c2, b); }
    else if (uPat == 24) { float f = fract(along / uS); c1 *= 0.62 + 0.5 * sqrt(max(0.0, 1.0 - pow(abs(f - 0.5) * 2.0, 3.0))) + 0.12 * f; }
    else if (uPat == 25) { float out_ = arm > 0.5 ? step(0.8, Nr.y) * step(abs(P.z + 0.062), uS) : step(0.0, Nr.x * P.x) * step(abs(P.z + 0.03), uS) * step(0.09, ax); c1 = mix(c1, c2, out_); }
    else if (uPat == 26) { vec2 i = floor(q); float h = pHash(i); c1 = mix(c1 * 0.45, mix(c2, vec3(1.4), step(0.93, h)), smoothstep(0.55, 0.25, length(fract(q) - 0.5)) * (0.35 + 0.65 * h)); }
    else if (uPat == 27) { vec2 g = q; g.x += 0.5 * mod(floor(g.y), 2.0); vec4 a = texture2D(uArt, fract(g)); c1 = mix(c1, a.rgb * lum, a.a); }
    else if (uPat == 28) { vec2 g = vec2(q.x, q.y * 0.6), l = floor(vec2(g.x + g.y, g.x - g.y)); float k = mod(l.x + l.y * 2.0 + 60.0, 4.0); c1 = k < 1.0 ? c1 : k < 2.0 ? c2 : k < 3.0 ? c3 : vec3(0.92, 0.88, 0.8) * lum; vec2 f = abs(fract(vec2(g.x + g.y, g.x - g.y)) - 0.5); if (max(f.x, f.y) > 0.485) c1 = vec3(0.04); }
    else if (uPat == 29) c1 *= 0.72 + 0.36 * pBand(q.x, 0.62);
    else if (uPat == 30) { float zz = abs(fract(P.x / 0.11 + 0.25) - 0.5) * 0.09, d = abs(P.y - uS - zz); if (arm < 0.5) { c1 = mix(c1, c3, step(d, 0.03)); c1 = mix(c1, c2, step(d, 0.02)); } }
    else if (uPat == 31) { // ragnatela: rosso con la rete, fianchi e gambe blu
      bool red = arm > 0.5 ? (ax < 0.3 || ax > 0.5) : leg > 0.5 ? P.y < 0.42 : (P.y > 1.3 || ax < 0.1 + max(0.0, P.y - 1.12) * 0.35 || P.y < 1.05 && P.y > 0.985);
      if (red) { float web; if (arm < 0.5 && leg < 0.5) { vec2 d = vec2(P.x, P.y - 1.3); float r = length(d), t = atan(d.y, d.x) / 6.2832 * 20.0, k = abs(fract(t) - 0.5) * 2.0; web = max(1.0 - smoothstep(0.0, 0.0022, abs(fract(t + 0.5) - 0.5) / 20.0 * 6.2832 * r), pBand((r + 0.012 * (1.0 - k * k)) / 0.03 + 0.5, 0.07)); } else web = max(pBand(q.x + 0.5, 0.08), pBand(q.y + 0.5 + 0.25 * abs(fract(q.x) - 0.5), 0.08)); c1 = mix(c1, c3, web * 0.85); } else c1 = c2; }
    else if (uPat == 32) { // rosso con pannelli neri su fianchi, spalle e interno gamba
      bool dark = arm > 0.5 ? (ax < 0.34 || ax > 0.48 && ax < 0.56) : leg > 0.5 ? (abs(ax - 0.114) > 0.052 || P.y > 0.5 && P.y < 0.6) : (ax > 0.115 - max(0.0, 1.2 - P.y) * 0.1 || P.y > 1.43); if (dark) c1 = c2; if (arm < 0.5 && abs(P.x) < 0.0025) c1 *= 0.4; }
    else if (uPat == 33) c1 = mix(c1, c2, step(0.855 + ax * 0.5, P.y) * step(P.y, 1.06));
    else if (uPat == 34) { // armatura: piastre lucide, oro su braccia e cosce, fughe scure
      bool gold = arm > 0.5 ? (ax > 0.28 && ax < 0.45) : leg > 0.5 ? (P.y > 0.6 && P.y < 0.84) : (P.y < 1.17 && P.y > 1.05 && ax < 0.13); if (gold) c1 = c2;
      float l = arm > 0.5 ? min(min(abs(ax - 0.28), abs(ax - 0.45)), min(abs(ax - 0.6), abs(ax - 0.68))) : leg > 0.5 ? min(min(abs(P.y - 0.6), abs(P.y - 0.84)), min(abs(P.y - 0.5), abs(P.y - 0.14))) : min(min(abs(P.y - 1.17), abs(P.y - 1.05)), min(abs(ax - 0.13) + step(1.17, P.y), P.y > 1.17 ? ax : 1.0)); c1 *= 0.25 + 0.75 * smoothstep(0.002, 0.005, l); }
    else if (uPat == 35) { float b = arm > 0.5 ? 0.0 : step(length(vec2(P.x, (P.y - 1.16) * 0.62)), 0.115) * front; c1 = mix(c1, c2, b); }
    // davanti aperto: camicia (e cravatta) sotto la giacca
    if (uOpen.w > 0.5 && body > 0.5 && arm < 0.5 && Nr.z > 0.05 && P.y > uOpen.x) { float t = clamp((P.y - uOpen.x) / (1.47 - uOpen.x), 0.0, 1.0), w = mix(uOpen.z, uOpen.y, t);
      if (ax < w) { c1 = uSh * lum * (0.8 + 0.2 * smoothstep(0.0, 0.02, w - ax)); if (uTie.w > 0.5) { float k = P.y > 1.43 ? 0.017 - (1.465 - P.y) * 0.12 : 0.012 + (1.43 - P.y) * 0.05; if (ax < k) c1 = uTie.rgb * lum * (abs(P.y - 1.43) < 0.003 ? 0.6 : 1.0); } else if (ax < 0.0016) c1 *= 0.7; } }
    if (uGl.w > 0.5 && arm > 0.5 && ax > 0.66 && (uGl.w > 0.9 || P.x < 0.0)) c1 = uGl.rgb * lum;
    diffuseColor.rgb = c1;
    }
  }
`;
/** capi di due stoffe: 3 = secondo colore, 4 = camicia sotto, 5 = cravatta (dcol.w dei dettagli) */
const TAIL = `
  if (vDcol.w > 2.5) diffuseColor.rgb = (vDcol.w < 3.5 ? uC2 : vDcol.w < 4.5 ? uSh : uTie.rgb) * vDcol.rgb * (0.9 + 0.12 * sampledDiffuseColor.r);
`;

const V3 = (h = '#ffffff') => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
const V4 = (h: string | undefined) => { const c = V3(h ?? '#000000'); return new THREE.Vector4(c.x, c.y, c.z, h ? 1 : 0); };
let blank: THREE.Texture | null = null;

/** aggiunge la fantasia allo shader del capo (sh già con gli attributi garb e dcol) */
export function patternShader(sh: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }, k: Skin) {
  const o = k.open;
  Object.assign(sh.uniforms, {
    uPat: { value: PATTERNS.indexOf(k.p ?? '') }, uS: { value: k.s ?? 0.05 }, uC2: { value: V3(k.c2) }, uC3: { value: V3(k.c3 ?? k.c2) },
    uOpen: { value: new THREE.Vector4(o?.y ?? 0, o?.w ?? 0, o?.b ?? 0, o ? 1 : 0) }, uSh: { value: V3(o?.c ?? '#f4f3ef') }, uTie: { value: V4(o?.tie) }, uGl: { value: k.oneGlove ? V4(k.gloves).setW(0.75) : V4(k.gloves) },
    uArt: { value: k.art ? print(k.art) : (blank ??= new THREE.DataTexture(new Uint8Array(4), 1, 1)) }, uBack: { value: k.back ? 1 : 0 },
  });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying vec3 vNr;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvRest = position;\nvNr = normal;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('// FANTASIA', BODY).replace('// COLORI', TAIL);
}

// ---------- stampe ----------
type G = CanvasRenderingContext2D;
const word = (g: G, t: string, y: number, size: number, c: string, font = 'Impact, "Arial Narrow", system-ui') => { g.fillStyle = c; g.font = `900 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width; g.save(); g.translate(128, y); if (w > 244) g.scale(244 / w, 1); g.fillText(t, 0, 0); g.restore(); };
const disc = (g: G, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const poly = (g: G, p: number[], c: string) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
const PRINTS: Record<string, (g: G) => void> = {
  sole(g) { for (let i = 0; i < 9; i++) { g.save(); g.beginPath(); g.rect(0, 30 + i * 16, 256, 16 - i * 1.2); g.clip(); disc(g, 128, 100, 72, i < 3 ? '#ffd24a' : i < 6 ? '#ff8a3c' : '#e8418a'); g.restore(); } word(g, 'RIVIERA', 208, 48, '#ffd24a'); },
  mira(g) { word(g, 'MIRA', 104, 128, '#f5f2ea'); g.fillStyle = '#ff2d95'; g.fillRect(14, 172, 228, 9); word(g, 'VENEZIA 1797', 206, 32, '#f5f2ea'); },
  spritz(g) { poly(g, [82, 50, 174, 50, 154, 142, 102, 142], '#ff7a1f'); poly(g, [88, 78, 168, 78, 154, 142, 102, 142], '#ff5410'); g.fillStyle = '#f7ead2'; g.fillRect(123, 142, 10, 40); g.fillRect(96, 180, 64, 8); disc(g, 172, 52, 20, '#ffb03a'); disc(g, 172, 52, 14, '#ffd98a'); word(g, 'ORA D\'ARIA', 218, 44, '#f7ead2'); },
  teschio(g) { disc(g, 128, 102, 66, '#f2efe6'); g.fillStyle = '#f2efe6'; g.fillRect(92, 140, 72, 48); disc(g, 102, 106, 19, '#141416'); disc(g, 154, 106, 19, '#141416'); poly(g, [128, 124, 118, 146, 138, 146], '#141416'); g.fillStyle = '#141416'; for (let i = 0; i < 4; i++) g.fillRect(104 + i * 15, 160, 4, 28); word(g, 'NERVI SCOPERTI', 224, 34, '#f2efe6'); },
  saetta(g) { poly(g, [150, 14, 70, 140, 120, 140, 96, 242, 190, 104, 136, 104], '#ffd21f'); },
  cuore(g) { disc(g, 92, 96, 44, '#e0193c'); disc(g, 164, 96, 44, '#e0193c'); poly(g, [51, 113, 205, 113, 128, 214], '#e0193c'); },
  dieci(g) { word(g, '10', 128, 210, '#f7f4ea', '"Arial Black", Impact, system-ui'); },
  sette(g) { word(g, '7', 128, 220, '#ffd24a', '"Arial Black", Impact, system-ui'); },
  leone(g) { word(g, 'S. MARCO', 36, 42, '#ffcf4a'); disc(g, 128, 126, 58, '#ffcf4a'); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; disc(g, 128 + Math.cos(a) * 56, 126 + Math.sin(a) * 56, 15, '#e9a92c'); } disc(g, 128, 126, 44, '#ffcf4a'); disc(g, 112, 116, 6, '#3a1c10'); disc(g, 144, 116, 6, '#3a1c10'); poly(g, [118, 132, 138, 132, 128, 146], '#3a1c10'); word(g, 'VENETO', 220, 48, '#ffcf4a'); },
  officina(g) { word(g, 'OFFICINA', 74, 58, '#f2efe6'); word(g, 'COZZI', 138, 84, '#ff5a2a'); g.fillStyle = '#f2efe6'; g.fillRect(30, 180, 196, 6); word(g, 'MOTORI & AFFINI', 206, 26, '#f2efe6'); },
  onde(g) { g.lineWidth = 11; g.lineCap = 'round'; ['#2a9fd0', '#7ad0e8', '#f6f1e4'].forEach((c, k) => { g.strokeStyle = c; g.beginPath(); for (let x = 20; x <= 236; x += 6) { const y = 110 + k * 26 + Math.sin(x / 17) * 11; if (x === 20) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }); disc(g, 128, 62, 30, '#ffb52e'); word(g, 'LIDO SURF', 222, 42, '#f6f1e4'); },
  rock(g) { word(g, 'I PALI', 62, 70, '#ff2d55', 'Georgia, serif'); word(g, 'DEL BRENTA', 116, 44, '#f4f1ea', 'Georgia, serif'); poly(g, [128, 140, 140, 172, 174, 172, 147, 192, 157, 224, 128, 204, 99, 224, 109, 192, 82, 172, 116, 172], '#f4f1ea'); },
  security(g) { word(g, 'STAFF', 128, 100, '#f4f4f0', 'Arial, system-ui'); },
  pesce(g) { g.fillStyle = '#4aa8c8'; g.beginPath(); g.ellipse(116, 110, 76, 36, 0, 0, 7); g.fill(); poly(g, [176, 110, 232, 76, 232, 144], '#4aa8c8'); disc(g, 68, 102, 7, '#10202a'); word(g, 'PESCA E BASTA', 194, 36, '#f4f1e6'); },
  drago(g) { g.strokeStyle = '#e8b23a'; g.lineWidth = 22; g.lineCap = 'round'; g.beginPath(); g.moveTo(60, 214); g.bezierCurveTo(230, 210, 210, 128, 128, 128); g.bezierCurveTo(40, 128, 40, 46, 164, 46); g.stroke(); g.strokeStyle = '#b3202c'; g.lineWidth = 6; g.setLineDash([4, 14]); g.stroke(); g.setLineDash([]); poly(g, [150, 22, 226, 46, 150, 74], '#e8b23a'); disc(g, 180, 42, 6, '#b3202c'); poly(g, [152, 26, 128, 6, 162, 24], '#e8b23a'); },
  // motivi ripetuti
  ancore(g) { g.strokeStyle = g.fillStyle = '#f4f1e8'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, 74); g.lineTo(128, 194); g.moveTo(96, 100); g.lineTo(160, 100); g.stroke(); g.beginPath(); g.arc(128, 138, 56, 0.3, Math.PI - 0.3); g.stroke(); g.beginPath(); g.arc(128, 60, 13, 0, 7); g.stroke(); },
  cuori(g) { g.save(); g.translate(50, 50); g.scale(0.6, 0.6); PRINTS.cuore(g); g.restore(); },
  paperelle(g) { disc(g, 112, 148, 46, '#ffd12e'); disc(g, 152, 96, 30, '#ffd12e'); poly(g, [176, 90, 212, 100, 176, 110], '#ff7a1f'); disc(g, 160, 90, 5, '#1a1a1a'); poly(g, [72, 130, 44, 108, 84, 150], '#ffd12e'); },
  palme(g) { g.strokeStyle = '#6a4426'; g.lineWidth = 12; g.beginPath(); g.moveTo(120, 220); g.quadraticCurveTo(112, 150, 136, 96); g.stroke(); g.strokeStyle = '#1f8a4a'; g.lineWidth = 13; g.lineCap = 'round'; for (const [x, y] of [[50, 110], [70, 54], [138, 34], [204, 60], [218, 116]]) { g.beginPath(); g.moveTo(136, 96); g.quadraticCurveTo((x + 136) / 2, Math.min(y, 96) - 14, x, y); g.stroke(); } },
  ananas(g) { g.fillStyle = '#f2b62c'; g.beginPath(); g.ellipse(128, 156, 44, 60, 0, 0, 7); g.fill(); g.strokeStyle = '#b87a14'; g.lineWidth = 4; for (let i = -3; i < 4; i++) { g.beginPath(); g.moveTo(94 + i * 16, 110); g.lineTo(150 + i * 16, 204); g.moveTo(162 + i * 16, 110); g.lineTo(106 + i * 16, 204); g.stroke(); } for (const a of [-0.6, -0.25, 0.1, 0.45]) poly(g, [118, 100, 138, 100, 128 + Math.sin(a) * 74, 100 - Math.cos(a) * 66], '#2c8a42'); },
  stelle(g) { const p: number[] = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 26 : 62, a = i / 10 * 6.283 - 1.571; p.push(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } poly(g, p, '#ffd24a'); },
  numero(g) { word(g, '301', 128, 118, '#ffffff', '"Arial Black", Impact, system-ui'); },
  stemma(g) { poly(g, [40, 40, 216, 40, 244, 96, 128, 226, 12, 96], '#c3202f'); poly(g, [56, 56, 200, 56, 222, 96, 128, 200, 34, 96], '#f2c41c'); const p: number[] = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 19 : 46, a = (i / 10) * 6.283 - 1.571; p.push(128 + Math.cos(a) * r, 112 + Math.sin(a) * r); } poly(g, p, '#c3202f'); },
  spettro(g) { disc(g, 128, 128, 104, '#c3202f'); disc(g, 128, 128, 82, '#15161a'); g.fillStyle = '#f4f3ef'; g.beginPath(); g.moveTo(84, 184); g.bezierCurveTo(74, 60, 182, 60, 172, 184); g.lineTo(150, 168); g.lineTo(128, 186); g.lineTo(106, 168); g.fill(); disc(g, 112, 116, 9, '#15161a'); disc(g, 144, 116, 9, '#15161a'); },
  pizze(g) { poly(g, [60, 80, 196, 80, 128, 214], '#f2c24a'); poly(g, [52, 62, 204, 62, 196, 84, 60, 84], '#c9803a'); disc(g, 104, 112, 13, '#c4281e'); disc(g, 146, 116, 13, '#c4281e'); disc(g, 126, 156, 12, '#c4281e'); },
};
const arts = new Map<string, THREE.Texture>();
function print(id: string) {
  const hit = arts.get(id); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; PRINTS[id]?.(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; arts.set(id, t); return t;
}
