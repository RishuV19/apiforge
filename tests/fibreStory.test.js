import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack, sToTau, STORY_TRACKS } from '../src/lib/fibreStory.js';

test('sToTau maps scroll units 0..18 cleanly to story tau 3.2..22.6', () => {
  assert.equal(sToTau(-1), 3.2);
  assert.equal(sToTau(0), 3.2);
  assert.ok(Math.abs(sToTau(2.5) - 5.7) < 1e-9);
  assert.ok(Math.abs(sToTau(3.0) - 7.0) < 1e-9);
  assert.equal(sToTau(18.0), 22.6);
  assert.equal(sToTau(25.0), 22.6);
});

test('createTrack produces monotone cubic values without overshoot', () => {
  const fn = createTrack([
    [0, 0],
    [1, 1],
    [2, 1],
    [3, 0],
  ]);

  assert.equal(fn(-0.5), 0);
  assert.equal(fn(3.5), 0);

  for (let i = 0; i <= 30; i += 1) {
    const v = fn(i / 10);
    assert.ok(v >= -1e-9 && v <= 1 + 1e-9, `Expected ${v} within [0, 1]`);
  }

  // Hero dolly track stays bounded cleanly
  for (let t = 3.2; t <= 12.0; t += 0.25) {
    const z = STORY_TRACKS.camDolly(t);
    assert.ok(z >= 0 && z <= 3.5 + 1e-6);
  }
});
