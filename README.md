# APIForge

**Zero-CORS API Testing, Burst Load Benchmarking, JSON Schema Diff & WebGL2 Scroll-Driven Showcase.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel)](https://apiforge-rose.vercel.app)

> **Live App:** https://apiforge-rose.vercel.app

APIForge pairs a warm dark obsidian & gold **API Testing / Observability Studio** (`#studio`) with a custom **WebGL2 scroll-driven 3D story landing page** (`EnergyFibresCanvas`). Execute live HTTP requests without CORS blocks via a hardened serverless Node.js relay (`/api/proxy`), inspect TTFB vs. download waterfalls, run declarative assertions, diff consecutive JSON responses, infer TypeScript interfaces, run concurrent burst benchmarks, and stream live WebSockets—locally or deployed on Vercel.

---

## Visual Tour

### 1. WebGL2 Glowing Fibre Hero (`#0e0904` + `#e7bd64`)
Instanced golden fibres fan across a warm near-black stage using linear-space additive blending, separable 2-level Gaussian bloom (`1/4` and `1/8` resolution), depth-of-field softening, and glyph-scramble text transitions.

![APIForge WebGL2 Hero](./docs/screenshots/hero.png)

### 2. Scroll-Driven Story Transformations (`PROXIES +` & `DASHBOARD`)
Scrolling smoothly advances a Fritsch–Carlson monotone cubic timeline (`fibreStory.js`), morphing the hero fan into a particle wall, brush, beam, twisted 72-angle woven hourglass, looping satin tube, and radial golden iris behind a 3D-tilted preview dashboard.

| Woven Golden Hourglass (`tau ~ 14`) | Radial Iris & 3D Studio Preview (`tau ~ 22.6`) |
|---|---|
| ![APIForge WebGL2 Hourglass](./docs/screenshots/hourglass.png) | ![APIForge Radial Iris Dashboard](./docs/screenshots/dashboard.png) |

### 3. Warm Dark & Gold API Workbench (`#studio`)
Clicking **GET STARTED** or **Launch Full Studio →** opens the full multi-tab workbench in matching warm `#0e0904` / `#151210` + gold `#e7bd64` styling (with an optional Light Paper toggle in the header).

![APIForge Dark Studio Workbench](./docs/screenshots/studio.png)

---

## Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│                    APIForge WebGL2 & React Frontend                │
│                                                                    │
│  1) Landing Story (LandingPage.jsx + EnergyFibresCanvas.jsx)       │
│     ├─ WebGL2 Instanced Ribbons (96 segs, DOF, Satin Tube, Iris)   │
│     ├─ 2-Level 9-Tap Gaussian Bloom + Exponential Tone Curve       │
│     └─ Fritsch-Carlson Monotone Cubic Tracks (src/lib/fibreStory)  │
│                                                                    │
│  2) Workbench Studio (#studio — React 19 + Vite 8)                 │
│     ├─ Bi-directional URL <-> Query Params Sync                    │
│     ├─ {{env}} Interpolation & Auth Injection (Bearer/Basic/Key)   │
│     ├─ cURL Importer & Code Generator (cURL / fetch / Axios / Py)  │
│     ├─ Assertion Evaluator · JSON Structural Diff · TS Inference   │
│     └─ Burst Load Worker Pool (P95 / Avg / RPS / Error %)          │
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

### Local & Production Parity
- **Local Development (`npm run dev` / `npm run preview`):** [vite.config.js](vite.config.js) mounts [api/proxy.js](api/proxy.js) directly as Vite middleware at `/api/proxy`, running everything on one port with zero extra server setup and full access to `localhost` targets.
- **Hosted Production (Vercel):** Vercel deploys the exact same [api/proxy.js](api/proxy.js) handler as a Serverless Function, automatically enforcing RFC1918 / `localhost` SSRF blocking (`VERCEL === '1'`) while blocking cloud metadata hosts (`169.254.169.254`) in every environment.

---

## Key Features

- **Scroll-Driven WebGL2 Story**: Custom GLSL ES 3.00 instanced strand shaders, wall bead sprites, defocused bokeh discs, 2-level separable Gaussian blur bloom, and Fritsch–Carlson keyframe smoothing (`prefers-reduced-motion` aware).
- **Warm Dark & Light Studio Themes**: Seamlessly matches the `#0e0904` / `#e7bd64` landing palette inside `#studio`, with one-click switching to Light Paper mode.
- **CORS-Free HTTP/REST Runner**: Supports `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, and `OPTIONS` with high-resolution TTFB vs. download timing waterfalls and size metrics.
- **Bi-Directional URL & Params Sync**: Edit `?key=value` directly in the URL bar or in the Params table—both stay synchronized while preserving `{{env}}` variables.
- **Environments & Auth**: Switch between `Public Live APIs`, `Localhost Dev`, or custom environments; inject `Bearer`, `Basic`, or `API Key` credentials automatically.
- **Declarative Assertions**: Validate status codes (`2xx`, `eq`, `lt`), latency thresholds (`<= ms`), response headers, and nested JSON paths (`items[0].id`).
- **Response Inspector**: Pretty syntax-highlighted JSON with **in-body search**, **collapsible JSON Tree view**, Raw view, Timing waterfall, and Headers table.
- **JSON Structural Diff & TS Codegen**: Automatically diffs consecutive JSON payloads (`ADDED`, `REMOVED`, `CHANGED`) and infers nested TypeScript interfaces (plus optional BYOK Gemini explanation).
- **Concurrent Burst Load Runner**: Fire `2–50` requests across `1–10` concurrent workers to measure `AVG`, `P95`, `MIN/MAX`, `Throughput (req/s)`, `Error Rate`, and per-request latency bars.
- **Command Palette (`Ctrl+K`) & WebSocket Studio**: Jump between endpoints, switch environments, import `cURL`, generate client snippets, or inspect live `wss://` frames.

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
npm test       # Node built-in test runner (tests/*.test.js — 13/13 specs)
npm run build  # Production Vite bundle
```

---

## Project Structure

```
apiforge/
├── api/
│   └── proxy.js                        # Vercel serverless proxy + SSRF & timing handler
├── docs/
│   └── screenshots/                    # Verified live screenshots rendered in README
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── landing/
│   │   │   ├── EnergyFibresCanvas.jsx  # WebGL2 instanced fibres, wall beads, bokeh & bloom
│   │   │   └── ScrambleLine.jsx        # Glyph-by-glyph headline scramble component
│   │   ├── LandingPage.jsx             # Scroll-driven story choreography & 3D Dashboard
│   │   ├── Modals.jsx                  # Command Palette (Ctrl+K), cURL Import, Snippets, Env Manager
│   │   ├── RequestEditor.jsx           # URL/Params sync, Headers, Auth, Body, Assertions builder
│   │   ├── ResponseViewer.jsx          # Pretty/Tree/Raw/Timing, Search, Diff, TS Generator, Load Test
│   │   ├── Sidebar.jsx                 # Collapsible Collections & History
│   │   └── WebSocketStudio.jsx         # Bidirectional wss:// frame stream
│   ├── lib/
│   │   ├── fibreStory.js               # Fritsch-Carlson monotone cubic tracks & scramble engine
│   │   ├── presets.js                  # Preloaded live collections & environments
│   │   └── requestEngine.js            # Interpolation, cURL parser, assertions, diff, TS inference
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── tests/
│   ├── fibreStory.test.js              # Monotone cubic spline & scroll-to-tau unit tests
│   ├── proxy.test.js                   # Proxy validation, SSRF & method guard tests
│   └── requestEngine.test.js           # Engine unit tests
├── vercel.json
└── vite.config.js
```

---

## License

MIT
