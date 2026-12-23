import { useEffect, useRef } from 'react';
import { clamp, STORY_TRACKS } from '../../lib/fibreStory';

const STRAND_SEGMENTS = 96;
const HERO_STRANDS = 300;
const BRUSH_STRANDS = 460;
const BEAM_STRANDS = 250;
const IRIS_STRANDS = 720;
const WALL_BEADS = 300;
const BOKEH_COUNT = 30;

// 16-point Catmull-Rom loop path (low left -> loops up -> curls down -> exits right)
const TUBE_PATH_16 = [
  [-1.75, -0.78, -0.45],
  [-1.22, -0.58, -0.22],
  [-0.74, -0.28, 0.05],
  [-0.38, 0.14, 0.28],
  [-0.12, 0.56, 0.34],
  [0.16, 0.72, 0.18],
  [0.42, 0.54, -0.05],
  [0.46, 0.18, -0.24],
  [0.24, -0.14, -0.32],
  [-0.08, -0.24, -0.18],
  [-0.22, -0.02, 0.08],
  [0.02, 0.26, 0.3],
  [0.48, 0.22, 0.32],
  [0.98, -0.08, 0.12],
  [1.46, -0.36, -0.16],
  [2.05, -0.52, -0.4],
];

// Deterministic PRNG so visual seed layout is rich and stable across frames
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSeeds(count, salt, snapOuterFan = false) {
  const rnd = mulberry32(salt);
  const seed0 = new Float32Array(count * 4);
  const seed1 = new Float32Array(count * 4);
  const indices = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    indices[i] = i;
    let angleSeed = rnd();
    if (snapOuterFan) {
      // Push distribution toward outer wings & snap 55% to 7 loose layers
      const signed = angleSeed * 2 - 1;
      const biased = Math.sign(signed) * Math.pow(Math.abs(signed), 0.72);
      angleSeed = (biased + 1) * 0.5;
      if (rnd() < 0.55) {
        const layer = Math.floor(rnd() * 7) / 6;
        angleSeed = angleSeed * 0.25 + layer * 0.75;
      }
    }

    seed0[i * 4 + 0] = angleSeed;
    seed0[i * 4 + 1] = rnd(); // thickness
    seed0[i * 4 + 2] = rnd(); // brightness
    seed0[i * 4 + 3] = rnd(); // length/curl

    seed1[i * 4 + 0] = rnd(); // curve phase
    seed1[i * 4 + 1] = rnd(); // flow speed
    seed1[i * 4 + 2] = rnd(); // wave frequency
    seed1[i * 4 + 3] = rnd(); // depth azimuth / extra
  }

  return { seed0, seed1, indices };
}

function srgbToLinearVec(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return [r * r, g * g, b * b];
}

const STAGE_LINEAR = srgbToLinearVec('#0e0904');
const HI_LINEAR = srgbToLinearVec('#f7e6c4');
const GOLD_LINEAR = srgbToLinearVec('#e7bd64');
const DEEP_LINEAR = srgbToLinearVec('#a56e36');

const COMMON_EVAL_GLSL = /* glsl */ `
uniform vec2 uResolution;
uniform float uTime;
uniform float uAspect;
uniform float uHW;
uniform float uHH;
uniform float uCamDolly;
uniform float uCamYaw;

uniform int uMode; // 0 = fan/brush, 1 = beam/hourglass/tube, 2 = iris
uniform float uCount;
uniform float uOriginX;
uniform float uOriginY;
uniform float uLength;
uniform float uSpread;
uniform float uGrow;
uniform float uDensity;
uniform float uDroop;
uniform float uWaveAmp;
uniform float uCurl;
uniform float uWallX;
uniform float uWallActive;
uniform float uShiftX;
uniform float uTrumpetStem;
uniform float uNodeX;
uniform float uNodeY;

uniform float uAnchorX;
uniform float uAnchorY;
uniform float uBeamReveal;
uniform float uHornR;
uniform float uRoll;
uniform float uHourglassMix;
uniform float uRingRadius;
uniform float uTwist;
uniform float uTubeMix;
uniform float uTubeBundleR;
uniform float uTubeScale;
uniform float uTubeZ;
uniform float uTubeShiftX;
uniform float uTubeTiltX;
uniform vec3 uTubePts[16];

uniform float uIrisInnerR;
uniform float uIrisOuterR;
uniform float uIrisTilt;
uniform float uIrisCenterY;

float hash12(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

vec2 worldOrigin(float sx, float sy) {
  return vec2((sx - 0.5) * 2.0 * uHW, (0.5 - sy) * 2.0 * uHH);
}

vec3 rotY(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}

vec3 rotX(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}

vec3 rotZ(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
}

vec3 getTubePt(int idx) {
  if (idx <= 0) return uTubePts[0];
  if (idx == 1) return uTubePts[1];
  if (idx == 2) return uTubePts[2];
  if (idx == 3) return uTubePts[3];
  if (idx == 4) return uTubePts[4];
  if (idx == 5) return uTubePts[5];
  if (idx == 6) return uTubePts[6];
  if (idx == 7) return uTubePts[7];
  if (idx == 8) return uTubePts[8];
  if (idx == 9) return uTubePts[9];
  if (idx == 10) return uTubePts[10];
  if (idx == 11) return uTubePts[11];
  if (idx == 12) return uTubePts[12];
  if (idx == 13) return uTubePts[13];
  if (idx == 14) return uTubePts[14];
  return uTubePts[15];
}

vec3 catmullRom16(float t) {
  float st = clamp(t, 0.0, 1.0) * 15.0;
  int idx = int(floor(st));
  float f = st - float(idx);
  int i0 = max(0, idx - 1);
  int i1 = idx;
  int i2 = min(15, idx + 1);
  int i3 = min(15, idx + 2);
  vec3 p0 = getTubePt(i0);
  vec3 p1 = getTubePt(i1);
  vec3 p2 = getTubePt(i2);
  vec3 p3 = getTubePt(i3);
  float f2 = f * f;
  float f3 = f2 * f;
  return 0.5 * (
    (2.0 * p1) +
    (-p0 + p2) * f +
    (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f2 +
    (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * f3
  );
}

vec3 evalFanPoint(float u, vec4 s0, vec4 s1) {
  float targetTheta = (s0.x * 2.0 - 1.0) * uSpread;
  float totalLen = uLength * mix(0.72, 1.08, s0.w) * uGrow;
  float ds = totalLen / 20.0;
  float freq = mix(1.6, 3.6, s1.z);
  float phase = s1.x * 6.2831853;
  float spd = mix(0.65, 1.35, s1.y);
  float s0Bend = mix(0.22, 0.68, s0.y);
  float curlSign = (s0.x > 0.5 ? 1.0 : -1.0);
  float az = (s1.w - 0.5) * 1.4;
  float closeZ = s1.w > 0.965 ? 1.45 : 0.0;

  vec2 pos2 = worldOrigin(uOriginX, uOriginY);
  float dirBase = 3.14159265; // mirror right -> point left
  float sMax = u;
  int maxStep = int(clamp(floor(u * 20.0), 0.0, 20.0));
  float fracStep = u * 20.0 - float(maxStep);

  for (int k = 0; k < 20; k += 1) {
    if (k > maxStep) break;
    float stepScale = (k == maxStep) ? fracStep : 1.0;
    float sNorm = (float(k) + 0.5) / 20.0;
    float arc = sNorm * totalLen;

    float trumpet = 1.0 - exp(-arc / s0Bend);
    float late = 1.0 - exp(-(arc * arc) / (s0Bend * s0Bend));
    float bend = mix(trumpet, late, s0.y);
    float waveFade = smoothstep(0.0, 0.35, sNorm);
    float wave = sin(sNorm * freq + phase - uTime * spd * 1.4) * uWaveAmp * waveFade;
    float curl = uCurl * curlSign * sNorm * sNorm * s0.w * 0.55;

    float theta = dirBase + targetTheta * bend + wave + curl;
    // Gravity droop pushes downward (-PI/2) capped at straight down (-1.62 rad rel to pi)
    float localAngle = theta - dirBase;
    float droopPull = uDroop * sNorm * sNorm * 0.85;
    float sinDir = sin(theta) - droopPull;
    float clampedSin = max(sinDir, -0.998);
    vec2 dirVec = normalize(vec2(cos(theta), clampedSin));
    pos2 += dirVec * (ds * stepScale);
  }

  // When brush mode uses a stem up to (uNodeX, uNodeY), pinch initial portion onto the stem
  if (uTrumpetStem > 0.5) {
    vec2 stemStart = worldOrigin(1.06, uNodeY);
    vec2 nodeWorld = worldOrigin(uNodeX, uNodeY);
    float stemGate = smoothstep(0.0, 0.24, u);
    vec2 stemPos = mix(stemStart, nodeWorld, clamp(u / 0.24, 0.0, 1.0));
    pos2 = mix(stemPos, pos2, stemGate);
  }

  float depth = sin(az) * u * totalLen * 0.28 + closeZ * u * 0.7;
  return vec3(pos2.x, pos2.y, depth);
}

vec3 evalBeamPoint(float u, vec4 s0, vec4 s1, float idx, out float satinBrightness) {
  satinBrightness = 1.0;

  // Ordered angle (quantized to 72 slots for clean woven hourglass pinch)
  float ord = floor(mod(idx, 72.0)) / 72.0;
  float ph = ord * 6.2831853 + s1.x * 0.08 * (1.0 - uHourglassMix);

  // Horn / beam growing left from W2 anchor
  float reachU = u * uBeamReveal;
  vec2 anchorW = worldOrigin(uAnchorX, uAnchorY);
  float hornLen = 3.2 * uHW;
  float radial = uHornR * (0.25 + 0.75 * pow(max(reachU, 1e-4), 1.35)) * (0.4 + 0.6 * s0.y);
  vec3 pHorn = vec3(
    anchorW.x - reachU * hornLen,
    anchorW.y + sin(ph) * radial + sin(reachU * 3.0 + s1.x * 6.28 - uTime * 1.1) * 0.06 * reachU,
    cos(ph) * radial
  );

  // Hourglass: ruled straight lines between two ring planes offset by uTwist
  float halfL = 1.55;
  float a0 = ph - uTwist * 0.5;
  float a1 = ph + uTwist * 0.5;
  vec3 ring0 = vec3(-halfL, sin(a0) * uRingRadius, cos(a0) * uRingRadius);
  vec3 ring1 = vec3( halfL, sin(a1) * uRingRadius, cos(a1) * uRingRadius);
  vec3 pHour = mix(ring0, ring1, u);

  vec3 p = mix(pHorn, pHour, uHourglassMix);
  p = rotZ(p, uRoll);

  // Morph onto 16-point Catmull-Rom looping tube
  if (uTubeMix > 0.001) {
    vec3 center = catmullRom16(u);
    vec3 nextC = catmullRom16(min(1.0, u + 0.01));
    vec3 tang = normalize(nextC - center);
    vec3 upRef = abs(tang.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 bin = normalize(cross(tang, upRef));
    vec3 norm = cross(bin, tang);

    float strandPh = s0.x * 6.2831853;
    float rBundle = uTubeBundleR * (0.4 + 0.6 * s0.y);
    vec3 tubePt = center + (norm * cos(strandPh) + bin * sin(strandPh)) * rBundle;
    tubePt = rotX(tubePt, uTubeTiltX);
    tubePt = tubePt * uTubeScale + vec3(-uTubeShiftX, -0.15 * uTubeShiftX, uTubeZ);

    p = mix(p, tubePt, uTubeMix);

    // Satin tube shading: center 1.5x bright, edges drop to 0.12x
    float rim = pow(abs(cos(strandPh)), 2.0);
    satinBrightness = mix(1.0, mix(0.12, 1.5, rim), uTubeMix);
  }

  return p;
}

vec3 evalIrisPoint(float u, vec4 s0, vec4 s1, float idx, out float irisFalloff) {
  float ang = (idx / max(1.0, uCount)) * 6.2831853 + (s0.x - 0.5) * 0.04;
  float rMul = mix(0.86, 1.1, s0.w);
  float r = mix(uIrisInnerR, uIrisOuterR * rMul, u);
  float coneZ = -u * 0.36;
  vec3 p = vec3(cos(ang) * r, sin(ang) * r, coneZ);
  p = rotX(p, uIrisTilt);
  vec2 cPos = worldOrigin(0.5, uIrisCenterY);
  p.xy += cPos;
  irisFalloff = mix(1.1, 0.7, u);
  return p;
}

vec4 toClip(vec3 worldPos, out float camW) {
  vec3 p = worldPos;
  // Camera at z = 6 - uCamDolly, yaw around world
  p.z -= 6.0 - uCamDolly;
  p = rotY(p, -uCamYaw);
  float f = 1.0 / tan(radians(30.0) * 0.5);
  float clipX = (p.x * f) / uAspect;
  float clipY = p.y * f;
  float w = max(0.08, -p.z);
  camW = w;
  float clipZ = (w - 0.1) * 0.02;
  return vec4(clipX, clipY, clipZ, w);
}
`;

const STRAND_VS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in float aU;
layout(location = 1) in float aSide;
layout(location = 2) in vec4 aSeed0;
layout(location = 3) in vec4 aSeed1;
layout(location = 4) in float aIdx;

${COMMON_EVAL_GLSL}

uniform float uDPR;
uniform float uWidthPx;
uniform float uFocus;
uniform float uDof;
uniform float uAlpha;

out float vCross;
out float vU;
out float vAlpha;
out float vScreenX;
out float vEdgeOffset;
out float vBrightMod;

vec3 evalAny(float u, out float brightMod) {
  brightMod = 1.0;
  if (uMode == 0) {
    return evalFanPoint(u, aSeed0, aSeed1);
  } else if (uMode == 1) {
    return evalBeamPoint(u, aSeed0, aSeed1, aIdx, brightMod);
  } else {
    return evalIrisPoint(u, aSeed0, aSeed1, aIdx, brightMod);
  }
}

void main() {
  // Hide fraction of strands during density reveal
  if (aIdx / max(1.0, uCount) > uDensity) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vAlpha = 0.0;
    vCross = 0.0;
    vU = 0.0;
    vScreenX = 0.5;
    vEdgeOffset = 0.0;
    vBrightMod = 0.0;
    return;
  }

  float bMod = 1.0;
  vec3 pos = evalAny(aU, bMod);
  float uStep = aU < 0.985 ? aU + 0.012 : aU - 0.012;
  float unusedB = 1.0;
  vec3 pos2 = evalAny(uStep, unusedB);

  float w0 = 6.0;
  float w1 = 6.0;
  vec4 clip0 = toClip(pos, w0);
  vec4 clip1 = toClip(pos2, w1);

  vec2 ndc0 = clip0.xy / clip0.w;
  vec2 ndc1 = clip1.xy / clip1.w;
  vec2 dirNdc = aU < 0.985 ? (ndc1 - ndc0) : (ndc0 - ndc1);
  vec2 pxDir = dirNdc * uResolution * 0.5;
  float lenPx = length(pxDir);
  vec2 tanPx = lenPx > 1e-4 ? (pxDir / lenPx) : vec2(1.0, 0.0);
  vec2 normPx = vec2(-tanPx.y, tanPx.x);

  float baseW = uWidthPx * uDPR * (6.0 / w0) * (0.55 + 0.9 * aSeed0.y);
  float blurW = abs(w0 - uFocus) * uDof * uDPR;
  float finalW = baseW + blurW;
  float dofAtten = baseW / max(0.01, finalW);

  vec2 offsetNdc = (normPx * aSide * finalW * 2.0) / uResolution;
  gl_Position = vec4(ndc0 + offsetNdc, 0.0, 1.0);

  vCross = aSide;
  vU = aU;
  vScreenX = ndc0.x * 0.5 + 0.5 + uShiftX * 0.0;
  vEdgeOffset = (aSeed0.z - 0.5) * 0.035;
  vBrightMod = bMod * (0.72 + 0.56 * aSeed0.z);
  vAlpha = uAlpha * dofAtten * smoothstep(1.0, 0.94, aU);
}
`;

const STRAND_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

in float vCross;
in float vU;
in float vAlpha;
in float vScreenX;
in float vEdgeOffset;
in float vBrightMod;

uniform vec3 uHi;
uniform vec3 uGold;
uniform vec3 uDeep;
uniform float uWallX;
uniform float uWallActive;
uniform int uMode;

out vec4 fragColor;

void main() {
  if (vAlpha <= 0.001) discard;

  float x = vCross;
  float body = exp(-x * x * 2.4);
  float core = exp(-x * x * 14.0);
  float intensity = body * 0.62 + core * 0.95;

  // Linear colour ramp from deep/gold body to hot white core
  vec3 col = mix(uDeep, uGold, smoothstep(0.0, 0.65, body));
  if (uMode == 2) {
    // Radial iris: hot white core -> gold -> deep outer ends
    col = mix(uHi, uDeep, smoothstep(0.05, 0.95, vU));
  }
  col = mix(col, uHi, core * 0.85);

  float wallFactor = 1.0;
  if (uWallActive > 0.001) {
    float edge = uWallX + vEdgeOffset;
    float dimLeft = mix(0.3, 1.0, smoothstep(edge - 0.025, edge + 0.015, vScreenX));
    wallFactor = mix(1.0, dimLeft, uWallActive);
  }

  float a = vAlpha * intensity * vBrightMod * wallFactor;
  fragColor = vec4(col * a, a);
}
`;

const SPRITE_VS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec2 aQuad;
layout(location = 1) in vec4 aSeed0;
layout(location = 2) in vec4 aSeed1;
layout(location = 3) in float aIdx;

${COMMON_EVAL_GLSL}

uniform int uSpriteKind; // 0 = wall beads, 1 = bokeh, 2 = single node glow
uniform float uDPR;
uniform float uSpriteAlpha;
uniform float uScrollParallax;

out vec2 vUv;
out float vAlpha;
out float vBigDisc;

void main() {
  vUv = aQuad;
  vBigDisc = 0.0;

  if (uSpriteKind == 2) {
    // Single bright node where leader meets wall
    vec2 nw = worldOrigin(uNodeX, uNodeY);
    float w0 = 6.0;
    vec4 clip = toClip(vec3(nw, 0.0), w0);
    vec2 ndc = clip.xy / clip.w;
    float szPx = 46.0 * uDPR * (6.0 / w0);
    vec2 off = (aQuad * szPx) / uResolution;
    gl_Position = vec4(ndc + off, 0.0, 1.0);
    vAlpha = uSpriteAlpha;
    return;
  }

  if (uSpriteKind == 1) {
    // 30 drifting defocused gold bokeh discs
    float speed = 0.012 + aSeed1.y * 0.018;
    float sx = fract(aSeed0.x - uTime * speed - uScrollParallax * (0.04 + aSeed0.y * 0.05));
    float sy = aSeed0.z + sin(uTime * 0.45 + aSeed1.x * 6.283) * 0.035;
    vec3 wp = vec3(worldOrigin(sx, sy), (aSeed1.w - 0.5) * 1.6);
    float w0 = 6.0;
    vec4 clip = toClip(wp, w0);
    vec2 ndc = clip.xy / clip.w;
    float szPx = (10.0 + aSeed0.y * aSeed0.y * 150.0) * 0.5 * uDPR * (6.0 / w0);
    vec2 off = (aQuad * szPx) / uResolution;
    gl_Position = vec4(ndc + off, 0.0, 1.0);
    vAlpha = uSpriteAlpha * (0.55 + 0.45 * sin(uTime * 0.8 + aSeed1.z * 6.28));
    vBigDisc = 1.0;
    return;
  }

  // Wall beads (300 sprites sitting along strands near wall x)
  float edgeX = uWallX + (aSeed0.z - 0.5) * 0.035 - 0.008;
  vec3 bestPos = vec3(0.0);
  if (aSeed1.w < 0.62) {
    // Walk strand in 28 steps to locate crossing of ragged wall edge
    float bestDiff = 999.0;
    for (int k = 0; k <= 28; k += 1) {
      float uu = float(k) / 28.0;
      vec3 sp = evalFanPoint(uu, aSeed0, aSeed1);
      float sw = 6.0;
      vec4 sc = toClip(sp, sw);
      float sx = (sc.x / sc.w) * 0.5 + 0.5;
      float df = abs(sx - edgeX);
      if (df < bestDiff) {
        bestDiff = df;
        bestPos = sp;
      }
    }
    bestPos.x += (aSeed1.x - 0.5) * 0.02;
  } else {
    // Remaining 38% twinkle along visible strand near wall
    float sampleU = mix(0.25, 0.78, aSeed1.z);
    bestPos = evalFanPoint(sampleU, aSeed0, aSeed1);
  }

  float w0 = 6.0;
  vec4 clip = toClip(bestPos, w0);
  vec2 ndc = clip.xy / clip.w;
  bool isBig = aSeed1.y > 0.93;
  float rBase = (3.0 + aSeed0.y * aSeed0.y * 10.0) * (6.0 / w0);
  float narrowScale = clamp(uResolution.x / (900.0 * uDPR), 0.6, 1.0);
  float dotPx = min(13.0, rBase) * narrowScale * uDPR;
  if (isBig) {
    dotPx = min(110.0 * uDPR, dotPx * 7.0);
    vBigDisc = 1.0;
  }
  vec2 off = (aQuad * dotPx) / uResolution;
  gl_Position = vec4(ndc + off, 0.0, 1.0);
  float twinkle = 0.75 + 0.25 * sin(uTime * 3.4 + aSeed1.x * 30.0);
  float bright = mix(0.7, 1.9, aSeed0.z);
  vAlpha = uSpriteAlpha * twinkle * bright * (isBig ? 0.16 : 1.0);
}
`;

const SPRITE_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

in vec2 vUv;
in float vAlpha;
in float vBigDisc;

uniform vec3 uHi;
uniform vec3 uGold;

out vec4 fragColor;

void main() {
  if (vAlpha <= 0.001) discard;
  float r = length(vUv);
  if (r > 1.0) discard;
  float soft = vBigDisc > 0.5
    ? pow(clamp(1.0 - r, 0.0, 1.0), 2.2)
    : exp(-r * r * 5.2);
  vec3 col = mix(uGold, uHi, smoothstep(0.55, 0.0, r));
  float a = vAlpha * soft;
  fragColor = vec4(col * a, a);
}
`;

const QUAD_VS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const BLUR_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 fragColor;

void main() {
  // 9-tap separable Gaussian weights
  vec4 acc = texture(uTex, vUv) * 0.227027;
  acc += texture(uTex, vUv + uDir * 1.384615) * 0.316216;
  acc += texture(uTex, vUv - uDir * 1.384615) * 0.316216;
  acc += texture(uTex, vUv + uDir * 3.230769) * 0.070270;
  acc += texture(uTex, vUv - uDir * 3.230769) * 0.070270;
  fragColor = acc;
}
`;

const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
uniform sampler2D uSharp;
uniform sampler2D uBlur4;
uniform sampler2D uBlur8;
uniform vec3 uStage;
out vec4 fragColor;

void main() {
  vec3 sharp = texture(uSharp, vUv).rgb;
  vec3 b4 = texture(uBlur4, vUv).rgb;
  vec3 b8 = texture(uBlur8, vUv).rgb;
  vec3 c = sharp + b4 * 0.26 + b8 * 0.34;
  vec3 mapped = 1.0 - exp(-c * 0.95);
  vec3 linearOut = uStage + mapped;
  vec3 srgb = pow(max(linearOut, vec3(0.0)), vec3(1.0 / 2.2));
  fragColor = vec4(srgb, 1.0);
}
`;

function compileShader(gl, type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader error: ${info}`);
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link error: ${info}`);
  }
  return prog;
}

function createRT(gl, w, h, useHalfFloat) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const internalFormat = useHalfFloat ? gl.RGBA16F : gl.RGBA8;
  const type = useHalfFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, gl.RGBA, type, null);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, w, h, complete };
}

export default function EnergyFibresCanvas({ tauRef, introSecRef, reducedMotion }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return undefined;

    let destroyed = false;
    let rafId = 0;

    // Enable half-float render target if supported
    const hasFloatExt = Boolean(gl.getExtension('EXT_color_buffer_float'));
    let useHalfFloat = hasFloatExt;

    let strandProg;
    let spriteProg;
    let blurProg;
    let compProg;
    try {
      strandProg = linkProgram(gl, STRAND_VS, STRAND_FS);
      spriteProg = linkProgram(gl, SPRITE_VS, SPRITE_FS);
      blurProg = linkProgram(gl, QUAD_VS, BLUR_FS);
      compProg = linkProgram(gl, QUAD_VS, COMPOSITE_FS);
    } catch (err) {
      console.error('[EnergyFibres WebGL2 shader error]', err);
      return undefined;
    }

    // Build shared strand strip buffer (u, side)
    const stripData = new Float32Array((STRAND_SEGMENTS + 1) * 4);
    for (let i = 0; i <= STRAND_SEGMENTS; i += 1) {
      const u = i / STRAND_SEGMENTS;
      stripData[i * 4 + 0] = u;
      stripData[i * 4 + 1] = -1;
      stripData[i * 4 + 2] = u;
      stripData[i * 4 + 3] = 1;
    }
    const stripVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, stripVbo);
    gl.bufferData(gl.ARRAY_BUFFER, stripData, gl.STATIC_DRAW);

    // Fullscreen & sprite quad buffers
    const fsQuadVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, fsQuadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const makeStrandVao = (count, salt, snapOuterFan = false) => {
      const { seed0, seed1, indices } = makeSeeds(count, salt, snapOuterFan);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      gl.bindBuffer(gl.ARRAY_BUFFER, stripVbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 8, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 8, 4);

      const s0Buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, s0Buf);
      gl.bufferData(gl.ARRAY_BUFFER, seed0, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(2, 1);

      const s1Buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, s1Buf);
      gl.bufferData(gl.ARRAY_BUFFER, seed1, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(3, 1);

      const iBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, iBuf);
      gl.bufferData(gl.ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(4, 1);

      gl.bindVertexArray(null);
      return { vao, seed0, seed1, indices, count };
    };

    const makeSpriteVao = (count, seed0, seed1, indices) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      gl.bindBuffer(gl.ARRAY_BUFFER, fsQuadVbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      const s0Buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, s0Buf);
      gl.bufferData(gl.ARRAY_BUFFER, seed0, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(1, 1);

      const s1Buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, s1Buf);
      gl.bufferData(gl.ARRAY_BUFFER, seed1, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(2, 1);

      const iBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, iBuf);
      gl.bufferData(gl.ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(3, 1);

      gl.bindVertexArray(null);
      return { vao, count };
    };

    const heroMesh = makeStrandVao(HERO_STRANDS, 101, true);
    const leaderSeeds = makeSeeds(1, 303, false);
    leaderSeeds.seed0[0] = 0.5;
    leaderSeeds.seed0[1] = 0.9;
    leaderSeeds.seed0[2] = 0.95;
    const leaderMesh = makeStrandVao(1, 303, false);
    const brushMesh = makeStrandVao(BRUSH_STRANDS, 505, false);
    const beamMesh = makeStrandVao(BEAM_STRANDS, 707, false);
    const irisMesh = makeStrandVao(IRIS_STRANDS, 909, false);

    const wall1Sprites = makeSpriteVao(WALL_BEADS, heroMesh.seed0, heroMesh.seed1, heroMesh.indices);
    const wall2Sprites = makeSpriteVao(WALL_BEADS, brushMesh.seed0, brushMesh.seed1, brushMesh.indices);
    const bokehSeeds = makeSeeds(BOKEH_COUNT, 1212, false);
    const bokehSprites = makeSpriteVao(BOKEH_COUNT, bokehSeeds.seed0, bokehSeeds.seed1, bokehSeeds.indices);
    const nodeSprite = makeSpriteVao(1, leaderSeeds.seed0, leaderSeeds.seed1, leaderSeeds.indices);

    const quadVao = gl.createVertexArray();
    gl.bindVertexArray(quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, fsQuadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    let rtScene;
    let rtB4A;
    let rtB4B;
    let rtB8A;
    let rtB8B;
    let W = 1280;
    let H = 720;
    let DPR = 1;

    const rebuildTargets = () => {
      DPR = Math.min(1.6, window.devicePixelRatio || 1);
      W = Math.max(320, Math.round(window.innerWidth));
      H = Math.max(320, Math.round(window.innerHeight));
      const bw = Math.max(1, Math.round(W * DPR));
      const bh = Math.max(1, Math.round(H * DPR));
      canvas.width = bw;
      canvas.height = bh;

      const buildSet = (hf) => {
        const s = createRT(gl, bw, bh, hf);
        const b4a = createRT(gl, Math.max(1, Math.floor(bw / 4)), Math.max(1, Math.floor(bh / 4)), hf);
        const b4b = createRT(gl, Math.max(1, Math.floor(bw / 4)), Math.max(1, Math.floor(bh / 4)), hf);
        const b8a = createRT(gl, Math.max(1, Math.floor(bw / 8)), Math.max(1, Math.floor(bh / 8)), hf);
        const b8b = createRT(gl, Math.max(1, Math.floor(bw / 8)), Math.max(1, Math.floor(bh / 8)), hf);
        if (!s.complete || !b4a.complete || !b4b.complete || !b8a.complete || !b8b.complete) {
          return null;
        }
        return { s, b4a, b4b, b8a, b8b };
      };

      let set = useHalfFloat ? buildSet(true) : null;
      if (!set) {
        useHalfFloat = false;
        set = buildSet(false);
      }
      if (!set) {
        console.error('[EnergyFibres WebGL2 FBO incomplete]', bw, bh);
      } else {
        rtScene = set.s;
        rtB4A = set.b4a;
        rtB4B = set.b4b;
        rtB8A = set.b8a;
        rtB8B = set.b8b;
      }
    };

    rebuildTargets();
    window.addEventListener('resize', rebuildTargets);

    const flatTube = new Float32Array(16 * 3);
    TUBE_PATH_16.forEach((pt, idx) => {
      flatTube[idx * 3 + 0] = pt[0];
      flatTube[idx * 3 + 1] = pt[1];
      flatTube[idx * 3 + 2] = pt[2];
    });

    const getLocCache = (prog) => {
      const cache = {};
      return (name) => {
        if (!(name in cache)) cache[name] = gl.getUniformLocation(prog, name);
        return cache[name];
      };
    };
    const sLoc = getLocCache(strandProg);
    const pLoc = getLocCache(spriteProg);
    const bLoc = getLocCache(blurProg);
    const cLoc = getLocCache(compProg);

    const setSharedUniforms = (loc, tNow, camDolly, camYaw) => {
      const aspect = W / Math.max(1, H);
      const hh = 6.0 * Math.tan((30 * Math.PI) / 360);
      const hw = hh * aspect;

      gl.uniform2f(loc('uResolution'), rtScene.w, rtScene.h);
      gl.uniform1f(loc('uTime'), tNow);
      gl.uniform1f(loc('uAspect'), aspect);
      gl.uniform1f(loc('uHW'), hw);
      gl.uniform1f(loc('uHH'), hh);
      gl.uniform1f(loc('uCamDolly'), camDolly);
      gl.uniform1f(loc('uCamYaw'), camYaw);
      gl.uniform1f(loc('uDPR'), DPR);
      gl.uniform3fv(loc('uHi'), HI_LINEAR);
      gl.uniform3fv(loc('uGold'), GOLD_LINEAR);
      gl.uniform3fv(loc('uDeep'), DEEP_LINEAR);
    };

    const drawBlurPass = (srcTex, dstRt, dx, dy) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dstRt.fbo);
      gl.viewport(0, 0, dstRt.w, dstRt.h);
      gl.useProgram(blurProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.uniform1i(bLoc('uTex'), 0);
      gl.uniform2f(bLoc('uDir'), dx / dstRt.w, dy / dstRt.h);
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const renderFrame = (nowMs) => {
      if (destroyed || !rtScene) return;

      const tNow = nowMs * 0.001;
      const tau = tauRef.current;
      const introSec = reducedMotion ? 10 : introSecRef.current;
      const isPortrait = H > W || W <= 820;

      const dolly = STORY_TRACKS.camDolly(tau);
      const yaw = STORY_TRACKS.camYaw(tau);
      const fanMult = isPortrait ? 1.5 : 1.0;
      const spreadMult = isPortrait ? 0.85 : 1.0;
      const beamScalePort = isPortrait ? 0.68 : 1.0;
      const baseOriginY = isPortrait ? 0.36 : 0.55;

      // Render fibres + particles into rtScene with additive blending
      gl.bindFramebuffer(gl.FRAMEBUFFER, rtScene.fbo);
      gl.viewport(0, 0, rtScene.w, rtScene.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);

      gl.useProgram(strandProg);
      setSharedUniforms(sLoc, tNow, dolly, yaw);

      // 1. Hero Fan
      const hAlpha = STORY_TRACKS.heroAlpha(tau);
      if (hAlpha > 0.002) {
        const hh = 6.0 * Math.tan((30 * Math.PI) / 360);
        const hw = hh * (W / Math.max(1, H));
        gl.uniform1i(sLoc('uMode'), 0);
        gl.uniform1f(sLoc('uCount'), HERO_STRANDS);
        gl.uniform1f(sLoc('uOriginX'), 1.0 + STORY_TRACKS.heroShiftX(tau));
        gl.uniform1f(sLoc('uOriginY'), baseOriginY + STORY_TRACKS.heroDropY(tau));
        gl.uniform1f(sLoc('uLength'), 2.1 * hw * fanMult);
        gl.uniform1f(sLoc('uSpread'), 2.05 * STORY_TRACKS.heroSpreadMul(tau) * spreadMult);
        gl.uniform1f(sLoc('uGrow'), STORY_TRACKS.introLength(introSec));
        gl.uniform1f(sLoc('uDensity'), STORY_TRACKS.introDensity(introSec) * STORY_TRACKS.heroDensityMul(tau));
        gl.uniform1f(sLoc('uDroop'), 0.28);
        gl.uniform1f(sLoc('uWaveAmp'), STORY_TRACKS.heroWaveAmp(tau));
        gl.uniform1f(sLoc('uCurl'), STORY_TRACKS.heroCurl(tau));
        gl.uniform1f(sLoc('uWallX'), STORY_TRACKS.heroWallX(tau));
        gl.uniform1f(sLoc('uWallActive'), STORY_TRACKS.introSettle(introSec));
        gl.uniform1f(sLoc('uTrumpetStem'), 0.0);
        gl.uniform1f(sLoc('uWidthPx'), 1.85);
        gl.uniform1f(sLoc('uFocus'), 6.0 - dolly * 0.9);
        gl.uniform1f(sLoc('uDof'), 0.24);
        gl.uniform1f(sLoc('uAlpha'), hAlpha * 0.26);

        gl.bindVertexArray(heroMesh.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (STRAND_SEGMENTS + 1) * 2, HERO_STRANDS);
      }

      // 2. Leader line toward Wall 1
      const lGrow = STORY_TRACKS.leaderGrow(tau);
      if (lGrow > 0.002) {
        const hh = 6.0 * Math.tan((30 * Math.PI) / 360);
        const hw = hh * (W / Math.max(1, H));
        gl.uniform1i(sLoc('uMode'), 0);
        gl.uniform1f(sLoc('uCount'), 1);
        gl.uniform1f(sLoc('uOriginX'), 1.06);
        gl.uniform1f(sLoc('uOriginY'), STORY_TRACKS.nodeY(tau));
        gl.uniform1f(sLoc('uLength'), 0.92 * hw);
        gl.uniform1f(sLoc('uSpread'), 0.05);
        gl.uniform1f(sLoc('uGrow'), lGrow);
        gl.uniform1f(sLoc('uDensity'), 1.0);
        gl.uniform1f(sLoc('uDroop'), 0.02);
        gl.uniform1f(sLoc('uWaveAmp'), 0.02);
        gl.uniform1f(sLoc('uCurl'), 0.0);
        gl.uniform1f(sLoc('uWallActive'), 0.0);
        gl.uniform1f(sLoc('uTrumpetStem'), 0.0);
        gl.uniform1f(sLoc('uWidthPx'), 2.5);
        gl.uniform1f(sLoc('uFocus'), 6.0 - dolly * 0.8);
        gl.uniform1f(sLoc('uDof'), 0.15);
        gl.uniform1f(sLoc('uAlpha'), clamp(lGrow, 0, 1) * 0.72);

        gl.bindVertexArray(leaderMesh.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (STRAND_SEGMENTS + 1) * 2, 1);
      }

      // 3. Brush -> Main Fan -> Wall 2 (460 strands)
      const bReveal = STORY_TRACKS.brushReveal(tau);
      if (bReveal > 0.002) {
        const hh = 6.0 * Math.tan((30 * Math.PI) / 360);
        const hw = hh * (W / Math.max(1, H));
        gl.uniform1i(sLoc('uMode'), 0);
        gl.uniform1f(sLoc('uCount'), BRUSH_STRANDS);
        gl.uniform1f(sLoc('uOriginX'), STORY_TRACKS.nodeX(tau));
        gl.uniform1f(sLoc('uOriginY'), STORY_TRACKS.nodeY(tau));
        gl.uniform1f(sLoc('uLength'), 1.45 * hw * fanMult);
        gl.uniform1f(sLoc('uSpread'), STORY_TRACKS.brushSpread(tau) * spreadMult);
        gl.uniform1f(sLoc('uGrow'), bReveal);
        gl.uniform1f(sLoc('uDensity'), 1.0);
        gl.uniform1f(sLoc('uDroop'), STORY_TRACKS.brushDroop(tau));
        gl.uniform1f(sLoc('uWaveAmp'), 0.11);
        gl.uniform1f(sLoc('uCurl'), 0.25);
        gl.uniform1f(sLoc('uWallX'), STORY_TRACKS.w2X(tau));
        gl.uniform1f(sLoc('uWallActive'), STORY_TRACKS.w2Strength(tau));
        gl.uniform1f(sLoc('uTrumpetStem'), 1.0);
        gl.uniform1f(sLoc('uNodeX'), STORY_TRACKS.nodeX(tau));
        gl.uniform1f(sLoc('uNodeY'), STORY_TRACKS.nodeY(tau));
        gl.uniform1f(sLoc('uWidthPx'), STORY_TRACKS.brushWidth(tau));
        gl.uniform1f(sLoc('uFocus'), 6.0 + STORY_TRACKS.brushFocusOff(tau));
        gl.uniform1f(sLoc('uDof'), 0.28);
        gl.uniform1f(sLoc('uAlpha'), 0.22 * clamp(bReveal * 1.4, 0, 1));

        gl.bindVertexArray(brushMesh.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (STRAND_SEGMENTS + 1) * 2, BRUSH_STRANDS);
      }

      // 4. Beam -> Twist -> Hourglass -> Looping Satin Tube (250 strands)
      const beamAlpha = STORY_TRACKS.beamAlpha(tau);
      if (beamAlpha > 0.002) {
        const hgMix = STORY_TRACKS.hourglassMix(tau);
        const wPx = STORY_TRACKS.beamWidth(tau) * (hgMix > 0.3 ? 0.8 : 1.0);
        gl.uniform1i(sLoc('uMode'), 1);
        gl.uniform1f(sLoc('uCount'), BEAM_STRANDS);
        gl.uniform1f(sLoc('uAnchorX'), STORY_TRACKS.beamAnchorX(tau));
        gl.uniform1f(sLoc('uAnchorY'), isPortrait ? 0.38 : 0.5);
        gl.uniform1f(sLoc('uBeamReveal'), STORY_TRACKS.beamReveal(tau));
        gl.uniform1f(sLoc('uHornR'), STORY_TRACKS.beamHornR(tau) * beamScalePort);
        gl.uniform1f(sLoc('uRoll'), STORY_TRACKS.beamRoll(tau));
        gl.uniform1f(sLoc('uHourglassMix'), hgMix);
        gl.uniform1f(sLoc('uRingRadius'), STORY_TRACKS.hourglassRingR(tau) * beamScalePort);
        gl.uniform1f(sLoc('uTwist'), STORY_TRACKS.hourglassTwist(tau));
        gl.uniform1f(sLoc('uTubeMix'), STORY_TRACKS.tubeMix(tau));
        gl.uniform1f(sLoc('uTubeBundleR'), STORY_TRACKS.tubeBundleR(tau));
        gl.uniform1f(sLoc('uTubeScale'), STORY_TRACKS.tubeScale(tau) * beamScalePort);
        gl.uniform1f(sLoc('uTubeZ'), STORY_TRACKS.tubeZ(tau));
        gl.uniform1f(sLoc('uTubeShiftX'), STORY_TRACKS.tubeShiftX(tau));
        gl.uniform1f(sLoc('uTubeTiltX'), STORY_TRACKS.tubeTiltX(tau));
        gl.uniform3fv(sLoc('uTubePts'), flatTube);
        gl.uniform1f(sLoc('uDensity'), 1.0);
        gl.uniform1f(sLoc('uWallActive'), 0.0);
        gl.uniform1f(sLoc('uWidthPx'), wPx);
        gl.uniform1f(sLoc('uFocus'), STORY_TRACKS.beamDofFocus(tau));
        gl.uniform1f(sLoc('uDof'), 0.25);
        gl.uniform1f(sLoc('uAlpha'), beamAlpha * 0.34);

        gl.bindVertexArray(beamMesh.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (STRAND_SEGMENTS + 1) * 2, BEAM_STRANDS);
      }

      // 5. Radial Iris (720 fibres)
      const irisAlpha = STORY_TRACKS.irisAlpha(tau);
      if (irisAlpha > 0.002) {
        gl.uniform1i(sLoc('uMode'), 2);
        gl.uniform1f(sLoc('uCount'), IRIS_STRANDS);
        gl.uniform1f(sLoc('uIrisInnerR'), STORY_TRACKS.irisInnerR(tau) * (isPortrait ? 0.72 : 1.0));
        gl.uniform1f(sLoc('uIrisOuterR'), STORY_TRACKS.irisOuterR(tau) * (isPortrait ? 0.72 : 1.0));
        gl.uniform1f(sLoc('uIrisTilt'), STORY_TRACKS.irisTilt(tau));
        gl.uniform1f(sLoc('uIrisCenterY'), isPortrait ? 0.34 : STORY_TRACKS.irisCenterY(tau));
        gl.uniform1f(sLoc('uDensity'), 1.0);
        gl.uniform1f(sLoc('uWallActive'), 0.0);
        gl.uniform1f(sLoc('uWidthPx'), 1.5);
        gl.uniform1f(sLoc('uFocus'), 6.0);
        gl.uniform1f(sLoc('uDof'), 0.14);
        gl.uniform1f(sLoc('uAlpha'), irisAlpha * 0.28);

        gl.bindVertexArray(irisMesh.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (STRAND_SEGMENTS + 1) * 2, IRIS_STRANDS);
      }

      // ── Wall Beads, Bokeh & Node Glow Sprites ──────────────────────────
      gl.useProgram(spriteProg);
      setSharedUniforms(pLoc, tNow, dolly, yaw);

      // Bokeh
      const bkAlpha = STORY_TRACKS.introBokeh(introSec) * STORY_TRACKS.bokehScrollAlpha(tau);
      if (bkAlpha > 0.002) {
        gl.uniform1i(pLoc('uSpriteKind'), 1);
        gl.uniform1f(pLoc('uSpriteAlpha'), bkAlpha * 0.42);
        gl.uniform1f(pLoc('uScrollParallax'), tau - 3.2);
        gl.bindVertexArray(bokehSprites.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, BOKEH_COUNT);
      }

      // Wall 1 Beads
      const w1Alpha = STORY_TRACKS.introSettle(introSec) * STORY_TRACKS.heroBeadAlpha(tau);
      if (w1Alpha > 0.002) {
        const hh = 6.0 * Math.tan((30 * Math.PI) / 360);
        const hw = hh * (W / Math.max(1, H));
        gl.uniform1i(pLoc('uSpriteKind'), 0);
        gl.uniform1i(pLoc('uMode'), 0);
        gl.uniform1f(pLoc('uOriginX'), 1.0 + STORY_TRACKS.heroShiftX(tau));
        gl.uniform1f(pLoc('uOriginY'), baseOriginY + STORY_TRACKS.heroDropY(tau));
        gl.uniform1f(pLoc('uLength'), 2.1 * hw * fanMult);
        gl.uniform1f(pLoc('uSpread'), 2.05 * STORY_TRACKS.heroSpreadMul(tau) * spreadMult);
        gl.uniform1f(pLoc('uGrow'), STORY_TRACKS.introLength(introSec));
        gl.uniform1f(pLoc('uDroop'), 0.28);
        gl.uniform1f(pLoc('uWaveAmp'), STORY_TRACKS.heroWaveAmp(tau));
        gl.uniform1f(pLoc('uCurl'), STORY_TRACKS.heroCurl(tau));
        gl.uniform1f(pLoc('uWallX'), STORY_TRACKS.heroWallX(tau));
        gl.uniform1f(pLoc('uTrumpetStem'), 0.0);
        gl.uniform1f(pLoc('uSpriteAlpha'), w1Alpha * 0.55);

        gl.bindVertexArray(wall1Sprites.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, WALL_BEADS);
      }

      // Wall 2 Beads
      const w2Alpha = STORY_TRACKS.w2BeadsAlpha(tau);
      if (w2Alpha > 0.002) {
        const hh = 6.0 * Math.tan((30 * Math.PI) / 360);
        const hw = hh * (W / Math.max(1, H));
        const w2Grow = STORY_TRACKS.brushReveal(tau);
        gl.uniform1i(pLoc('uSpriteKind'), 0);
        gl.uniform1i(pLoc('uMode'), 0);
        gl.uniform1f(pLoc('uOriginX'), STORY_TRACKS.nodeX(tau));
        gl.uniform1f(pLoc('uOriginY'), STORY_TRACKS.nodeY(tau));
        gl.uniform1f(pLoc('uLength'), 1.45 * hw * fanMult);
        gl.uniform1f(pLoc('uSpread'), STORY_TRACKS.brushSpread(tau) * spreadMult);
        gl.uniform1f(pLoc('uGrow'), w2Grow);
        gl.uniform1f(pLoc('uDroop'), STORY_TRACKS.brushDroop(tau));
        gl.uniform1f(pLoc('uWaveAmp'), 0.11);
        gl.uniform1f(pLoc('uCurl'), 0.25);
        gl.uniform1f(pLoc('uWallX'), STORY_TRACKS.w2X(tau));
        gl.uniform1f(pLoc('uTrumpetStem'), 1.0);
        gl.uniform1f(pLoc('uNodeX'), STORY_TRACKS.nodeX(tau));
        gl.uniform1f(pLoc('uNodeY'), STORY_TRACKS.nodeY(tau));
        gl.uniform1f(pLoc('uSpriteAlpha'), w2Alpha * 0.52);

        gl.bindVertexArray(wall2Sprites.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, WALL_BEADS);
      }

      // Glowing intersection node
      const ngAlpha = STORY_TRACKS.nodeGlow(tau);
      if (ngAlpha > 0.002) {
        gl.uniform1i(pLoc('uSpriteKind'), 2);
        gl.uniform1f(pLoc('uNodeX'), 0.545 + 0.06);
        gl.uniform1f(pLoc('uNodeY'), STORY_TRACKS.nodeY(tau));
        gl.uniform1f(pLoc('uSpriteAlpha'), ngAlpha * 0.85);
        gl.bindVertexArray(nodeSprite.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
      }

      // ── 2-Level Separable 9-tap Bloom & Tone-Curve Composite ───────────
      gl.disable(gl.BLEND);
      drawBlurPass(rtScene.tex, rtB4A, 1, 0);
      drawBlurPass(rtB4A.tex, rtB4B, 0, 1);
      drawBlurPass(rtB4B.tex, rtB8A, 1, 0);
      drawBlurPass(rtB8A.tex, rtB8B, 0, 1);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, rtScene.w, rtScene.h);
      gl.useProgram(compProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rtScene.tex);
      gl.uniform1i(cLoc('uSharp'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, rtB4B.tex);
      gl.uniform1i(cLoc('uBlur4'), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, rtB8B.tex);
      gl.uniform1i(cLoc('uBlur8'), 2);
      gl.uniform3fv(cLoc('uStage'), STAGE_LINEAR);
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    if (reducedMotion) {
      renderFrame(10000);
    } else {
      rafId = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      destroyed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', rebuildTargets);
    };
  }, [tauRef, introSecRef, reducedMotion]);

  return <canvas ref={canvasRef} className="ef-canvas" aria-hidden="true" />;
}
