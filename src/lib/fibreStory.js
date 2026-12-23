/**
 * Monotone cubic (Fritsch-Carlson) keyframe interpolation and scroll->tau tracks
 * for the WebGL2 Energy Fibres landing experience.
 */

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createTrack(keys) {
  const n = keys.length;
  if (n === 0) return () => 0;
  if (n === 1) return () => keys[0][1];

  const xs = keys.map((k) => k[0]);
  const ys = keys.map((k) => k[1]);
  const h = new Array(n - 1);
  const d = new Array(n - 1);

  for (let i = 0; i < n - 1; i += 1) {
    h[i] = Math.max(1e-6, xs[i + 1] - xs[i]);
    d[i] = (ys[i + 1] - ys[i]) / h[i];
  }

  // Flat tangents at both ends, weighted harmonic mean at interior points
  const m = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i += 1) {
    if (d[i - 1] * d[i] > 0) {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }

  // Fritsch-Carlson monotonicity limiter (prevents overshoot)
  for (let i = 0; i < n - 1; i += 1) {
    if (Math.abs(d[i]) < 1e-9) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const r2 = a * a + b * b;
      if (r2 > 9) {
        const tau = 3 / Math.sqrt(r2);
        m[i] = tau * a * d[i];
        m[i + 1] = tau * b * d[i];
      }
    }
  }

  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];

    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= x) lo = mid;
      else hi = mid;
    }

    const dx = h[lo];
    const t = (x - xs[lo]) / dx;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    return h00 * ys[lo] + h10 * dx * m[lo] + h01 * ys[lo + 1] + h11 * dx * m[lo + 1];
  };
}

const S_POINTS = [0, 2.5, 3.0, 10.5, 11.1, 18.0];
const TAU_POINTS = [3.2, 5.7, 7.0, 14.5, 15.7, 22.6];

export function sToTau(s) {
  if (s <= S_POINTS[0]) return TAU_POINTS[0];
  if (s >= S_POINTS[S_POINTS.length - 1]) return TAU_POINTS[TAU_POINTS.length - 1];
  for (let i = 0; i < S_POINTS.length - 1; i += 1) {
    if (s <= S_POINTS[i + 1]) {
      const f = (s - S_POINTS[i]) / (S_POINTS[i + 1] - S_POINTS[i]);
      return TAU_POINTS[i] + f * (TAU_POINTS[i + 1] - TAU_POINTS[i]);
    }
  }
  return TAU_POINTS[TAU_POINTS.length - 1];
}

export const STORY_TRACKS = {
  // Time-based load intro (seconds)
  introLength: createTrack([[0.2, 0], [0.4, 0.26], [0.6, 0.43], [1.0, 0.72], [1.5, 0.9], [2.1, 1]]),
  introDensity: createTrack([[0.3, 0.3], [2.0, 1]]),
  introSettle: createTrack([[1.9, 0], [3.0, 1]]),
  introBokeh: createTrack([[0.9, 0], [1.8, 1]]),

  // Camera
  camDolly: createTrack([[3.2, 0], [3.6, 0.5], [4.0, 2.4], [4.4, 3.2], [5.4, 3.5], [7.2, 2.1], [9.0, 0.4], [12.0, 0]]),
  camYaw: createTrack([[3.2, 0], [4.4, 0.18], [6.8, 0.12], [9.0, 0]]),

  // Hero Fan & Wall 1
  heroDropY: createTrack([[3.2, 0], [4.4, 0.25], [7.0, 0.22], [9.4, 0.05]]),
  heroWaveAmp: createTrack([[3.2, 0.012], [4.4, 0.23], [7.0, 0.2], [8.5, 0.08]]),
  heroCurl: createTrack([[3.2, 0], [4.4, 0.35], [7.0, 0.22], [8.6, 0.08]]),
  heroWallX: createTrack([[3.2, 0.47], [3.6, 0.48], [4.6, 0.53], [7.0, 0.55], [9.2, 0.72]]),
  heroBeadAlpha: createTrack([[3.2, 0.25], [3.4, 1], [7.2, 1], [8.2, 0]]),
  heroSpreadMul: createTrack([[7.0, 1], [8.4, 0.38]]),
  heroDensityMul: createTrack([[7.0, 1], [8.4, 0.3]]),
  heroAlpha: createTrack([[7.0, 1], [8.4, 0.75], [9.2, 0.65], [11.6, 0]]),
  heroShiftX: createTrack([[9.2, 0], [11.6, 0.65]]),
  bokehScrollAlpha: createTrack([[3.3, 1], [4.6, 0]]),

  // Leader line + node -> Brush -> Main Fan -> Wall 2
  leaderGrow: createTrack([[4.15, 0], [4.6, 1], [7.2, 1], [8.4, 0]]),
  nodeGlow: createTrack([[4.45, 0], [4.75, 1], [7.6, 0.8], [9.4, 0]]),
  brushReveal: createTrack([[4.6, 0], [4.7, 0.2], [4.85, 0.38], [5.0, 0.52], [5.2, 0.68], [5.5, 0.86], [5.9, 1], [9.8, 1], [11.4, 0]]),
  brushWidth: createTrack([[4.6, 2.8], [7.0, 2.8], [8.2, 1.9], [10.4, 1.4]]),
  brushFocusOff: createTrack([[4.6, 2.8], [7.0, 2.8], [8.0, 0]]),
  brushDroop: createTrack([[4.6, 2.2], [7.0, 2.0], [7.6, 0.9], [8.2, 0.2], [9.2, 0.1]]),
  brushSpread: createTrack([[4.6, 1.0], [7.0, 1.1], [8.2, 1.8], [9.4, 2.2]]),
  nodeX: createTrack([[4.6, 0.605], [7.0, 0.6], [9.6, 1.08]]),
  nodeY: createTrack([[4.6, 0.5], [7.0, 0.5], [9.6, 0.18]]),
  w2Strength: createTrack([[8.5, 0], [9.05, 1], [10.4, 1], [11.4, 0]]),
  w2X: createTrack([[8.5, 0.38], [9.1, 0.49], [9.25, 0.52], [9.8, 0.58], [10.5, 0.62], [11.5, 0.7]]),
  w2BeadsAlpha: createTrack([[8.55, 0], [9.0, 1], [10.4, 1], [11.2, 0]]),

  // Beam -> Twist -> Hourglass -> Collapse -> Satin Loop Tube
  beamReveal: createTrack([[9.0, 0], [9.3, 0.2], [9.6, 0.45], [10.0, 0.8], [10.4, 1], [18.2, 1], [18.6, 0]]),
  beamAlpha: createTrack([[9.0, 0], [9.25, 1], [18.2, 1], [18.6, 0]]),
  beamAnchorX: createTrack([[9.0, 0.52], [9.4, 0.58], [9.9, 0.62], [10.5, 0.66], [11.6, 0.5]]),
  beamHornR: createTrack([[9.0, 0.04], [10.8, 0.4], [12.0, 0.09], [13.4, 0.62]]),
  beamRoll: createTrack([[9.6, 0], [12.0, -0.35], [12.4, -0.52], [12.8, -0.7], [13.1, -1.15], [13.4, -1.8], [13.7, -2.62], [14.0, -3.1], [14.5, -Math.PI]]),
  beamDofFocus: createTrack([[12.2, 6], [13.35, 15], [14.4, 6]]),
  hourglassMix: createTrack([[12.2, 0], [14.0, 1]]),
  hourglassRingR: createTrack([[13.2, 0.62], [14.2, 1.0], [15.0, 1.35], [15.7, 1.25], [16.4, 0.03]]),
  hourglassTwist: createTrack([[12.6, 0.6], [14.6, 2.75]]),
  beamWidth: createTrack([[10.5, 1.6], [14.0, 3.6], [16.0, 2.4]]),
  tubeMix: createTrack([[15.9, 0], [16.5, 1]]),
  tubeBundleR: createTrack([[16.0, 0.045], [18.0, 0.05]]),
  tubeScale: createTrack([[16.0, 0.7], [16.4, 0.82], [16.8, 0.98], [17.2, 1.08], [17.6, 1.22], [18.0, 1.5], [18.4, 1.9]]),
  tubeZ: createTrack([[16.0, 0], [16.5, 0.6], [17.0, 0.9], [17.4, 1.4], [17.9, 3.0], [18.4, 4.4]]),
  tubeShiftX: createTrack([[16.0, 0], [18.4, 0.7]]),
  tubeTiltX: createTrack([[16.0, 0], [18.4, 0.9]]),

  // Radial Iris (720 fibres)
  irisAlpha: createTrack([[18.55, 0], [18.9, 1], [21.6, 1], [22.6, 0.72]]),
  irisInnerR: createTrack([[18.6, 0.03], [18.8, 0.04], [19.2, 0.09], [19.6, 0.16], [20.2, 0.32]]),
  irisOuterR: createTrack([[18.6, 0.05], [18.8, 0.09], [19.2, 0.19], [19.6, 0.45], [20.2, 0.95]]),
  irisTilt: createTrack([[18.6, 0.8], [20.4, 0.5]]),
  irisCenterY: createTrack([[18.6, 0.5], [20.4, 0.4]]),

  // DOM Sections & Dashboard
  heroExit: createTrack([[3.6, 0], [3.95, 1]]),
  secBEnter: createTrack([[4.65, 0], [5.1, 1]]),
  secBExit: createTrack([[7.0, 0], [7.9, 1]]),
  secCEnter: createTrack([[13.8, 0], [14.3, 1]]),
  secCExit: createTrack([[15.75, 0], [16.45, 1]]),
  dashEnter: createTrack([[19.3, 0], [20.2, 0.45], [21.4, 0.85], [22.6, 1]]),
};

const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/:_';

export function tickScramble(el, elapsedSec, reducedMotion = false) {
  if (!el) return;
  const spans = el.querySelectorAll('[data-ch]');
  for (let i = 0; i < spans.length; i += 1) {
    const sp = spans[i];
    const orig = sp.getAttribute('data-ch') || '';
    if (orig === ' ') {
      sp.textContent = ' ';
      sp.style.opacity = '1';
      continue;
    }
    if (reducedMotion || elapsedSec >= i * 0.028) {
      if (sp.textContent !== orig) sp.textContent = orig;
      if (sp.style.opacity !== '1') sp.style.opacity = '1';
    } else if (elapsedSec >= 0) {
      const idx = Math.floor((elapsedSec * 24 + i * 7) % SCRAMBLE_CHARS.length);
      sp.textContent = SCRAMBLE_CHARS[idx];
      sp.style.opacity = '0.45';
    }
  }
}
