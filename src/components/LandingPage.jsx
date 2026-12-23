import { useEffect } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Layers,
  ShieldCheck,
  Keyboard,
  Terminal,
} from 'lucide-react';
import HeroWireCanvas from './landing/HeroWireCanvas';
import HeroWorkbench from './landing/HeroWorkbench';
import PipelineSimulator from './landing/PipelineSimulator';
import InteractiveFeatureLab from './landing/InteractiveFeatureLab';

const CAPABILITY_TICKER = [
  'POST /api/proxy',
  'SSRF IP & Metadata Guard',
  'TTFB + Download Waterfall',
  'Bi-Directional Query Sync',
  'Collapsible JSON Tree',
  'JSON Structural Diff',
  'TypeScript Interface Inference',
  'Concurrent Worker Benchmarks',
  'WebSocket wss:// Stream',
  'cURL Import & Multi-Lang Export',
  'Ctrl+K Command Palette',
  '11/11 Node Built-in Tests',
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
      { threshold: 0.12 }
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="af-landing">
      {/* ── Sticky Navigation ───────────────────────────────────────────── */}
      <header className="af-lp-nav">
        <div className="af-lp-container af-lp-nav-inner">
          <a href="#top" className="af-lp-brand">
            <span className="af-lp-mark" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                <path d="M4 7h8l4 5-4 5H4l4-5-4-5Z" fill="currentColor" />
                <path d="M14 7h6v2h-6V7Zm2 8h4v2h-4v-2Z" fill="currentColor" opacity="0.65" />
              </svg>
            </span>
            <span className="af-lp-wordmark">APIForge</span>
            <span className="af-lp-ver">v1.0</span>
          </a>

          <nav className="af-lp-links" aria-label="Landing navigation">
            <a href="#sandbox">Wire Studio</a>
            <a href="#architecture">Packet Trace</a>
            <a href="#capabilities">Interactive Lab</a>
            <a href="#specs">Engineering</a>
          </nav>

          <div className="af-lp-nav-actions">
            <span className="af-lp-status-chip">
              <span className="af-lp-dot" /> Relay Ready
            </span>
            <a
              href="https://github.com/RishuV19/apiforge"
              target="_blank"
              rel="noreferrer"
              className="af-lp-ghost-btn"
            >
              GitHub <ExternalLink size={13} />
            </a>
            <button type="button" className="af-lp-primary-btn" onClick={onEnterStudio}>
              Open Studio <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* ── Dynamic Architectural Hero + Full Interactive Workbench ──────── */}
      <section id="top" className="af-hero-stage">
        <HeroWireCanvas />

        <div className="af-lp-container af-hero-inner">
          <div className="af-hero-center">
            <div className="af-hero-badges">
              <span className="af-lp-eyebrow">
                <span className="af-lp-dot" />
                <span>ZERO-CORS EDGE RELAY</span>
              </span>
              <span className="af-hero-bracket">[ HTTP / REST · WSS · BENCHMARKS ]</span>
            </div>

            <h1 className="af-hero-title">
              Ship faster when you can <span>inspect every byte</span> on the wire.
            </h1>

            <p className="af-hero-sub">
              A keyboard-first API workbench powered by a hardened serverless relay. Execute live
              HTTP requests without CORS blocks, inspect TTFB vs. download timing, run assertions,
              diff JSON schemas, and benchmark concurrency right from your browser.
            </p>

            <div className="af-hero-actions">
              <button type="button" className="af-lp-primary-btn lg" onClick={onEnterStudio}>
                Launch Full Studio <ArrowRight size={15} />
              </button>
              <a href="#architecture" className="af-lp-secondary-btn lg">
                Trace Packet Security
              </a>
              <span className="af-hero-kbd-hint">
                <Keyboard size={14} /> Press <code>Ctrl + K</code> inside Studio
              </span>
            </div>
          </div>

          <HeroWorkbench onOpenPresetInStudio={onOpenPresetInStudio} />
        </div>
      </section>

      {/* ── Architectural Telemetry Ticker ───────────────────────────────── */}
      <div className="af-ticker-band" aria-label="Supported engineering primitives">
        <div className="af-ticker-track">
          {[...CAPABILITY_TICKER, ...CAPABILITY_TICKER].map((item, idx) => (
            <span key={idx} className="af-ticker-item">
              <Terminal size={12} />
              <span>{item}</span>
            </span>
          ))}
        </div>
      </div>

      {/* ── Interactive Pipeline & SSRF Simulator ────────────────────────── */}
      <PipelineSimulator />

      {/* ── Interactive 4-Tab Engineering Playground ─────────────────────── */}
      <InteractiveFeatureLab onEnterStudio={onEnterStudio} />

      {/* ── Verified Engineering Specs ───────────────────────────────────── */}
      <section id="specs" className="af-lp-section tinted" data-reveal>
        <div className="af-lp-container">
          <div className="af-lp-section-head">
            <span className="af-lp-kicker">03 — VERIFIED ENGINEERING</span>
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
