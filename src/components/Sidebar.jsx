import { useState } from 'react';
import {
  Folder,
  FolderOpen,
  History,
  Plus,
  Search,
  Trash2,
  Download,
  Terminal,
  Sparkles,
} from 'lucide-react';

const METHOD_COLORS = {
  GET: 'var(--m-get)',
  POST: 'var(--m-post)',
  PUT: 'var(--m-put)',
  PATCH: 'var(--m-patch)',
  DELETE: 'var(--m-delete)',
  HEAD: 'var(--m-head)',
  OPTIONS: 'var(--m-head)',
};

export default function Sidebar({
  collection,
  history,
  activeReqId,
  onSelectRequest,
  onNewRequest,
  onDeleteRequest,
  onRestoreHistory,
  onClearHistory,
  onOpenCurlImport,
  onExportCollection,
}) {
  const [tab, setTab] = useState('collections');
  const [search, setSearch] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState({});

  const filteredCollection = collection.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.url.toLowerCase().includes(q) ||
      item.method.toLowerCase().includes(q) ||
      (item.folder || '').toLowerCase().includes(q)
    );
  });

  const grouped = filteredCollection.reduce((acc, item) => {
    const f = item.folder || 'General';
    if (!acc[f]) acc[f] = [];
    acc[f].push(item);
    return acc;
  }, {});

  const filteredHistory = history.filter((h) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return h.url.toLowerCase().includes(q) || h.method.toLowerCase().includes(q);
  });

  const toggleFolder = (folder) => {
    setCollapsedFolders((prev) => ({ ...prev, [folder]: !prev[folder] }));
  };

  return (
    <aside className="af-sidebar" aria-label="Workspace sidebar">
      <div className="af-sidebar-tabs">
        <button
          type="button"
          className={`af-sb-tab${tab === 'collections' ? ' is-active' : ''}`}
          onClick={() => setTab('collections')}
        >
          <Folder size={14} />
          <span>Collections</span>
          <span className="af-count">{collection.length}</span>
        </button>
        <button
          type="button"
          className={`af-sb-tab${tab === 'history' ? ' is-active' : ''}`}
          onClick={() => setTab('history')}
        >
          <History size={14} />
          <span>History</span>
          <span className="af-count">{history.length}</span>
        </button>
      </div>

      <div className="af-sidebar-actions">
        <div className="af-search-wrap">
          <Search size={13} className="af-search-icon" />
          <input
            id="af-sidebar-filter"
            name="endpointFilter"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter endpoints..."
            aria-label="Filter endpoints"
          />
        </div>
        {tab === 'collections' ? (
          <div className="af-sb-btn-row">
            <button type="button" className="af-mini-btn primary" onClick={onNewRequest} title="New HTTP Request">
              <Plus size={13} /> New
            </button>
            <button type="button" className="af-mini-btn" onClick={onOpenCurlImport} title="Import cURL">
              <Terminal size={13} /> cURL
            </button>
            <button type="button" className="af-mini-btn" onClick={onExportCollection} title="Export JSON Collection">
              <Download size={13} />
            </button>
          </div>
        ) : (
          <div className="af-sb-btn-row">
            <button
              type="button"
              className="af-mini-btn"
              onClick={onClearHistory}
              disabled={history.length === 0}
              style={{ width: '100%' }}
            >
              <Trash2 size={13} /> Clear History
            </button>
          </div>
        )}
      </div>

      <div className="af-sidebar-list">
        {tab === 'collections' ? (
          Object.keys(grouped).length === 0 ? (
            <div className="af-empty-note">
              <Sparkles size={16} />
              <span>No matching endpoints</span>
            </div>
          ) : (
            Object.entries(grouped).map(([folder, items]) => {
              const isCollapsed = Boolean(collapsedFolders[folder]);
              return (
                <div key={folder} className="af-folder-group">
                  <button
                    type="button"
                    className="af-folder-header"
                    onClick={() => toggleFolder(folder)}
                  >
                    {isCollapsed ? <Folder size={13} /> : <FolderOpen size={13} />}
                    <span>{folder}</span>
                    <span className="af-folder-count">{items.length}</span>
                  </button>

                  {!isCollapsed &&
                    items.map((item) => (
                      <div
                        key={item.id}
                        className={`af-req-item${activeReqId === item.id ? ' is-active' : ''}`}
                        onClick={() => onSelectRequest(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') onSelectRequest(item);
                        }}
                      >
                        <span
                          className="af-method-badge"
                          style={{ color: METHOD_COLORS[item.method] || 'var(--text-dim)' }}
                        >
                          {item.method}
                        </span>
                        <span className="af-req-name" title={item.url}>
                          {item.name}
                        </span>
                        <button
                          type="button"
                          className="af-req-del"
                          aria-label={`Delete ${item.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteRequest(item.id);
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                </div>
              );
            })
          )
        ) : filteredHistory.length === 0 ? (
          <div className="af-empty-note">
            <History size={16} />
            <span>Send a request to record history</span>
          </div>
        ) : (
          filteredHistory.map((h) => (
            <button
              key={h.id}
              type="button"
              className="af-history-item"
              onClick={() => onRestoreHistory(h)}
            >
              <div className="af-hist-top">
                <span
                  className="af-method-badge"
                  style={{ color: METHOD_COLORS[h.method] || 'var(--text-dim)' }}
                >
                  {h.method}
                </span>
                <span
                  className={`af-hist-status ${
                    h.status >= 200 && h.status < 300
                      ? 'good'
                      : h.status >= 400 || h.status === 0
                        ? 'bad'
                        : 'warn'
                  }`}
                >
                  {h.status || 'ERR'}
                </span>
                <span className="af-hist-ms">{h.totalMs} ms</span>
              </div>
              <div className="af-hist-url" title={h.url}>
                {h.url}
              </div>
            </button>
          ))
        )}
      </div>
    </aside>
  );
}
