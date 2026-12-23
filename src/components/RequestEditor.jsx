import { useState } from 'react';
import {
  Play,
  Save,
  Code2,
  Plus,
  Trash2,
  Wand2,
  CheckCircle2,
  Lock,
  SlidersHorizontal,
} from 'lucide-react';
import { describeAssertion, interpolate, splitUrlAndQuery, composeUrlWithParams } from '../lib/requestEngine';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

function KeyValueTable({ rows, onChange, keyPlaceholder = 'Key', valPlaceholder = 'Value', prefix = 'kv' }) {
  const updateRow = (idx, patch) => {
    const next = rows.map((r, i) => (i === idx ? { ...r, ...patch } : r));
    onChange(next);
  };

  const addRow = () => {
    onChange([...rows, { id: crypto.randomUUID(), key: '', value: '', enabled: true }]);
  };

  const removeRow = (idx) => {
    onChange(rows.filter((_, i) => i !== idx));
  };

  return (
    <div className="af-kv-wrap">
      <div className="af-kv-head">
        <span style={{ width: 28 }} />
        <span>{keyPlaceholder}</span>
        <span>{valPlaceholder}</span>
        <span style={{ width: 32 }} />
      </div>
      {rows.map((row, idx) => (
        <div key={row.id} className={`af-kv-row${row.enabled === false ? ' is-disabled' : ''}`}>
          <input
            id={`${prefix}-en-${row.id}`}
            name={`${prefix}-en-${idx}`}
            type="checkbox"
            checked={row.enabled !== false}
            onChange={(e) => updateRow(idx, { enabled: e.target.checked })}
            aria-label="Toggle row"
          />
          <input
            id={`${prefix}-k-${row.id}`}
            name={`${prefix}-k-${idx}`}
            type="text"
            value={row.key}
            placeholder={keyPlaceholder}
            onChange={(e) => updateRow(idx, { key: e.target.value })}
          />
          <input
            id={`${prefix}-v-${row.id}`}
            name={`${prefix}-v-${idx}`}
            type="text"
            value={row.value}
            placeholder={valPlaceholder}
            onChange={(e) => updateRow(idx, { value: e.target.value })}
          />
          <button
            type="button"
            className="af-icon-btn"
            onClick={() => removeRow(idx)}
            aria-label="Remove row"
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <button type="button" className="af-add-row-btn" onClick={addRow}>
        <Plus size={13} /> Add Row
      </button>
    </div>
  );
}

export default function RequestEditor({
  request,
  envVars,
  sending,
  onChange,
  onSend,
  onSave,
  onOpenCodeModal,
}) {
  const [reqTab, setReqTab] = useState('params');
  const [jsonError, setJsonError] = useState(null);

  const varsMap = {};
  (envVars || []).forEach((v) => {
    if (v.enabled !== false && v.key) varsMap[v.key] = v.value ?? '';
  });

  const resolvedPreview = composeUrlWithParams(
    interpolate(request.url || '', varsMap),
    (request.params || []).map((p) => ({
      ...p,
      key: interpolate(p.key || '', varsMap),
      value: interpolate(p.value || '', varsMap),
    }))
  );
  const hasVariables =
    (request.url || '').includes('{{') ||
    (request.params || []).some((p) => (p.key || '').includes('{{') || (p.value || '').includes('{{'));

  const handleUrlInputChange = (nextUrl) => {
    if (nextUrl.includes('?')) {
      const { base, params } = splitUrlAndQuery(nextUrl);
      const disabledParams = (request.params || []).filter((p) => p.enabled === false);
      onChange({ ...request, url: base, params: [...params, ...disabledParams] });
    } else {
      onChange({ ...request, url: nextUrl });
    }
  };

  const handleParamsChange = (nextParams) => {
    onChange({ ...request, params: nextParams });
  };

  const displayUrlValue = composeUrlWithParams(request.url || '', request.params || []);

  const formatJsonBody = () => {
    try {
      const parsed = JSON.parse(request.body || '{}');
      onChange({ ...request, body: JSON.stringify(parsed, null, 2) });
      setJsonError(null);
    } catch (e) {
      setJsonError(e.message);
    }
  };

  const addHeaderPreset = (key, value) => {
    const exists = (request.headers || []).some((h) => h.key.toLowerCase() === key.toLowerCase());
    if (exists) return;
    onChange({
      ...request,
      headers: [...(request.headers || []), { id: crypto.randomUUID(), key, value, enabled: true }],
    });
  };

  const addAssertion = (presetType = 'status') => {
    const base =
      presetType === 'latency'
        ? { id: crypto.randomUUID(), type: 'latency', operator: 'lte', expected: '1500', enabled: true }
        : presetType === 'jsonpath'
          ? { id: crypto.randomUUID(), type: 'jsonpath', target: 'id', operator: 'exists', expected: '', enabled: true }
          : { id: crypto.randomUUID(), type: 'status', operator: '2xx', expected: '200', enabled: true };
    onChange({ ...request, assertions: [...(request.assertions || []), base] });
  };

  const updateAssertion = (idx, patch) => {
    const next = (request.assertions || []).map((a, i) => (i === idx ? { ...a, ...patch } : a));
    onChange({ ...request, assertions: next });
  };

  const removeAssertion = (idx) => {
    onChange({ ...request, assertions: (request.assertions || []).filter((_, i) => i !== idx) });
  };

  const activeParamsCount = (request.params || []).filter((p) => p.enabled !== false && p.key).length;
  const activeHeadersCount = (request.headers || []).filter((h) => h.enabled !== false && h.key).length;
  const activeTestsCount = (request.assertions || []).filter((a) => a.enabled !== false).length;

  return (
    <section className="af-pane af-request-pane" aria-label="Request editor">
      {/* ── Top Title + Action Bar ─────────────────────────────────────── */}
      <div className="af-req-title-row">
        <input
          id="af-req-name"
          name="requestName"
          type="text"
          className="af-req-title-input"
          value={request.name}
          onChange={(e) => onChange({ ...request, name: e.target.value })}
          placeholder="Untitled Request"
          aria-label="Request name"
        />
        <div className="af-req-quick-btns">
          <button type="button" className="af-btn-subtle" onClick={onOpenCodeModal} title="Generate Code Snippet">
            <Code2 size={14} /> Code
          </button>
          <button type="button" className="af-btn-subtle" onClick={onSave} title="Save to Collection">
            <Save size={14} /> Save
          </button>
        </div>
      </div>

      {/* ── URL Bar ────────────────────────────────────────────────────── */}
      <div className="af-url-bar">
        <select
          id="af-req-method"
          name="httpMethod"
          className={`af-method-select method-${request.method}`}
          value={request.method}
          onChange={(e) => onChange({ ...request, method: e.target.value })}
          aria-label="HTTP Method"
        >
          {METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <input
          id="af-url-input"
          name="requestUrl"
          type="text"
          className="af-url-input"
          value={displayUrlValue}
          onChange={(e) => handleUrlInputChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder="https://api.example.com/v1/resource or {{baseUrl}}/endpoint"
          aria-label="Request URL"
        />

        <button
          type="button"
          id="af-send-btn"
          className={`af-send-btn${sending ? ' is-loading' : ''}`}
          onClick={onSend}
          disabled={sending}
        >
          <Play size={14} fill="currentColor" />
          <span>{sending ? 'Sending...' : 'Send'}</span>
        </button>
      </div>

      {hasVariables && (
        <div className="af-resolved-preview">
          <SlidersHorizontal size={12} />
          <span>Resolved:</span>
          <code>{resolvedPreview}</code>
        </div>
      )}

      {/* ── Sub-tabs: Params | Headers | Auth | Body | Tests ───────────── */}
      <div className="af-subtabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={reqTab === 'params'}
          className={`af-subtab${reqTab === 'params' ? ' is-active' : ''}`}
          onClick={() => setReqTab('params')}
        >
          Params {activeParamsCount > 0 && <span className="af-badge">{activeParamsCount}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={reqTab === 'headers'}
          className={`af-subtab${reqTab === 'headers' ? ' is-active' : ''}`}
          onClick={() => setReqTab('headers')}
        >
          Headers {activeHeadersCount > 0 && <span className="af-badge">{activeHeadersCount}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={reqTab === 'auth'}
          className={`af-subtab${reqTab === 'auth' ? ' is-active' : ''}`}
          onClick={() => setReqTab('auth')}
        >
          Auth {request.auth?.type && request.auth.type !== 'none' && <span className="af-dot" />}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={reqTab === 'body'}
          className={`af-subtab${reqTab === 'body' ? ' is-active' : ''}`}
          onClick={() => setReqTab('body')}
        >
          Body {request.bodyType !== 'none' && <span className="af-dot" />}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={reqTab === 'tests'}
          className={`af-subtab${reqTab === 'tests' ? ' is-active' : ''}`}
          onClick={() => setReqTab('tests')}
        >
          Tests {activeTestsCount > 0 && <span className="af-badge">{activeTestsCount}</span>}
        </button>
      </div>

      {/* ── Tab Panels ─────────────────────────────────────────────────── */}
      <div className="af-tab-body">
        {reqTab === 'params' && (
          <KeyValueTable
            rows={request.params || []}
            onChange={handleParamsChange}
            keyPlaceholder="Query Param"
            valPlaceholder="Value (supports {{var}})"
            prefix="param"
          />
        )}

        {reqTab === 'headers' && (
          <div>
            <div className="af-preset-chips">
              <button type="button" onClick={() => addHeaderPreset('Content-Type', 'application/json')}>
                + Content-Type: JSON
              </button>
              <button type="button" onClick={() => addHeaderPreset('Accept', 'application/json')}>
                + Accept: JSON
              </button>
              <button type="button" onClick={() => addHeaderPreset('Cache-Control', 'no-cache')}>
                + No-Cache
              </button>
            </div>
            <KeyValueTable
              rows={request.headers || []}
              onChange={(headers) => onChange({ ...request, headers })}
              keyPlaceholder="Header Name"
              valPlaceholder="Header Value"
              prefix="hdr"
            />
          </div>
        )}

        {reqTab === 'auth' && (
          <div className="af-auth-panel">
            <div className="af-field-row">
              <label htmlFor="auth-type">Authorization Type</label>
              <select
                id="auth-type"
                value={request.auth?.type || 'none'}
                onChange={(e) => onChange({ ...request, auth: { ...request.auth, type: e.target.value } })}
              >
                <option value="none">No Auth</option>
                <option value="bearer">Bearer Token (JWT / OAuth)</option>
                <option value="basic">Basic Auth (Username &amp; Password)</option>
                <option value="apikey">API Key (Header or Query)</option>
              </select>
            </div>

            {request.auth?.type === 'bearer' && (
              <div className="af-field-row">
                <label htmlFor="auth-bearer">Token</label>
                <input
                  id="auth-bearer"
                  type="text"
                  value={request.auth.token || ''}
                  onChange={(e) => onChange({ ...request, auth: { ...request.auth, token: e.target.value } })}
                  placeholder="Paste token or {{apiToken}}"
                />
              </div>
            )}

            {request.auth?.type === 'basic' && (
              <>
                <div className="af-field-row">
                  <label htmlFor="auth-user">Username</label>
                  <input
                    id="auth-user"
                    type="text"
                    value={request.auth.username || ''}
                    onChange={(e) => onChange({ ...request, auth: { ...request.auth, username: e.target.value } })}
                    placeholder="username"
                  />
                </div>
                <div className="af-field-row">
                  <label htmlFor="auth-pass">Password</label>
                  <input
                    id="auth-pass"
                    type="password"
                    value={request.auth.password || ''}
                    onChange={(e) => onChange({ ...request, auth: { ...request.auth, password: e.target.value } })}
                    placeholder="password"
                  />
                </div>
              </>
            )}

            {request.auth?.type === 'apikey' && (
              <>
                <div className="af-field-row">
                  <label htmlFor="auth-key-name">Key Name</label>
                  <input
                    id="auth-key-name"
                    type="text"
                    value={request.auth.keyName || ''}
                    onChange={(e) => onChange({ ...request, auth: { ...request.auth, keyName: e.target.value } })}
                    placeholder="X-API-Key"
                  />
                </div>
                <div className="af-field-row">
                  <label htmlFor="auth-key-val">Key Value</label>
                  <input
                    id="auth-key-val"
                    type="text"
                    value={request.auth.keyValue || ''}
                    onChange={(e) => onChange({ ...request, auth: { ...request.auth, keyValue: e.target.value } })}
                    placeholder="{{apiKey}}"
                  />
                </div>
                <div className="af-field-row">
                  <label htmlFor="auth-key-loc">Add To</label>
                  <select
                    id="auth-key-loc"
                    value={request.auth.addTo || 'header'}
                    onChange={(e) => onChange({ ...request, auth: { ...request.auth, addTo: e.target.value } })}
                  >
                    <option value="header">Request Header</option>
                    <option value="query">Query Parameter</option>
                  </select>
                </div>
              </>
            )}

            {(!request.auth?.type || request.auth.type === 'none') && (
              <div className="af-empty-inline">
                <Lock size={14} />
                <span>This request does not inject authorization headers automatically.</span>
              </div>
            )}
          </div>
        )}

        {reqTab === 'body' && (
          <div className="af-body-panel">
            <div className="af-body-toolbar">
              <div className="af-radio-pills">
                {['none', 'json', 'form', 'raw'].map((bt) => (
                  <button
                    key={bt}
                    type="button"
                    className={request.bodyType === bt ? 'is-active' : ''}
                    onClick={() => {
                      setJsonError(null);
                      onChange({ ...request, bodyType: bt });
                    }}
                  >
                    {bt === 'none' ? 'None' : bt === 'json' ? 'JSON' : bt === 'form' ? 'Form URL-Encoded' : 'Raw Text'}
                  </button>
                ))}
              </div>
              {request.bodyType === 'json' && (
                <button type="button" className="af-btn-subtle" onClick={formatJsonBody}>
                  <Wand2 size={13} /> Prettify JSON
                </button>
              )}
            </div>

            {jsonError && <div className="af-inline-err">JSON Syntax Error: {jsonError}</div>}

            {request.bodyType === 'none' ? (
              <div className="af-empty-inline">No payload body will be sent with this request.</div>
            ) : request.bodyType === 'form' ? (
              <KeyValueTable
                rows={request.formParams || []}
                onChange={(formParams) => onChange({ ...request, formParams })}
                keyPlaceholder="Form Field"
                valPlaceholder="Value"
              />
            ) : (
              <textarea
                id="af-body-editor"
                name="requestBody"
                className="af-code-editor"
                value={request.body || ''}
                onChange={(e) => {
                  setJsonError(null);
                  onChange({ ...request, body: e.target.value });
                }}
                placeholder={request.bodyType === 'json' ? '{\n  "key": "value"\n}' : 'Raw text payload...'}
                spellCheck={false}
              />
            )}
          </div>
        )}

        {reqTab === 'tests' && (
          <div className="af-tests-panel">
            <div className="af-preset-chips">
              <button type="button" onClick={() => addAssertion('status')}>
                + Assert 2xx Status
              </button>
              <button type="button" onClick={() => addAssertion('latency')}>
                + Assert Latency &le; 1500ms
              </button>
              <button type="button" onClick={() => addAssertion('jsonpath')}>
                + Assert JSON Field Exists
              </button>
            </div>

            {(request.assertions || []).length === 0 ? (
              <div className="af-empty-inline">
                <CheckCircle2 size={14} />
                <span>Add automated assertions to validate status codes, response speed, headers, and JSON fields.</span>
              </div>
            ) : (
              <div className="af-assert-list">
                {(request.assertions || []).map((a, idx) => (
                  <div key={a.id} className="af-assert-row">
                    <input
                      id={`assert-en-${a.id}`}
                      name={`assert-en-${idx}`}
                      type="checkbox"
                      checked={a.enabled !== false}
                      onChange={(e) => updateAssertion(idx, { enabled: e.target.checked })}
                      aria-label="Toggle assertion"
                    />
                    <select
                      id={`assert-type-${a.id}`}
                      name={`assert-type-${idx}`}
                      value={a.type}
                      onChange={(e) => updateAssertion(idx, { type: e.target.value })}
                    >
                      <option value="status">Status Code</option>
                      <option value="latency">Latency (ms)</option>
                      <option value="jsonpath">JSON Path</option>
                      <option value="header">Header</option>
                      <option value="body">Body Contains</option>
                    </select>

                    {(a.type === 'jsonpath' || a.type === 'header') && (
                      <input
                        id={`assert-target-${a.id}`}
                        name={`assert-target-${idx}`}
                        type="text"
                        value={a.target || ''}
                        onChange={(e) => updateAssertion(idx, { target: e.target.value })}
                        placeholder={a.type === 'jsonpath' ? 'e.g. data.id or [0].name' : 'Content-Type'}
                      />
                    )}

                    <select
                      id={`assert-op-${a.id}`}
                      name={`assert-op-${idx}`}
                      value={a.operator}
                      onChange={(e) => updateAssertion(idx, { operator: e.target.value })}
                    >
                      {a.type === 'status' && (
                        <>
                          <option value="2xx">is 2xx</option>
                          <option value="eq">equals</option>
                          <option value="lt">less than</option>
                          <option value="gte">&ge;</option>
                        </>
                      )}
                      {a.type === 'latency' && <option value="lte">&le; ms</option>}
                      {(a.type === 'jsonpath' || a.type === 'header') && (
                        <>
                          <option value="exists">exists</option>
                          <option value="eq">equals</option>
                          <option value="contains">contains</option>
                        </>
                      )}
                      {a.type === 'body' && <option value="contains">contains</option>}
                    </select>

                    {a.operator !== 'exists' && a.operator !== '2xx' && (
                      <input
                        id={`assert-exp-${a.id}`}
                        name={`assert-exp-${idx}`}
                        type="text"
                        value={a.expected || ''}
                        onChange={(e) => updateAssertion(idx, { expected: e.target.value })}
                        placeholder="Expected value"
                      />
                    )}

                    <span className="af-assert-preview" title={describeAssertion(a)}>
                      {describeAssertion(a)}
                    </span>

                    <button
                      type="button"
                      className="af-icon-btn"
                      onClick={() => removeAssertion(idx)}
                      aria-label="Delete assertion"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
