import { useEffect } from 'react';
import {
  ArrowRight,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import DotMatrixHandsCanvas from './landing/DotMatrixHandsCanvas';
import HeroWorkbench from './landing/HeroWorkbench';
import PipelineSimulator from './landing/PipelineSimulator';
import InteractiveFeatureLab from './landing/InteractiveFeatureLab';

const HERO_TRUST_MARKS = [
  {
    name: 'HTTP/REST',
    path: 'M3 15c0-7 5-12 14-12-1 9-6 14-13 13l-1 2-2-1z',
  },
  {
    name: 'SSRF Guard',
    path: 'M10 1l8 4.5v9L10 19l-8-4.5v-9zM10 6l-4 2.3v4.4L10 15l4-2.3V8.3z',
  },
  {
    name: 'TTFB Stream',
    path: 'M1 5q4.5-3 9 0t9 0v3q-4.5 3-9 0t-9 0zm0 7q4.5-3 9 0t9 0v3q-4.5 3-9 0t-9 0z',
  },
  {
    name: 'JSON Diff',
    path: 'M10 1a9 9 0 110 18 9 9 0 010-18zm0 3a6 6 0 100 12 6 6 0 000-12zm0 3a3 3 0 110 6 3 3 0 010-6z',
  },
  {
    name: 'TypeScript',
    path: 'M1 17L7 6l3 5 3-7 6 13z',
  },
  {
    name: 'WebSockets',
    path: 'M10 1l9 4-9 4-9-4zm-9 8l9 4 9-4v3l-9 4-9-4zm0 5l9 4 9-4v2l-9 4-9-4z',
  },
];

export default function LandingPage({ onEnterStudio, onOpenPresetInStudio }) {
  useEffect(() => {
    const els = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-revealed'));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="af-landing">
      {/* ── Kindred-Crafted Dot-Matrix Hands Hero (Connection & Trust) ───── */}
      <section className="af-k-hero" aria-label="APIForge Connection and Trust Hero">
        <DotMatrixHandsCanvas />

        <nav className="af-k-nav" aria-label="Primary landing navigation">
          <a href="#top" className="af-k-brand">
            <svg width="16" height="18" viewBox="0 0 16 18" fill="currentColor" aria-hidden="true">
              <path d="M2 0h4v18H2zM7 9c3-1 5-4 6-9h3c-1 5-3 8-6 9 3 1 5 4 6 9h-3c-1-5-3-8-6-9z" />
            </svg>
            <span>APIForge</span>
          </a>

          <a href="#sandbox" className="af-k-nav-link">Live Wire</a>
          <a href="#architecture" className="af-k-nav-link">SSRF Trace</a>
          <a href="#capabilities" className="af-k-nav-link">Benchmarks</a>
          <a
            href="https://github.com/RishuV19/apiforge"
            target="_blank"
            rel="noreferrer"
            className="af-k-nav-link"
          >
            GitHub
          </a>
          <a href="#specs" className="af-k-nav-link">Verification</a>

          <button type="button" className="af-k-signin" onClick={onEnterStudio}>
            Open Studio
          </button>
        </nav>

        <div className="af-k-copy">
          <h1>
            <span className="af-k-mute">Trusted Connections.</span>
            <span>Verified on the Wire.</span>
          </h1>
          <p>
            We’re not building another wrapper. We’re building direct visibility into every live request.
          </p>
          <div className="af-k-cta-row">
            <div className="af-k-cta">
              <button type="button" className="af-k-cta-btn" onClick={onEnterStudio}>
                Join the workbench
              </button>
            </div>
            <a href="#sandbox" className="af-k-scroll-hint">
              Inspect live wire below ↓
            </a>
          </div>
        </div>

        <div className="af-k-logos" aria-label="Core protocols and reliability guarantees">
          {HERO_TRUST_MARKS.map((item) => (
            <div key={item.name} className="af-k-logo-item">
              <svg width="17" height="17" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path d={item.path} />
              </svg>
              <span>{item.name}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── Live Interactive Wire Workbench Preview ──────────────────────── */}
      <section className="af-lp-section" data-reveal>
        <div className="af-lp-container">
          <div className="af-lp-section-split">
            <div className="af-lp-section-head" style={{ marginBottom: 0 }}>
              <span className="af-lp-kicker">01 — LIVE WIRE WORKBENCH</span>
              <h2>Send live requests and inspect real telemetry without CORS blocks.</h2>
            </div>
            <p className="af-lp-section-sub">
              Executed in real time through <code>POST /api/proxy</code> with TTFB measurement,
              collapsible JSON trees, assertions, and TypeScript inference.
            </p>
          </div>
          <HeroWorkbench onOpenPresetInStudio={onOpenPresetInStudio} />
        </div>
      </section>

      {/* ── Interactive Pipeline & SSRF Simulator ────────────────────────── */}
      <PipelineSimulator />

      {/* ── Interactive 4-Tab Engineering Playground ─────────────────────── */}
      <InteractiveFeatureLab onEnterStudio={onEnterStudio} />

      {/* ── Verified Engineering Specs ───────────────────────────────────── */}
      <section id="specs" className="af-lp-section tinted" data-reveal>
        <div className="af-lp-container">
          <div className="af-lp-section-head">
            <span className="af-lp-kicker">04 — VERIFIED ENGINEERING</span>
            <h2>Built with pure modular engines, unit tests, and clean system boundaries.</h2>
          </div>

          <div className="af-lp-spec-grid">
            <div className="af-lp-spec-box">
              <h4><Layers size={15} /> Pure Engine &amp; Automated Verification</h4>
              <ul>
                <li>
                  <strong>11 / 11 Node Built-in Tests:</strong> Direct automated specs for{' '}
                  <code>validateTargetUrl</code>, <code>splitUrlAndQuery</code>,{' '}
                  <code>composeUrlWithParams</code>, <code>evaluateAssertions</code>,{' '}
                  <code>diffJson</code>, and <code>jsonToTypeScript</code>.
                </li>
                <li>
                  <strong>Local Dev &amp; Vercel Parity:</strong> The exact same{' '}
                  <code>api/proxy.js</code> handler runs as Vite middleware locally and as a Vercel
                  Serverless Function in production.
                </li>
              </ul>
            </div>

            <div className="af-lp-spec-box">
              <h4><ShieldCheck size={15} /> Security &amp; Ergonomics</h4>
              <ul>
                <li>
                  <strong>SSRF Guardrails:</strong> Cloud metadata IPs (<code>169.254.169.254</code>)
                  are blocked in all environments; loopback/RFC1918 ranges are blocked on Vercel.
                </li>
                <li>
                  <strong>Light Paper &amp; Carbon Studio:</strong> Toggle freely between bright
                  architectural Light Paper and high-contrast Carbon inside the Workbench.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <footer className="af-lp-footer">
        <div className="af-lp-container af-lp-footer-inner">
          <div>
            <strong>APIForge Studio</strong>
            <p>Zero-CORS HTTP workbench, SSRF-guarded relay, structural diff &amp; load runner.</p>
          </div>
          <div className="af-lp-footer-actions">
            <a
              href="https://github.com/RishuV19/apiforge"
              target="_blank"
              rel="noreferrer"
              className="af-lp-secondary-btn"
            >
              View Source on GitHub
            </a>
            <button type="button" className="af-lp-primary-btn" onClick={onEnterStudio}>
              Open Studio <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
