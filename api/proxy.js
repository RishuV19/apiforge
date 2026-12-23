const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
const BLOCKED_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal', 'metadata.goog']);
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MB safety cap

function isPrivateIpv4(host) {
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;
  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

export function validateTargetUrl(rawUrl, { blockPrivateNetwork = process.env.VERCEL === '1' } = {}) {
  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return 'Only http:// and https:// URLs are supported.';
    }
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (BLOCKED_HOSTS.has(host)) {
      return 'Access to cloud metadata endpoints is blocked.';
    }
    if (blockPrivateNetwork) {
      if (
        host === 'localhost' ||
        host.endsWith('.local') ||
        host === '::1' ||
        host.startsWith('fc') ||
        host.startsWith('fd') ||
        host.startsWith('fe80') ||
        isPrivateIpv4(host)
      ) {
        return 'Private/localhost targets are blocked on hosted Vercel. Run APIForge locally (`npm run dev`) to inspect localhost services.';
      }
    }
    return null;
  } catch {
    return 'Invalid target URL.';
  }
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed. Use POST /api/proxy.' }));
    return;
  }

  let payload;
  try {
    payload = await readJsonBody(req);
  } catch {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Invalid JSON request payload.' }));
    return;
  }

  const { url, method = 'GET', headers = {}, body = null, timeoutMs = 20000 } = payload;
  const upperMethod = String(method).toUpperCase();

  if (!ALLOWED_METHODS.has(upperMethod)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: `Unsupported HTTP method: ${upperMethod}` }));
    return;
  }

  const urlErr = validateTargetUrl(url);
  if (urlErr) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: urlErr }));
    return;
  }

  const cleanHeaders = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (!k) continue;
    const lk = k.toLowerCase();
    if (lk === 'host' || lk === 'content-length') continue;
    cleanHeaders[k] = String(v ?? '');
  }
  if (!Object.keys(cleanHeaders).some((k) => k.toLowerCase() === 'user-agent')) {
    cleanHeaders['User-Agent'] = 'APIForge/1.0';
  }

  const controller = new AbortController();
  const clampedTimeout = Math.min(Math.max(Number(timeoutMs) || 20000, 1000), 30000);
  const timeout = setTimeout(() => controller.abort(), clampedTimeout);

  const t0 = performance.now();
  try {
    const fetchOpts = {
      method: upperMethod,
      headers: cleanHeaders,
      signal: controller.signal,
      redirect: 'follow',
    };

    if (body !== null && body !== undefined && !['GET', 'HEAD'].includes(upperMethod)) {
      fetchOpts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const upstream = await fetch(url, fetchOpts);
    const ttfbMs = Math.round((performance.now() - t0) * 10) / 10;

    const rawBuf = Buffer.from(await upstream.arrayBuffer());
    const totalMs = Math.round((performance.now() - t0) * 10) / 10;
    const truncated = rawBuf.byteLength > MAX_RESPONSE_BYTES;
    const buf = truncated ? rawBuf.subarray(0, MAX_RESPONSE_BYTES) : rawBuf;

    const respHeaders = {};
    upstream.headers.forEach((value, key) => {
      respHeaders[key] = value;
    });

    const contentType = upstream.headers.get('content-type') || '';
    const isBinary = /^(image|audio|video|application\/octet-stream|application\/pdf)/i.test(contentType);
    const textBody = isBinary
      ? `[Binary ${contentType} payload — ${rawBuf.byteLength} bytes]`
      : buf.toString('utf8') + (truncated ? '\n\n[Truncated at 5 MB limit]' : '');

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: upstream.ok,
        status: upstream.status,
        statusText: upstream.statusText,
        finalUrl: upstream.url || url,
        redirected: Boolean(upstream.redirected),
        contentType,
        truncated,
        headers: respHeaders,
        body: textBody,
        sizeBytes: rawBuf.byteLength,
        timing: {
          ttfbMs,
          downloadMs: Math.max(0, Math.round((totalMs - ttfbMs) * 10) / 10),
          totalMs,
        },
      })
    );
  } catch (err) {
    const totalMs = Math.round((performance.now() - t0) * 10) / 10;
    const isAbort = err?.name === 'AbortError';
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: false,
        status: 0,
        statusText: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
        error: isAbort ? `Request timed out after ${clampedTimeout} ms` : (err?.message || 'Upstream request failed'),
        headers: {},
        body: '',
        sizeBytes: 0,
        timing: { ttfbMs: totalMs, downloadMs: 0, totalMs },
      })
    );
  } finally {
    clearTimeout(timeout);
  }
}
