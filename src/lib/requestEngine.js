// Core request utilities: env interpolation, cURL import, code gen, assertions, JSON diff & TS/AI diagnostics

export function interpolate(str, varsMap = {}) {
  if (typeof str !== 'string') return str;
  return str.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key) => {
    return Object.prototype.hasOwnProperty.call(varsMap, key) ? String(varsMap[key]) : match;
  });
}

// Parse ?k=v pairs from a raw URL (preserving {{var}} placeholders) without breaking incomplete URLs
export function splitUrlAndQuery(rawUrl = '') {
  const qIdx = rawUrl.indexOf('?');
  if (qIdx === -1) return { base: rawUrl, params: [] };
  const base = rawUrl.slice(0, qIdx);
  const queryStr = rawUrl.slice(qIdx + 1);
  if (!queryStr) return { base, params: [] };

  const params = queryStr.split('&').map((pair) => {
    const eq = pair.indexOf('=');
    const k = eq === -1 ? pair : pair.slice(0, eq);
    const v = eq === -1 ? '' : pair.slice(eq + 1);
    let key = k;
    let value = v;
    try {
      key = decodeURIComponent(k);
    } catch {
      // keep raw
    }
    try {
      value = decodeURIComponent(v);
    } catch {
      // keep raw
    }
    return {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      key,
      value,
      enabled: true,
    };
  });
  return { base, params };
}

export function composeUrlWithParams(baseUrl = '', params = []) {
  const qIdx = baseUrl.indexOf('?');
  const cleanBase = qIdx === -1 ? baseUrl : baseUrl.slice(0, qIdx);
  const active = params.filter((p) => p.enabled !== false && (p.key || p.value));
  if (active.length === 0) return cleanBase;
  const qs = active
    .map((p) => {
      const k = encodeURIComponent(p.key || '').replace(/%7B/gi, '{').replace(/%7D/gi, '}');
      const v = encodeURIComponent(p.value || '').replace(/%7B/gi, '{').replace(/%7D/gi, '}');
      return `${k}=${v}`;
    })
    .join('&');
  return `${cleanBase}?${qs}`;
}

export function buildUrlWithParams(baseUrl, params = [], varsMap = {}) {
  const interpolatedBase = interpolate(baseUrl || '', varsMap).trim();
  if (!interpolatedBase) return '';

  const enabledParams = params.filter((p) => p.enabled !== false && p.key && p.key.trim() !== '');
  if (enabledParams.length === 0) return interpolatedBase;

  try {
    const u = new URL(interpolatedBase);
    enabledParams.forEach((p) => {
      u.searchParams.set(interpolate(p.key.trim(), varsMap), interpolate(p.value ?? '', varsMap));
    });
    return u.toString();
  } catch {
    const qs = enabledParams
      .map((p) => `${encodeURIComponent(interpolate(p.key.trim(), varsMap))}=${encodeURIComponent(interpolate(p.value ?? '', varsMap))}`)
      .join('&');
    return interpolatedBase.includes('?') ? `${interpolatedBase}&${qs}` : `${interpolatedBase}?${qs}`;
  }
}

export function buildFinalHeaders(request, varsMap = {}) {
  const headers = {};
  (request.headers || []).forEach((h) => {
    if (h.enabled !== false && h.key && h.key.trim()) {
      headers[h.key.trim()] = interpolate(h.value ?? '', varsMap);
    }
  });

  const auth = request.auth || { type: 'none' };
  if (auth.type === 'bearer' && auth.token) {
    headers['Authorization'] = `Bearer ${interpolate(auth.token, varsMap)}`;
  } else if (auth.type === 'basic' && (auth.username || auth.password)) {
    const token = btoa(`${interpolate(auth.username || '', varsMap)}:${interpolate(auth.password || '', varsMap)}`);
    headers['Authorization'] = `Basic ${token}`;
  } else if (auth.type === 'apikey' && auth.keyName && auth.keyValue && auth.addTo !== 'query') {
    headers[auth.keyName] = interpolate(auth.keyValue, varsMap);
  }

  if (
    request.bodyType === 'json' &&
    !['GET', 'HEAD'].includes(request.method) &&
    !Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')
  ) {
    headers['Content-Type'] = 'application/json';
  } else if (
    request.bodyType === 'form' &&
    !['GET', 'HEAD'].includes(request.method) &&
    !Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')
  ) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }

  return headers;
}

export function resolveRequest(request, envVars = []) {
  const varsMap = {};
  envVars.forEach((v) => {
    if (v.enabled !== false && v.key && v.key.trim()) {
      varsMap[v.key.trim()] = v.value ?? '';
    }
  });

  let finalUrl = buildUrlWithParams(request.url, request.params, varsMap);
  if (request.auth?.type === 'apikey' && request.auth.addTo === 'query' && request.auth.keyName && request.auth.keyValue) {
    const sep = finalUrl.includes('?') ? '&' : '?';
    finalUrl += `${sep}${encodeURIComponent(request.auth.keyName)}=${encodeURIComponent(interpolate(request.auth.keyValue, varsMap))}`;
  }

  const headers = buildFinalHeaders(request, varsMap);
  let body = null;
  if (!['GET', 'HEAD'].includes(request.method)) {
    if (request.bodyType === 'json' || request.bodyType === 'raw') {
      body = interpolate(request.body || '', varsMap);
    } else if (request.bodyType === 'form') {
      const sp = new URLSearchParams();
      (request.formParams || []).forEach((p) => {
        if (p.enabled !== false && p.key) {
          sp.append(interpolate(p.key, varsMap), interpolate(p.value ?? '', varsMap));
        }
      });
      body = sp.toString();
    }
  }

  return { url: finalUrl, method: request.method, headers, body, varsMap };
}

export async function executeRequest(resolved, timeoutMs = 20000) {
  const resp = await fetch('/api/proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: resolved.url,
      method: resolved.method,
      headers: resolved.headers,
      body: resolved.body,
      timeoutMs,
    }),
  });
  return resp.json();
}

export function getByPath(obj, pathStr) {
  if (!pathStr || obj === null || obj === undefined) return undefined;
  const parts = pathStr
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean);
  let cur = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[part];
  }
  return cur;
}

export function evaluateAssertions(assertions = [], response) {
  if (!response) return [];
  let parsedJson = null;
  try {
    parsedJson = JSON.parse(response.body);
  } catch {
    parsedJson = null;
  }

  return assertions
    .filter((a) => a.enabled !== false)
    .map((a) => {
      const { id, type, target, operator, expected } = a;
      let actual = '';
      let pass = false;

      if (type === 'status') {
        actual = String(response.status);
        const expNum = Number(expected);
        if (operator === 'eq') pass = response.status === expNum;
        else if (operator === 'lt') pass = response.status > 0 && response.status < expNum;
        else if (operator === 'gte') pass = response.status >= expNum;
        else if (operator === '2xx') pass = response.status >= 200 && response.status < 300;
      } else if (type === 'latency') {
        const ms = response.timing?.totalMs ?? 0;
        actual = `${ms} ms`;
        pass = ms <= Number(expected);
      } else if (type === 'header') {
        const hKey = Object.keys(response.headers || {}).find(
          (k) => k.toLowerCase() === (target || '').toLowerCase()
        );
        actual = hKey ? response.headers[hKey] : '(missing)';
        if (operator === 'exists') pass = Boolean(hKey);
        else if (operator === 'contains') pass = Boolean(hKey && actual.toLowerCase().includes((expected || '').toLowerCase()));
        else if (operator === 'eq') pass = Boolean(hKey && actual === expected);
      } else if (type === 'jsonpath') {
        const val = parsedJson !== null ? getByPath(parsedJson, target) : undefined;
        actual = val === undefined ? '(undefined)' : typeof val === 'object' ? JSON.stringify(val) : String(val);
        if (operator === 'exists') pass = val !== undefined && val !== null;
        else if (operator === 'eq') pass = String(val) === String(expected);
        else if (operator === 'contains') pass = String(val ?? '').toLowerCase().includes(String(expected || '').toLowerCase());
        else if (operator === 'gt') pass = Number(val) > Number(expected);
      } else if (type === 'body') {
        actual = `${(response.body || '').length} chars`;
        pass = (response.body || '').toLowerCase().includes((expected || '').toLowerCase());
      }

      return { id, label: describeAssertion(a), actual, pass };
    });
}

export function describeAssertion(a) {
  if (a.type === 'status') {
    return a.operator === '2xx' ? 'Status is 2xx Success' : `Status ${a.operator} ${a.expected}`;
  }
  if (a.type === 'latency') return `Response time <= ${a.expected} ms`;
  if (a.type === 'header') return `Header "${a.target}" ${a.operator} ${a.operator === 'exists' ? '' : a.expected}`;
  if (a.type === 'jsonpath') return `JSON $.${a.target} ${a.operator} ${a.operator === 'exists' ? '' : a.expected}`;
  return `Body contains "${a.expected}"`;
}

export function parseCurl(cmd) {
  const cleaned = cmd.replace(/\\\r?\n/g, ' ').trim();
  const tokens = [];
  const regex = /'([^']*)'|"((?:\\.|[^"\\])*)"|(\S+)/g;
  let m;
  while ((m = regex.exec(cleaned)) !== null) {
    if (m[1] !== undefined) tokens.push(m[1]);
    else if (m[2] !== undefined) tokens.push(m[2].replace(/\\"/g, '"'));
    else tokens.push(m[3]);
  }

  let method = 'GET';
  let url = '';
  const headers = [];
  let body = '';
  let hasData = false;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'curl') continue;
    if ((t === '-X' || t === '--request') && tokens[i + 1]) {
      method = tokens[++i].toUpperCase();
    } else if ((t === '-H' || t === '--header') && tokens[i + 1]) {
      const hLine = tokens[++i];
      const idx = hLine.indexOf(':');
      if (idx > 0) {
        headers.push({
          id: crypto.randomUUID(),
          key: hLine.slice(0, idx).trim(),
          value: hLine.slice(idx + 1).trim(),
          enabled: true,
        });
      }
    } else if ((t === '-d' || t === '--data' || t === '--data-raw' || t === '--data-binary') && tokens[i + 1]) {
      body = tokens[++i];
      hasData = true;
    } else if (/^https?:\/\//i.test(t) && !url) {
      url = t;
    }
  }

  if (hasData && method === 'GET') method = 'POST';

  let bodyType = 'none';
  if (hasData) {
    try {
      body = JSON.stringify(JSON.parse(body), null, 2);
      bodyType = 'json';
    } catch {
      bodyType = 'raw';
    }
  }

  const params = [];
  if (url) {
    try {
      const parsed = new URL(url);
      parsed.searchParams.forEach((v, k) => {
        params.push({ id: crypto.randomUUID(), key: k, value: v, enabled: true });
      });
      url = `${parsed.origin}${parsed.pathname}`;
    } catch {
      // keep raw URL
    }
  }

  return {
    name: url ? `${method} ${new URL(url).pathname || '/'}` : 'Imported cURL',
    method,
    url,
    params,
    headers,
    bodyType,
    body,
  };
}

export function generateCodeSnippet(resolved, lang) {
  const { url, method, headers, body } = resolved;
  const safeUrl = url || 'https://api.example.com';

  if (lang === 'curl') {
    const lines = [`curl -X ${method} '${safeUrl}'`];
    Object.entries(headers).forEach(([k, v]) => {
      lines.push(`  -H '${k}: ${v}'`);
    });
    if (body) {
      lines.push(`  -d '${body.replace(/'/g, "'\\''")}'`);
    }
    return lines.join(' \\\n');
  }

  if (lang === 'fetch') {
    const opts = { method, headers };
    if (body) opts.body = body;
    return `const response = await fetch('${safeUrl}', ${JSON.stringify(opts, null, 2)});\nconst data = await response.json();\nconsole.log(data);`;
  }

  if (lang === 'axios') {
    const cfg = { method: method.toLowerCase(), url: safeUrl, headers };
    if (body) {
      try {
        cfg.data = JSON.parse(body);
      } catch {
        cfg.data = body;
      }
    }
    return `import axios from 'axios';\n\nconst { data } = await axios(${JSON.stringify(cfg, null, 2)});\nconsole.log(data);`;
  }

  if (lang === 'python') {
    const headerStr = JSON.stringify(headers, null, 2);
    let bodyLine;
    if (body) {
      try {
        JSON.parse(body);
        bodyLine = `\npayload = ${body}\nresp = requests.request("${method}", url, headers=headers, json=payload)`;
      } catch {
        bodyLine = `\npayload = ${JSON.stringify(body)}\nresp = requests.request("${method}", url, headers=headers, data=payload)`;
      }
    } else {
      bodyLine = `\nresp = requests.request("${method}", url, headers=headers)`;
    }
    return `import requests\n\nurl = "${safeUrl}"\nheaders = ${headerStr}${bodyLine}\nprint(resp.status_code, resp.text)`;
  }

  return '';
}

export function diffJson(prevVal, nextVal, path = '$') {
  const diffs = [];
  if (prevVal === nextVal) return diffs;

  if (
    typeof prevVal !== typeof nextVal ||
    prevVal === null ||
    nextVal === null ||
    typeof prevVal !== 'object' ||
    Array.isArray(prevVal) !== Array.isArray(nextVal)
  ) {
    diffs.push({ path, type: 'changed', before: prevVal, after: nextVal });
    return diffs;
  }

  const keys = new Set([...Object.keys(prevVal), ...Object.keys(nextVal)]);
  for (const k of keys) {
    const nextPath = Array.isArray(prevVal) ? `${path}[${k}]` : `${path}.${k}`;
    if (!Object.prototype.hasOwnProperty.call(prevVal, k)) {
      diffs.push({ path: nextPath, type: 'added', before: undefined, after: nextVal[k] });
    } else if (!Object.prototype.hasOwnProperty.call(nextVal, k)) {
      diffs.push({ path: nextPath, type: 'removed', before: prevVal[k], after: undefined });
    } else {
      diffs.push(...diffJson(prevVal[k], nextVal[k], nextPath));
    }
  }
  return diffs;
}

export function jsonToTypeScript(value, rootName = 'ApiResponse') {
  const interfaces = [];
  const seen = new Set();

  function toType(val, name) {
    if (val === null) return 'null';
    if (Array.isArray(val)) {
      if (val.length === 0) return 'unknown[]';
      const inner = toType(val[0], `${name}Item`);
      return `${inner}[]`;
    }
    if (typeof val === 'object') {
      const ifaceName = name.replace(/[^a-zA-Z0-9]/g, '') || 'NestedObject';
      const uniqueName = seen.has(ifaceName) ? `${ifaceName}${interfaces.length + 1}` : ifaceName;
      seen.add(uniqueName);
      const fields = Object.entries(val).map(([k, v]) => {
        const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : `'${k}'`;
        const childName = k.charAt(0).toUpperCase() + k.slice(1);
        return `  ${safeKey}: ${toType(v, childName)};`;
      });
      interfaces.push(`export interface ${uniqueName} {\n${fields.join('\n')}\n}`);
      return uniqueName;
    }
    return typeof val;
  }

  const rootType = toType(value, rootName);
  if (interfaces.length === 0) return `export type ${rootName} = ${rootType};`;
  return interfaces.reverse().join('\n\n');
}

export function diagnoseResponse(request, response) {
  const notes = [];
  if (!response) return notes;

  if (response.status === 0) {
    notes.push({
      level: 'error',
      title: 'Connection / Network Failure',
      detail: response.error || 'Could not reach the upstream host. Verify DNS, protocol (http vs https), and server availability.',
    });
    return notes;
  }

  if (response.status === 401 || response.status === 403) {
    notes.push({
      level: 'error',
      title: `Authentication / Authorization Rejected (${response.status})`,
      detail: 'Check your Bearer token, API key placement (header vs query), or token expiration in the Auth tab.',
    });
  } else if (response.status === 404) {
    notes.push({
      level: 'warn',
      title: 'Endpoint Not Found (404)',
      detail: 'Verify the path segments, API version prefix (e.g. /v1), and interpolated {{variables}} in your resolved URL.',
    });
  } else if (response.status === 422 || response.status === 400) {
    notes.push({
      level: 'warn',
      title: `Payload Validation Error (${response.status})`,
      detail: 'Check required JSON keys, data types, and ensure Content-Type: application/json is set.',
    });
  } else if (response.status === 429) {
    notes.push({
      level: 'warn',
      title: 'Rate Limit Reached (429)',
      detail: 'Check Retry-After or X-RateLimit-Reset in the Response Headers tab before running burst benchmarks.',
    });
  } else if (response.status >= 500) {
    notes.push({
      level: 'error',
      title: `Upstream Server Error (${response.status})`,
      detail: 'The remote server failed while processing this request. Inspect the response body for stack traces or request IDs.',
    });
  } else if (response.status >= 200 && response.status < 300) {
    notes.push({
      level: 'good',
      title: `Healthy ${response.status} Response`,
      detail: `Completed in ${response.timing?.totalMs ?? 0} ms (TTFB ${response.timing?.ttfbMs ?? 0} ms) returning ${formatBytes(response.sizeBytes)}.`,
    });
  }

  if ((response.timing?.ttfbMs ?? 0) > 1200) {
    notes.push({
      level: 'warn',
      title: 'High Time-To-First-Byte (>1.2s)',
      detail: 'Possible cold start (Render/Serverless) or unindexed upstream query. Re-run once to compare warm latency.',
    });
  }

  const ct = Object.entries(response.headers || {}).find(([k]) => k.toLowerCase() === 'content-type')?.[1] || '';
  if (ct.includes('text/html') && request.url.includes('/api')) {
    notes.push({
      level: 'warn',
      title: 'HTML Returned Instead of JSON',
      detail: 'The endpoint returned text/html—often caused by an SPA fallback rewrite or login redirect.',
    });
  }

  return notes;
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
