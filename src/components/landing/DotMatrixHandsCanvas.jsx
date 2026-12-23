import { useEffect, useRef } from 'react';

const HAND_SHEET_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261030_025250_100df7b8-31fd-4614-aa4a-c1b7d5b6b273.png&w=1600&q=85';

const SRC_RECTS = {
  LA: [0, 0.06, 0.47, 0.4],
  RA: [0.53, 0.06, 0.47, 0.4],
  LB: [0, 0.55, 0.47, 0.4],
  RB: [0.53, 0.55, 0.47, 0.4],
};

const LOOP = 20;
const LEVELS = [0, 0.26, 0.52, 0.78, 1];

function fract(x) {
  return x - Math.floor(x);
}

function hash(a, b) {
  return fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function mixAt(t, on, off, dur) {
  return smooth(on, on + dur, t) * (1 - smooth(off, off + dur, t));
}

function sliceTile(img, rect) {
  const sx = rect[0] * img.naturalWidth;
  const sy = rect[1] * img.naturalHeight;
  const sw = rect[2] * img.naturalWidth;
  const sh = rect[3] * img.naturalHeight;
  const tw = 420;
  const th = Math.max(1, Math.round(tw * (sh / sw)));

  const c = document.createElement('canvas');
  c.width = tw;
  c.height = th;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
  return c;
}

export default function DotMatrixHandsCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const fieldA = document.createElement('canvas');
    const fieldB = document.createElement('canvas');
    const fCtxA = fieldA.getContext('2d', { willReadFrequently: true });
    const fCtxB = fieldB.getContext('2d', { willReadFrequently: true });

    let W = 0;
    let H = 0;
    let step = 7;
    let rowStep = 14.35;
    let cols = 1;
    let rows = 1;
    let R = 3.2;
    let seeds = new Float32Array(1);
    let tiles = null;
    let rafId = 0;
    let destroyed = false;
    const t0 = performance.now();

    const setupGrid = () => {
      const host = canvas.parentElement;
      const rect = host ? host.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
      W = Math.max(320, Math.round(rect.width));
      H = Math.max(320, Math.round(rect.height));

      const DPR = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

      step = Math.max(5, W / 205);
      rowStep = step * 2.05;
      cols = Math.max(1, Math.ceil(W / step));
      rows = Math.max(1, Math.ceil(H / rowStep));
      R = step * 0.46;

      fieldA.width = cols;
      fieldA.height = rows;
      fieldB.width = cols;
      fieldB.height = rows;

      seeds = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          seeds[j * cols + i] = 0.55 * hash(i, j) + 0.45 * hash(j * 3.1, 7.7);
        }
      }
    };

    const drawHandIntoField = (fCtx, tile, isLeft, a, hw, hh, cy) => {
      const ph = isLeft ? 0 : Math.PI;
      const reach = (0.035 * Math.sin(a + ph) + 0.012 * Math.sin(2 * a + 1.3 + ph)) * W;
      const scale = 1 + 0.07 * Math.sin(a + 0.9 + ph);
      const rot = (isLeft ? 1 : -1) * 0.045 * Math.sin(a + 2.1 + ph);
      const x = isLeft ? reach - W * 0.045 : W - hw + W * 0.045 - reach;
      const pivotX = isLeft ? 0 : W;

      fCtx.save();
      fCtx.scale(cols / W, rows / H);
      fCtx.translate(pivotX, cy);
      fCtx.rotate(rot);
      fCtx.scale(scale, scale);
      fCtx.translate(-pivotX, -cy);
      fCtx.drawImage(tile, x, cy - hh / 2, hw, hh);
      fCtx.restore();
    };

    const render = (rawSec) => {
      if (destroyed) return;
      ctx.clearRect(0, 0, W, H);
      if (!tiles) return;

      const t = ((rawSec % LOOP) + LOOP) % LOOP;
      const a = (Math.PI * 2 * t) / LOOP;
      const isPortrait = H > W;
      const hw = W * (isPortrait ? 0.66 : 0.53);
      const hh = hw * ((0.4 * 1520) / (0.47 * 2688));
      const cy = H * (isPortrait ? 0.66 : 0.54);

      fCtxA.fillStyle = '#ffffff';
      fCtxA.fillRect(0, 0, cols, rows);
      drawHandIntoField(fCtxA, tiles.LA, true, a, hw, hh, cy);
      drawHandIntoField(fCtxA, tiles.RA, false, a, hw, hh, cy);

      fCtxB.fillStyle = '#ffffff';
      fCtxB.fillRect(0, 0, cols, rows);
      drawHandIntoField(fCtxB, tiles.LB, true, a, hw, hh, cy);
      drawHandIntoField(fCtxB, tiles.RB, false, a, hw, hh, cy);

      const dataA = fCtxA.getImageData(0, 0, cols, rows).data;
      const dataB = fCtxB.getImageData(0, 0, cols, rows).data;

      const mL = mixAt(t, 6.2, 14.6, 1.6);
      const mR = mixAt(t, 2.4, 10.4, 1.6);
      const tick = Math.floor(t * 7);

      const qWidth = isPortrait ? 0.44 : 0.235;
      const qCenterY = isPortrait ? 0.31 : 0.355;

      // Batch paths per quantised level (levels 1..4) for 60fps rendering
      const paths = [null, new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      const radii = [0, R * 0.38, R * LEVELS[2], R * LEVELS[3], R * LEVELS[4]];

      for (let j = 0; j < rows; j += 1) {
        const shift = hash(j, tick) > 0.965 ? Math.round((hash(tick, j) - 0.5) * 8) : 0;
        const py = (j + 0.5) * rowStep;
        const ey = (py / H - qCenterY) / 0.115;

        for (let i = 0; i < cols; i += 1) {
          const si = clamp(i - shift, 0, cols - 1);
          const m = i < cols / 2 ? mL : mR;
          const seed = seeds[j * cols + i];
          const useB = seed < m;
          const lum = (useB ? dataB : dataA)[(j * cols + si) * 4] / 255;

          let v = clamp((1 - lum - 0.16) / 0.42, 0, 1);
          if (v <= 0) continue;

          if (m > 0.001 && m < 0.999) {
            const frontDist = Math.abs(seed - m);
            if (frontDist < 0.12) {
              v *= frontDist / 0.12;
              if (hash(i + tick, j) <= 0.4) v *= 0.3;
            }
          }

          v *= 0.86 + 0.14 * Math.sin(t * 3.2 + seed * 40);

          const cx = Math.abs((i + 0.5) / cols - 0.5);
          v *= smooth(0.035, 0.11, cx);

          const ex = cx / qWidth;
          v *= smooth(0.85, 1.25, Math.hypot(ex, ey));

          let levelIdx = 0;
          for (let k = LEVELS.length - 1; k >= 1; k -= 1) {
            if (v >= LEVELS[k] - 0.13) {
              levelIdx = k;
              break;
            }
          }
          if (levelIdx === 0) continue;

          const px = (i + 0.5) * step;
          const rad = radii[levelIdx];
          paths[levelIdx].moveTo(px + rad, py);
          paths[levelIdx].arc(px, py, rad, 0, Math.PI * 2);
        }
      }

      ctx.fillStyle = '#0d0d0d';
      for (let k = 1; k < paths.length; k += 1) {
        ctx.fill(paths[k]);
      }
    };

    window.__render = render;
    setupGrid();

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (destroyed) return;
      tiles = {
        LA: sliceTile(img, SRC_RECTS.LA),
        RA: sliceTile(img, SRC_RECTS.RA),
        LB: sliceTile(img, SRC_RECTS.LB),
        RB: sliceTile(img, SRC_RECTS.RB),
      };
      const tickFrame = (now) => {
        if (destroyed) return;
        render((now - t0) / 1000);
        rafId = window.requestAnimationFrame(tickFrame);
      };
      rafId = window.requestAnimationFrame(tickFrame);
    };
    img.src = HAND_SHEET_URL;

    window.addEventListener('resize', setupGrid);

    return () => {
      destroyed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', setupGrid);
      if (window.__render === render) {
        delete window.__render;
      }
    };
  }, []);

  return <canvas id="dots" ref={canvasRef} className="af-dots-canvas" aria-hidden="true" />;
}
