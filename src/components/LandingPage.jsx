import { useEffect, useRef, useState } from 'react';
import EnergyFibresCanvas from './landing/EnergyFibresCanvas';
import ScrambleLine from './landing/ScrambleLine';
import { clamp, STORY_TRACKS, sToTau, tickScramble } from '../lib/fibreStory';

const BAR_METRICS = [
  { label: 'p50', pct: 86 },
  { label: 'p75', pct: 58 },
  { label: 'p90', pct: 36 },
  { label: 'p95', pct: 24 },
  { label: 'p99', pct: 14 },
];

const QUICK_ENDPOINTS = [
  {
    name: 'GitHub Profile',
    spec: 'GET · 18 ms',
    method: 'GET',
    url: 'https://api.github.com/users/RishuV19',
    headers: [{ id: 'ef-h1', key: 'Accept', value: 'application/vnd.github+json', enabled: true }],
  },
  {
    name: 'Open-Meteo Geo',
    spec: 'GET · 82 ms',
    method: 'GET',
    url: 'https://api.open-meteo.com/v1/forecast?latitude=28.6139&longitude=77.2090&current=temperature_2m',
    headers: [],
  },
  {
    name: 'JSONPlaceholder',
    spec: 'POST · 44 ms',
    method: 'POST',
    url: 'https://jsonplaceholder.typicode.com/posts',
    headers: [{ id: 'ef-h2', key: 'Content-Type', value: 'application/json', enabled: true }],
    bodyType: 'json',
    body: JSON.stringify({ title: 'APIForge Telemetry', source: 'ambrel-dashboard' }, null, 2),
  },
  {
    name: 'WebSocket Echo',
    spec: 'WSS · Live',
    method: 'GET',
    url: 'https://api.github.com/users/RishuV19/repos?sort=updated&per_page=5',
    headers: [],
  },
];

function GoldRingIcon() {
  return (
    <span className="ef-ring-icon" aria-hidden="true" />
  );
}

export default function LandingPage({ onEnterStudio, onOpenPresetInStudio }) {
  const [reducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
  const [webglOk] = useState(() => {
    if (typeof document === 'undefined') return true;
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2'));
    } catch {
      return false;
    }
  });

  const tauRef = useRef(3.2);
  const introSecRef = useRef(reducedMotion ? 10 : 0);

  const navRef = useRef(null);
  const heroRef = useRef(null);
  const heroEyebrowRef = useRef(null);
  const heroL1Ref = useRef(null);
  const heroL2Ref = useRef(null);
  const heroParaRef = useRef(null);
  const heroBtn1Ref = useRef(null);
  const heroBtn2Ref = useRef(null);

  const secBRef = useRef(null);
  const secBEyebrowRef = useRef(null);
  const secBL1Ref = useRef(null);
  const secBL2Ref = useRef(null);
  const secBParaRef = useRef(null);

  const secCRef = useRef(null);
  const secCEyebrowRef = useRef(null);
  const secCL1Ref = useRef(null);
  const secCL2Ref = useRef(null);

  const dashWrapRef = useRef(null);
  const scrollHintRef = useRef(null);

  const scrollToStoryS = (targetS) => {
    const k = 0.22 * window.innerHeight;
    window.scrollTo({ top: targetS * k, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    let rafId = 0;
    let sSm = 0;
    let lastNow = performance.now();
    const startMs = lastNow;
    let secBStart = null;
    let secCStart = null;

    const loop = (now) => {
      const dt = Math.min(80, Math.max(1, now - lastNow));
      lastNow = now;

      const introSec = reducedMotion ? 10 : (now - startMs) * 0.001;
      introSecRef.current = introSec;

      const k = Math.max(1, 0.22 * window.innerHeight);
      const targetS = clamp(window.scrollY / k, 0, 18);
      if (reducedMotion) {
        sSm = targetS;
      } else {
        sSm = targetS + (sSm - targetS) * Math.exp(-dt / 150);
      }

      const tau = sToTau(sSm);
      tauRef.current = tau;

      // ── Load Intro DOM Transitions ──────────────────────────────────────
      if (navRef.current) {
        const navA = reducedMotion ? 1 : clamp((introSec - 0.067) / (0.13 - 0.067), 0, 1);
        navRef.current.style.opacity = String(navA);
      }

      const heroScrT = reducedMotion ? 10 : introSec - 0.13;
      tickScramble(heroEyebrowRef.current, heroScrT, reducedMotion);
      tickScramble(heroL1Ref.current, heroScrT, reducedMotion);
      tickScramble(heroL2Ref.current, heroScrT - 0.27, reducedMotion);

      if (heroBtn1Ref.current) {
        const wProg = reducedMotion ? 1 : clamp((introSec - 0.83) / (1.13 - 0.83), 0, 1);
        const eased = 1 - Math.pow(1 - wProg, 3);
        const rightPct = (1 - eased) * 100;
        heroBtn1Ref.current.style.clipPath = `inset(0 ${rightPct}% 0 0 round 999px)`;
        heroBtn1Ref.current.style.opacity = wProg > 0 ? '1' : '0';
      }
      if (heroParaRef.current) {
        heroParaRef.current.style.opacity = String(reducedMotion ? 1 : clamp((introSec - 0.97) / (1.3 - 0.97), 0, 1));
      }
      if (heroBtn2Ref.current) {
        heroBtn2Ref.current.style.opacity = String(reducedMotion ? 1 : clamp((introSec - 1.17) / (1.3 - 1.17), 0, 1));
      }

      // ── Hero Exit (slides up 75% vh & fades out 3.6..3.95) ─────────────
      if (heroRef.current) {
        const hExit = STORY_TRACKS.heroExit(tau);
        heroRef.current.style.opacity = String(1 - hExit);
        heroRef.current.style.transform = `translate3d(0, calc(-50% - 125 * var(--u) - ${hExit * 75}vh), 0)`;
        heroRef.current.style.pointerEvents = hExit > 0.7 ? 'none' : 'auto';
      }

      if (scrollHintRef.current) {
        const hExit = STORY_TRACKS.heroExit(tau);
        scrollHintRef.current.style.opacity = String((1 - hExit) * 0.65);
      }

      // ── Section B (τ 4.8 scramble in, 7.0..7.9 slide up & fade) ─────────
      if (secBRef.current) {
        const bEnter = STORY_TRACKS.secBEnter(tau);
        const bExit = STORY_TRACKS.secBExit(tau);
        const bVis = bEnter * (1 - bExit);
        secBRef.current.style.opacity = String(bVis);
        secBRef.current.style.transform = `translate3d(0, calc(-50% + 66 * var(--u) - ${bExit * 65}vh), 0)`;

        if (tau >= 4.75 && secBStart === null) secBStart = now;
        if (tau < 4.5) secBStart = null;
        const bScr = reducedMotion ? 10 : secBStart !== null ? (now - secBStart) * 0.001 : -1;
        tickScramble(secBEyebrowRef.current, bScr, reducedMotion);
        tickScramble(secBL1Ref.current, bScr, reducedMotion);
        tickScramble(secBL2Ref.current, bScr - 0.27, reducedMotion);
        if (secBParaRef.current) {
          secBParaRef.current.style.opacity = String(reducedMotion ? 1 : clamp((bScr - 0.15) / 0.35, 0, 1));
        }
      }

      // ── Section C (τ 14.0 scramble in, 15.75..16.45 slide up & fade) ───
      if (secCRef.current) {
        const cEnter = STORY_TRACKS.secCEnter(tau);
        const cExit = STORY_TRACKS.secCExit(tau);
        const cVis = cEnter * (1 - cExit);
        secCRef.current.style.opacity = String(cVis);
        secCRef.current.style.transform = `translate3d(-50%, calc(-50% + 168 * var(--u) - ${cExit * 60}vh), 0)`;

        if (tau >= 13.95 && secCStart === null) secCStart = now;
        if (tau < 13.6) secCStart = null;
        const cScr = reducedMotion ? 10 : secCStart !== null ? (now - secCStart) * 0.001 : -1;
        tickScramble(secCEyebrowRef.current, cScr, reducedMotion);
        tickScramble(secCL1Ref.current, cScr, reducedMotion);
        tickScramble(secCL2Ref.current, cScr - 0.27, reducedMotion);
      }

      // ── Dashboard (rises out of radial iris τ 19.3..22.6, 48° -> 0°) ─────
      if (dashWrapRef.current) {
        const dp = STORY_TRACKS.dashEnter(tau);
        const slideVh = (1 - dp) * 62;
        const tiltDeg = (1 - dp) * 48;
        dashWrapRef.current.style.opacity = String(clamp(dp * 2.2, 0, 1));
        dashWrapRef.current.style.transform = `translate3d(-50%, calc(-50% + 34 * var(--u) + ${slideVh}vh), 0) perspective(calc(1400 * var(--u))) rotateX(${tiltDeg}deg)`;
        dashWrapRef.current.style.pointerEvents = dp > 0.35 ? 'auto' : 'none';
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  return (
    <div className="ef-page">
      {/* Scroll distance track: 18 story units * 0.22 * vh + 100vh */}
      <div id="track" className="ef-track" aria-hidden="true" />

      {/* Fixed full-screen stage */}
      <div id="stage" className="ef-stage">
        {webglOk && (
          <EnergyFibresCanvas
            tauRef={tauRef}
            introSecRef={introSecRef}
            reducedMotion={reducedMotion}
          />
        )}

        {/* Fixed Navigation */}
        <header ref={navRef} className="ef-nav">
          <button
            type="button"
            className="ef-nav-brand"
            onClick={() => scrollToStoryS(0)}
          >
            <svg width="24" height="20" viewBox="0 0 24 20" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="efGoldBars" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#f4d898" />
                  <stop offset="100%" stopColor="#c8913f" />
                </linearGradient>
              </defs>
              <path d="M5 17L10 3h3L8 17H5z" fill="url(#efGoldBars)" />
              <path d="M10.5 17L15.5 3h3L13.5 17h-3z" fill="url(#efGoldBars)" />
              <path d="M16 17L21 3h2.5l-5 14H16z" fill="url(#efGoldBars)" />
            </svg>
            <span>APIForge</span>
          </button>

          <nav className="ef-nav-links" aria-label="Story navigation">
            <button type="button" onClick={() => scrollToStoryS(2.1)}>WORKBENCH</button>
            <button type="button" onClick={() => scrollToStoryS(9.8)}>PROXIES +</button>
            <button type="button" onClick={() => scrollToStoryS(18.0)}>DASHBOARD</button>
            <a href="https://github.com/RishuV19/apiforge" target="_blank" rel="noreferrer">
              GITHUB
            </a>
          </nav>

          <button type="button" className="ef-nav-cta" onClick={onEnterStudio}>
            GET STARTED
          </button>
        </header>

        {/* Story Moment 1: Hero */}
        <section ref={heroRef} className="ef-block ef-hero" aria-label="Hero">
          <div className="ef-eyebrow">
            <GoldRingIcon />
            <span ref={heroEyebrowRef}><ScrambleLine text="WIRE INTELLIGENCE" /></span>
          </div>
          <h1>
            <span ref={heroL1Ref} className="ef-line"><ScrambleLine text="Next-Generation" /></span>
            <span ref={heroL2Ref} className="ef-line"><ScrambleLine text="API Networks" /></span>
          </h1>
          <p ref={heroParaRef}>
            A resilient platform for proxying, asserting and benchmarking endpoints in real time.
            Plan, inspect and scale live APIs without limits.
          </p>
          <div className="ef-btn-row">
            <button
              ref={heroBtn1Ref}
              type="button"
              className="ef-pill-white"
              onClick={onEnterStudio}
            >
              <span>GET STARTED</span>
              <span className="ef-plus-disc" aria-hidden="true">+</span>
            </button>
            <button
              ref={heroBtn2Ref}
              type="button"
              className="ef-pill-dark"
              onClick={() => scrollToStoryS(2.2)}
            >
              EXPLORE STORY
            </button>
          </div>
        </section>

        {/* Story Moment 2: Platform */}
        <section ref={secBRef} className="ef-block ef-sec-b" aria-label="About the platform">
          <div className="ef-eyebrow">
            <GoldRingIcon />
            <span ref={secBEyebrowRef}><ScrambleLine text="ABOUT THE PLATFORM" /></span>
          </div>
          <h2>
            <span ref={secBL1Ref} className="ef-line"><ScrambleLine text="One Workbench." /></span>
            <span ref={secBL2Ref} className="ef-line"><ScrambleLine text="Endless Wire Possibilities." /></span>
          </h2>
          <p ref={secBParaRef}>
            We unify CORS-free execution, SSRF guardrails and timing waterfalls into a single
            studio — so you can focus on shipping, not debugging plumbing.
          </p>
        </section>

        {/* Story Moment 3: Solution */}
        <section ref={secCRef} className="ef-block ef-sec-c" aria-label="The solution">
          <div className="ef-eyebrow centered">
            <GoldRingIcon />
            <span ref={secCEyebrowRef}><ScrambleLine text="THE SOLUTION" /></span>
          </div>
          <h2>
            <span ref={secCL1Ref} className="ef-line"><ScrambleLine text="The Future of API Debugging" /></span>
            <span ref={secCL2Ref} className="ef-line"><ScrambleLine text="Starts Here" /></span>
          </h2>
        </section>

        {/* Story Moment 4: Rising 3D Dashboard */}
        <section ref={dashWrapRef} className="ef-dashboard" aria-label="APIForge Studio Preview">
          <aside className="ef-dash-sidebar">
            <div className="ef-dash-sb-brand">
              <span className="ef-ring-icon" />
              <span>APIForge Studio</span>
            </div>
            <button type="button" className="ef-dash-nav-item is-active" onClick={onEnterStudio}>
              Dashboard
            </button>
            <button type="button" className="ef-dash-nav-item" onClick={onEnterStudio}>
              Proxy Relay
            </button>
            <button type="button" className="ef-dash-nav-item" onClick={onEnterStudio}>
              Assertions
            </button>
            <button type="button" className="ef-dash-nav-item" onClick={onEnterStudio}>
              Benchmarks
            </button>
            <button type="button" className="ef-dash-nav-item" onClick={onEnterStudio}>
              Settings
            </button>
          </aside>

          <div className="ef-dash-main">
            {/* Top Status Strip + Action */}
            <div className="ef-dash-top">
              <div className="ef-dash-kpis">
                <div className="ef-kpi-card">
                  <span>Proxied Calls</span>
                  <strong>19,270</strong>
                  <em className="ef-chip">99.4%</em>
                </div>
                <div className="ef-kpi-card">
                  <span>Median TTFB</span>
                  <strong>16.2 ms</strong>
                </div>
                <div className="ef-kpi-card">
                  <span>P95 Latency</span>
                  <strong>53.2 ms</strong>
                  <em className="ef-chip">Operations</em>
                </div>
                <div className="ef-kpi-card">
                  <span>Unit Specs</span>
                  <strong>11 / 11</strong>
                </div>
              </div>

              <div className="ef-payout-bar">
                <div>
                  <span>Serverless Edge Relay</span>
                  <strong>POST /api/proxy · 5 MB Cap</strong>
                </div>
                <button type="button" className="ef-payout-btn" onClick={onEnterStudio}>
                  Launch Full Studio →
                </button>
              </div>
            </div>

            {/* Bottom Cards */}
            <div className="ef-dash-grid">
              <div className="ef-dash-card">
                <div className="ef-card-head">
                  <span>Latency Percentile Curve</span>
                  <em>Apr 12–17 · Live</em>
                </div>
                <div className="ef-bars-chart">
                  {BAR_METRICS.map((b) => (
                    <div key={b.label} className="ef-bar-col">
                      <div className="ef-bar-3d" style={{ height: `${b.pct}%` }} />
                      <span>{b.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="ef-dash-card">
                <div className="ef-card-head">
                  <span>Recent Wire Traces</span>
                  <em>SSRF Guard On</em>
                </div>
                <div className="ef-news-list">
                  <div className="ef-news-item">
                    <strong>200 OK · api.github.com/users/RishuV19</strong>
                    <span>TTFB 14.3 ms · Download 1.3 ms · 3/3 Assertions Passed</span>
                  </div>
                  <div className="ef-news-item">
                    <strong>403 SSRF BLOCKED · 169.254.169.254</strong>
                    <span>validateTargetUrl() rejected link-local metadata target</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="ef-dash-opps">
              <div className="ef-card-head">
                <span>Live Endpoint Presets (click to open in Studio)</span>
              </div>
              <div className="ef-opp-grid">
                {QUICK_ENDPOINTS.map((ep) => (
                  <button
                    key={ep.name}
                    type="button"
                    className="ef-opp-tile"
                    onClick={() => onOpenPresetInStudio(ep)}
                  >
                    <strong>{ep.name}</strong>
                    <span>{ep.spec}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Scroll Prompt */}
        <button
          ref={scrollHintRef}
          type="button"
          className="ef-scroll-cue"
          onClick={() => scrollToStoryS(2.1)}
        >
          SCROLL TO EXPLORE STORY ↓
        </button>
      </div>
    </div>
  );
}
