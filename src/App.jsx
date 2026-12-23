import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  X,
  Globe,
  Radio,
  SlidersHorizontal,
  Terminal,
  Search,
  Sun,
  Moon,
  ArrowLeft,
} from 'lucide-react';
import { DEFAULT_COLLECTION, DEFAULT_ENVIRONMENTS } from './lib/presets';
import { evaluateAssertions, executeRequest, resolveRequest } from './lib/requestEngine';
import LandingPage from './components/LandingPage';
import Sidebar from './components/Sidebar';
import RequestEditor from './components/RequestEditor';
import ResponseViewer from './components/ResponseViewer';
import WebSocketStudio from './components/WebSocketStudio';
import { CodeSnippetModal, CommandPaletteModal, CurlImportModal, EnvManagerModal } from './components/Modals';

function createBlankRequest() {
  return {
    id: `req-${crypto.randomUUID().slice(0, 8)}`,
    name: 'New Request',
    folder: 'Custom',
    method: 'GET',
    url: 'https://jsonplaceholder.typicode.com/todos/1',
    params: [],
    headers: [],
    auth: { type: 'none' },
    bodyType: 'none',
    body: '',
    formParams: [],
    assertions: [{ id: crypto.randomUUID(), type: 'status', operator: '2xx', expected: '', enabled: true }],
  };
}

function loadStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [collection, setCollection] = useState(() => loadStored('af_collection', DEFAULT_COLLECTION));
  const [environments, setEnvironments] = useState(() => loadStored('af_envs', DEFAULT_ENVIRONMENTS));
  const [activeEnvId, setActiveEnvId] = useState(() => localStorage.getItem('af_active_env') || DEFAULT_ENVIRONMENTS[0].id);
  const [history, setHistory] = useState(() => loadStored('af_history', []));

  const [tabs, setTabs] = useState(() => [DEFAULT_COLLECTION[0]]);
  const [activeTabId, setActiveTabId] = useState(() => DEFAULT_COLLECTION[0].id);
  const [mode, setMode] = useState('http'); // 'http' | 'ws'

  // Per-tab response & previous response (for JSON diff)
  const [responses, setResponses] = useState({});
  const [prevResponses, setPrevResponses] = useState({});
  const [assertionsMap, setAssertionsMap] = useState({});
  const [sendingMap, setSendingMap] = useState({});

  const [curlModalOpen, setCurlModalOpen] = useState(false);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [envModalOpen, setEnvModalOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [splitPct, setSplitPct] = useState(49);
  const [view, setView] = useState(() => (window.location.hash === '#studio' ? 'studio' : 'landing'));
  const [studioTheme, setStudioTheme] = useState(() => localStorage.getItem('af_studio_theme') || 'dark');
  const splitRef = useRef(null);

  useEffect(() => {
    const onHashChange = () => {
      setView(window.location.hash === '#studio' ? 'studio' : 'landing');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (view === 'studio' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view]);

  const enterStudio = () => {
    window.location.hash = '#studio';
    setView('studio');
  };

  const exitToLanding = () => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const toggleStudioTheme = () => {
    setStudioTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem('af_studio_theme', next);
      return next;
    });
  };

  const openPresetInStudio = (preset) => {
    const req = {
      ...createBlankRequest(),
      name: preset.label || 'Sandbox Request',
      method: preset.method || 'GET',
      url: preset.url,
      headers: preset.headers || [],
      bodyType: preset.bodyType || 'none',
      body: preset.body || '',
    };
    setTabs((prev) => [...prev, req]);
    setActiveTabId(req.id);
    setMode('http');
    enterStudio();
  };

  const startSplitDrag = (e) => {
    e.preventDefault();
    const container = splitRef.current;
    if (!container) return;
    const onMove = (moveEvt) => {
      const rect = container.getBoundingClientRect();
      const pct = ((moveEvt.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      setSplitPct(Math.min(72, Math.max(28, pct)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const activeRequest = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activeEnv = environments.find((e) => e.id === activeEnvId) || environments[0];

  const resolvedRequest = useMemo(
    () => (activeRequest ? resolveRequest(activeRequest, activeEnv?.variables || []) : null),
    [activeRequest, activeEnv]
  );

  const saveCollection = (next) => {
    setCollection(next);
    localStorage.setItem('af_collection', JSON.stringify(next));
  };

  const saveEnvs = (next) => {
    setEnvironments(next);
    localStorage.setItem('af_envs', JSON.stringify(next));
  };

  const selectEnv = (id) => {
    setActiveEnvId(id);
    localStorage.setItem('af_active_env', id);
  };

  const updateActiveTab = (updated) => {
    setTabs((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  };

  const openInTab = (reqItem) => {
    setMode('http');
    const exists = tabs.some((t) => t.id === reqItem.id);
    if (!exists) {
      setTabs((prev) => [...prev, reqItem]);
    }
    setActiveTabId(reqItem.id);
  };

  const closeTab = (id, e) => {
    e.stopPropagation();
    if (tabs.length === 1) return;
    const idx = tabs.findIndex((t) => t.id === id);
    const nextTabs = tabs.filter((t) => t.id !== id);
    setTabs(nextTabs);
    if (activeTabId === id) {
      const nextActive = nextTabs[Math.max(0, idx - 1)];
      setActiveTabId(nextActive.id);
    }
  };

  const handleNewRequest = () => {
    const fresh = createBlankRequest();
    setTabs((prev) => [...prev, fresh]);
    setActiveTabId(fresh.id);
    setMode('http');
  };

  const handleSaveToCollection = () => {
    if (!activeRequest) return;
    const idx = collection.findIndex((c) => c.id === activeRequest.id);
    const next = idx >= 0
      ? collection.map((c) => (c.id === activeRequest.id ? activeRequest : c))
      : [activeRequest, ...collection];
    saveCollection(next);
  };

  const handleDeleteFromCollection = (id) => {
    saveCollection(collection.filter((c) => c.id !== id));
  };

  const handleSend = async () => {
    if (!activeRequest || !resolvedRequest?.url) return;
    const reqId = activeRequest.id;
    setSendingMap((prev) => ({ ...prev, [reqId]: true }));

    try {
      const res = await executeRequest(resolvedRequest);

      setResponses((prev) => {
        if (prev[reqId]) {
          setPrevResponses((pr) => ({ ...pr, [reqId]: prev[reqId] }));
        }
        return { ...prev, [reqId]: res };
      });

      const testResults = evaluateAssertions(activeRequest.assertions || [], res);
      setAssertionsMap((prev) => ({ ...prev, [reqId]: testResults }));

      const entry = {
        id: crypto.randomUUID(),
        method: resolvedRequest.method,
        url: resolvedRequest.url,
        status: res.status,
        totalMs: res.timing?.totalMs ?? 0,
        snapshot: activeRequest,
        timestamp: Date.now(),
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 40);
        localStorage.setItem('af_history', JSON.stringify(next));
        return next;
      });
    } finally {
      setSendingMap((prev) => ({ ...prev, [reqId]: false }));
    }
  };

  const handleImportCurl = (parsed) => {
    const imported = {
      ...createBlankRequest(),
      ...parsed,
    };
    setTabs((prev) => [...prev, imported]);
    setActiveTabId(imported.id);
    setMode('http');
  };

  const handleExportCollection = () => {
    const blob = new Blob([JSON.stringify({ name: 'APIForge Collection', requests: collection }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'apiforge-collection.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddAssertionsFromJson = (parsedJson) => {
    if (!activeRequest || !parsedJson || typeof parsedJson !== 'object') return;
    const sampleKey = Array.isArray(parsedJson)
      ? parsedJson[0] && typeof parsedJson[0] === 'object'
        ? `[0].${Object.keys(parsedJson[0])[0]}`
        : null
      : Object.keys(parsedJson)[0];

    const additions = [
      { id: crypto.randomUUID(), type: 'status', operator: '2xx', expected: '', enabled: true },
    ];
    if (sampleKey) {
      additions.push({
        id: crypto.randomUUID(),
        type: 'jsonpath',
        target: sampleKey,
        operator: 'exists',
        expected: '',
        enabled: true,
      });
    }
    const updated = { ...activeRequest, assertions: additions };
    updateActiveTab(updated);
    const currentResp = responses[activeRequest.id];
    if (currentResp) {
      setAssertionsMap((prev) => ({
        ...prev,
        [activeRequest.id]: evaluateAssertions(additions, currentResp),
      }));
    }
  };

  if (view === 'landing') {
    return (
      <LandingPage
        onEnterStudio={enterStudio}
        onOpenPresetInStudio={openPresetInStudio}
      />
    );
  }

  return (
    <div className="af-shell" data-theme={studioTheme}>
      {/* ── Top Application Bar ────────────────────────────────────────── */}
      <header className="af-header">
        <div className="af-header-left">
          <button
            type="button"
            className="af-logo af-logo-btn"
            onClick={exitToLanding}
            title="Back to Landing Overview"
          >
            <div className="af-logo-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M4 7h8l4 5-4 5H4l4-5-4-5Z" fill="currentColor" opacity="0.92" />
                <path d="M14 7h6v2h-6V7Zm2 8h4v2h-4v-2Z" fill="currentColor" opacity="0.65" />
              </svg>
            </div>
            <div className="af-logo-text">
              <span className="af-logo-title">APIForge</span>
              <span className="af-logo-ver">v1.0</span>
            </div>
          </button>

          <button
            type="button"
            className="af-btn-subtle"
            onClick={exitToLanding}
            title="Return to Landing Page"
          >
            <ArrowLeft size={12} /> Overview
          </button>
        </div>

        <div className="af-mode-switch" role="tablist" aria-label="Protocol mode">
          <button
            type="button"
            className={`af-mode-btn${mode === 'http' ? ' is-active' : ''}`}
            onClick={() => setMode('http')}
          >
            <Globe size={13} /> HTTP / REST
          </button>
          <button
            type="button"
            className={`af-mode-btn${mode === 'ws' ? ' is-active' : ''}`}
            onClick={() => setMode('ws')}
          >
            <Radio size={13} /> WebSocket
          </button>
        </div>

        <div className="af-header-right">
          <button
            type="button"
            className="af-cmd-trigger"
            onClick={() => setCmdOpen(true)}
            title="Open Command Palette (Ctrl+K)"
          >
            <Search size={12} />
            <span>Quick Jump</span>
            <kbd>Ctrl K</kbd>
          </button>

          <button type="button" className="af-btn-subtle" onClick={() => setCurlModalOpen(true)}>
            <Terminal size={13} /> Import cURL
          </button>

          <div className="af-env-select-wrap">
            <select
              id="af-env-select"
              name="activeEnvironment"
              value={activeEnv?.id || ''}
              onChange={(e) => selectEnv(e.target.value)}
              aria-label="Active Environment"
            >
              {environments.map((env) => (
                <option key={env.id} value={env.id}>
                  Env: {env.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="af-icon-btn"
              onClick={() => setEnvModalOpen(true)}
              title="Manage Environment Variables"
              aria-label="Manage Environment Variables"
            >
              <SlidersHorizontal size={14} />
            </button>
          </div>

          <button
            type="button"
            className="af-icon-btn"
            onClick={toggleStudioTheme}
            title={`Switch to ${studioTheme === 'light' ? 'Warm Dark' : 'Light'} Studio Theme`}
            aria-label={`Switch to ${studioTheme === 'light' ? 'Warm Dark' : 'Light'} Studio Theme`}
          >
            {studioTheme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
        </div>
      </header>

      {/* ── Main Workspace ─────────────────────────────────────────────── */}
      <div className="af-workspace">
        <Sidebar
          collection={collection}
          history={history}
          activeReqId={activeRequest?.id}
          onSelectRequest={openInTab}
          onNewRequest={handleNewRequest}
          onDeleteRequest={handleDeleteFromCollection}
          onRestoreHistory={(h) => openInTab({ ...h.snapshot, id: `hist-${crypto.randomUUID().slice(0, 6)}` })}
          onClearHistory={() => {
            setHistory([]);
            localStorage.removeItem('af_history');
          }}
          onOpenCurlImport={() => setCurlModalOpen(true)}
          onExportCollection={handleExportCollection}
        />

        <main className="af-main">
          {mode === 'ws' ? (
            <WebSocketStudio />
          ) : (
            <>
              {/* ── Multi-Tab Strip ──────────────────────────────────────── */}
              <div className="af-tabs-bar" role="tablist" aria-label="Open requests">
                {tabs.map((t) => (
                  <div
                    key={t.id}
                    role="tab"
                    tabIndex={0}
                    aria-selected={t.id === activeTabId}
                    className={`af-tab${t.id === activeTabId ? ' is-active' : ''}`}
                    onClick={() => setActiveTabId(t.id)}
                    onKeyDown={(e) => e.key === 'Enter' && setActiveTabId(t.id)}
                  >
                    <span className={`af-tab-m m-${t.method}`}>{t.method}</span>
                    <span className="af-tab-name">{t.name || 'Untitled'}</span>
                    {tabs.length > 1 && (
                      <button
                        type="button"
                        className="af-tab-close"
                        onClick={(e) => closeTab(t.id, e)}
                        aria-label={`Close ${t.name}`}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  className="af-tab-add"
                  onClick={handleNewRequest}
                  title="New Request Tab"
                  aria-label="New Request Tab"
                >
                  <Plus size={14} />
                </button>
              </div>

              {/* ── Split Workbench: Request Editor + Resizer + Response Inspector ── */}
              <div
                className="af-split-workbench"
                ref={splitRef}
                style={{ '--split-left': `${splitPct}%` }}
              >
                {activeRequest && (
                  <RequestEditor
                    request={activeRequest}
                    envVars={activeEnv?.variables || []}
                    sending={Boolean(sendingMap[activeRequest.id])}
                    onChange={updateActiveTab}
                    onSend={handleSend}
                    onSave={handleSaveToCollection}
                    onOpenCodeModal={() => setCodeModalOpen(true)}
                  />
                )}

                <div
                  className="af-split-handle"
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize request and response panels"
                  onPointerDown={startSplitDrag}
                  onDoubleClick={() => setSplitPct(49)}
                />

                <ResponseViewer
                  request={activeRequest}
                  resolvedRequest={resolvedRequest}
                  response={responses[activeRequest?.id]}
                  prevResponse={prevResponses[activeRequest?.id]}
                  assertionResults={assertionsMap[activeRequest?.id] || []}
                  sending={Boolean(sendingMap[activeRequest?.id])}
                  onAddAssertionsFromJson={handleAddAssertionsFromJson}
                />
              </div>
            </>
          )}
        </main>
      </div>

      {/* ── Modals ─────────────────────────────────────────────────────── */}
      {curlModalOpen && (
        <CurlImportModal
          onClose={() => setCurlModalOpen(false)}
          onImport={handleImportCurl}
        />
      )}

      {codeModalOpen && resolvedRequest && (
        <CodeSnippetModal
          resolvedRequest={resolvedRequest}
          onClose={() => setCodeModalOpen(false)}
        />
      )}

      {envModalOpen && (
        <EnvManagerModal
          environments={environments}
          activeEnvId={activeEnvId}
          onSaveEnvs={saveEnvs}
          onSelectEnv={selectEnv}
          onClose={() => setEnvModalOpen(false)}
        />
      )}

      {cmdOpen && (
        <CommandPaletteModal
          collection={collection}
          environments={environments}
          onSelectRequest={openInTab}
          onSelectEnv={selectEnv}
          onNewRequest={handleNewRequest}
          onOpenCurlImport={() => setCurlModalOpen(true)}
          onToggleMode={() => setMode((m) => (m === 'http' ? 'ws' : 'http'))}
          onClose={() => setCmdOpen(false)}
        />
      )}
    </div>
  );
}
