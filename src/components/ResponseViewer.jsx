import { useState, useMemo } from 'react';
import {
  Copy,
  Check,
  Zap,
  CheckCircle2,
  XCircle,
  GitCompare,
  Sparkles,
  Activity,
  FileCode2,
  Clock,
  AlertTriangle,
  Search,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import {
  diagnoseResponse,
  diffJson,
  executeRequest,
  formatBytes,
  jsonToTypeScript,
} from '../lib/requestEngine';

function highlightJsonLines(jsonString, query = '') {
  const q = query.trim().toLowerCase();
  const lines = jsonString.split('\n');
  return lines.map((line, i) => {
    const isMatch = q && line.toLowerCase().includes(q);
    const keyMatch = line.match(/^(\s*)"([^"]+)":(.*)$/);
    if (keyMatch) {
      const [, indent, key, rest] = keyMatch;
      return (
        <div key={i} className={`af-json-line${isMatch ? ' is-match' : ''}`}>
          <span className="af-ln">{i + 1}</span>
          <span>
            {indent}
            <span className="j-key">&quot;{key}&quot;</span>:
            <span className={classifyValueClass(rest)}>{rest}</span>
          </span>
        </div>
      );
    }
    return (
      <div key={i} className={`af-json-line${isMatch ? ' is-match' : ''}`}>
        <span className="af-ln">{i + 1}</span>
        <span className={classifyValueClass(line)}>{line}</span>
      </div>
    );
  });
}

function JsonTreeNode({ label, value, depth = 0 }) {
  const [open, setOpen] = useState(depth < 2);
  const isObj = value !== null && typeof value === 'object';

  if (!isObj) {
    const valClass =
      typeof value === 'string'
        ? 'j-str'
        : typeof value === 'number'
          ? 'j-num'
          : typeof value === 'boolean'
            ? 'j-bool'
            : 'j-null';
    return (
      <div className="af-tree-leaf" style={{ paddingLeft: depth * 14 }}>
        {label !== undefined && <span className="j-key">{label}: </span>}
        <span className={valClass}>{JSON.stringify(value)}</span>
      </div>
    );
  }

  const isArr = Array.isArray(value);
  const entries = isArr ? value.map((v, idx) => [String(idx), v]) : Object.entries(value);

  return (
    <div className="af-tree-branch">
      <button
        type="button"
        className="af-tree-toggle"
        style={{ paddingLeft: depth * 14 }}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        {label !== undefined && <span className="j-key">{label}: </span>}
        <span className="af-tree-meta">
          {isArr ? `Array(${entries.length})` : `Object(${entries.length})`}
        </span>
      </button>
      {open &&
        entries.map(([k, v]) => (
          <JsonTreeNode key={k} label={isArr ? `[${k}]` : k} value={v} depth={depth + 1} />
        ))}
    </div>
  );
}

function classifyValueClass(token) {
  const t = token.trim();
  if (t.startsWith('"')) return 'j-str';
  if (/^(true|false)/.test(t)) return 'j-bool';
  if (/^null/.test(t)) return 'j-null';
  if (/^-?\d/.test(t)) return 'j-num';
  return 'j-punc';
}

export default function ResponseViewer({
  request,
  resolvedRequest,
  response,
  prevResponse,
  assertionResults,
  sending,
  onAddAssertionsFromJson,
}) {
  const [resTab, setResTab] = useState('body');
  const [viewMode, setViewMode] = useState('pretty');
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);

  // Burst load runner state
  const [loadTotal, setLoadTotal] = useState(12);
  const [loadConc, setLoadConc] = useState(4);
  const [loadRunning, setLoadRunning] = useState(false);
  const [loadStats, setLoadStats] = useState(null);

  // Optional Gemini BYOK deep debug
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem('apiforge_gemini_key') || '');
  const [aiAnalysis, setAiAnalysis] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const parsedJson = useMemo(() => {
    if (!response?.body) return null;
    try {
      return JSON.parse(response.body);
    } catch {
      return null;
    }
  }, [response]);

  const prettyBody = useMemo(() => {
    if (!response?.body) return '';
    if (parsedJson !== null) return JSON.stringify(parsedJson, null, 2);
    return response.body;
  }, [response, parsedJson]);

  const matchCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !prettyBody) return 0;
    return prettyBody.split('\n').filter((l) => l.toLowerCase().includes(q)).length;
  }, [prettyBody, searchQuery]);

  const tsInterfaces = useMemo(() => {
    if (parsedJson === null) return '// Send a JSON response to infer TypeScript interfaces.';
    return jsonToTypeScript(parsedJson, 'ResponsePayload');
  }, [parsedJson]);

  const diagnostics = useMemo(() => diagnoseResponse(request, response), [request, response]);

  const jsonDiffs = useMemo(() => {
    if (!parsedJson || !prevResponse?.body) return null;
    try {
      const prevParsed = JSON.parse(prevResponse.body);
      return diffJson(prevParsed, parsedJson);
    } catch {
      return null;
    }
  }, [parsedJson, prevResponse]);

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const runBurstLoadTest = async () => {
    if (!resolvedRequest?.url || loadRunning) return;
    setLoadRunning(true);
    setLoadStats(null);

    const results = [];
    const startAll = performance.now();
    let idx = 0;

    async function worker() {
      while (idx < loadTotal) {
        const currentIdx = idx++;
        const r = await executeRequest(resolvedRequest, 15000);
        results.push({
          n: currentIdx + 1,
          status: r.status,
          ok: r.ok,
          ms: r.timing?.totalMs ?? 0,
        });
      }
    }

    const workers = Array.from({ length: Math.min(loadConc, loadTotal) }, () => worker());
    await Promise.all(workers);

    const wallMs = Math.max(1, performance.now() - startAll);
    const times = results.map((r) => r.ms).sort((a, b) => a - b);
    const sum = times.reduce((a, b) => a + b, 0);
    const p95Idx = Math.min(times.length - 1, Math.floor(times.length * 0.95));
    const errors = results.filter((r) => !r.ok || r.status === 0).length;

    setLoadStats({
      samples: results.sort((a, b) => a.n - b.n),
      min: times[0] ?? 0,
      max: times[times.length - 1] ?? 0,
      avg: Math.round((sum / Math.max(1, times.length)) * 10) / 10,
      p95: times[p95Idx] ?? 0,
      rps: Math.round((results.length / (wallMs / 1000)) * 10) / 10,
      errorRate: Math.round((errors / Math.max(1, results.length)) * 100),
      wallMs: Math.round(wallMs),
    });
    setLoadRunning(false);
  };

  const runGeminiExplain = async () => {
    if (!geminiKey.trim() || !response) return;
    localStorage.setItem('apiforge_gemini_key', geminiKey.trim());
    setAiLoading(true);
    setAiAnalysis('');
    try {
      const prompt = `You are an expert backend & API engineer. Analyze this HTTP exchange concisely in 4-5 bullet points (root cause if error, payload issues, performance notes, and suggested next test):\nMethod: ${request.method}\nURL: ${resolvedRequest.url}\nStatus: ${response.status} ${response.statusText}\nLatency: ${response.timing?.totalMs} ms\nResponse Body (truncated): ${(response.body || '').slice(0, 1800)}`;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        }
      );
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || data?.error?.message || 'No response from Gemini.';
      setAiAnalysis(text);
    } catch (e) {
      setAiAnalysis(`Gemini request failed: ${e.message}`);
    } finally {
      setAiLoading(false);
    }
  };

  const passedCount = assertionResults.filter((a) => a.pass).length;
  const headerEntries = Object.entries(response?.headers || {});

  return (
    <section className="af-pane af-response-pane" aria-label="Response inspector">
      {/* ── Status & Timing Header ───────────────────────────────────────── */}
      <div className="af-res-topbar">
        <div className="af-res-metrics">
          {response ? (
            <>
              <span
                className={`af-status-pill ${
                  response.status >= 200 && response.status < 300
                    ? 'good'
                    : response.status >= 400 || response.status === 0
                      ? 'bad'
                      : 'warn'
                }`}
              >
                {response.status ? `${response.status} ${response.statusText}` : response.statusText || 'ERROR'}
              </span>
              <span className="af-metric-pill" title={`TTFB ${response.timing?.ttfbMs ?? 0}ms · Download ${response.timing?.downloadMs ?? 0}ms`}>
                <Clock size={12} /> {response.timing?.totalMs ?? 0} ms
              </span>
              <span className="af-metric-pill">{formatBytes(response.sizeBytes)}</span>
              {assertionResults.length > 0 && (
                <span className={`af-metric-pill ${passedCount === assertionResults.length ? 'good' : 'bad'}`}>
                  Tests {passedCount}/{assertionResults.length}
                </span>
              )}
            </>
          ) : (
            <span className="af-res-idle-label">
              {sending ? 'Executing request via APIForge Proxy...' : 'Ready — press Send or Ctrl+Enter'}
            </span>
          )}
        </div>

        {response?.body && (
          <div className="af-res-actions">
            <button type="button" className="af-btn-subtle" onClick={() => handleCopy(prettyBody)}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        )}
      </div>

      {/* ── Response Tabs ────────────────────────────────────────────────── */}
      <div className="af-subtabs" role="tablist">
        <button
          type="button"
          className={`af-subtab${resTab === 'body' ? ' is-active' : ''}`}
          onClick={() => setResTab('body')}
        >
          Response
        </button>
        <button
          type="button"
          className={`af-subtab${resTab === 'headers' ? ' is-active' : ''}`}
          onClick={() => setResTab('headers')}
        >
          Headers {headerEntries.length > 0 && <span className="af-badge">{headerEntries.length}</span>}
        </button>
        <button
          type="button"
          className={`af-subtab${resTab === 'tests' ? ' is-active' : ''}`}
          onClick={() => setResTab('tests')}
        >
          Assertions {assertionResults.length > 0 && <span className="af-badge">{passedCount}/{assertionResults.length}</span>}
        </button>
        <button
          type="button"
          className={`af-subtab${resTab === 'diff' ? ' is-active' : ''}`}
          onClick={() => setResTab('diff')}
        >
          <GitCompare size={13} /> Diff {jsonDiffs ? <span className="af-badge">{jsonDiffs.length}</span> : null}
        </button>
        <button
          type="button"
          className={`af-subtab${resTab === 'types' ? ' is-active' : ''}`}
          onClick={() => setResTab('types')}
        >
          <Sparkles size={13} /> Types &amp; AI
        </button>
        <button
          type="button"
          className={`af-subtab${resTab === 'load' ? ' is-active' : ''}`}
          onClick={() => setResTab('load')}
        >
          <Activity size={13} /> Load Test
        </button>
      </div>

      {/* ── Response Content ─────────────────────────────────────────────── */}
      <div className="af-tab-body af-res-body">
        {resTab === 'body' && (
          !response ? (
            <div className="af-res-placeholder">
              <Zap size={28} strokeWidth={1.5} />
              <h3>Ready to inspect live APIs</h3>
              <p>
                Requests execute through APIForge&apos;s server-side proxy (<code>/api/proxy</code>), bypassing
                browser CORS blocks and measuring true TTFB &amp; payload size.
              </p>
            </div>
          ) : (
            <div className="af-res-viewer-wrap">
              <div className="af-view-bar">
                <div className="af-radio-pills">
                  <button type="button" className={viewMode === 'pretty' ? 'is-active' : ''} onClick={() => setViewMode('pretty')}>
                    Pretty
                  </button>
                  {parsedJson !== null && (
                    <button type="button" className={viewMode === 'tree' ? 'is-active' : ''} onClick={() => setViewMode('tree')}>
                      Tree
                    </button>
                  )}
                  <button type="button" className={viewMode === 'raw' ? 'is-active' : ''} onClick={() => setViewMode('raw')}>
                    Raw
                  </button>
                  <button type="button" className={viewMode === 'waterfall' ? 'is-active' : ''} onClick={() => setViewMode('waterfall')}>
                    Timing
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {(viewMode === 'pretty' || viewMode === 'raw') && (
                    <div className="af-res-search">
                      <Search size={12} />
                      <input
                        id="af-res-search"
                        name="resSearch"
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search body..."
                        aria-label="Search response body"
                      />
                      {searchQuery.trim() && <span className="af-match-count">{matchCount}</span>}
                    </div>
                  )}
                  {parsedJson !== null && (
                    <button
                      type="button"
                      className="af-btn-subtle"
                      onClick={() => onAddAssertionsFromJson(parsedJson)}
                    >
                      <CheckCircle2 size={13} /> Auto-Add Assertions
                    </button>
                  )}
                </div>
              </div>

              {response.error ? (
                <div className="af-error-card">
                  <AlertTriangle size={18} />
                  <div>
                    <strong>{response.statusText}</strong>
                    <p>{response.error}</p>
                  </div>
                </div>
              ) : viewMode === 'waterfall' ? (
                <div className="af-waterfall-card">
                  <div className="af-wf-row">
                    <span>Wait / TTFB (DNS + TLS + Server)</span>
                    <strong>{response.timing?.ttfbMs ?? 0} ms</strong>
                    <div className="af-wf-bar-track">
                      <div
                        className="af-wf-bar ttfb"
                        style={{
                          width: `${Math.min(100, ((response.timing?.ttfbMs ?? 0) / Math.max(1, response.timing?.totalMs ?? 1)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="af-wf-row">
                    <span>Content Download</span>
                    <strong>{response.timing?.downloadMs ?? 0} ms</strong>
                    <div className="af-wf-bar-track">
                      <div
                        className="af-wf-bar dl"
                        style={{
                          width: `${Math.min(100, ((response.timing?.downloadMs ?? 0) / Math.max(1, response.timing?.totalMs ?? 1)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="af-wf-row">
                    <span>Total Roundtrip</span>
                    <strong>{response.timing?.totalMs ?? 0} ms</strong>
                  </div>
                </div>
              ) : viewMode === 'tree' && parsedJson !== null ? (
                <div className="af-json-tree">
                  <JsonTreeNode value={parsedJson} />
                </div>
              ) : viewMode === 'raw' ? (
                <pre className="af-raw-pre">{response.body}</pre>
              ) : parsedJson !== null ? (
                <div className="af-json-code">{highlightJsonLines(prettyBody, searchQuery)}</div>
              ) : (
                <pre className="af-raw-pre">{response.body || '(Empty response body)'}</pre>
              )}
            </div>
          )
        )}

        {resTab === 'headers' && (
          headerEntries.length === 0 ? (
            <div className="af-empty-inline">No response headers available yet.</div>
          ) : (
            <table className="af-headers-table">
              <thead>
                <tr>
                  <th>Header</th>
                  <th>Value</th>
                </tr>
              </thead>
              <tbody>
                {headerEntries.map(([k, v]) => (
                  <tr key={k}>
                    <td><code>{k}</code></td>
                    <td><code>{v}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}

        {resTab === 'tests' && (
          assertionResults.length === 0 ? (
            <div className="af-empty-inline">
              No assertion results yet. Add rules in the request &quot;Tests&quot; tab and click Send.
            </div>
          ) : (
            <div className="af-assert-results">
              {assertionResults.map((r) => (
                <div key={r.id} className={`af-assert-res-card ${r.pass ? 'pass' : 'fail'}`}>
                  {r.pass ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                  <div className="af-assert-res-info">
                    <strong>{r.label}</strong>
                    <span>Actual: <code>{r.actual}</code></span>
                  </div>
                  <span className="af-assert-tag">{r.pass ? 'PASS' : 'FAIL'}</span>
                </div>
              ))}
            </div>
          )
        )}

        {resTab === 'diff' && (
          !jsonDiffs ? (
            <div className="af-empty-inline">
              <GitCompare size={15} />
              <span>Send this endpoint at least twice with JSON responses to diff payload changes.</span>
            </div>
          ) : jsonDiffs.length === 0 ? (
            <div className="af-diag-card good">
              <CheckCircle2 size={16} />
              <div>
                <strong>Identical JSON Payload</strong>
                <p>No structural or value differences compared to the previous response.</p>
              </div>
            </div>
          ) : (
            <div className="af-diff-list">
              {jsonDiffs.slice(0, 80).map((d, i) => (
                <div key={i} className={`af-diff-row ${d.type}`}>
                  <span className="af-diff-badge">{d.type.toUpperCase()}</span>
                  <code className="af-diff-path">{d.path}</code>
                  <div className="af-diff-vals">
                    {d.before !== undefined && <span className="old">- {JSON.stringify(d.before)}</span>}
                    {d.after !== undefined && <span className="new">+ {JSON.stringify(d.after)}</span>}
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {resTab === 'types' && (
          <div className="af-types-ai-wrap">
            <div className="af-diag-section">
              <h4>Automated Diagnostics</h4>
              {diagnostics.length === 0 ? (
                <div className="af-empty-inline">Send a request to inspect status, TTFB &amp; header health.</div>
              ) : (
                <div className="af-diag-list">
                  {diagnostics.map((d, i) => (
                    <div key={i} className={`af-diag-card ${d.level}`}>
                      <strong>{d.title}</strong>
                      <p>{d.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="af-diag-section">
              <div className="af-ts-head">
                <h4><FileCode2 size={14} /> Auto-Inferred TypeScript Interfaces</h4>
                <button type="button" className="af-btn-subtle" onClick={() => handleCopy(tsInterfaces)}>
                  <Copy size={12} /> Copy TS
                </button>
              </div>
              <pre className="af-raw-pre">{tsInterfaces}</pre>
            </div>

            <div className="af-diag-section">
              <h4><Sparkles size={14} /> Gemini AI Deep Explainer (Optional BYOK)</h4>
              <form
                className="af-gemini-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  runGeminiExplain();
                }}
              >
                <input
                  id="af-gemini-key"
                  name="geminiApiKey"
                  type="password"
                  autoComplete="off"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="Optional: Paste Gemini API Key (saved locally)"
                />
                <button
                  type="submit"
                  className="af-btn-subtle"
                  disabled={!geminiKey.trim() || !response || aiLoading}
                >
                  {aiLoading ? 'Analyzing...' : 'Explain Response'}
                </button>
              </form>
              {aiAnalysis && <pre className="af-raw-pre" style={{ marginTop: 10 }}>{aiAnalysis}</pre>}
            </div>
          </div>
        )}

        {resTab === 'load' && (
          <div className="af-load-panel">
            <div className="af-load-controls">
              <label htmlFor="af-load-total">
                Requests
                <input
                  id="af-load-total"
                  name="loadTotal"
                  type="number"
                  min={2}
                  max={50}
                  value={loadTotal}
                  onChange={(e) => setLoadTotal(Math.min(50, Math.max(2, Number(e.target.value) || 2)))}
                />
              </label>
              <label htmlFor="af-load-conc">
                Concurrency
                <input
                  id="af-load-conc"
                  name="loadConc"
                  type="number"
                  min={1}
                  max={10}
                  value={loadConc}
                  onChange={(e) => setLoadConc(Math.min(10, Math.max(1, Number(e.target.value) || 1)))}
                />
              </label>
              <button
                type="button"
                className="af-send-btn"
                disabled={!resolvedRequest?.url || loadRunning}
                onClick={runBurstLoadTest}
              >
                <Activity size={14} />
                <span>{loadRunning ? 'Running Burst...' : 'Run Benchmark'}</span>
              </button>
            </div>

            {loadStats ? (
              <>
                <div className="af-load-kpis">
                  <div className="af-kpi"><span>AVG</span><strong>{loadStats.avg} ms</strong></div>
                  <div className="af-kpi"><span>P95</span><strong>{loadStats.p95} ms</strong></div>
                  <div className="af-kpi"><span>MIN / MAX</span><strong>{loadStats.min} / {loadStats.max} ms</strong></div>
                  <div className="af-kpi"><span>THROUGHPUT</span><strong>{loadStats.rps} req/s</strong></div>
                  <div className="af-kpi"><span>ERROR RATE</span><strong style={{ color: loadStats.errorRate > 0 ? 'var(--bad)' : 'var(--good)' }}>{loadStats.errorRate}%</strong></div>
                </div>

                <div className="af-load-chart">
                  <div className="af-chart-title">Per-Request Latency Distribution ({loadStats.samples.length} runs in {loadStats.wallMs} ms)</div>
                  <div className="af-bars">
                    {loadStats.samples.map((s) => {
                      const pct = Math.max(6, (s.ms / Math.max(1, loadStats.max)) * 100);
                      return (
                        <div key={s.n} className="af-bar-col" title={`#${s.n}: ${s.status} (${s.ms} ms)`}>
                          <div
                            className={`af-bar-fill ${s.ok ? 'good' : 'bad'}`}
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="af-empty-inline">
                <Activity size={15} />
                <span>Benchmarks your active endpoint across concurrent workers and plots P95 &amp; throughput.</span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
