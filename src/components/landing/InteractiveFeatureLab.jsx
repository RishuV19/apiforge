import { useMemo, useState } from 'react';
import {
  Braces,
  Activity,
  GitCompare,
  Radio,
  Play,
  Plus,
  Trash2,
  ArrowUpRight,
} from 'lucide-react';
import {
  composeUrlWithParams,
  diffJson,
  executeRequest,
  interpolate,
  jsonToTypeScript,
  splitUrlAndQuery,
} from '../../lib/requestEngine';

const SAMPLE_V1 = {
  service: 'apiforge-relay',
  version: '1.0.0',
  region: 'iad1',
  limits: { maxBytes: 5242880, timeoutMs: 25000 },
  ssrfGuard: true,
};

const SAMPLE_V2 = {
  service: 'apiforge-relay',
  version: '1.1.0',
  region: 'iad1',
  limits: { maxBytes: 5242880, timeoutMs: 15000 },
  ssrfGuard: true,
  edgeCache: 'BYPASS',
};

const WS_FRAMES_SAMPLE = [
  { id: 1, dir: 'sys', time: '21:58:01', text: 'Connected to wss://ws.postman-echo.com/raw' },
  { id: 2, dir: 'out', time: '21:58:02', text: '{"event":"subscribe","channel":"telemetry"}' },
  { id: 3, dir: 'in', time: '21:58:02', text: '{"event":"subscribe","channel":"telemetry"}' },
  { id: 4, dir: 'out', time: '21:58:04', text: '{"event":"ping","seq":42}' },
  { id: 5, dir: 'in', time: '21:58:04', text: '{"event":"ping","seq":42}' },
];

export default function InteractiveFeatureLab({ onEnterStudio }) {
  const [tab, setTab] = useState('sync'); // 'sync' | 'load' | 'diff' | 'ws'

  // 1) Bi-directional URL <-> Params playground state
  const [syncUrl, setSyncUrl] = useState('https://api.github.com/users/{{githubUser}}/repos');
  const [syncParams, setSyncParams] = useState([
    { id: 'sp-1', key: 'sort', value: 'updated', enabled: true },
    { id: 'sp-2', key: 'per_page', value: '5', enabled: true },
  ]);
  const [githubUserVar, setGithubUserVar] = useState('RishuV19');

  const composedRawUrl = useMemo(() => composeUrlWithParams(syncUrl, syncParams), [syncUrl, syncParams]);
  const resolvedUrl = useMemo(
    () => interpolate(composedRawUrl, { githubUser: githubUserVar }),
    [composedRawUrl, githubUserVar]
  );

  const handleLabUrlEdit = (val) => {
    if (val.includes('?')) {
      const { base, params } = splitUrlAndQuery(val);
      setSyncUrl(base);
      setSyncParams(params);
    } else {
      setSyncUrl(val);
    }
  };

  // 2) Concurrent Burst Load Runner state
  const [reqTotal, setReqTotal] = useState(8);
  const [workersCount, setWorkersCount] = useState(4);
  const [benchRunning, setBenchRunning] = useState(false);
  const [benchStats, setBenchStats] = useState({
    samples: [
      { n: 1, ms: 42, ok: true },
      { n: 2, ms: 38, ok: true },
      { n: 3, ms: 54, ok: true },
      { n: 4, ms: 46, ok: true },
      { n: 5, ms: 61, ok: true },
      { n: 6, ms: 39, ok: true },
      { n: 7, ms: 44, ok: true },
      { n: 8, ms: 49, ok: true },
    ],
    avg: 46.6,
    p95: 61,
    rps: 18.2,
    isSample: true,
  });

  const runLiveBenchmark = async () => {
    if (benchRunning) return;
    setBenchRunning(true);
    const target = {
      method: 'GET',
      url: 'https://jsonplaceholder.typicode.com/todos/1',
      params: [],
      headers: [],
      bodyType: 'none',
      body: '',
      auth: { type: 'none' },
    };
    const results = [];
    const t0 = performance.now();
    let idx = 0;
    async function worker() {
      while (idx < reqTotal) {
        const current = idx++;
        const r = await executeRequest(target, 12000);
        results.push({ n: current + 1, ms: r.timing?.totalMs ?? 0, ok: r.ok });
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(workersCount, reqTotal) }, () => worker())
    );
    const wallMs = Math.max(1, performance.now() - t0);
    const sorted = results.map((r) => r.ms).sort((a, b) => a - b);
    const sum = sorted.reduce((a, b) => a + b, 0);
    setBenchStats({
      samples: results.sort((a, b) => a.n - b.n),
      avg: Math.round((sum / Math.max(1, sorted.length)) * 10) / 10,
      p95: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0,
      rps: Math.round((results.length / (wallMs / 1000)) * 10) / 10,
      isSample: false,
    });
    setBenchRunning(false);
  };

  // 3) Live Diff + TS Inference state
  const [payloadBText, setPayloadBText] = useState(JSON.stringify(SAMPLE_V2, null, 2));
  const diffResult = useMemo(() => {
    try {
      const parsedB = JSON.parse(payloadBText);
      return {
        diffs: diffJson(SAMPLE_V1, parsedB),
        ts: jsonToTypeScript(parsedB, 'RelayConfig'),
        error: null,
      };
    } catch (e) {
      return { diffs: [], ts: '// Fix JSON syntax to infer interfaces', error: e.message };
    }
  }, [payloadBText]);

  // 4) Interactive WebSocket frame composer preview
  const [wsFrames, setWsFrames] = useState(WS_FRAMES_SAMPLE);
  const [wsDraft, setWsDraft] = useState('{"event":"heartbeat","client":"landing-lab"}');

  const pushDemoWsFrame = (e) => {
    e.preventDefault();
    if (!wsDraft.trim()) return;
    const now = new Date().toISOString().slice(11, 19);
    setWsFrames((prev) => [
      { id: Date.now() + 1, dir: 'in', time: now, text: wsDraft },
      { id: Date.now(), dir: 'out', time: now, text: wsDraft },
      ...prev.slice(0, 7),
    ]);
  };

  const maxMs = Math.max(1, ...benchStats.samples.map((s) => s.ms));

  return (
    <section id="capabilities" className="af-lp-section" data-reveal>
      <div className="af-lp-container">
        <div className="af-lp-section-split">
          <div className="af-lp-section-head" style={{ marginBottom: 0 }}>
            <span className="af-lp-kicker">02 — INTERACTIVE ENGINEERING LAB</span>
            <h2>Four working modules you can test before opening the full IDE.</h2>
          </div>
          <button type="button" className="af-lp-secondary-btn" onClick={onEnterStudio}>
            Launch Full Workbench <ArrowUpRight size={14} />
          </button>
        </div>

        <div className="af-lab-shell">
          <div className="af-lab-nav" role="tablist" aria-label="Interactive feature demonstrations">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'sync'}
              className={`af-lab-tab${tab === 'sync' ? ' is-active' : ''}`}
              onClick={() => setTab('sync')}
            >
              <Braces size={15} />
              <div>
                <strong>Bi-Directional URL Sync</strong>
                <span>Query rows &amp; {'{{var}}'} interpolation</span>
              </div>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'load'}
              className={`af-lab-tab${tab === 'load' ? ' is-active' : ''}`}
              onClick={() => setTab('load')}
            >
              <Activity size={15} />
              <div>
                <strong>Concurrent Load Runner</strong>
                <span>Live worker pool &amp; P95 latency</span>
              </div>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'diff'}
              className={`af-lab-tab${tab === 'diff' ? ' is-active' : ''}`}
              onClick={() => setTab('diff')}
            >
              <GitCompare size={15} />
              <div>
                <strong>JSON Diff &amp; TS Codegen</strong>
                <span>Structural deltas &amp; AST types</span>
              </div>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ws'}
              className={`af-lab-tab${tab === 'ws' ? ' is-active' : ''}`}
              onClick={() => setTab('ws')}
            >
              <Radio size={15} />
              <div>
                <strong>WebSocket Frame Stream</strong>
                <span>Bidirectional wss:// inspection</span>
              </div>
            </button>
          </div>

          <div className="af-lab-stage">
            {tab === 'sync' && (
              <div className="af-lab-panel">
                <div className="af-lab-field">
                  <label htmlFor="lab-sync-url">Live URL (edit query string directly)</label>
                  <input
                    id="lab-sync-url"
                    name="labSyncUrl"
                    type="text"
                    value={composedRawUrl}
                    onChange={(e) => handleLabUrlEdit(e.target.value)}
                  />
                </div>

                <div className="af-lab-two-col">
                  <div className="af-lab-box">
                    <div className="af-lab-box-head">
                      <span>Query Parameters</span>
                      <button
                        type="button"
                        className="af-lab-mini-btn"
                        onClick={() =>
                          setSyncParams((prev) => [
                            ...prev,
                            { id: `sp-${Date.now()}`, key: 'type', value: 'owner', enabled: true },
                          ])
                        }
                      >
                        <Plus size={12} /> Add Param
                      </button>
                    </div>
                    {syncParams.map((p, idx) => (
                      <div key={p.id} className="af-lab-kv-row">
                        <input
                          id={`lab-pk-${p.id}`}
                          name={`lab-pk-${idx}`}
                          type="text"
                          value={p.key}
                          onChange={(e) =>
                            setSyncParams((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, key: e.target.value } : row))
                            )
                          }
                        />
                        <input
                          id={`lab-pv-${p.id}`}
                          name={`lab-pv-${idx}`}
                          type="text"
                          value={p.value}
                          onChange={(e) =>
                            setSyncParams((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, value: e.target.value } : row))
                            )
                          }
                        />
                        <button
                          type="button"
                          className="af-lab-del-btn"
                          aria-label="Delete param"
                          onClick={() => setSyncParams((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="af-lab-box">
                    <div className="af-lab-box-head">
                      <span>Environment Variable &amp; Resolved Wire URI</span>
                    </div>
                    <div className="af-lab-field">
                      <label htmlFor="lab-var-gh"><code>{'{{githubUser}}'}</code> value</label>
                      <input
                        id="lab-var-gh"
                        name="labGithubUser"
                        type="text"
                        value={githubUserVar}
                        onChange={(e) => setGithubUserVar(e.target.value)}
                      />
                    </div>
                    <div className="af-lab-resolved">
                      <span>Resolved Output:</span>
                      <code>{resolvedUrl}</code>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'load' && (
              <div className="af-lab-panel">
                <div className="af-lab-load-controls">
                  <div className="af-lab-slider">
                    <label htmlFor="lab-req-total">Requests: <strong>{reqTotal}</strong></label>
                    <input
                      id="lab-req-total"
                      name="labReqTotal"
                      type="range"
                      min={4}
                      max={16}
                      value={reqTotal}
                      onChange={(e) => setReqTotal(Number(e.target.value))}
                    />
                  </div>
                  <div className="af-lab-slider">
                    <label htmlFor="lab-workers">Workers: <strong>{workersCount}</strong></label>
                    <input
                      id="lab-workers"
                      name="labWorkers"
                      type="range"
                      min={1}
                      max={6}
                      value={workersCount}
                      onChange={(e) => setWorkersCount(Number(e.target.value))}
                    />
                  </div>
                  <button
                    type="button"
                    className="af-hw-send-btn"
                    onClick={runLiveBenchmark}
                    disabled={benchRunning}
                  >
                    <Play size={13} fill="currentColor" />
                    <span>{benchRunning ? 'Benchmarking...' : 'Run Live Benchmark'}</span>
                  </button>
                </div>

                <div className="af-lab-kpis">
                  <div><span>AVG LATENCY</span><strong>{benchStats.avg} ms</strong></div>
                  <div><span>P95 LATENCY</span><strong>{benchStats.p95} ms</strong></div>
                  <div><span>THROUGHPUT</span><strong>{benchStats.rps} req/s</strong></div>
                  <div>
                    <span>SOURCE</span>
                    <strong>{benchStats.isSample ? 'Baseline Sample' : 'Live /api/proxy'}</strong>
                  </div>
                </div>

                <div className="af-lab-histogram">
                  {benchStats.samples.map((s) => (
                    <div key={s.n} className="af-lab-bar-col" title={`#${s.n}: ${s.ms} ms`}>
                      <div
                        className={`af-lab-bar${s.ok ? '' : ' err'}`}
                        style={{ height: `${Math.max(10, (s.ms / maxMs) * 100)}%` }}
                      />
                      <span>#{s.n}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'diff' && (
              <div className="af-lab-panel">
                <div className="af-lab-two-col">
                  <div className="af-lab-box">
                    <div className="af-lab-box-head">
                      <span>Edit Candidate JSON (vs. Baseline v1.0)</span>
                      <button
                        type="button"
                        className="af-lab-mini-btn"
                        onClick={() => setPayloadBText(JSON.stringify(SAMPLE_V2, null, 2))}
                      >
                        Reset
                      </button>
                    </div>
                    <textarea
                      id="lab-json-diff-input"
                      name="labJsonDiffInput"
                      className="af-lab-textarea"
                      value={payloadBText}
                      onChange={(e) => setPayloadBText(e.target.value)}
                      spellCheck={false}
                    />
                    {diffResult.error && <div className="af-lab-err">JSON Error: {diffResult.error}</div>}
                  </div>

                  <div className="af-lab-box">
                    <div className="af-lab-box-head">
                      <span>Live diffJson() Deltas ({diffResult.diffs.length})</span>
                    </div>
                    <div className="af-lab-diff-list">
                      {diffResult.diffs.map((d, i) => (
                        <div key={i} className={`af-lab-diff-item ${d.type}`}>
                          <span className="af-lab-diff-tag">{d.type.toUpperCase()}</span>
                          <code>{d.path}</code>
                          {d.after !== undefined && <span>-&gt; {JSON.stringify(d.after)}</span>}
                        </div>
                      ))}
                    </div>
                    <div className="af-lab-box-head" style={{ marginTop: 10 }}>
                      <span>Inferred TypeScript (jsonToTypeScript)</span>
                    </div>
                    <pre className="af-lab-ts-pre">{diffResult.ts}</pre>
                  </div>
                </div>
              </div>
            )}

            {tab === 'ws' && (
              <div className="af-lab-panel">
                <form className="af-lab-ws-form" onSubmit={pushDemoWsFrame}>
                  <input
                    id="lab-ws-frame-input"
                    name="labWsFrame"
                    type="text"
                    value={wsDraft}
                    onChange={(e) => setWsDraft(e.target.value)}
                    aria-label="Simulate WebSocket frame payload"
                  />
                  <button type="submit" className="af-hw-send-btn">
                    Emit Echo Frame
                  </button>
                </form>

                <div className="af-lab-ws-stream">
                  {wsFrames.map((f) => (
                    <div key={f.id} className={`af-lab-ws-row ${f.dir}`}>
                      <span className="t">{f.time}</span>
                      <span className="d">{f.dir.toUpperCase()}</span>
                      <code>{f.text}</code>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
