import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Play,
  ShieldCheck,
  Terminal,
  Activity,
  GitCompare,
  Braces,
  Radio,
  CheckCircle2,
  Clock,
  Layers,
  ExternalLink,
} from 'lucide-react';
import { executeRequest, formatBytes } from '../lib/requestEngine';

const SANDBOX_PRESETS = [
  {
    id: 'gh-user',
    label: 'GitHub Profile',
    method: 'GET',
    url: 'https://api.github.com/users/RishuV19',
    headers: [{ id: 'lp-h1', key: 'Accept', value: 'application/vnd.github+json', enabled: true }],
    bodyType: 'none',
    body: '',
  },
  {
    id: 'open-meteo',
    label: 'Open-Meteo Weather',
    method: 'GET',
    url: 'https://api.open-meteo.com/v1/forecast?latitude=28.6139&longitude=77.2090&current=temperature_2m,wind_speed_10m',
    headers: [],
    bodyType: 'none',
    body: '',
  },
  {
    id: 'post-create',
    label: 'POST JSON Resource',
    method: 'POST',
    url: 'https://jsonplaceholder.typicode.com/posts',
    headers: [{ id: 'lp-h2', key: 'Content-Type', value: 'application/json', enabled: true }],
    bodyType: 'json',
    body: JSON.stringify({ title: 'APIForge Telemetry Check', source: 'landing-sandbox', ok: true }, null, 2),
  },
];

function renderLightJsonPreview(body) {
  if (!body) return '';
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

export default function LandingPage({ onEnterStudio, onOpenPresetInStudio }) {
  const [selectedPresetId, setSelectedPresetId] = useState(SANDBOX_PRESETS[0].id);
  const [urlInput, setUrlInput] = useState(SANDBOX_PRESETS[0].url);
  const [method, setMethod] = useState(SANDBOX_PRESETS[0].method);
  const [sending, setSending] = useState(false);
  const [sandboxRes, setSandboxRes] = useState(null);

  const activePreset = useMemo(
    () => SANDBOX_PRESETS.find((p) => p.id === selectedPresetId) || SANDBOX_PRESETS[0],
    [selectedPresetId]
  );

  const runSandbox = async (presetOverride = null, urlOverride = null, methodOverride = null) => {
    const preset = presetOverride || activePreset;
    const targetUrl = (urlOverride ?? urlInput).trim();
    const targetMethod = methodOverride ?? method;
    if (!targetUrl) return;

    setSending(true);
    try {
      const res = await executeRequest({
        method: targetMethod,
        url: targetUrl,
        params: [],
        headers: preset.headers || [],
        bodyType: preset.bodyType || 'none',
        body: preset.body || '',
        auth: { type: 'none' },
      });
      setSandboxRes(res);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const preset = SANDBOX_PRESETS[0];
    executeRequest({
      method: preset.method,
      url: preset.url,
      params: [],
      headers: preset.headers || [],
      bodyType: preset.bodyType || 'none',
      body: preset.body || '',
      auth: { type: 'none' },
    }).then((res) => {
      if (!cancelled) setSandboxRes(res);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectPreset = (preset) => {
    setSelectedPresetId(preset.id);
    setUrlInput(preset.url);
    setMethod(preset.method);
    runSandbox(preset, preset.url, preset.method);
  };

  const formattedBody = useMemo(() => renderLightJsonPreview(sandboxRes?.body || ''), [sandboxRes]);
  const ttfb = sandboxRes?.timing?.ttfbMs ?? 0;
  const dl = sandboxRes?.timing?.downloadMs ?? 0;
  const total = Math.max(1, sandboxRes?.timing?.totalMs ?? 1);
  const ttfbPct = Math.min(100, Math.round((ttfb / total) * 100));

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

          <nav className="af-lp-links" aria-label="Landing sections">
            <a href="#sandbox">Live Sandbox</a>
            <a href="#capabilities">Capabilities</a>
            <a href="#architecture">Architecture</a>
            <a href="#specs">Verification</a>
          </nav>

          <div className="af-lp-nav-actions">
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

      {/* ── Hero Section + Live Interactive Sandbox ─────────────────────── */}
      <section id="top" className="af-lp-hero-band">
        <div className="af-lp-container af-lp-hero-grid">
          <div className="af-lp-hero-copy">
            <div className="af-lp-eyebrow">
              <span className="af-lp-dot" />
              <span>SERVERLESS EDGE PROXY · SSRF GUARDED · ZERO BLOAT</span>
            </div>

            <h1 className="af-lp-h1">
              Inspect, assert, and benchmark live APIs from one sharp workspace.
            </h1>

            <p className="af-lp-lead">
              APIForge pairs a full browser workbench with a hardened serverless relay. Measure true
              TTFB and payload download times, sync query params bi-directionally, diff JSON
              payloads, infer TypeScript interfaces, and stream WebSockets—with zero desktop install.
            </p>

            <div className="af-lp-cta-row">
              <button type="button" className="af-lp-primary-btn lg" onClick={onEnterStudio}>
                Launch APIForge Studio <ArrowRight size={15} />
              </button>
              <a href="#capabilities" className="af-lp-secondary-btn lg">
                Explore Architecture
              </a>
            </div>

            <dl className="af-lp-ledger">
              <div>
                <dt>Relay Runtime</dt>
                <dd>POST /api/proxy</dd>
              </div>
              <div>
                <dt>Response Guard</dt>
                <dd>SSRF + 5 MB Cap</dd>
              </div>
              <div>
                <dt>Unit Suite</dt>
                <dd>11 / 11 Passing</dd>
              </div>
              <div>
                <dt>Protocols</dt>
                <dd>HTTP/REST + WSS</dd>
              </div>
            </dl>
          </div>

          {/* ── Real Working Sandbox Widget ──────────────────────────────── */}
          <div id="sandbox" className="af-lp-sandbox">
            <div className="af-lp-sb-head">
              <div className="af-lp-sb-title">
                <Terminal size={14} />
                <span>Live Wire Sandbox</span>
              </div>
              <div className="af-lp-presets">
                {SANDBOX_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`af-lp-preset-btn${selectedPresetId === p.id ? ' is-active' : ''}`}
                    onClick={() => handleSelectPreset(p)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <form
              className="af-lp-sb-bar"
              onSubmit={(e) => {
                e.preventDefault();
                runSandbox();
              }}
            >
              <span className={`af-lp-method m-${method}`}>{method}</span>
              <input
                id="lp-sandbox-url"
                name="sandboxUrl"
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                aria-label="Live sandbox endpoint URL"
                spellCheck={false}
              />
              <button type="submit" className="af-lp-send-btn" disabled={sending}>
                <Play size={13} fill="currentColor" />
                <span>{sending ? 'Running...' : 'Send'}</span>
              </button>
            </form>

            <div className="af-lp-sb-metrics">
              {sandboxRes ? (
                <>
                  <span
                    className={`af-lp-status ${
                      sandboxRes.status >= 200 && sandboxRes.status < 300 ? 'good' : 'bad'
                    }`}
                  >
                    {sandboxRes.status || 'ERR'} {sandboxRes.statusText}
                  </span>
                  <span className="af-lp-stat">
                    <Clock size={12} /> {sandboxRes.timing?.totalMs ?? 0} ms
                  </span>
                  <span className="af-lp-stat">TTFB {ttfb} ms · DL {dl} ms</span>
                  <span className="af-lp-stat">{formatBytes(sandboxRes.sizeBytes)}</span>
                </>
              ) : (
                <span className="af-lp-stat">Executing live request...</span>
              )}
              <button
                type="button"
                className="af-lp-open-req-btn"
                onClick={() =>
                  onOpenPresetInStudio({
                    ...activePreset,
                    method,
                    url: urlInput.trim() || activePreset.url,
                  })
                }
              >
                Open in Studio <ArrowUpRight size={13} />
              </button>
            </div>

            {sandboxRes && (
              <div className="af-lp-waterfall-strip" aria-label="Timing waterfall bar">
                <div className="af-lp-wf-ttfb" style={{ width: `${ttfbPct}%` }} title={`TTFB ${ttfb} ms`} />
                <div className="af-lp-wf-dl" style={{ width: `${100 - ttfbPct}%` }} title={`Download ${dl} ms`} />
              </div>
            )}

            <pre className="af-lp-sb-body">
              {sandboxRes?.error
                ? `Error: ${sandboxRes.error}`
                : formattedBody
                  ? formattedBody.split('\n').slice(0, 16).join('\n')
                  : '// Waiting for live response...'}
            </pre>
          </div>
        </div>
      </section>

      {/* ── Capabilities Grid ────────────────────────────────────────────── */}
      <section id="capabilities" className="af-lp-section">
        <div className="af-lp-container">
          <div className="af-lp-section-head">
            <span className="af-lp-kicker">01 — WORKBENCH CAPABILITIES</span>
            <h2>Built around real HTTP mechanics, not decorative dashboards.</h2>
          </div>

          <div className="af-lp-bento">
            <article className="af-lp-card">
              <div className="af-lp-card-top">
                <span className="af-lp-card-num">01 / PROXY &amp; TIMING</span>
                <ShieldCheck size={16} />
              </div>
              <h3>SSRF-Guarded Serverless Relay</h3>
              <p>
                Every call routes cleanly through <code>/api/proxy</code> to bypass browser CORS
                restrictions while blocking cloud metadata IPs and private ranges in production,
                capping responses at 5 MB, and timing exact TTFB vs download durations.
              </p>
              <div className="af-lp-card-artifact">
                <div className="af-lp-mini-row">
                  <span>Metadata Guard</span>
                  <code>169.254.169.254 -&gt; BLOCKED</code>
                </div>
                <div className="af-lp-mini-row">
                  <span>Waterfall Metrics</span>
                  <code>ttfbMs · downloadMs · totalMs</code>
                </div>
              </div>
            </article>

            <article className="af-lp-card">
              <div className="af-lp-card-top">
                <span className="af-lp-card-num">02 / URL &amp; ENV SYNC</span>
                <Braces size={16} />
              </div>
              <h3>Bi-Directional Params &amp; Templates</h3>
              <p>
                Editing query rows updates the live URL string instantaneously and vice versa—even
                when URLs contain <code>{'{{environment}}'}</code> variables. Import raw{' '}
                <code>cURL</code> commands or export multi-language client code in one click.
              </p>
              <div className="af-lp-card-artifact">
                <div className="af-lp-mini-row">
                  <span>Template Input</span>
                  <code>{'https://api.github.com/users/{{githubUser}}'}</code>
                </div>
                <div className="af-lp-mini-row">
                  <span>Param Sync</span>
                  <code>splitUrlAndQuery &lt;-&gt; composeUrl</code>
                </div>
              </div>
            </article>

            <article className="af-lp-card">
              <div className="af-lp-card-top">
                <span className="af-lp-card-num">03 / ASSERTIONS, DIFF &amp; TYPES</span>
                <GitCompare size={16} />
              </div>
              <h3>Automated Verification &amp; Schema Inference</h3>
              <p>
                Validate status ranges, latency budgets, headers, and nested JSON paths. Inspect
                collapsible JSON trees, search payload lines, diff consecutive runs, and copy
                generated TypeScript interfaces straight into your codebase.
              </p>
              <div className="af-lp-card-artifact">
                <div className="af-lp-mini-badges">
                  <span className="pass"><CheckCircle2 size={12} /> status is 2xx</span>
                  <span className="pass"><CheckCircle2 size={12} /> latency &lt;= 1500ms</span>
                  <span className="info">interface ResponsePayload</span>
                </div>
              </div>
            </article>

            <article className="af-lp-card">
              <div className="af-lp-card-top">
                <span className="af-lp-card-num">04 / LOAD &amp; WEBSOCKETS</span>
                <Activity size={16} />
              </div>
              <h3>Burst Benchmarks &amp; Live WSS Frames</h3>
              <p>
                Stress-test endpoints with configurable worker concurrency (AVG, P95, req/s, and
                error-rate distribution charts) or switch to the WebSocket tab for bidirectional{' '}
                <code>wss://</code> frame streaming.
              </p>
              <div className="af-lp-card-artifact">
                <div className="af-lp-mini-bars" aria-hidden="true">
                  {[38, 52, 44, 68, 41, 49, 86, 46, 39, 54, 42, 48].map((h, i) => (
                    <span key={i} style={{ height: `${h}%` }} />
                  ))}
                </div>
                <div className="af-lp-mini-ws">
                  <Radio size={12} />
                  <span>WSS Frame Stream Ready</span>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ── Architecture Pipeline ────────────────────────────────────────── */}
      <section id="architecture" className="af-lp-section tinted">
        <div className="af-lp-container">
          <div className="af-lp-section-head">
            <span className="af-lp-kicker">02 — SYSTEM ARCHITECTURE</span>
            <h2>Clean separation between UI workbench, pure engine, and network relay.</h2>
          </div>

          <div className="af-lp-arch-flow">
            <div className="af-lp-arch-node">
              <span className="af-lp-node-tag">LAYER 01</span>
              <h4>React Workbench</h4>
              <p>Multi-tab HTTP &amp; WSS studio, Ctrl+K quick jump, resizable split panes, Light/Carbon themes.</p>
              <code>src/App.jsx · components/*</code>
            </div>
            <div className="af-lp-arch-arrow" aria-hidden="true">→</div>
            <div className="af-lp-arch-node">
              <span className="af-lp-node-tag">LAYER 02</span>
              <h4>Pure Request Engine</h4>
              <p>Variable resolution, bi-directional URL parsing, assertions, JSON diffing, TS typegen.</p>
              <code>src/lib/requestEngine.js</code>
            </div>
            <div className="af-lp-arch-arrow" aria-hidden="true">→</div>
            <div className="af-lp-arch-node">
              <span className="af-lp-node-tag">LAYER 03</span>
              <h4>SSRF-Guarded Relay</h4>
              <p>Vercel Node handler with IP/metadata blocklist, 5 MB limit, and high-res TTFB timing.</p>
              <code>api/proxy.js</code>
            </div>
            <div className="af-lp-arch-arrow" aria-hidden="true">→</div>
            <div className="af-lp-arch-node">
              <span className="af-lp-node-tag">LAYER 04</span>
              <h4>Upstream Targets</h4>
              <p>Public REST APIs, GraphQL endpoints, WebSocket streams, and localhost dev servers.</p>
              <code>HTTP/1.1 · HTTPS · WSS</code>
            </div>
          </div>
        </div>
      </section>

      {/* ── Verified Specs & Honest Engineering Scope ────────────────────── */}
      <section id="specs" className="af-lp-section">
        <div className="af-lp-container">
          <div className="af-lp-section-head">
            <span className="af-lp-kicker">03 — VERIFIED ENGINEERING</span>
            <h2>Tested logic, transparent boundaries.</h2>
          </div>

          <div className="af-lp-spec-grid">
            <div className="af-lp-spec-box">
              <h4><Layers size={15} /> Verified Modules &amp; Tooling</h4>
              <ul>
                <li><strong>11 / 11 Unit Tests:</strong> Node built-in <code>node --test</code> specs covering SSRF guards, proxy method errors, interpolation, bi-directional URL param parsing, assertions, diffing, and TypeScript generation.</li>
                <li><strong>Zero-Warning ESLint &amp; Vite 8 Build:</strong> Clean modular bundle (~292 kB JS) with localStorage collection &amp; environment persistence.</li>
                <li><strong>Browser &amp; Keyboard Ergonomics:</strong> Press <code>Ctrl+Enter</code> to send, <code>Ctrl+K</code> for Quick Jump, or drag the vertical split divider.</li>
              </ul>
            </div>

            <div className="af-lp-spec-box">
              <h4><ShieldCheck size={15} /> Scope &amp; Design Choices</h4>
              <ul>
                <li><strong>Zero Backend Lock-in:</strong> Collections, environments, and history stay local in your browser while live traffic runs through the stateless Vercel relay.</li>
                <li><strong>Dual Studio Themes:</strong> Switch cleanly between architectural Light Paper and Carbon modes inside the Studio header without visual bloat.</li>
                <li><strong>Open Source Inspection:</strong> Every line of the proxy, test suite, and UI components is readable on GitHub.</li>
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
            <p>Precision HTTP, WebSocket, assertion, and benchmark workbench.</p>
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
