import { useState, useEffect } from 'react';
import { X, Copy, Check, Plus, Trash2, Search, CornerDownLeft } from 'lucide-react';
import { generateCodeSnippet, parseCurl } from '../lib/requestEngine';

export function CommandPaletteModal({
  collection,
  environments,
  onSelectRequest,
  onSelectEnv,
  onNewRequest,
  onOpenCurlImport,
  onToggleMode,
  onClose,
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const actions = [
    { id: 'act-new', group: 'Actions', label: 'New HTTP Request', hint: 'Tab', run: () => onNewRequest() },
    { id: 'act-curl', group: 'Actions', label: 'Import cURL Command', hint: 'Paste', run: () => onOpenCurlImport() },
    { id: 'act-ws', group: 'Actions', label: 'Toggle HTTP / WebSocket Studio', hint: 'Mode', run: () => onToggleMode() },
    ...environments.map((env) => ({
      id: `env-${env.id}`,
      group: 'Environments',
      label: `Switch Environment -> ${env.name}`,
      hint: `${env.variables.length} vars`,
      run: () => onSelectEnv(env.id),
    })),
    ...collection.map((req) => ({
      id: `req-${req.id}`,
      group: req.folder || 'Endpoints',
      label: `${req.method} ${req.name}`,
      hint: req.url,
      run: () => onSelectRequest(req),
    })),
  ];

  const q = query.trim().toLowerCase();
  const filtered = q
    ? actions.filter((a) => a.label.toLowerCase().includes(q) || (a.hint || '').toLowerCase().includes(q))
    : actions;

  return (
    <div className="af-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="af-cmd-modal" role="dialog" aria-modal="true" aria-label="Command Palette">
        <div className="af-cmd-input-row">
          <Search size={15} />
          <input
            id="af-cmd-input"
            name="commandQuery"
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to endpoint, switch environment, or run action..."
          />
          <kbd>ESC</kbd>
        </div>
        <div className="af-cmd-list">
          {filtered.length === 0 ? (
            <div className="af-empty-inline" style={{ margin: 10 }}>No matching commands.</div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                className="af-cmd-item"
                onClick={() => {
                  item.run();
                  onClose();
                }}
              >
                <span className="af-cmd-group">{item.group}</span>
                <span className="af-cmd-label">{item.label}</span>
                <span className="af-cmd-hint">
                  {item.hint} <CornerDownLeft size={11} />
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function CurlImportModal({ onClose, onImport }) {
  const [curlText, setCurlText] = useState(
    `curl -X POST 'https://jsonplaceholder.typicode.com/posts' \\\n  -H 'Content-Type: application/json' \\\n  -d '{"title":"Hello APIForge","userId":1}'`
  );

  const handleImport = () => {
    const parsed = parseCurl(curlText);
    onImport(parsed);
    onClose();
  };

  return (
    <div className="af-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="af-modal" role="dialog" aria-modal="true" aria-label="Import cURL">
        <div className="af-modal-head">
          <h3>Import cURL Command</h3>
          <button type="button" className="af-icon-btn" onClick={onClose}><X size={16} /></button>
        </div>
        <p className="af-modal-sub">Paste any cURL snippet to populate URL, method, query params, headers, and JSON body.</p>
        <textarea
          id="af-curl-input"
          name="curlText"
          className="af-code-editor"
          style={{ minHeight: 160 }}
          value={curlText}
          onChange={(e) => setCurlText(e.target.value)}
          spellCheck={false}
        />
        <div className="af-modal-foot">
          <button type="button" className="af-btn-subtle" onClick={onClose}>Cancel</button>
          <button type="button" className="af-send-btn" onClick={handleImport}>Import Request</button>
        </div>
      </div>
    </div>
  );
}

export function CodeSnippetModal({ resolvedRequest, onClose }) {
  const [lang, setLang] = useState('curl');
  const [copied, setCopied] = useState(false);

  const code = generateCodeSnippet(resolvedRequest, lang);

  const copyCode = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="af-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="af-modal" role="dialog" aria-modal="true" aria-label="Code Snippets">
        <div className="af-modal-head">
          <h3>Generate Client Code</h3>
          <button type="button" className="af-icon-btn" onClick={onClose}><X size={16} /></button>
        </div>

        <div className="af-radio-pills" style={{ marginBottom: 12 }}>
          {[
            ['curl', 'cURL'],
            ['fetch', 'JavaScript fetch'],
            ['axios', 'Axios'],
            ['python', 'Python requests'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={lang === id ? 'is-active' : ''}
              onClick={() => setLang(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <pre className="af-raw-pre" style={{ maxHeight: 280 }}>{code}</pre>

        <div className="af-modal-foot">
          <button type="button" className="af-btn-subtle" onClick={onClose}>Close</button>
          <button type="button" className="af-send-btn" onClick={copyCode}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copied!' : 'Copy Snippet'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function EnvManagerModal({ environments, activeEnvId, onSaveEnvs, onSelectEnv, onClose }) {
  const [draft, setDraft] = useState(environments);
  const [selectedId, setSelectedId] = useState(activeEnvId);

  const activeEnv = draft.find((e) => e.id === selectedId) || draft[0];

  const updateVar = (idx, patch) => {
    setDraft((prev) =>
      prev.map((env) =>
        env.id === activeEnv.id
          ? { ...env, variables: env.variables.map((v, i) => (i === idx ? { ...v, ...patch } : v)) }
          : env
      )
    );
  };

  const addVar = () => {
    setDraft((prev) =>
      prev.map((env) =>
        env.id === activeEnv.id
          ? {
              ...env,
              variables: [...env.variables, { id: crypto.randomUUID(), key: '', value: '', enabled: true }],
            }
          : env
      )
    );
  };

  const removeVar = (idx) => {
    setDraft((prev) =>
      prev.map((env) =>
        env.id === activeEnv.id
          ? { ...env, variables: env.variables.filter((_, i) => i !== idx) }
          : env
      )
    );
  };

  const addEnv = () => {
    const id = `env-${crypto.randomUUID().slice(0, 6)}`;
    setDraft((prev) => [...prev, { id, name: 'Custom Env', variables: [] }]);
    setSelectedId(id);
  };

  return (
    <div className="af-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="af-modal wide" role="dialog" aria-modal="true" aria-label="Environment Variables">
        <div className="af-modal-head">
          <h3>Environment Variables</h3>
          <button type="button" className="af-icon-btn" onClick={onClose}><X size={16} /></button>
        </div>
        <p className="af-modal-sub">Use <code>{'{{variableName}}'}</code> anywhere in URLs, params, headers, auth, or JSON body.</p>

        <div className="af-env-grid">
          <div className="af-env-list">
            {draft.map((env) => (
              <button
                key={env.id}
                type="button"
                className={`af-env-pill${env.id === activeEnv?.id ? ' is-active' : ''}`}
                onClick={() => setSelectedId(env.id)}
              >
                {env.name}
              </button>
            ))}
            <button type="button" className="af-add-row-btn" onClick={addEnv}>
              <Plus size={13} /> New Environment
            </button>
          </div>

          {activeEnv && (
            <div className="af-env-editor">
              <div className="af-field-row">
                <label htmlFor="af-env-name">Environment Name</label>
                <input
                  id="af-env-name"
                  name="envName"
                  type="text"
                  value={activeEnv.name}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev.map((env) => (env.id === activeEnv.id ? { ...env, name: e.target.value } : env))
                    )
                  }
                />
              </div>

              {activeEnv.variables.map((v, idx) => (
                <div key={v.id} className="af-kv-row">
                  <input
                    id={`env-en-${v.id}`}
                    name={`env-en-${idx}`}
                    type="checkbox"
                    checked={v.enabled !== false}
                    onChange={(e) => updateVar(idx, { enabled: e.target.checked })}
                    aria-label="Toggle variable"
                  />
                  <input
                    id={`env-k-${v.id}`}
                    name={`env-k-${idx}`}
                    type="text"
                    value={v.key}
                    placeholder="Variable name"
                    onChange={(e) => updateVar(idx, { key: e.target.value })}
                  />
                  <input
                    id={`env-v-${v.id}`}
                    name={`env-v-${idx}`}
                    type="text"
                    value={v.value}
                    placeholder="Value"
                    onChange={(e) => updateVar(idx, { value: e.target.value })}
                  />
                  <button type="button" className="af-icon-btn" onClick={() => removeVar(idx)}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              <button type="button" className="af-add-row-btn" onClick={addVar}>
                <Plus size={13} /> Add Variable
              </button>
            </div>
          )}
        </div>

        <div className="af-modal-foot">
          <button type="button" className="af-btn-subtle" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="af-send-btn"
            onClick={() => {
              onSaveEnvs(draft);
              if (activeEnv) onSelectEnv(activeEnv.id);
              onClose();
            }}
          >
            Save Environments
          </button>
        </div>
      </div>
    </div>
  );
}
