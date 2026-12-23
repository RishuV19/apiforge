import { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck, ArrowRight, RotateCw, CheckCircle2, XCircle } from 'lucide-react';

const SCENARIOS = [
  {
    id: 'public-ok',
    label: 'Public GitHub Endpoint',
    url: 'https://api.github.com/users/RishuV19',
    blockedAt: null,
    status: '200 OK',
    ttfb: '16 ms',
    dl: '1.4 ms',
    rule: 'Allowed: HTTPS public host verified. Response capped at 5 MB.',
  },
  {
    id: 'metadata-ssrf',
    label: 'AWS / GCP Metadata IP',
    url: 'http://169.254.169.254/latest/meta-data/',
    blockedAt: 1,
    status: '403 SSRF BLOCKED',
    ttfb: '0.2 ms',
    dl: '0 ms',
    rule: 'validateTargetUrl() rejected link-local cloud metadata host (always blocked).',
  },
  {
    id: 'private-vpc',
    label: 'Private Loopback (Hosted Prod)',
    url: 'http://127.0.0.1:5432/internal-health',
    blockedAt: 1,
    status: '403 SSRF BLOCKED',
    ttfb: '0.2 ms',
    dl: '0 ms',
    rule: 'VERCEL === "1" guard rejected private/loopback IPv4 before socket dial.',
  },
  {
    id: 'weather-ok',
    label: 'Open-Meteo Telemetry API',
    url: 'https://api.open-meteo.com/v1/forecast?latitude=28.61&longitude=77.20',
    blockedAt: null,
    status: '200 OK',
    ttfb: '78 ms',
    dl: '0.9 ms',
    rule: 'Allowed: Public TLS handshake completed; TTFB and body stream measured.',
  },
];

const STAGES = [
  { step: '01', name: 'Variable Resolve', file: 'resolveRequest()' },
  { step: '02', name: 'SSRF & IP Guard', file: 'validateTargetUrl()' },
  { step: '03', name: 'Edge Fetch & Timing', file: 'api/proxy.js' },
  { step: '04', name: '5 MB Cap & Output', file: 'timing + body' },
];

export default function PipelineSimulator() {
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const [activeStage, setActiveStage] = useState(3);

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];

  useEffect(() => {
    const targetMax = scenario.blockedAt !== null ? scenario.blockedAt : 3;
    const timers = [];
    for (let i = 0; i <= targetMax; i += 1) {
      timers.push(
        window.setTimeout(() => {
          setActiveStage(i);
        }, i * 240)
      );
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [scenarioId, scenario.blockedAt]);

  const selectScenario = (id) => {
    setActiveStage(0);
    setScenarioId(id);
  };

  return (
    <section id="architecture" className="af-lp-section tinted" data-reveal>
      <div className="af-lp-container">
        <div className="af-lp-section-split">
          <div className="af-lp-section-head" style={{ marginBottom: 0 }}>
            <span className="af-lp-kicker">02 — INTERACTIVE PACKET TRACE</span>
            <h2>Inspect how every request clears the SSRF-guarded serverless relay.</h2>
          </div>
          <p className="af-lp-section-sub">
            Select a target payload below to trace live packet inspection across{' '}
            <code>requestEngine.js</code> and <code>api/proxy.js</code>.
          </p>
        </div>

        <div className="af-ps-wrap">
          <div className="af-ps-scenarios" role="tablist" aria-label="Proxy security scenarios">
            {SCENARIOS.map((s) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={scenarioId === s.id}
                className={`af-ps-btn${scenarioId === s.id ? ' is-active' : ''}`}
                onClick={() => selectScenario(s.id)}
              >
                {s.blockedAt !== null ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />}
                <span>{s.label}</span>
              </button>
            ))}
            <button
              type="button"
              className="af-ps-replay"
              onClick={() => {
                setActiveStage(0);
                window.setTimeout(() => setActiveStage(scenario.blockedAt ?? 3), 120);
              }}
              title="Replay packet trace"
            >
              <RotateCw size={13} /> Replay Trace
            </button>
          </div>

          <div className="af-ps-target-bar">
            <span className="af-ps-label">TARGET</span>
            <code>{scenario.url}</code>
            <span className={`af-lp-status ${scenario.blockedAt !== null ? 'bad' : 'good'}`}>
              {scenario.status}
            </span>
          </div>

          <div className="af-ps-stages">
            {STAGES.map((st, idx) => {
              const isBlockedHere = scenario.blockedAt === idx && activeStage >= idx;
              const isSkipped = scenario.blockedAt !== null && idx > scenario.blockedAt;
              const isPassed = !isSkipped && !isBlockedHere && activeStage >= idx;

              return (
                <div key={st.step} className="af-ps-stage-cell">
                  <div
                    className={`af-ps-node ${
                      isBlockedHere
                        ? 'is-blocked'
                        : isPassed
                          ? 'is-passed'
                          : isSkipped
                            ? 'is-skipped'
                            : ''
                    }`}
                  >
                    <div className="af-ps-node-top">
                      <span className="af-lp-node-tag">STAGE {st.step}</span>
                      {isBlockedHere ? (
                        <XCircle size={14} />
                      ) : isPassed ? (
                        <CheckCircle2 size={14} />
                      ) : null}
                    </div>
                    <h4>{st.name}</h4>
                    <code>{st.file}</code>
                  </div>
                  {idx < STAGES.length - 1 && (
                    <div className={`af-ps-link${activeStage > idx && scenario.blockedAt !== idx ? ' is-lit' : ''}`}>
                      <ArrowRight size={15} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="af-ps-footer">
            <div className="af-ps-rule">
              <strong>Guard Decision:</strong> <span>{scenario.rule}</span>
            </div>
            <div className="af-ps-timing">
              <span>TTFB: <strong>{scenario.ttfb}</strong></span>
              <span>DL: <strong>{scenario.dl}</strong></span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
