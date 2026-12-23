import { useEffect, useRef } from 'react';

/**
 * Interactive architectural telemetry canvas rendered in crisp light ink/cobalt
 * lines on mineral paper (zero dark gradients). Animates live wire traces,
 * drifting data packets, and subtle pointer proximity illumination.
 */
export default function HeroWireCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const pointer = { x: -9999, y: -9999, active: false };

    const nodes = [
      { rx: 0.12, ry: 0.22, label: 'CLIENT' },
      { rx: 0.34, ry: 0.14, label: 'RESOLVE' },
      { rx: 0.56, ry: 0.26, label: 'SSRF_GUARD' },
      { rx: 0.78, ry: 0.16, label: 'EDGE_PROXY' },
      { rx: 0.91, ry: 0.34, label: 'UPSTREAM' },
      { rx: 0.22, ry: 0.48, label: 'ASSERT' },
      { rx: 0.68, ry: 0.52, label: 'TTFB_LOG' },
    ];

    const edges = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [0, 5],
      [5, 2],
      [2, 6],
      [6, 4],
    ];

    const packets = edges.map((edge, idx) => ({
      edgeIdx: idx,
      t: (idx * 0.19) % 1,
      speed: 0.0022 + (idx % 3) * 0.0007,
      color: idx % 3 === 0 ? '#047857' : '#1d4ed8',
    }));

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      // Subtle architectural coordinate crosshairs every 160px
      ctx.strokeStyle = 'rgba(17, 19, 24, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = 40; gx < width; gx += 160) {
        for (let gy = 40; gy < height; gy += 160) {
          const dist = pointer.active ? Math.hypot(pointer.x - gx, pointer.y - gy) : 999;
          const boost = dist < 180 ? (1 - dist / 180) * 0.16 : 0;
          ctx.strokeStyle = `rgba(29, 78, 216, ${0.07 + boost})`;
          ctx.beginPath();
          ctx.moveTo(gx - 5, gy);
          ctx.lineTo(gx + 5, gy);
          ctx.moveTo(gx, gy - 5);
          ctx.lineTo(gx, gy + 5);
          ctx.stroke();
        }
      }

      const pts = nodes.map((n) => {
        let x = n.rx * width;
        let y = n.ry * height;
        if (pointer.active) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 220 && dist > 1) {
            const push = ((220 - dist) / 220) * 8;
            x += (dx / dist) * push;
            y += (dy / dist) * push;
          }
        }
        return { x, y, label: n.label };
      });

      // Draw curved wire connections
      edges.forEach(([aIdx, bIdx]) => {
        const a = pts[aIdx];
        const b = pts[bIdx];
        const cx = (a.x + b.x) / 2;
        const cy = Math.min(a.y, b.y) - 26;

        const nearPointer =
          pointer.active &&
          Math.hypot(pointer.x - cx, pointer.y - cy) < 220;

        ctx.strokeStyle = nearPointer
          ? 'rgba(29, 78, 216, 0.24)'
          : 'rgba(17, 19, 24, 0.08)';
        ctx.lineWidth = nearPointer ? 1.5 : 1;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
      });

      // Draw node rings and labels
      pts.forEach((p) => {
        const dist = pointer.active ? Math.hypot(pointer.x - p.x, pointer.y - p.y) : 999;
        const hot = dist < 170;

        ctx.fillStyle = hot ? '#1d4ed8' : 'rgba(17, 19, 24, 0.28)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, hot ? 3.5 : 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = hot ? 'rgba(29, 78, 216, 0.28)' : 'rgba(17, 19, 24, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, hot ? 10 : 7, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '500 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = hot ? 'rgba(29, 78, 216, 0.8)' : 'rgba(82, 90, 106, 0.45)';
        ctx.fillText(p.label, p.x + 11, p.y + 3);
      });

      // Animate packets along quadratic wires
      if (!prefersReduced) {
        packets.forEach((pkt) => {
          pkt.t = (pkt.t + pkt.speed) % 1;
          const [aIdx, bIdx] = edges[pkt.edgeIdx];
          const a = pts[aIdx];
          const b = pts[bIdx];
          const cx = (a.x + b.x) / 2;
          const cy = Math.min(a.y, b.y) - 26;
          const t = pkt.t;
          const mt = 1 - t;
          const px = mt * mt * a.x + 2 * mt * t * cx + t * t * b.x;
          const py = mt * mt * a.y + 2 * mt * t * cy + t * t * b.y;

          ctx.fillStyle = pkt.color;
          ctx.beginPath();
          ctx.arc(px, py, 2.8, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = pkt.color === '#047857' ? 'rgba(4, 120, 87, 0.16)' : 'rgba(29, 78, 216, 0.16)';
          ctx.beginPath();
          ctx.arc(px, py, 7.5, 0, Math.PI * 2);
          ctx.fill();
        });

        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return <canvas ref={canvasRef} className="af-hero-canvas" aria-hidden="true" />;
}
