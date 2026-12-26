import assert from 'node:assert/strict';
import test from 'node:test';
import { digits, duration, parse } from '../public/parse.js';
import { clock, createKitchen, spell } from '../public/kitchen.js';
import { RECIPES } from '../public/recipes.js';

const ctx = { timers: ['pasta', 'sauce'], ingredients: ['egg', 'milk', 'butter', 'tomato', 'baking powder', 'pasta'] };
const [pancakes, pasta] = RECIPES;
const setup = (r = pasta) => { let t = 0; const k = createKitchen(r, () => t); return { k, wait: (s) => { t += s * 1000; } }; };

test('durations in the ways people say them', () => {
  for (const [text, secs] of [['ten minutes', 600], ['10 minutes', 600], ['twenty-five minutes', 1500], ['a minute and thirty seconds', 90], ['half an hour', 1800], ['an hour and a half', 5400], ['one and a half hours', 5400], ['two and a half minutes', 150], ['1.5 hours', 5400], ['1 hour 20 minutes', 4800], ['a minute and a half', 90], ['pasta', null], ['one egg', null]]) assert.equal(duration(text), secs, text);
  assert.equal(digits('Forty five'), '45');
});

test('requests, in several wordings', () => {
  for (const [text, want] of [
    ['Set a timer for ten minutes for the pasta.', { type: 'timer', secs: 600, name: 'pasta' }], ['Pasta, 10 minutes', { type: 'timer', secs: 600, name: 'pasta' }],
    ['Set a timer for 5 minutes.', { type: 'timer', secs: 300, name: null }], ['Rice timer 12 minutes', { type: 'timer', secs: 720, name: 'rice' }],
    ['Add two more minutes to the pasta.', { type: 'extend', secs: 120, name: 'pasta' }], ['How much time is left on the sauce?', { type: 'left', name: 'sauce' }],
    ['How much longer?', { type: 'left', name: null }], ['Cancel the pasta timer', { type: 'cancel', name: 'pasta' }], ['Stop the timer', { type: 'cancel', name: null }],
    ["I don't have eggs, what can I use instead?", { type: 'swap', item: 'egg' }], ['I ran out of tomatoes', { type: 'swap', item: 'tomato' }],
    ['How much milk do I need?', { type: 'amount', item: 'milk' }], ['How many eggs?', { type: 'amount', item: 'egg' }], ['How much baking powder?', { type: 'amount', item: 'baking powder' }],
    ["What's the next step?", { type: 'step', to: 'next' }], ['Go back', { type: 'step', to: 'back' }], ['Can you repeat that?', { type: 'step', to: 'same' }],
    ['How hot should the pan be?', { type: 'heat' }], ['Okay, thank you.', { type: 'dismiss' }], ['Did you call your mother?', { type: 'unknown' }], ['', { type: 'unknown' }],
  ]) assert.deepEqual(parse(text, ctx), want, text);
});

test('two timers are kept apart', () => {
  const { k, wait } = setup();
  k.hear('Pasta 10 minutes'); k.hear('Set the sauce timer for 15 minutes'); wait(60);
  assert.deepEqual(k.timers.map((t) => [t.name, t.left]), [['pasta', 540], ['sauce', 840]]);
  const vague = k.hear('Cancel the timer');
  assert.equal(vague.ok, false); assert.match(vague.text, /pasta and sauce/); assert.equal(k.timers.length, 2);
  k.hear('Cancel the pasta timer'); assert.deepEqual(k.timers.map((t) => t.name), ['sauce']);
});

test('a finished timer can be extended or cleared', () => {
  const { k, wait } = setup();
  k.hear('Pasta 1 minute'); wait(75); assert.deepEqual(k.ringing, ['pasta']);
  k.hear('Add 2 minutes to the pasta'); assert.equal(k.timers[0].left, 120); assert.equal(k.silence(), false);
  wait(121); assert.equal(k.silence(), true); assert.equal(k.timers.length, 0);
});

test('same name twice, and limits', () => {
  const { k } = setup();
  k.hear('Pasta 5 minutes'); k.hear('Pasta 6 minutes'); assert.deepEqual(k.timers.map((t) => t.name), ['pasta', 'pasta 2']);
  assert.equal(k.hear('Set a timer for 40 hours').ok, false); assert.equal(k.timers.length, 2);
});

test('steps stop at both ends', () => {
  const { k } = setup(pancakes);
  assert.match(k.hear('Go back').text, /first step/);
  for (let i = 0; i < 9; i += 1) k.hear('next step');
  assert.equal(k.step, pancakes.steps.length - 1); assert.match(k.hear('next').text, /last step/);
});

test('recipes are complete', () => {
  for (const r of RECIPES) {
    for (const i of Object.values(r.ingredients)) assert.ok(i.amount && i.swap);
    for (const s of r.steps) for (const u of s.uses ?? []) assert.ok(r.ingredients[u], u);
  }
  assert.equal(clock(605), '10:05'); assert.equal(spell(5400), '1 hour 30 minutes');
});
