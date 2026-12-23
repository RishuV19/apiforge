import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { validateTargetUrl } from '../api/proxy.js';

function createMockRes() {
  const headers = {};
  let body = '';
  return {
    statusCode: 200,
    headers,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    end(chunk) {
      if (chunk) body += chunk;
    },
    getJson() {
      return body ? JSON.parse(body) : null;
    },
  };
}

test('validateTargetUrl blocks metadata endpoints and non-http protocols', () => {
  assert.match(validateTargetUrl('http://169.254.169.254/latest/meta-data'), /metadata/i);
  assert.match(validateTargetUrl('file:///etc/passwd'), /Only http/i);
  assert.equal(validateTargetUrl('https://api.github.com/users/RishuV19'), null);
});

test('validateTargetUrl blocks private/localhost IPs when hosted on Vercel', () => {
  assert.match(validateTargetUrl('http://127.0.0.1:8000/health', { blockPrivateNetwork: true }), /localhost/i);
  assert.match(validateTargetUrl('http://192.168.1.5/admin', { blockPrivateNetwork: true }), /localhost/i);
  assert.equal(validateTargetUrl('http://127.0.0.1:8000/health', { blockPrivateNetwork: false }), null);
});

test('proxy handler handles OPTIONS preflight and rejects GET with 405', async () => {
  const resOpt = createMockRes();
  await handler({ method: 'OPTIONS' }, resOpt);
  assert.equal(resOpt.statusCode, 204);

  const resGet = createMockRes();
  await handler({ method: 'GET' }, resGet);
  assert.equal(resGet.statusCode, 405);
  assert.match(resGet.getJson().error, /Method not allowed/);
});

test('proxy handler rejects invalid URL or unsupported HTTP method with 400', async () => {
  const resBadMethod = createMockRes();
  await handler({ method: 'POST', body: { url: 'https://example.com', method: 'TRACE' } }, resBadMethod);
  assert.equal(resBadMethod.statusCode, 400);

  const resBadUrl = createMockRes();
  await handler({ method: 'POST', body: { url: 'ftp://example.com', method: 'GET' } }, resBadUrl);
  assert.equal(resBadUrl.statusCode, 400);
});
