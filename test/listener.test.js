import test from 'node:test';
import assert from 'node:assert/strict';
import { createListener } from '../public/listener.js';

function setup() {
  let time = 0; let timer = null; const log = [];
  const l = createListener({ start: (n) => log.push(`start ${n}`), stop: () => log.push('stop'), now: () => time, later: (fn, ms) => { timer = { fn, at: time + ms }; return timer; }, clear: () => { timer = null; } });
  const pass = (ms) => { time += ms; if (timer && timer.at <= time) { const { fn } = timer; timer = null; fn(); } };
  return { l, log, pass };
}

test('one request: start with earlier frames, stop, result', () => {
  const { l, log, pass } = setup();
  l.activity(true); pass(3000); l.activity(false); pass(1200); l.result(); pass(20_000);
  assert.deepEqual(log, ['start 30', 'stop']);
});

test('signing again before the result waits, then includes the missed frames', () => {
  const { l, log, pass } = setup();
  l.activity(true); pass(3000); l.activity(false); pass(500); l.activity(true); pass(1000);
  assert.deepEqual(log, ['start 30', 'stop']);
  l.result();
  assert.deepEqual(log, ['start 30', 'stop', 'start 45']);
});

test('a missed end is closed after 12 seconds and listening goes on', () => {
  const { l, log, pass } = setup();
  l.activity(true); pass(12_000); pass(1000); l.result();
  assert.deepEqual(log, ['start 30', 'stop', 'start 45']);
});

test('a result that never comes does not block the next request', () => {
  const { l, log, pass } = setup();
  l.activity(true); pass(2000); l.activity(false); pass(4000); l.activity(true);
  assert.deepEqual(log, ['start 30', 'stop', 'start 30']);
});

test('ending the call stops everything', () => {
  const { l, log, pass } = setup();
  l.activity(true); l.end(); pass(30_000); l.result();
  assert.deepEqual(log, ['start 30']);
});
