import { useEffect, useRef, useState } from 'react';
import { Plug, Unplug, Send, Trash2, ArrowUpRight, ArrowDownLeft } from 'lucide-react';

export default function WebSocketStudio() {
  const [wsUrl, setWsUrl] = useState('wss://ws.postman-echo.com/raw');
  const [status, setStatus] = useState('disconnected');
  const [message, setMessage] = useState('{"event":"ping","source":"APIForge"}');
  const [frames, setFrames] = useState([]);
  const wsRef = useRef(null);

  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const pushFrame = (dir, text) => {
    setFrames((prev) => [
      {
        id: crypto.randomUUID(),
        dir,
        text,
        time: new Date().toISOString().slice(11, 19),
      },
      ...prev.slice(0, 99),
    ]);
  };

  const connect = () => {
    if (wsRef.current) wsRef.current.close();
    try {
      setStatus('connecting');
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setStatus('connected');
        pushFrame('sys', `Connected to ${wsUrl}`);
      };
      ws.onmessage = (e) => {
        pushFrame('in', typeof e.data === 'string' ? e.data : '[Binary Frame]');
      };
      ws.onerror = () => {
        pushFrame('err', 'WebSocket connection error');
      };
      ws.onclose = (e) => {
        setStatus('disconnected');
        pushFrame('sys', `Disconnected (code ${e.code})`);
      };
    } catch (e) {
      setStatus('disconnected');
      pushFrame('err', e.message);
    }
  };

  const disconnect = () => {
    wsRef.current?.close();
    wsRef.current = null;
  };

  const sendMessage = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(message);
    pushFrame('out', message);
  };

  return (
    <div className="af-ws-studio">
      <div className="af-url-bar">
        <span className="af-ws-badge">WSS</span>
        <input
          id="af-ws-url"
          name="wsUrl"
          type="text"
          className="af-url-input"
          value={wsUrl}
          onChange={(e) => setWsUrl(e.target.value)}
          placeholder="wss://ws.postman-echo.com/raw"
          aria-label="WebSocket URL"
        />
        {status === 'connected' ? (
          <button type="button" className="af-send-btn danger" onClick={disconnect}>
            <Unplug size={14} /> Disconnect
          </button>
        ) : (
          <button type="button" className="af-send-btn" onClick={connect}>
            <Plug size={14} /> {status === 'connecting' ? 'Connecting...' : 'Connect'}
          </button>
        )}
      </div>

      <div className="af-ws-grid">
        <div className="af-ws-compose">
          <div className="af-ws-head">
            <span>Message Frame</span>
            <button
              type="button"
              className="af-btn-subtle"
              disabled={status !== 'connected'}
              onClick={sendMessage}
            >
              <Send size={13} /> Send Frame
            </button>
          </div>
          <textarea
            id="af-ws-msg"
            name="wsMessage"
            className="af-code-editor"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            spellCheck={false}
          />
        </div>

        <div className="af-ws-log">
          <div className="af-ws-head">
            <span>Live Stream ({frames.length})</span>
            <button type="button" className="af-btn-subtle" onClick={() => setFrames([])}>
              <Trash2 size={13} /> Clear
            </button>
          </div>
          <div className="af-ws-frames">
            {frames.length === 0 ? (
              <div className="af-empty-inline">Connect to a WebSocket endpoint to inspect live frames.</div>
            ) : (
              frames.map((f) => (
                <div key={f.id} className={`af-ws-frame ${f.dir}`}>
                  <span className="af-ws-time">{f.time}</span>
                  <span className="af-ws-dir">
                    {f.dir === 'out' ? <ArrowUpRight size={13} /> : f.dir === 'in' ? <ArrowDownLeft size={13} /> : '•'}
                  </span>
                  <code>{f.text}</code>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
