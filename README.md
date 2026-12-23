# APIForge

**Zero-CORS API Testing, Burst Load Benchmarking, JSON Schema Diff & WebSocket Studio.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel)](https://apiforge-rose.vercel.app)

> **Live App:** https://apiforge-rose.vercel.app

APIForge is a lightweight, keyboard-first developer workbench built with **React 19**, **Vite 8**, and a **serverless Node.js HTTP proxy (`/api/proxy`)**. It solves browser CORS restrictions, measures true server-side TTFB + download timing, runs declarative assertions, diffs consecutive JSON payloads, infers TypeScript interfaces, and runs concurrent burst benchmarks—locally or deployed on Vercel.

---

## Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│                        APIForge Frontend                           │
│  React 19 + Vite 8 · Multi-Tab Workbench · Draggable Split Pane    │
│                                                                    │
│  RequestEngine (src/lib/requestEngine.js)                          │
│  ├─ Bi-directional URL <-> Query Params Sync                       │
│  ├─ {{env}} Interpolation & Auth Injection (Bearer/Basic/API Key)  │
│  ├─ cURL Importer & Code Generator (cURL / fetch / Axios / Python) │
│  ├─ Assertion Evaluator · JSON Structural Diff · TS Inference      │
│  └─ Burst Load Worker Pool (P95 / Avg / RPS / Error %)             │
└──────────────────────────┬─────────────────────┬───────────────────┘
                           │ POST /api/proxy     │ Direct wss://
                           ▼                     ▼
┌────────────────────────────────────┐  ┌────────────────────────────┐
│  Serverless HTTP Proxy             │  │  WebSocket Studio          │
│  (api/proxy.js + Vite Middleware)  │  │  Live bidirectional frames │
│  ├─ SSRF & Metadata IP Guard       │  └────────────────────────────┘
│  ├─ 5 MB Cap & Timeout Clamp       │
│  └─ TTFB + Download Waterfall      │
└──────────────────────────┬─────────┘
                           │ fetch()
                           ▼
               Upstream REST / GraphQL APIs
```

### Why the Architecture Works Identically Locally & on Vercel
- **Local Development (`npm run dev` / `npm run preview`):** [vite.config.js](vite.config.js) mounts [api/proxy.js](api/proxy.js) directly as Vite middleware at `/api/proxy`, so everything runs on one port (`5173`) with zero extra server setup and full access to `localhost` services.
- **Hosted Production (Vercel):** Vercel deploys the exact same [api/proxy.js](api/proxy.js) file as a Serverless Function, automatically enabling RFC1918 / `localhost` SSRF blocking (`VERCEL === '1'`) while keeping cloud metadata endpoints blocked in all environments.

---

## Key Features

- **Architectural Landing Page & Live Wire Sandbox**: Clean light-paper overview page featuring a live interactive API sandbox (`/api/proxy`), TTFB timing bar, capabilities breakdown, and direct handoff into the full workbench (`#studio`).
- **Dual Studio Themes (Light & Carbon)**: Switch seamlessly between architectural Light Paper and flat Carbon modes directly from the workbench header.
- **CORS-Free HTTP/REST Runner**: Supports `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, and `OPTIONS` with TTFB vs. download timing waterfalls and size metrics.
- **Bi-Directional URL & Params Sync**: Edit `?key=value` directly in the URL bar or in the Params table—both stay synchronized while preserving `{{env}}` variables.
- **Environments & Auth**: Switch between `Public Live APIs`, `Localhost Dev`, or custom environments; inject `Bearer`, `Basic`, or `API Key` credentials automatically.
- **Declarative Assertions**: Validate status codes (`2xx`, `eq`, `lt`), latency thresholds (`<= ms`), response headers, and nested JSON paths (`items[0].id`).
- **Response Inspector**: Pretty syntax-highlighted JSON with **in-body search**, **collapsible JSON Tree view**, Raw view, Timing waterfall, and Headers table.
- **JSON Structural Diff**: Automatically compares the current JSON payload against the previous response for the same endpoint (`ADDED`, `REMOVED`, `CHANGED`).
- **TypeScript Interface Generator & Diagnostics**: Infers nested TypeScript interfaces from any live JSON response and runs deterministic HTTP/TTFB diagnostics (plus optional BYOK Gemini explanation).
- **Concurrent Burst Load Runner**: Fire `2–50` requests across `1–10` concurrent workers to measure `AVG`, `P95`, `MIN/MAX`, `Throughput (req/s)`, `Error Rate`, and per-request latency bars.
- **Command Palette (`Ctrl+K`) & WebSocket Studio**: Jump between endpoints, switch environments, import `curl`, generate `cURL`/`fetch`/`Axios`/`Python` snippets, or inspect live `wss://` frames.

---

## Getting Started

```bash
git clone https://github.com/RishuV19/apiforge.git
cd apiforge
npm install
npm run dev
```

Open `http://localhost:5173`.

### Verification & Tests

```bash
npm run lint   # ESLint check
npm test       # Node built-in test runner (tests/*.test.js)
npm run build  # Production Vite bundle
```

---

## Project Structure

```
apiforge/
├── api/
│   └── proxy.js               # Vercel serverless proxy + SSRF & timing handler
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── Modals.jsx         # Command Palette (Ctrl+K), cURL Import, Code Snippets, Env Manager
│   │   ├── RequestEditor.jsx  # URL/Params sync, Headers, Auth, Body, Assertions builder
│   │   ├── ResponseViewer.jsx # Pretty/Tree/Raw/Timing, Search, Diff, TS Generator, Load Runner
│   │   ├── Sidebar.jsx        # Collapsible Collections & History
│   │   └── WebSocketStudio.jsx
│   ├── lib/
│   │   ├── presets.js         # Preloaded live collections & environments
│   │   └── requestEngine.js   # Interpolation, cURL parser, assertions, diff, TS inference
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── tests/
│   ├── proxy.test.js          # Proxy validation, SSRF & method guard tests
│   └── requestEngine.test.js  # Engine unit tests
├── vercel.json
└── vite.config.js
```

---

## License

MIT
