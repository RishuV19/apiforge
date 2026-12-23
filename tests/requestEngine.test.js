import test from 'node:test';
import assert from 'node:assert/strict';
import {
  interpolate,
  splitUrlAndQuery,
  composeUrlWithParams,
  resolveRequest,
  parseCurl,
  evaluateAssertions,
  diffJson,
  jsonToTypeScript,
} from '../src/lib/requestEngine.js';

test('interpolate substitutes environment variables and preserves unknowns', () => {
  const out = interpolate('https://api.github.com/users/{{user}}/{{missing}}', { user: 'RishuV19' });
  assert.equal(out, 'https://api.github.com/users/RishuV19/{{missing}}');
});

test('splitUrlAndQuery and composeUrlWithParams preserve variables bi-directionally', () => {
  const { base, params } = splitUrlAndQuery('https://api.open-meteo.com/v1/forecast?latitude={{lat}}&longitude={{lon}}');
  assert.equal(base, 'https://api.open-meteo.com/v1/forecast');
  assert.equal(params.length, 2);
  assert.equal(params[0].key, 'latitude');
  assert.equal(params[0].value, '{{lat}}');

  const recomposed = composeUrlWithParams(base, params);
  assert.equal(recomposed, 'https://api.open-meteo.com/v1/forecast?latitude={{lat}}&longitude={{lon}}');
});

test('resolveRequest injects Bearer auth and JSON Content-Type', () => {
  const resolved = resolveRequest(
    {
      method: 'POST',
      url: 'https://example.com/{{ver}}/items',
      params: [{ key: 'dry', value: 'true', enabled: true }],
      headers: [],
      auth: { type: 'bearer', token: '{{tok}}' },
      bodyType: 'json',
      body: '{"ok":true}',
    },
    [
      { key: 'ver', value: 'v2', enabled: true },
      { key: 'tok', value: 'secret123', enabled: true },
    ]
  );

  assert.equal(resolved.url, 'https://example.com/v2/items?dry=true');
  assert.equal(resolved.headers.Authorization, 'Bearer secret123');
  assert.equal(resolved.headers['Content-Type'], 'application/json');
  assert.equal(resolved.body, '{"ok":true}');
});

test('parseCurl extracts method, headers, query params, and JSON body', () => {
  const parsed = parseCurl(
    `curl -X POST 'https://api.example.com/items?limit=10' -H 'X-Test: alpha' -d '{"hello":"world"}'`
  );
  assert.equal(parsed.method, 'POST');
  assert.equal(parsed.url, 'https://api.example.com/items');
  assert.equal(parsed.params.length, 1);
  assert.equal(parsed.params[0].key, 'limit');
  assert.equal(parsed.headers[0].key, 'X-Test');
  assert.equal(parsed.bodyType, 'json');
});

test('evaluateAssertions checks status, latency, headers, and nested JSON paths', () => {
  const results = evaluateAssertions(
    [
      { id: '1', type: 'status', operator: 'eq', expected: '200', enabled: true },
      { id: '2', type: 'latency', operator: 'lte', expected: '500', enabled: true },
      { id: '3', type: 'jsonpath', target: 'items[0].id', operator: 'eq', expected: '42', enabled: true },
      { id: '4', type: 'header', target: 'content-type', operator: 'contains', expected: 'json', enabled: true },
    ],
    {
      status: 200,
      timing: { totalMs: 120 },
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ items: [{ id: 42 }] }),
    }
  );
  assert.equal(results.every((r) => r.pass), true);
});

test('diffJson detects added, removed, and changed nested properties', () => {
  const diffs = diffJson({ a: 1, b: { c: 'old' }, removedKey: true }, { a: 1, b: { c: 'new' }, addedKey: 9 });
  assert.equal(diffs.length, 3);
  assert.deepEqual(
    diffs.map((d) => [d.path, d.type]),
    [
      ['$.b.c', 'changed'],
      ['$.removedKey', 'removed'],
      ['$.addedKey', 'added'],
    ]
  );
});

test('jsonToTypeScript infers nested interfaces cleanly', () => {
  const ts = jsonToTypeScript({ id: 1, user: { name: 'Rishabh', active: true } }, 'Root');
  assert.match(ts, /export interface Root/);
  assert.match(ts, /export interface User/);
  assert.match(ts, /active: boolean;/);
});
