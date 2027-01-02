// shaders.js — 粒・海底・光・仕上げ（輪郭線と64色化）のシェーダー
const PACK = /* glsl */ `
vec2 packD(float z){ float v = clamp(z / 1400.0, 0.0, 0.99999) * 255.0; return vec2(floor(v) / 255.0, fract(v)); }
float unpackD(vec2 v){ return (v.x + v.y / 255.0) * 1400.0; }
`;

// ---- 生き物の粒 ----
export const CELL_VS = /* glsl */ `
in float mi;      // 粒の中の小さな粒の番号 0..1
in vec4 mr;       // 乱数
in vec3 iPos;     // 粒の中心
in vec4 iDir;     // 外向き(x,z), 厚み, 種類
in vec4 iCol;     // 種の色 + 光り（傷・病気）
in vec4 iSt;      // 大きさ, 拍子, 泳ぎ(0..1), 番号
uniform float uPx, uTime, uCount;
uniform vec3 uCamPos;
out vec3 vA, vB, vC;
out vec4 vX;      // 大きさ(px), 平らな明るさ, 種類フラグ, 番号
out vec3 vEye;
out float vZ;
uniform vec3 uTA[8], uTB[8], uTC[8];
void main(){
  int ty = int(iDir.w + 0.5);
  float s = iSt.x, ph = iSt.y, th = iDir.z;
  vec3 o = vec3(iDir.x, 0.0, iDir.y);
  vec3 side = vec3(-o.z, 0.0, o.x);
  float k = mi;                             // 0,1,2,...
  float fine = pow(9.0 / uCount, 0.42);     // 数が多いほど、1つは小さく
  vec3 p = vec3(0.0);
  float sz = 0.62;
  float shade = 0.0;
  float eye = 0.0;
  // 球のように散らばる基本の置き方
  float a = k * 3.5806 + mr.x * 0.9;
  float y = 1.0 - fract((k + 0.5) * 0.75487767) * 2.0;
  float q = sqrt(max(0.0, 1.0 - y * y));
  vec3 ball = k < 0.5 ? vec3(0.0, 1.0, 0.0) : vec3(cos(a) * q, y, sin(a) * q);
  if (ty == 2) {                            // ヒレ: 外へのびて波うつ
    float t = fract((k + 0.5) * 0.61803399);
    float sw = sin(ph * 1.0 - t * 2.6) * (0.25 + iSt.z * 0.5) * t;
    p = o * (t * 1.75 - 0.1) + side * sw + vec3(0.0, (mr.y - 0.5) * 0.25, 0.0);
    sz = mix(0.66, 0.3, t) * fine;
    shade = 0.25 - t * 0.2;
  } else if (ty == 4) {                     // 牙: とがる
    float t = fract((k + 0.5) * 0.61803399);
    float lunge = iCol.a > 1.5 ? 0.35 : 0.0;
    p = o * (t * 1.25 - 0.25 + lunge) + side * (mr.x - 0.5) * 0.5 * (1.0 - t) + vec3(0.0, (mr.y - 0.5) * 0.5 * (1.0 - t), 0.0);
    sz = mix(0.66, 0.2, t) * fine;
    shade = t * 0.7 - 0.1;
  } else if (ty == 7) {                     // 棘: 細く長い
    float t = fract((k + 0.5) * 0.61803399);
    p = o * (t * 1.95 - 0.2) + vec3(0.0, t * 0.5, 0.0);
    sz = mix(0.56, 0.16, t) * fine;
    shade = t * 0.9 - 0.25;
  } else if (ty == 6) {                     // 葉: 平たくひろがって、ゆれる
    float r = 0.6 * sqrt(fract(k * 0.75487767 + 0.12));
    p = vec3(cos(a) * r, 0.08 + 0.2 * mr.y + r * 0.22, sin(a) * r) + o * 0.1;
    p.y += sin(uTime * 1.4 + iPos.x * 0.6 + iPos.z * 0.4 + k) * 0.09;
    sz = 0.46 * fine;
    shade = mr.z * 0.55 - 0.1;
  } else if (ty == 3) {                     // 目: 大きな玉が1つと、それを支える粒
    if (k < 0.5) { p = o * 0.22 + vec3(0.0, th * 0.35 + 0.3, 0.0); sz = 1.12; eye = 1.0; }
    else { p = ball * vec3(0.4, 0.4 + th * 0.3, 0.4) - vec3(0.0, 0.15, 0.0); sz = 0.56 * fine; }
  } else if (ty == 5) {                     // 殻: 角ばって、ぎっしり
    p = ball * vec3(0.46, 0.38 + th * 0.42, 0.46);
    sz = 0.58 * fine;
    shade = y * 0.35;
  } else {                                  // 膜・核
    p = ball * vec3(0.47, 0.3 + th * 0.46, 0.47) * (0.9 + 0.2 * mr.z);
    sz = (ty == 0 ? 0.56 : 0.54) * fine;
    shade = y * 0.4;
  }
  vec3 w = iPos + p * s;
  vec4 v = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * v;
  float px = sz * s * uPx / max(0.1, gl_Position.w);
  gl_PointSize = max(px, 1.0);
  if (s < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vec3 c = iCol.rgb;
  if (ty == 1) {
    vA = c * vec3(0.46, 0.5, 0.66) + vec3(0.02, 0.01, 0.06);
    vB = c;
    vC = min(vec3(1.0), c * 1.12 + vec3(0.2, 0.2, 0.14));
  } else { vA = uTA[ty]; vB = uTB[ty]; vC = uTC[ty]; }
  if (ty == 3 && eye < 0.5) { vA = c * 0.5; vB = c * 0.9; vC = c; }
  if (ty == 0) { float b = 0.5 + 0.5 * sin(uTime * 4.0 + ph); vB = mix(vB, vC, b * 0.6); shade += 0.2; }
  float f = fract(iCol.a);
  float e = floor(iCol.a + 0.001);
  if (e > 2.5) { vA = mix(vA, vec3(0.16, 0.08, 0.26), 0.75); vB = mix(vB, vec3(0.42, 0.26, 0.55), 0.7); vC = mix(vC, vec3(0.62, 0.5, 0.72), 0.6); } // 病気
  vB = mix(vB, vec3(1.0), f); vC = mix(vC, vec3(1.0), f); vA = mix(vA, vec3(1.0, 0.45, 0.4), f);
  vX = vec4(px, shade + (mr.w - 0.5) * 0.36, eye, iSt.w);
  vec3 od = (viewMatrix * vec4(o, 0.0)).xyz;
  vEye = vec3(od.xy, step(0.985, fract(uTime * 0.23 + ph * 0.13)));
  vZ = -v.z;
}`;

export const CELL_FS = /* glsl */ `
precision highp float;
in vec3 vA, vB, vC;
in vec4 vX;
in vec3 vEye;
in float vZ;
uniform vec3 uL;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
${PACK}
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  p.y = -p.y;
  float r = dot(p, p);
  float l = vX.y + 0.42;
  if (vX.x > 2.6) {
    if (r > 1.0) discard;
    vec3 n = vec3(p, sqrt(1.0 - r));
    l = dot(n, uL) * 0.85 + vX.y;
  }
  vec3 c = l > 0.72 ? vC : l > 0.2 ? vB : vA;
  if (vX.z > 0.5) {
    c = l > -0.05 ? vec3(0.99, 0.99, 0.95) : vec3(0.62, 0.7, 0.78);
    vec2 q = p - vEye.xy * 0.42;
    if (dot(q, q) < (vX.x > 5.0 ? 0.3 : 0.24)) c = vec3(0.03, 0.03, 0.08);
    vec2 h = p - vec2(-0.3, 0.38);
    if (vX.x > 7.0 && dot(h, h) < 0.05) c = vec3(1.0);
    if (vEye.z > 0.5 && abs(p.y) > 0.22) c = vB; // まばたき
  }
  o0 = vec4(c, 1.0);
  o1 = vec4(packD(vZ), vX.w, 0.0);
}`;

// ---- ただよう粒 ----
export const MOTE_VS = /* glsl */ `
in vec3 iPos;
in vec2 iE;        // 活力, 種類
uniform float uPx, uTime, uBoost;
out vec3 vC;
out vec2 vS;
out float vZ;
void main(){
  vec4 v = viewMatrix * vec4(iPos, 1.0);
  gl_Position = projectionMatrix * v;
  float e = iE.x;
  float px = (0.26 + 0.3 * e) * uBoost * uPx / max(0.1, gl_Position.w);
  gl_PointSize = max(1.0, px);
  vec3 dust = vec3(0.30, 0.44, 0.56);
  vec3 food = mix(vec3(0.33, 0.62, 0.5), vec3(0.78, 1.0, 0.44), smoothstep(0.1, 0.7, e));
  vec3 meat = mix(vec3(0.62, 0.26, 0.34), vec3(1.0, 0.56, 0.5), smoothstep(0.1, 0.6, e));
  vC = iE.y > 0.5 ? meat : mix(dust, food, smoothstep(0.05, 0.25, e));
  // 遠くで見るとき、からっぽの粒はまばらに見せる
  if (px < 0.8 && e < 0.12 && fract(iPos.x * 7.13 + 0.5) > 0.35) gl_Position = vec4(2.0);
  vS = vec2(px, e);
  vZ = -v.z;
}`;
export const MOTE_FS = /* glsl */ `
precision highp float;
in vec3 vC;
in vec2 vS;
in float vZ;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
${PACK}
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  if (vS.x > 2.6 && dot(p, p) > 1.0) discard;
  vec3 c = vC;
  if (vS.x > 3.5) { vec2 q = p - vec2(-0.28, -0.3); float d = dot(q, q); c *= d < 0.14 ? 1.45 : d > 0.85 ? 0.66 : 1.0; }
  o0 = vec4(c, 1.0);
  o1 = vec4(packD(vZ), 0.0, 0.4 + 0.3 * vS.y);
}`;

// ---- 海底と岩 ----
export const FLOOR_VS = /* glsl */ `
in vec4 aT;        // 面の種類(0=上,1=横), 乱数, 岩か, 高さ
out vec3 vW;
out vec3 vN;
out vec4 vT;
out float vZ;
void main(){
  vW = position;
  vN = normal;
  vT = aT;
  vec4 v = viewMatrix * vec4(position, 1.0);
  vZ = -v.z;
  gl_Position = projectionMatrix * v;
}`;
export const FLOOR_FS = /* glsl */ `
precision highp float;
in vec3 vW;
in vec3 vN;
in vec4 vT;
in float vZ;
uniform sampler2D uLight, uShadow;
uniform float uTime, uSun, uR, uRim, uMode;
uniform vec4 uBed[3];
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
${PACK}
float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
// 水面の光の網目
float caust(vec2 p){
  float t = uTime * 0.32;
  vec2 q = p * 0.22;
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    q += vec2(sin(q.y * 1.7 + t + f * 2.1), cos(q.x * 1.5 - t * 1.1 + f)) * 0.55;
    c += abs(sin(q.x + q.y * 0.6 + f));
  }
  return 1.0 - c / 3.0;
}
void main(){
  float k = clamp(vT.w / 13.0 + 1.0, 0.0, 1.0);      // 0=深い 1=浅い
  vec2 uv = (vW.xz + uR + 2.0) / (2.0 * uR + 4.0);
  float L = texture(uLight, uv).r * uSun;
  vec3 deep = vec3(0.055, 0.115, 0.235), mid = vec3(0.085, 0.27, 0.40), sh = vec3(0.60, 0.50, 0.37);
  vec3 c = k < 0.5 ? mix(deep, mid, k * 2.0) : mix(mid, sh, (k - 0.5) * 2.0);
  c *= 0.86 + 0.2 * vT.y;
  float id = 0.0;
  bool top = vT.x < 0.5;
  if (vT.z > 0.5) {                                   // 岩
    vec3 rk = mix(vec3(0.16, 0.19, 0.27), vec3(0.36, 0.38, 0.42), 0.25 + 0.75 * vT.y);
    c = mix(rk, rk * vec3(0.7, 0.9, 1.05), 1.0 - k);
    if (top) c = mix(c, vec3(0.34, 0.47, 0.42), 0.35);
    id = 1.0 / 255.0;
  }
  if (!top) {
    c *= vN.x > 0.5 ? 0.62 : vN.z > 0.5 ? 0.5 : vN.x < -0.5 ? 0.74 : 0.84;
    if (vT.z < 0.5) {
      float st = fract(vW.y * 0.42 + sin(vW.x * 0.2 + vW.z * 0.17) * 0.25);
      c *= st < 0.16 ? 0.72 : 1.0;
      if (length(vW.xz) > uRim + 0.2) c = mix(vec3(0.24, 0.18, 0.2), vec3(0.10, 0.09, 0.15), clamp(-vW.y / 19.0, 0.0, 1.0)) * (st < 0.16 ? 0.7 : 1.0);
    }
  } else {
    float n = h2(floor(vW.xz * 2.0));
    if (vT.z < 0.5) c *= n > 0.93 ? 1.25 : n < 0.06 ? 0.8 : 1.0;
  }
  float lit = smoothstep(0.05, 0.95, L);
  c *= 0.94 + 0.36 * lit;
  c += vec3(0.05, 0.07, 0.04) * lit;
  if (top || vT.z > 0.5) {
    float w = caust(floor(vW.xz * 2.0) * 0.5);
    c += vec3(0.20, 0.19, 0.12) * smoothstep(0.47, 0.6, w) * lit * lit * (top ? 1.0 : 0.3);
    float sd = texture(uShadow, (vW.xz + vec2(vW.y * -0.25, vW.y * -0.15) * 0.0 + uR + 4.0) / (2.0 * uR + 8.0)).r;
    if (sd > 0.5) c *= 0.55;
  }
  for (int i = 0; i < 3; i++) {                        // 苗床（植えた種を守る輪）
    vec4 b = uBed[i];
    if (b.w <= 0.0 || !top) continue;
    float d = length(floor(vW.xz * 2.0) * 0.5 + 0.25 - b.xy);
    if (d > b.z + 0.6) continue;
    float e = smoothstep(b.z - 1.0, b.z - 0.1, d);
    float wv = step(0.86, fract(d * 0.16 - uTime * 0.22));
    float dk = 1.0 - 0.75 * lit;                       // 明るい所では、ひかえめに光らせる
    c = mix(c, c * vec3(0.86, 1.05, 0.88) + vec3(0.01, 0.05, 0.02) * dk, b.w);
    c += vec3(0.14, 0.30, 0.08) * b.w * max(e * (0.5 + 0.5 * dk), wv * 0.24 * dk);
  }
  if (uMode > 0.5 && top) {                            // 明るさを見やすくする表示
    float b = floor(L * 5.0) / 5.0;
    c = mix(c, mix(vec3(0.05, 0.05, 0.2), vec3(1.0, 0.9, 0.5), b), 0.45);
  }
  o0 = vec4(c, 1.0);
  o1 = vec4(packD(vZ), id, 1.0);
}`;

// 影（真上から見た粒の形）
export const SHADOW_VS = /* glsl */ `
in vec3 iPos;
in vec4 iSt;
uniform float uR, uS;
void main(){
  vec2 p = (iPos.xz + vec2(0.55, 0.38) * 1.2) / (uR + 4.0);
  gl_Position = vec4(p, 0.0, 1.0);
  gl_PointSize = max(1.0, 1.25 * iSt.x * uS);
}`;
export const SHADOW_FS = /* glsl */ `
precision mediump float;
out vec4 o;
void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; if (dot(p, p) > 1.0) discard; o = vec4(1.0); }`;

// ---- 光るもの（足し算で重ねる）----
export const GLOW_VS = /* glsl */ `
in vec3 iPos;
in vec4 iA;        // 形, 進みぐあい, 大きさ, 強さ
in vec3 iC;
uniform float uPx;
out vec4 vA;
out vec3 vC;
out float vZ;
out float vPx;
void main(){
  vec4 v = viewMatrix * vec4(iPos, 1.0);
  gl_Position = projectionMatrix * v;
  vPx = clamp(iA.z * uPx / max(0.1, gl_Position.w), 1.0, 300.0);
  gl_PointSize = vPx;
  vA = iA; vC = iC; vZ = -v.z;
}`;
export const GLOW_FS = /* glsl */ `
precision highp float;
in vec4 vA;
in vec3 vC;
in float vZ;
in float vPx;
uniform sampler2D uAux;
out vec4 o;
${PACK}
void main(){
  float d = unpackD(texelFetch(uAux, ivec2(gl_FragCoord.xy), 0).xy);
  if (d > 0.0 && d < vZ - 1.5 && vA.x < 3.5) discard; // 何もない所は 0
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p), a = 0.0;
  float w = 2.0 / vPx;
  if (vA.x < 0.5) a = r < 1.0 ? (1.0 - r) : 0.0;                                   // ぼんやり
  else if (vA.x < 1.5) { float q = vA.y; a = step(abs(r - q * 0.96), w * 1.3) * (1.0 - q); }  // ひろがる輪
  else if (vA.x < 2.5) { float m = min(abs(p.x), abs(p.y)); a = step(m, w) * step(max(abs(p.x), abs(p.y)), 1.0 - vA.y); } // きらめき（十字）
  else if (vA.x < 3.5) { float m = min(abs(p.x - p.y), abs(p.x + p.y)); a = step(m, w * 1.5) * step(r, 1.0 - vA.y * 0.6) * step(0.25 * vA.y, r) ; } // かみつき（×）
  else {                                                                            // 選んだ印（回る点線の輪）
    float an = atan(p.y, p.x) + vA.y;
    a = step(abs(r - 0.92), w * 1.2) * step(0.45, fract(an * 1.2732));
  }
  if (a <= 0.0) discard;
  o = vec4(vC * a * vA.w, 1.0);
}`;

// 目の見えている範囲
export const SIGHT_VS = /* glsl */ `
uniform vec3 uC;
uniform float uRad;
out vec2 vP;
void main(){
  vP = position.xy * uRad;
  gl_Position = projectionMatrix * viewMatrix * vec4(uC + vec3(vP.x, 0.0, vP.y), 1.0);
}`;
export const SIGHT_FS = /* glsl */ `
precision highp float;
in vec2 vP;
uniform float uTh, uBody;
uniform float uEye[6];
uniform vec3 uVal[6];
out vec4 o;
void main(){
  float r = length(vP);
  float a = atan(vP.y, vP.x) - uTh;
  float s = mod(a / 1.0471976 + 0.5, 6.0);
  int k = int(floor(s));
  float R = uEye[k] + uBody;
  if (r > R || r < uBody * 0.9) discard;
  float e = fract(s);
  vec3 c = vec3(0.0);
  ivec2 q = ivec2(gl_FragCoord.xy);
  bool dot2 = ((q.x + q.y) & 1) == 0;
  // 画面の1ドットぶんの細い線
  float w = fwidth(r) * 1.1, wa = w * 0.955 / max(r, 0.5);
  float edge = step(R - w, r) + step(e, wa) + step(1.0 - wa, e);
  c += vec3(0.14, 0.24, 0.3) * min(edge, 1.0);
  if (dot2) c += uVal[k] * 0.42;
  o = vec4(c, 1.0);
}`;

// 光のすじ
export const SHAFT_VS = /* glsl */ `
in vec3 iPos;
in vec2 iW;
uniform vec3 uRight;
out vec2 vU;
out float vZ;
void main(){
  vec3 w = iPos + uRight * position.x * iW.x + vec3(position.y * 5.0 * 0.35, position.y * 26.0, 0.0);
  vU = vec2(position.x, position.y);
  vec4 v = viewMatrix * vec4(w, 1.0);
  vZ = -v.z;
  gl_Position = projectionMatrix * v;
}`;
export const SHAFT_FS = /* glsl */ `
precision highp float;
in vec2 vU;
in float vZ;
uniform sampler2D uAux;
uniform float uTime, uSun;
out vec4 o;
${PACK}
void main(){
  float d = unpackD(texelFetch(uAux, ivec2(gl_FragCoord.xy), 0).xy);
  if (d > 0.0 && d < vZ) discard;
  float a = (1.0 - abs(vU.x) * 2.0) * smoothstep(1.0, 0.1, vU.y) * smoothstep(0.0, 0.12, vU.y);
  a *= 0.16 * uSun;
  ivec2 q = ivec2(gl_FragCoord.xy);
  if (((q.x + q.y * 2) & 3) == 0) a *= 1.6;
  o = vec4(vec3(0.85, 1.0, 0.8) * a, 1.0);
}`;

// ---- 仕上げ ----
export const POST_VS = /* glsl */ `
out vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export const POST_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tC, tA, tG, tL;
uniform float uTime, uDim, uFlash, uBg;
uniform vec2 uRes;
uniform vec3 uFog;
out vec4 o;
${PACK}
float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
const float B[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 mx = ivec2(uRes) - 1;
  vec4 c = texelFetch(tC, p, 0), a = texelFetch(tA, p, 0);
  float z = unpackD(a.xy);
  bool bg = c.a < 0.5;
  vec3 col = c.rgb;
  float dith = 0.0;
  if (bg) {
    // 背景: 深い海の闇。ところどころに小さな光
    float g = vUv.y;
    col = mix(vec3(0.016, 0.03, 0.08), vec3(0.045, 0.10, 0.2), smoothstep(0.0, 1.0, g));
    float s = h2(vec2(p / 3));
    if (s > 0.9985 && (p.x % 3) == 1 && (p.y % 3) == 1) col += vec3(0.18, 0.3, 0.36) * (0.5 + 0.5 * sin(uTime * 1.3 + s * 9000.0));
    dith = 0.05;
    z = 1399.0;
  } else if (a.w > 0.9) dith = 0.055;
  // 輪郭: となりに手前の生き物や岩があれば、暗いふちにする
  float ed = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 q = clamp(p + ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0), ivec2(0), mx);
    vec4 b = texelFetch(tA, q, 0);
    if (b.z > 0.0015 && abs(b.z - a.z) > 0.0015 && unpackD(b.xy) < z - 0.25) ed = max(ed, b.z < 0.006 ? 0.45 : 0.72);
  }
  col *= 1.0 - ed;
  if (!bg) col = mix(col, uFog, clamp((z - 120.0) / 900.0, 0.0, 0.35));
  col += texelFetch(tG, p, 0).rgb;
  col = mix(col, vec3(1.0, 0.97, 0.88), uFlash);
  vec2 v = vUv - 0.5;
  col *= 1.0 - dot(v, v) * 0.5;
  col *= uDim;
  float d = (B[(p.x & 3) + (p.y & 3) * 4] + 0.5) / 16.0 - 0.5;
  col = clamp(col + d * dith, 0.0, 1.0);
  ivec3 k = ivec3(col * 31.0 + 0.5);
  o = vec4(texelFetch(tL, ivec2(k.b * 32 + k.r, k.g), 0).rgb, 1.0);
}`;
