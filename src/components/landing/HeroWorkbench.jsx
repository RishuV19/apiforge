import { useEffect, useMemo, useState } from 'react';
import {
  Play,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  XCircle,
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  Braces,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  evaluateAssertions,
  executeRequest,
  formatBytes,
  jsonToTypeScript,
} from '../../lib/requestEngine';

const HERO_PRESETS = [
  {
    id: 'gh-user',
    label: 'GitHub Profile',
    method: 'GET',
    url: 'https://api.github.com/users/RishuV19',
    headers: [{ id: 'hw-h1', key: 'Accept', value: 'application/vnd.github+json', enabled: true }],
    bodyType: 'none',
    body: '',
    assertions: [
      { id: 'hw-a1', type: 'status', operator: '2xx', expected: '', enabled: true },
      { id: 'hw-a2', type: 'latency', operator: 'lte', expected: '2000', enabled: true },
      { id: 'hw-a3', type: 'jsonpath', target: 'login', operator: 'exists', expected: '', enabled: true },
    ],
  },
  {
    id: 'open-meteo',
    label: 'Open-Meteo Weather',
    method: 'GET',
    url: 'https://api.open-meteo.com/v1/forecast?latitude=28.6139&longitude=77.2090&current=temperature_2m,wind_speed_10m',
    headers: [],
    bodyType: 'none',
    body: '',
    assertions: [
      { id: 'hw-a4', type: 'status', operator: '2xx', expected: '', enabled: true },
      { id: 'hw-a5', type: 'jsonpath', target: 'current.temperature_2m', operator: 'exists', expected: '', enabled: true },
    ],
  },
  {
    id: 'post-create',
    label: 'POST Resource',
    method: 'POST',
    url: 'https://jsonplaceholder.typicode.com/posts',
    headers: [{ id: 'hw-h2', key: 'Content-Type', value: 'application/json', enabled: true }],
    bodyType: 'json',
    body: JSON.stringify({ title: 'APIForge Live Wire', service: 'edge-proxy', ok: true }, null, 2),
    assertions: [
      { id: 'hw-a6', type: 'status', operator: '2xx', expected: '', enabled: true },
      { id: 'hw-a7', type: 'jsonpath', target: 'id', operator: 'exists', expected: '', enabled: true },
    ],
  },
];

function MiniJsonTree({ label, value, depth = 0 }) {
  const [open, setOpen] = useState(depth < 1);
  const isObj = value !== null && typeof value === 'object';

  if (!isObj) {
    const cls =
      typeof value === 'string'
        ? 'lp-j-str'
        : typeof value === 'number'
          ? 'lp-j-num'
          : typeof value === 'boolean'
            ? 'lp-j-bool'
            : 'lp-j-null';
    return (
      <div className="af-hw-tree-leaf" style={{ paddingLeft: depth * 14 }}>
        {label !== undefined && <span className="lp-j-key">{label}: </span>}
        <span className={cls}>{JSON.stringify(value)}</span>
      </div>
    );
  }

  const isArr = Array.isArray(value);
  const entries = isArr ? value.map((v, i) => [String(i), v]) : Object.entries(value);

  return (
    <div className="af-hw-tree-branch">
      <button
        type="button"
        className="af-hw-tree-btn"
        style={{ paddingLeft: depth * 14 }}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        {label !== undefined && <span className="lp-j-key">{label}: </span>}
        <span className="af-hw-tree-meta">
          {isArr ? `Array(${entries.length})` : `Object(${entries.length})`}
        </span>
      </button>
      {open &&
        entries.slice(0, 24).map(([k, v]) => (
          <MiniJsonTree key={k} label={isArr ? `[${k}]` : k} value={v} depth={depth + 1} />
        ))}
    </div>
  );
}

export default function HeroWorkbench({ onOpenPresetInStudio }) {
  const [presetId, setPresetId] = useState(HERO_PRESETS[0].id);
  const [urlInput, setUrlInput] = useState(HERO_PRESETS[0].url);
  const [sending, setSending] = useState(false);
  const [response, setResponse] = useState(null);
  const [activeViewTab, setActiveViewTab] = useState('tree'); // 'tree' | 'raw' | 'assertions' | 'types'
  const [copiedTs, setCopiedTs] = useState(false);

  const preset = useMemo(
    () => HERO_PRESETS.find((p) => p.id === presetId) || HERO_PRESETS[0],
    [presetId]
  );

  const runLiveRequest = async (targetPreset = preset, targetUrl = urlInput) => {
    const cleanUrl = (targetUrl || '').trim();
    if (!cleanUrl) return;
    setSending(true);
    try {
      const res = await executeRequest({
        method: targetPreset.method,
        url: cleanUrl,
        params: [],
        headers: targetPreset.headers || [],
        bodyType: targetPreset.bodyType || 'none',
        body: targetPreset.body || '',
        auth: { type: 'none' },
      });
      setResponse(res);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const initial = HERO_PRESETS[0];
    executeRequest({
      method: initial.method,
      url: initial.url,
      params: [],
      headers: initial.headers,
      bodyType: initial.bodyType,
      body: initial.body,
      auth: { type: 'none' },
    }).then((res) => {
      if (!cancelled) setResponse(res);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectPreset = (p) => {
    setPresetId(p.id);
    setUrlInput(p.url);
    runLiveRequest(p, p.url);
  };

  const parsedJson = useMemo(() => {
    if (!response?.body) return null;
    try {
      return JSON.parse(response.body);
    } catch {
      return null;
    }
  }, [response]);

  const assertionResults = useMemo(() => {
    if (!response) return [];
    return evaluateAssertions(preset.assertions || [], response);
  }, [preset, response]);

  const tsCode = useMemo(() => {
    if (!parsedJson) return '// Execute a JSON endpoint to inspect inferred TypeScript types.';
    return jsonToTypeScript(parsedJson, 'ApiPayload');
  }, [parsedJson]);

  const ttfb = response?.timing?.ttfbMs ?? 0;
  const dl = response?.timing?.downloadMs ?? 0;
  const total = Math.max(1, response?.timing?.totalMs ?? 1);
  const ttfbPct = Math.min(100, Math.round((ttfb / total) * 100));
  const passedCount = assertionResults.filter((a) => a.pass).length;

  return (
    <div id="sandbox" className="af-hw-frame">
      {/* Window Title Chrome */}
      <div className="af-hw-chrome">
        <div className="af-hw-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="af-hw-presets">
          {HERO_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`af-hw-preset${presetId === p.id ? ' is-active' : ''}`}
              onClick={() => selectPreset(p)}
            >
              <span className={`af-hw-m-tag m-${p.method}`}>{p.method}</span>
              <span>{p.label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="af-hw-studio-link"
          onClick={() =>
            onOpenPresetInStudio({
              ...preset,
              url: urlInput.trim() || preset.url,
            })
          }
        >
          Open in Full Studio <ArrowUpRight size={13} />
        </button>
      </div>

      {/* Live Request Bar */}
      <form
        className="af-hw-url-bar"
        onSubmit={(e) => {
          e.preventDefault();
          runLiveRequest();
        }}
      >
        <span className={`af-lp-method m-${preset.method}`}>{preset.method}</span>
        <input
          id="lp-hero-url"
          name="heroSandboxUrl"
          type="text"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          aria-label="Live Hero Endpoint URL"
          spellCheck={false}
        />
        <button type="submit" className="af-hw-send-btn" disabled={sending}>
          <Play size={13} fill="currentColor" />
          <span>{sending ? 'Executing...' : 'Send Live'}</span>
        </button>
      </form>

      {/* Live Telemetry + Sub-Tabs Bar */}
      <div className="af-hw-telemetry-row">
        <div className="af-hw-tabs" role="tablist" aria-label="Hero workbench output views">
          <button
            type="button"
            role="tab"
            aria-selected={activeViewTab === 'tree'}
            className={activeViewTab === 'tree' ? 'is-active' : ''}
            onClick={() => setActiveViewTab('tree')}
          >
            <Braces size={12} /> Interactive Tree
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeViewTab === 'raw'}
            className={activeViewTab === 'raw' ? 'is-active' : ''}
            onClick={() => setActiveViewTab('raw')}
          >
            Raw JSON
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeViewTab === 'assertions'}
            className={activeViewTab === 'assertions' ? 'is-active' : ''}
            onClick={() => setActiveViewTab('assertions')}
          >
            <ShieldCheck size={12} /> Assertions{' '}
            {assertionResults.length > 0 && (
              <span className="af-hw-pill-count">
                {passedCount}/{assertionResults.length}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeViewTab === 'types'}
            className={activeViewTab === 'types' ? 'is-active' : ''}
            onClick={() => setActiveViewTab('types')}
          >
            <Sparkles size={12} /> TypeScript
          </button>
        </div>

        <div className="af-hw-stats">
          {response ? (
            <>
              <span
                className={`af-lp-status ${
                  response.status >= 200 && response.status < 300 ? 'good' : 'bad'
                }`}
              >
                {response.status || 'ERR'} {response.statusText}
              </span>
              <span className="af-lp-stat">
                <Clock size={12} /> {response.timing?.totalMs ?? 0} ms
              </span>
              <span className="af-lp-stat">
                TTFB {ttfb}ms · DL {dl}ms
              </span>
              <span className="af-lp-stat">{formatBytes(response.sizeBytes)}</span>
            </>
          ) : (
            <span className="af-lp-stat">Connecting to /api/proxy...</span>
          )}
        </div>
      </div>

      {/* Timing Waterfall Strip */}
      {response && (
        <div className="af-lp-waterfall-strip" aria-label="Live TTFB vs download bar">
          <div className="af-lp-wf-ttfb" style={{ width: `${ttfbPct}%` }} />
          <div className="af-lp-wf-dl" style={{ width: `${100 - ttfbPct}%` }} />
        </div>
      )}

      {/* Body Output Area */}
      <div className="af-hw-body">
        {activeViewTab === 'tree' && (
          parsedJson ? (
            <div className="af-hw-tree-wrap">
              <MiniJsonTree value={parsedJson} />
            </div>
          ) : (
            <pre className="af-hw-pre">
              {response?.error ? `Error: ${response.error}` : response?.body || '// Executing live request via /api/proxy...'}
            </pre>
          )
        )}

        {activeViewTab === 'raw' && (
          <pre className="af-hw-pre">
            {parsedJson
              ? JSON.stringify(parsedJson, null, 2)
              : response?.error || response?.body || '// Waiting for response...'}
          </pre>
        )}

        {activeViewTab === 'assertions' && (
          <div className="af-hw-asserts">
            {assertionResults.length === 0 ? (
              <div className="af-hw-empty">Send a request to evaluate assertions.</div>
            ) : (
              assertionResults.map((a) => (
                <div key={a.id} className={`af-hw-assert-card ${a.pass ? 'pass' : 'fail'}`}>
                  {a.pass ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                  <div>
                    <strong>{a.label}</strong>
                    <span>Actual: <code>{a.actual}</code></span>
                  </div>
                  <span className="af-hw-assert-tag">{a.pass ? 'PASS' : 'FAIL'}</span>
                </div>
              ))
            )}
          </div>
        )}

        {activeViewTab === 'types' && (
          <div className="af-hw-types-wrap">
            <button
              type="button"
              className="af-hw-copy-ts"
              onClick={() => {
                navigator.clipboard.writeText(tsCode);
                setCopiedTs(true);
                setTimeout(() => setCopiedTs(false), 1500);
              }}
            >
              {copiedTs ? <Check size={12} /> : <Copy size={12} />}
              <span>{copiedTs ? 'Copied TS' : 'Copy Interface'}</span>
            </button>
            <pre className="af-hw-pre">{tsCode}</pre>
          </div>
        )}
      </div>
    </div>
  );
}
